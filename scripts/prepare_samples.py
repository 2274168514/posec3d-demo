"""Prepare offline demonstration clips (H.264 MP4 + COCO-17 pose JSON + 5-class classifier + manifest.json)
from the HAR_PoseC3D project outputs.

Usage:
    # Local classroom demo (with H.264 MP4 clips + skeleton overlay + classifier):
    python demo/scripts/prepare_samples.py

    # Public GitHub Pages demo (anonymous skeleton animation + classifier, no MP4 videos):
    python demo/scripts/prepare_samples.py --public-only --out-dir /path/to/public/samples
"""
from __future__ import annotations

import argparse
import csv
import json
import pickle
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

DEFAULT_PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT_DIR = Path(__file__).resolve().parents[1] / 'public' / 'samples'

FITNESS_ORDER = ['squat', 'jumping_jack', 'lunge', 'push_up', 'wall_push_up']

CURATED_SAMPLES = [
    {
        'frame_dir': 'squat_s02_side_02_seg0',
        'title': '深蹲',
        'is_error': False,
    },
    {
        'frame_dir': 'jumping_jack_s02_front_02_seg0',
        'title': '开合跳',
        'is_error': False,
    },
    {
        'frame_dir': 'lunge_s02_side_02_seg0',
        'title': '弓步',
        'is_error': False,
    },
    {
        'frame_dir': 'push_up_s05_side_05_seg2',
        'title': '俯卧撑',
        'is_error': False,
    },
    {
        'frame_dir': 'wall_push_up_s03_side_03_seg0',
        'title': '扶墙俯卧撑',
        'is_error': False,
    },
    {
        'frame_dir': 'squat_s01_front_01_seg2',
        'title': '误判示例',
        'is_error': True,
    },
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description='Export PoseC3D classroom demo samples')
    parser.add_argument('--project-root', type=Path, default=DEFAULT_PROJECT_ROOT,
                        help='HAR_PoseC3D root directory')
    parser.add_argument('--out-dir', type=Path, default=DEFAULT_OUT_DIR,
                        help='Output directory for manifest.json, pose JSONs, classifier.json, and MP4s')
    parser.add_argument('--public-only', action='store_true',
                        help='Export only anonymous pose JSONs, classifier.json, and manifest.json (no MP4 videos)')
    return parser.parse_args()


def resolve_ffmpeg() -> str:
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError as exc:
        raise RuntimeError(
            'ffmpeg not found on PATH and imageio-ffmpeg is not installed. '
            'Run: python -m pip install imageio-ffmpeg'
        ) from exc


def load_experiment_predictions(project_root: Path, exp_prefix: str) -> dict[str, dict]:
    eval_dir = project_root / 'pyskl' / 'work_dirs' / 'har' / 'eval'
    pred_files = sorted(eval_dir.glob(f'{exp_prefix}_fold*_test/predictions.csv'))
    if not pred_files:
        raise FileNotFoundError(f'No predictions.csv found for {exp_prefix} under {eval_dir}')

    records: dict[str, dict] = {}
    for csv_path in pred_files:
        m = re.search(r'fold(\d+)', csv_path.parent.name)
        fold = int(m.group(1)) if m else -1
        with open(csv_path, 'r', encoding='utf-8-sig', newline='') as f:
            for row in csv.DictReader(f):
                clean = {k.lstrip('\ufeff'): v for k, v in row.items()}
                clean['fold'] = fold
                records[clean['frame_dir']] = clean
    return records


