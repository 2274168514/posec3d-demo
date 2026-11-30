import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { ClassifierModel, PoseData, PoseFrame, PosePrediction } from '../types';
import { classifyPose } from './poseClassifier';

/** MediaPipe 33-landmark indices corresponding to COCO-17 keypoints. */
const MP_TO_COCO17 = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

async function createLandmarker() {
  const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: './mediapipe/pose_landmarker_lite.task' },
    runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4, minTrackingConfidence: 0.4,
  });
}

function waitForEvent(target: EventTarget, eventName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('无法读取视频，请尝试 H.264 MP4 文件。'));
    };
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener(eventName, onOk);
      target.removeEventListener('error', onErr);
    };
    const timer = window.setTimeout(onErr, 20000);
    target.addEventListener(eventName, onOk, { once: true });
    target.addEventListener('error', onErr, { once: true });
  });
}

export async function analyzeUploadedVideo(
  videoUrl: string,
  frameDir: string,
  classifier: ClassifierModel | null,
  onProgress?: (ratio: number) => void,
): Promise<{ pose: PoseData; prediction: PosePrediction | null }> {
  let landmarker: PoseLandmarker | undefined;

  const video = document.createElement('video');

  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    const loaded = waitForEvent(video, 'loadeddata');
    video.src = videoUrl;
    await loaded;
    landmarker = await createLandmarker();

    const origW = video.videoWidth || 720;
    const origH = video.videoHeight || 1280;
    const analyzeDuration = video.duration;
    if (!Number.isFinite(analyzeDuration) || analyzeDuration <= 0) throw new Error('视频时长无法读取。');
    const totalSteps = Math.min(240, Math.max(12, Math.floor(analyzeDuration * 8)));
    const sampleFps = totalSteps / analyzeDuration;
    const stepSec = 1 / sampleFps;

    const shortSide = 256;
    const scale = shortSide / Math.min(origW, origH);
    const poseW = Math.round(origW * scale);
    const poseH = Math.round(origH * scale);

    const frames: PoseFrame[] = [];
    let prevTimestampMs = -1;

    for (let i = 0; i < totalSteps; i += 1) {
      const t = i * stepSec;
      if (Math.abs(video.currentTime - t) > 0.0001) {
        const seeked = waitForEvent(video, 'seeked');
        video.currentTime = t;
        await seeked;
      }

      let tsMs = Math.round(t * 1000);
      if (tsMs <= prevTimestampMs) {
        tsMs = prevTimestampMs + 1;
      }
      prevTimestampMs = tsMs;

      const result = landmarker.detectForVideo(video, tsMs);
      const lms = result.landmarks?.[0];

      const keypoints: [number, number, number][] = lms
        ? MP_TO_COCO17.map((mpIdx) => {
            const lm = lms[mpIdx];
            if (!lm) return [0, 0, 0];
            const vis = lm.visibility ?? 0.9;
            return [
              Math.round(lm.x * poseW * 10) / 10,
              Math.round(lm.y * poseH * 10) / 10,
              Math.round(Math.max(0, Math.min(1, vis)) * 1000) / 1000,
            ];
          })
        : Array.from({ length: 17 }, () => [0, 0, 0]);

      frames.push({
        t: Math.round(t * 1000) / 1000,
        keypoints,
      });

      onProgress?.((i + 1) / totalSteps);
    }

    if (!frames.some(f => f.keypoints.filter(p => p[2] >= .3).length >= 5)) {
      throw new Error('没有检测到清晰的人体，请换一段全身入镜的视频。');
    }

    const pose: PoseData = {
      frameDir,
      width: poseW,
      height: poseH,
      originalWidth: origW,
      originalHeight: origH,
      fps: sampleFps,
      duration: analyzeDuration,
      frames,
    };

    const prediction = classifier ? classifyPose(pose, classifier) : null;
    return { pose, prediction };
  } finally {
    landmarker?.close();
    video.removeAttribute('src');
    video.load();
  }
}
