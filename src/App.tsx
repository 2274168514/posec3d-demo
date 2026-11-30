import { useCallback, useEffect, useRef, useState } from 'react';
import { PosePlayer, type ModelCompareInfo } from './components/PosePlayer';
import { ResultPanel } from './components/ResultPanel';
import { BarChartIcon, UploadIcon } from './components/Icons';
import { analyzeUploadedVideo } from './utils/uploadAnalyzer';
import type { ClassifierModel, ExperimentSummary, Manifest, PoseData, SampleMeta } from './types';

interface Clip {
  title: string;
  url: string;
  pose: PoseData;
  result: string;
  uploadedCategory?: string;
  modelCompare?: ModelCompareInfo;
}

async function readJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error('资源加载失败，请重新选择视频。');
  return response.json();
}

export default function App() {
  const [samples, setSamples] = useState<SampleMeta[]>([]);
  const [experiment, setExperiment] = useState<ExperimentSummary | null>(null);
  const [clip, setClip] = useState<Clip | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [selection, setSelection] = useState('');
  const [autoCycle, setAutoCycle] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  const input = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const uploadedUrl = useRef('');
  const classifierPath = useRef('');
  const working = useRef(false);

  const selectSample = useCallback(async (sample: SampleMeta) => {
    const request = ++version.current;
    setError('');
    try {
      if (!sample.video) throw new Error('示例视频不可用，请选择本地视频。');
      const pose = await readJson<PoseData>('./' + sample.pose);
      if (version.current !== request) return;
      setSelection(sample.id);
      const confPct = `${(sample.confKway * 100).toFixed(1)}%`;
      const resultText = sample.isError
        ? `真实：${sample.trueLabelZh} · 本组微调误判为：${sample.predLabelZh}（${confPct}）`
        : `本组微调预测：${sample.predLabelZh}（${confPct}）`;

      setClip({
        title: sample.title,
        url: './' + sample.video,
        pose,
        result: resultText,
        modelCompare: {
          officialLabel: sample.zeroShotPredLabelZh,
          officialConf: sample.zeroShotConf,
          mineLabel: sample.minePredLabelZh ?? sample.predLabelZh,
          mineConf: sample.mineConf ?? sample.confKway,
          finetunedLabel: sample.predLabelZh,
          finetunedConf: sample.confKway,
          isError: sample.isError,
          zeroShotFixed:
            sample.zeroShotPredClass !== sample.trueClass &&
            sample.predClass === sample.trueClass,
        },
      });
    } catch (err) {
      if (version.current === request) {
        setError(err instanceof Error ? err.message : '示例加载失败。');
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    readJson<Manifest>('./samples/manifest.json')
      .then((data) => {
        if (!active) return;
        setSamples(data.samples);
        setExperiment(data.experiment);
        classifierPath.current = data.classifier;
        if (data.samples[0] && !working.current && !version.current) {
          void selectSample(data.samples[0]);
        }
      })
      .catch(() => {
        if (active) setError('示例加载失败，仍可上传本地视频。');
      });
    return () => {
      active = false;
      if (uploadedUrl.current) URL.revokeObjectURL(uploadedUrl.current);
    };
  }, [selectSample]);

  async function upload(file: File) {
    if (working.current) return;
    working.current = true;
    ++version.current;
    setError('');
    setProgress(0);
    const url = URL.createObjectURL(file);
    try {
      const model = classifierPath.current
        ? await readJson<ClassifierModel>('./' + classifierPath.current).catch(() => null)
        : null;
      const { pose, prediction } = await analyzeUploadedVideo(url, file.name, model, setProgress);
      if (uploadedUrl.current) URL.revokeObjectURL(uploadedUrl.current);
      uploadedUrl.current = url;
      setSelection('upload');
      setClip({
        title: file.name,
        uploadedCategory: prediction?.predLabelZh,
        url,
        pose,
        result: prediction
          ? `本组本地分类器：${prediction.predLabelZh}（${(prediction.conf * 100).toFixed(1)}%）`
          : '骨架提取完成',
      });
    } catch (err) {
      URL.revokeObjectURL(url);
      setError(err instanceof Error ? err.message : '分析失败，请重试。');
    } finally {
      working.current = false;
      setProgress(null);
    }
  }

  const handleVideoEnded = useCallback(() => {
    if (!autoCycle || selection === 'upload' || samples.length === 0) return;
    const idx = samples.findIndex((s) => s.id === selection);
    const next = samples[(idx + 1) % samples.length];
    if (next) void selectSample(next);
  }, [autoCycle, selection, samples, selectSample]);

  return (
    <main
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) void upload(file);
      }}
    >
      <header>
        <strong>PoseC3D</strong>
        <div className="header-right">
          <label className="examples">
            类别
            <select
              aria-label="选择实拍示例"
              value={selection}
              disabled={progress !== null}
              onChange={(e) => {
                const sample = samples.find((s) => s.id === e.target.value);
                if (sample) void selectSample(sample);
              }}
            >
              {!selection && <option value="">选择</option>}
              {selection === 'upload' && <option value="upload">{clip?.uploadedCategory ?? "我的视频"}</option>}
              {samples.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  {sample.title}
                </option>
              ))}
            </select>
          </label>

          {experiment && (
            <button
              type="button"
              className="menu-btn"
              onClick={() => setMenuOpen(true)}
              data-testid="open-model-menu"
            >
              <BarChartIcon size={16} />
              <span>模型对比</span>
            </button>
          )}
        </div>
        <input
          type="file"
          ref={input}
          accept="video/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void upload(file);
          }}
        />
        <button
          className="upload"
          disabled={progress !== null}
          onClick={() => input.current?.click()}
        >
          <UploadIcon size={20} />
          {progress === null ? '上传视频' : `分析中 ${Math.round(progress * 100)}%`}
        </button>
      </header>
      {error && <p role="alert">{error}</p>}

      {experiment && (
        <aside className="experiment-highlight" aria-label="六折实验五分类准确率">
          <span>六折实验 · 五分类准确率</span>
          <strong>{experiment.zeroShotMeanAcc.toFixed(2)}% → {experiment.sixFoldMeanAcc.toFixed(2)}%</strong>
          <strong className="experiment-gain">
            提升 {(experiment.sixFoldMeanAcc - experiment.zeroShotMeanAcc).toFixed(2)} 个百分点
          </strong>
        </aside>
      )}

      {clip && progress === null && (
        <PosePlayer
          title={clip.title}
          url={clip.url}
          pose={clip.pose}
          result={clip.result}
          autoCycle={selection !== 'upload' && autoCycle}
          onToggleAutoCycle={
            selection !== 'upload' ? () => setAutoCycle((v) => !v) : undefined
          }
          onEnded={handleVideoEnded}
        />
      )}

      {experiment && (
        <ResultPanel
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          experiment={experiment}
          resultText={clip?.result}
          modelCompare={clip?.modelCompare}
        />
      )}
    </main>
  );
}