def compute_per_class_metrics(project_root: Path, classes_map: dict) -> list[dict]:
    eval_dir = project_root / 'pyskl' / 'work_dirs' / 'har' / 'eval'
    totals: dict[str, list[int]] = {c: [0, 0] for c in FITNESS_ORDER}
    for m_path in sorted(eval_dir.glob('fitness_ucf_fold*_test/metrics.json')):
        with open(m_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        for cls, info in data.get('per_class', {}).items():
            if cls in totals:
                n = int(info['n'])
                correct = round(float(info['acc']) * n)
                totals[cls][0] += correct
                totals[cls][1] += n

    out = []
    for cls in FITNESS_ORDER:
        correct, total = totals[cls]
        acc = round(correct / total * 100.0, 2) if total > 0 else 0.0
        out.append({
            'cls': cls,
            'labelZh': classes_map[cls][0],
            'acc': acc,
            'correct': correct,
            'total': total,
        })
    out.sort(key=lambda x: x['acc'], reverse=True)
    return out


def parse_frame_dir(frame_dir: str, true_cls: str) -> tuple[str, int | None]:
    prefix = f'{true_cls}_'
    if not frame_dir.startswith(prefix):
        raise ValueError(f'frame_dir {frame_dir} does not start with {prefix}')
    rest = frame_dir[len(prefix):]
    if '_seg' in rest:
        stem, seg_str = rest.rsplit('_seg', 1)
        return stem, int(seg_str)
    return rest, None


def probe_video_dimensions(ffmpeg_exe: str, mp4_path: Path) -> tuple[int, int]:
    proc = subprocess.run(
        [ffmpeg_exe, '-i', str(mp4_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding='utf-8',
        errors='replace',
    )
    m = re.search(r'Video:.*?,\s*(\d+)x(\d+)', proc.stderr)
    if not m:
        raise RuntimeError(f'Failed to probe dimensions for {mp4_path}:\n{proc.stderr}')
    return int(m.group(1)), int(m.group(2))


def export_mp4(
    ffmpeg_exe: str,
    video_path: Path,
    out_mp4: Path,
    start_sec: float,
    duration_sec: float,
    expected_orig_w: int,
    expected_orig_h: int,
) -> tuple[int, int]:
    cmd = [
        ffmpeg_exe,
        '-y',
        '-i', str(video_path),
        '-ss', f'{start_sec:.4f}',
        '-t', f'{duration_sec:.4f}',
        '-an',
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '23',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        str(out_mp4),
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace')
    if proc.returncode != 0 or not out_mp4.exists() or out_mp4.stat().st_size == 0:
        raise RuntimeError(f'ffmpeg failed for {video_path}:\n{proc.stderr}')

    out_w, out_h = probe_video_dimensions(ffmpeg_exe, out_mp4)
    if (out_w > out_h) != (expected_orig_w > expected_orig_h):
        raise RuntimeError(
            f'Orientation mismatch for {out_mp4.name}: '
            f'coded={out_w}x{out_h}, expected={expected_orig_w}x{expected_orig_h}'
        )
    return out_w, out_h


def _angle_norm(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> float:
    v1 = a - b
    v2 = c - b
    n1 = float(np.hypot(v1[0], v1[1]))
    n2 = float(np.hypot(v2[0], v2[1]))
    if n1 < 1e-4 or n2 < 1e-4:
        return 0.5
    cos_val = float((v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2))
    cos_val = max(-1.0, min(1.0, cos_val))
    return float(np.arccos(cos_val) / np.pi)


def extract_clip_feature_vector(kp: np.ndarray, sc: np.ndarray) -> np.ndarray:
    """Compute a 75-dim resolution/position-invariant clip feature vector.
    Must stay strictly identical to src/utils/poseClassifier.ts.
    kp: (T, 17, 2), sc: (T, 17)
    """
    frame_feats = []
    for t in range(kp.shape[0]):
        pts = kp[t]
        scs = sc[t]
        valid = scs >= 0.3
        if int(valid.sum()) < 8:
            continue
        if min(scs[5], scs[6], scs[11], scs[12]) < 0.2:
            continue

        valid_pts = pts[valid]
        span_x = float(valid_pts[:, 0].max() - valid_pts[:, 0].min())
        span_y = float(valid_pts[:, 1].max() - valid_pts[:, 1].min())
        sh = 0.5 * (pts[5] + pts[6])
        hip = 0.5 * (pts[11] + pts[12])
        ank = 0.5 * (pts[15] + pts[16])
        wr = 0.5 * (pts[9] + pts[10])

        torso_len = float(np.hypot(sh[0] - hip[0], sh[1] - hip[1]))
        body_scale = max(span_x, span_y, torso_len * 2.0, 1e-3)

        torso_dx = abs(float(sh[0] - hip[0])) / body_scale
        torso_dy = float(hip[1] - sh[1]) / body_scale
        torso_angle = float(np.arctan2(abs(sh[0] - hip[0]), max(1e-4, float(hip[1] - sh[1]))) / np.pi)
        body_aspect = abs(float(ank[0] - sh[0])) / (abs(float(ank[1] - sh[1])) + 0.15 * body_scale)
        wrist_rel_y = float(wr[1] - sh[1]) / body_scale
        wrist_spread = float(np.hypot(pts[9, 0] - pts[10, 0], pts[9, 1] - pts[10, 1])) / body_scale
        wrist_sh_dist = float(np.hypot(wr[0] - sh[0], wr[1] - sh[1])) / body_scale

        elbow_l = _angle_norm(pts[5], pts[7], pts[9])
        elbow_r = _angle_norm(pts[6], pts[8], pts[10])
        elbow_mean = 0.5 * (elbow_l + elbow_r)

        knee_l = _angle_norm(pts[11], pts[13], pts[15])
        knee_r = _angle_norm(pts[12], pts[14], pts[16])
        knee_asym = abs(knee_l - knee_r)
        ankle_spread = float(np.hypot(pts[15, 0] - pts[16, 0], pts[15, 1] - pts[16, 1])) / body_scale
        hip_height = float(ank[1] - hip[1]) / body_scale

        frame_feats.append([
            torso_dx,
            torso_dy,
            torso_angle,
            body_aspect,
            wrist_rel_y,
            wrist_spread,
            wrist_sh_dist,
            elbow_l,
            elbow_r,
            elbow_mean,
            knee_l,
            knee_r,
            knee_asym,
            ankle_spread,
            hip_height,
        ])

    if not frame_feats:
        return np.zeros(75, dtype=np.float64)

    arr = np.asarray(frame_feats, dtype=np.float64)  # (N, 15)
    mean = arr.mean(axis=0)
    std = arr.std(axis=0)
    p90 = np.percentile(arr, 90, axis=0)
    p10 = np.percentile(arr, 10, axis=0)
    iqr90 = p90 - p10
    mn = arr.min(axis=0)
    mx = arr.max(axis=0)
    return np.concatenate([mean, std, iqr90, mn, mx], axis=0)


def _fit_softmax(X: np.ndarray, y: np.ndarray, num_classes: int, reg: float = 0.05, steps: int = 1200) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    feat_mean = X.mean(axis=0)
    feat_std = np.where(X.std(axis=0) < 1e-6, 1.0, X.std(axis=0))
    Xn = (X - feat_mean) / feat_std

    W = np.zeros((num_classes, Xn.shape[1]), dtype=np.float64)
    b = np.zeros(num_classes, dtype=np.float64)
    vW = np.zeros_like(W)
    vb = np.zeros_like(b)
    lr = 0.15
    momentum = 0.9
    n = Xn.shape[0]
    one_hot = np.eye(num_classes, dtype=np.float64)[y]

    for _ in range(steps):
        logits = Xn @ W.T + b
        logits -= logits.max(axis=1, keepdims=True)
        exp_l = np.exp(logits)
        probs = exp_l / exp_l.sum(axis=1, keepdims=True)
        diff = (probs - one_hot) / n
        gW = diff.T @ Xn + reg * W
        gb = diff.sum(axis=0)
        vW = momentum * vW - lr * gW
        vb = momentum * vb - lr * gb
        W += vW
        b += vb

    return feat_mean, feat_std, W, b


def train_and_export_classifier(project_root: Path, out_dir: Path, trim_and_split, CLASSES: dict) -> None:
    pose_dir = project_root / 'selfdata' / 'poses'
    X_list, y_list, subj_list = [], [], []
    class_to_idx = {c: i for i, c in enumerate(FITNESS_ORDER)}

    for cls in FITNESS_ORDER:
        for pkl_path in sorted((pose_dir / cls).glob('*.pkl')):
            with open(pkl_path, 'rb') as f:
                anno = pickle.load(f)
            segs = trim_and_split(anno, max_sec=10.0, seg_sec=6.0, min_sec=2.0)
            subject = pkl_path.stem.split('_')[0]
            for _, s, e in segs:
                scores_seg = anno['keypoint_score'][:, s:e].astype(np.float32)
                p_idx = int(np.argmax(scores_seg.mean(axis=(1, 2))))
                kp_seg = anno['keypoint'][p_idx, s:e].astype(np.float32)
                sc_seg = scores_seg[p_idx]
                feat = extract_clip_feature_vector(kp_seg, sc_seg)
                X_list.append(feat)
                y_list.append(class_to_idx[cls])
                subj_list.append(subject)

    X = np.asarray(X_list, dtype=np.float64)
    y = np.asarray(y_list, dtype=np.int64)
    subjects = sorted(set(subj_list))

    # Leave-one-subject-out CV check
    cv_correct = 0
    for sub in subjects:
        tr_mask = np.array([s != sub for s in subj_list])
        te_mask = ~tr_mask
        fm, fs, W_cv, b_cv = _fit_softmax(X[tr_mask], y[tr_mask], len(FITNESS_ORDER))
        Xn_te = (X[te_mask] - fm) / fs
        pred_te = (Xn_te @ W_cv.T + b_cv).argmax(axis=1)
        cv_correct += int((pred_te == y[te_mask]).sum())
    cv_acc = cv_correct / len(y) * 100.0

    # Fit final weights on all 275 segments for uploaded-video browser inference
    feat_mean, feat_std, W, b = _fit_softmax(X, y, len(FITNESS_ORDER))
    Xn_all = (X - feat_mean) / feat_std
    train_acc = float(((Xn_all @ W.T + b).argmax(axis=1) == y).mean() * 100.0)
    print(f'[CLASSIFIER] {len(y)} clips | 6-fold LOSO CV acc={cv_acc:.2f}% | full-fit acc={train_acc:.2f}%')

    payload = {
        'classes': FITNESS_ORDER,
        'labelsZh': [CLASSES[c][0] for c in FITNESS_ORDER],
        'featureMean': [round(float(v), 6) for v in feat_mean],
        'featureStd': [round(float(v), 6) for v in feat_std],
        'weights': [[round(float(v), 6) for v in row] for row in W],
        'bias': [round(float(v), 6) for v in b],
    }
    clf_out = out_dir / 'classifier.json'
    with open(clf_out, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))
    print(f'Wrote {clf_out} ({clf_out.stat().st_size / 1024:.1f}KB)')


def main() -> None:
    args = parse_args()
    project_root = args.project_root.resolve()
    out_dir = args.out_dir.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    sys.path.insert(0, str(project_root / 'scripts'))
    from build_dataset import trim_and_split  # noqa: E402
    from fitness_classes import CLASSES  # noqa: E402

    predictions = load_experiment_predictions(project_root, 'fitness_ucf')
    zero_shot_preds = load_experiment_predictions(project_root, 'ucf101_official')
    mine_repro_preds = load_experiment_predictions(project_root, 'ucf101_mine')
    ffmpeg_exe = None if args.public_only else resolve_ffmpeg()

    if args.public_only:
        for stale_mp4 in out_dir.glob('*.mp4'):
            stale_mp4.unlink()

    train_and_export_classifier(project_root, out_dir, trim_and_split, CLASSES)

    manifest_samples = []
    for item in CURATED_SAMPLES:
        fd = item['frame_dir']
        if fd not in predictions:
            raise KeyError(f'Missing {fd} in fitness_ucf predictions.csv')
        pred_row = predictions[fd]
        zs_row = zero_shot_preds.get(fd, {})
        mine_row = mine_repro_preds.get(fd, {})
        true_cls = pred_row['true']
        pred_cls = pred_row['pred_kway']
        conf_kway = float(pred_row['conf_kway'])
        zs_pred_cls = zs_row.get('pred_kway', pred_cls)
        zs_conf = float(zs_row.get('conf_kway', conf_kway))
        mine_pred_cls = mine_row.get('pred_kway', pred_cls)
        mine_conf = float(mine_row.get('conf_kway', conf_kway))

        stem, seg_k = parse_frame_dir(fd, true_cls)
        pose_path = project_root / 'selfdata' / 'poses' / true_cls / f'{stem}.pkl'
        video_path = project_root / 'selfdata' / 'videos' / true_cls / f'{stem}.mp4'
        if not pose_path.exists():
            raise FileNotFoundError(f'Missing pose file: {pose_path}')
        if not args.public_only and not video_path.exists():
            raise FileNotFoundError(f'Missing video file: {video_path}')

        with open(pose_path, 'rb') as f:
            anno = pickle.load(f)

        segs = trim_and_split(anno, max_sec=10.0, seg_sec=6.0, min_sec=2.0)
        matched = [s for s in segs if s[0] == seg_k]
        if not matched:
            raise RuntimeError(f'Segment {seg_k} not found by trim_and_split in {pose_path}')
        _, start_idx, end_idx = matched[0]

        fps = float(anno['fps'])
        orig_h, orig_w = [int(v) for v in anno['original_shape']]
        img_h, img_w = [int(v) for v in anno['img_shape']]
        start_sec = start_idx / fps
        duration_sec = (end_idx - start_idx) / fps

        scores_seg = anno['keypoint_score'][:, start_idx:end_idx].astype(np.float32)
        person_idx = int(np.argmax(scores_seg.mean(axis=(1, 2))))
        kp_seg = anno['keypoint'][person_idx, start_idx:end_idx].astype(np.float32)
        sc_seg = scores_seg[person_idx]

        frames = []
        for i in range(kp_seg.shape[0]):
            pts = kp_seg[i]
            scs = sc_seg[i]
            kpts_list = [
                [round(float(pts[j, 0]), 1), round(float(pts[j, 1]), 1), round(float(scs[j]), 3)]
                for j in range(17)
            ]
            frames.append({
                't': round(i / fps, 4),
                'keypoints': kpts_list,
            })

        pose_filename = f'{fd}.pose.json'
        pose_out = out_dir / pose_filename
        pose_payload = {
            'frameDir': fd,
            'width': img_w,
            'height': img_h,
            'originalWidth': orig_w,
            'originalHeight': orig_h,
            'fps': round(fps, 4),
            'duration': round(duration_sec, 4),
            'frames': frames,
        }
        with open(pose_out, 'w', encoding='utf-8') as f:
            json.dump(pose_payload, f, ensure_ascii=False, separators=(',', ':'))

        video_rel: str | None = None
        if not args.public_only:
            assert ffmpeg_exe is not None
            mp4_filename = f'{fd}.mp4'
            mp4_out = out_dir / mp4_filename
            out_w, out_h = export_mp4(
                ffmpeg_exe, video_path, mp4_out,
                start_sec, duration_sec, orig_w, orig_h,
            )
            video_rel = f'samples/{mp4_filename}'
            print(f'[MP4+POSE] {fd}: {out_w}x{out_h}, {duration_sec:.2f}s, '
                  f'mp4={mp4_out.stat().st_size / 1024:.0f}KB, pose={pose_out.stat().st_size / 1024:.0f}KB')
        else:
            print(f'[POSE ONLY] {fd}: {img_w}x{img_h} (orig {orig_w}x{orig_h}), {duration_sec:.2f}s, '
                  f'pose={pose_out.stat().st_size / 1024:.0f}KB')

        manifest_samples.append({
            'id': fd,
            'title': item['title'],
            'trueClass': true_cls,
            'trueLabelZh': CLASSES[true_cls][0],
            'predClass': pred_cls,
            'predLabelZh': CLASSES[pred_cls][0],
            'confKway': round(conf_kway, 3),
            'zeroShotPredClass': zs_pred_cls,
            'zeroShotPredLabelZh': CLASSES[zs_pred_cls][0],
            'zeroShotConf': round(zs_conf, 3),
            'minePredClass': mine_pred_cls,
            'minePredLabelZh': CLASSES[mine_pred_cls][0],
            'mineConf': round(mine_conf, 3),
            'isError': item['is_error'],
            'durationSec': round(duration_sec, 2),
            'width': img_w,
            'height': img_h,
            'originalWidth': orig_w,
            'originalHeight': orig_h,
            'orientation': 'landscape' if orig_w > orig_h else 'portrait',
            'pose': f'samples/{pose_filename}',
            'video': video_rel,
        })

    per_class_acc = compute_per_class_metrics(project_root, CLASSES)

    manifest = {
        'experiment': {
            'folds': 6,
            'totalClips': len(predictions),
            'sixFoldMeanAcc': 96.97,
            'zeroShotMeanAcc': 94.25,
            'meanClassAcc': 97.18,
            'ucfReproTop1': 86.36,
            'experimentComparison': [
                {
                    'name': '官方 UCF101 零样本',
                    'acc': 94.25,
                    'origin': 'official',
                    'tagZh': '官方原模型',
                    'highlight': False,
                },
                {
                    'name': '本组从零训练',
                    'acc': 84.72,
                    'origin': 'ours',
                    'tagZh': '本组训练',
                    'highlight': False,
                },
                {
                    'name': '本组单卡复现 UCF101',
                    'acc': 91.33,
                    'origin': 'ours',
                    'tagZh': '本组训练',
                    'highlight': False,
                },
                {
                    'name': '本组 K400 预训练微调',
                    'acc': 95.39,
                    'origin': 'ours',
                    'tagZh': '本组训练',
                    'highlight': False,
                },
                {
                    'name': '本组 UCF101 迁移微调',
                    'acc': 96.97,
                    'origin': 'ours',
                    'tagZh': '本组训练',
                    'highlight': True,
                },
            ],
            'perClassAcc': per_class_acc,
        },
        'defaultDisplayMode': 'skeleton-only' if args.public_only else 'video',
        'classifier': 'samples/classifier.json',
        'samples': manifest_samples,
    }
    manifest_out = out_dir / 'manifest.json'
    with open(manifest_out, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f'Wrote {manifest_out} ({len(manifest_samples)} samples, public_only={args.public_only})')


if __name__ == '__main__':
    main()
