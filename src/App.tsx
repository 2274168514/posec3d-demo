import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  BarChartIcon,
  CpuIcon,
  getActionIcon,
  HeatmapIcon,
  LayersIcon,
  UploadIcon,
  VideoIcon,
} from './components/Icons';
import { PosePlayer } from './components/PosePlayer';
import { ResultPanel } from './components/ResultPanel';
import type {
  ClassifierModel,
  CompareRightMode,
  DisplayMode,
  Manifest,
  PoseData,
  PosePrediction,
  SampleMeta,
  ViewLayoutMode,
} from './types';
import { analyzeUploadedVideo } from './utils/uploadAnalyzer';

export const App: React.FC = () => {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [classifier, setClassifier] = useState<ClassifierModel | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareSampleId, setCompareSampleId] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('video');
  const [layoutMode, setLayoutMode] = useState<ViewLayoutMode>('compare');
  const [compareRightMode, setCompareRightMode] = useState<CompareRightMode>('heatmap');

  const [poseData, setPoseData] = useState<PoseData | null>(null);
  const [comparePoseData, setComparePoseData] = useState<PoseData | null>(null);
  const [poseLoading, setPoseLoading] = useState(false);
  const [poseError, setPoseError] = useState<string | null>(null);

  const [uploadedSample, setUploadedSample] = useState<SampleMeta | null>(null);
  const [uploadAnalyzing, setUploadAnalyzing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadPrediction, setUploadPrediction] = useState<PosePrediction | null>(null);

  const poseCacheRef = useRef<Map<string, PoseData>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('./samples/manifest.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Manifest>;
      })
      .then((data) => {
        if (cancelled) return;
        setManifest(data);
        setDisplayMode(data.defaultDisplayMode);
        if (data.samples.length > 0) {
          const first = data.samples[0];
          setSelectedId(first.id);
          setLayoutMode(first.orientation === 'portrait' ? 'compare' : 'single');
          const counterpart =
            data.samples.find((s) => !s.isError && s.trueClass === 'lunge' && s.id !== first.id) ??
            data.samples.find((s) => !s.isError && s.id !== first.id) ??
            data.samples[0];
          setCompareSampleId(counterpart.id);
        }
        if (data.classifier) {
          fetch(`./${data.classifier}`)
            .then((r) => (r.ok ? (r.json() as Promise<ClassifierModel>) : null))
            .then((clf) => {
              if (!cancelled && clf) setClassifier(clf);
            })
            .catch(() => {});
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setManifestError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (uploadUrlRef.current) {
        URL.revokeObjectURL(uploadUrlRef.current);
      }
    };
  }, []);

  const allSamples = useMemo(() => {
    const base = manifest?.samples ?? [];
    return uploadedSample ? [...base, uploadedSample] : base;
  }, [manifest, uploadedSample]);

  const currentSample: SampleMeta | null = useMemo(() => {
    if (!allSamples.length) return null;
    return allSamples.find((s) => s.id === selectedId) ?? allSamples[0];
  }, [allSamples, selectedId]);

  const compareSample: SampleMeta | null = useMemo(() => {
    if (!allSamples.length) return null;
    if (compareSampleId && compareSampleId !== currentSample?.id) {
      return allSamples.find((s) => s.id === compareSampleId) ?? null;
    }
    return (
      allSamples.find((s) => !s.isError && s.id !== currentSample?.id) ??
      allSamples.find((s) => s.id !== currentSample?.id) ??
      currentSample
    );
  }, [allSamples, compareSampleId, currentSample]);

  // Adapt layout mode automatically when switching between portrait and landscape clips
  useEffect(() => {
    if (!currentSample) return;
    setLayoutMode(currentSample.orientation === 'portrait' ? 'compare' : 'single');
  }, [currentSample?.id, currentSample?.orientation]);

  const loadPose = useCallback(
    async (sample: SampleMeta | null): Promise<PoseData | null> => {
      if (!sample) return null;
      const cached = poseCacheRef.current.get(sample.id);
      if (cached) return cached;
      if (sample.isUploaded) return null;
      const res = await fetch(`./${sample.pose}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as PoseData;
      poseCacheRef.current.set(sample.id, data);
      return data;
    },
    [],
  );

  useEffect(() => {
    if (!currentSample) return;
    if (currentSample.isUploaded) {
      const cached = poseCacheRef.current.get(currentSample.id) ?? null;
      setPoseData(cached);
      setPoseLoading(uploadAnalyzing && !cached);
      setPoseError(null);
      return;
    }

    const cached = poseCacheRef.current.get(currentSample.id);
    if (cached) {
      setPoseData(cached);
      setPoseLoading(false);
      setPoseError(null);
      return;
    }

    let cancelled = false;
    setPoseData(null);
    setPoseLoading(true);
    setPoseError(null);
    loadPose(currentSample)
      .then((data) => {
        if (cancelled) return;
        setPoseData(data);
        setPoseLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPoseError(err instanceof Error ? err.message : String(err));
        setPoseLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentSample, uploadAnalyzing, loadPose]);

  useEffect(() => {
    if (!compareSample) {
      setComparePoseData(null);
      return;
    }
    let cancelled = false;
    loadPose(compareSample)
      .then((data) => {
        if (!cancelled) setComparePoseData(data);
      })
      .catch(() => {
        if (!cancelled) setComparePoseData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [compareSample, loadPose]);

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (uploadUrlRef.current) {
        URL.revokeObjectURL(uploadUrlRef.current);
      }
      const objectUrl = URL.createObjectURL(file);
      uploadUrlRef.current = objectUrl;

      const id = `upload_${Date.now()}`;
      const cleanName = file.name.replace(/\.[^.]+$/, '') || '上传视频';
      const newSample: SampleMeta = {
        id,
        title: cleanName.slice(0, 14),
        trueClass: 'uploaded',
        trueLabelZh: '上传视频',
        predClass: 'uploaded',
        predLabelZh: '识别中',
        confKway: 0,
        zeroShotPredClass: 'uploaded',
        zeroShotPredLabelZh: '—',
        zeroShotConf: 0,
        isError: false,
        durationSec: 6.0,
        width: 256,
        height: 455,
        originalWidth: 720,
        originalHeight: 1280,
        orientation: 'portrait',
        pose: '',
        video: objectUrl,
        isUploaded: true,
      };

      setUploadedSample(newSample);
      setSelectedId(id);
      setDisplayMode('video');
      setCompareRightMode('heatmap');
      setUploadAnalyzing(true);
      setUploadProgress(0);
      setUploadPrediction(null);
      setPoseData(null);
      setPoseError(null);

      try {
        const { pose, prediction } = await analyzeUploadedVideo(
          objectUrl,
          id,
          classifier,
          (ratio) => setUploadProgress(ratio),
        );
        poseCacheRef.current.set(id, pose);
        setUploadedSample((prev) =>
          prev && prev.id === id
            ? {
                ...prev,
                durationSec: pose.duration,
                width: pose.width,
                height: pose.height,
                originalWidth: pose.originalWidth,
                originalHeight: pose.originalHeight,
                orientation:
                  pose.originalWidth > pose.originalHeight ? 'landscape' : 'portrait',
              }
            : prev,
        );
        setPoseData(pose);
        setUploadPrediction(prediction);
      } catch (err: unknown) {
        setPoseError(err instanceof Error ? err.message : '骨架提取失败');
      } finally {
        setUploadAnalyzing(false);
      }
    },
    [classifier],
  );

  const regularSamples = useMemo(
    () => manifest?.samples.filter((s) => !s.isError) ?? [],
    [manifest],
  );
  const errorSample = useMemo(
    () => manifest?.samples.find((s) => s.isError) ?? null,
    [manifest],
  );

  if (manifestError) {
    return (
      <div className="app-shell">
        <div className="status-screen error">
          <h1>PoseC3D 健身动作识别</h1>
          <p>无法加载演示清单：{manifestError}</p>
        </div>
      </div>
    );
  }

  if (!manifest || !currentSample) {
    return (
      <div className="app-shell">
        <div className="status-screen">
          <h1>PoseC3D 健身动作识别</h1>
          <p>正在加载课堂演示数据…</p>
        </div>
      </div>
    );
  }

  const pipelineSteps = [
    {
      icon: <VideoIcon size={22} />,
      title: '自采健身视频',
      desc: '支持五类常见动作与用户上传',
    },
    {
      icon: <CpuIcon size={22} />,
      title: '2D 骨架提取',
      desc: 'RTMPose 定位 17 个人体关节点',
    },
    {
      icon: <HeatmapIcon size={22} />,
      title: '3D 高斯热图体',
      desc: '关节点置信度映射为时空热图',
    },
    {
      icon: <LayersIcon size={22} />,
      title: 'SlowOnly-R50',
      desc: 'UCF101 迁移微调完成五类识别',
    },
  ];

  const activeComparingSample =
    layoutMode === 'compare' && compareRightMode === 'sample' ? compareSample : null;

  return (
    <div className="app-shell">
      <header className="masthead">
        <a className="wordmark" href="#workbench" aria-label="PoseC3D 动作回放"><span className="brand-mark" aria-hidden="true"><i/><i/><i/></span>PoseC3D</a>
        <nav aria-label="演示导航"><a href="#workbench">动作回放</a><a href="#samples">样本库</a><a href="#experiments">实验结果</a></nav>
        <div className="header-actions">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUploadFile(file);
              e.target.value = '';
            }}
            data-testid="upload-input"
          />
          <button
            type="button"
            className="upload-btn"
            onClick={() => fileInputRef.current?.click()}
            data-testid="upload-btn"
          >
            <UploadIcon size={18} />
            <span>上传视频识别</span>
          </button>
        </div>
      </header>

      <section className="page-intro" id="workbench">
        <div><h1>人体动作识别</h1><p>回放自采健身片段，对照人体骨架与模型预测。</p></div>
        <dl className="intro-stats">
          <div><dt>动作类别</dt><dd>{regularSamples.length}</dd></div>
          <div><dt>测试片段</dt><dd>{manifest.experiment.totalClips}</dd></div>
          <div><dt>六折平均准确率</dt><dd>{manifest.experiment.sixFoldMeanAcc.toFixed(2)}<small>%</small></dd></div>
        </dl>
      </section>
      <main className="main-grid">
        <div className="left-column">
          <PosePlayer
            sample={currentSample}
            pose={poseData}
            poseLoading={poseLoading}
            poseError={poseError}
            displayMode={currentSample.isUploaded ? 'video' : displayMode}
            onToggleDisplayMode={
              currentSample.video && !currentSample.isUploaded ? setDisplayMode : null
            }
            layoutMode={layoutMode}
            onChangeLayoutMode={setLayoutMode}
            compareRightMode={compareRightMode}
            onChangeCompareRightMode={setCompareRightMode}
            allSamples={allSamples}
            compareSample={compareSample}
            comparePose={comparePoseData}
            onSelectCompareSample={setCompareSampleId}
            onUploadFile={(f) => void handleUploadFile(f)}
          />


        </div>

        <div className="right-column">
          <ResultPanel
            sample={currentSample}
            pose={poseData}
            comparingSample={activeComparingSample}
            uploadAnalyzing={uploadAnalyzing}
            uploadProgress={uploadProgress}
            uploadPrediction={uploadPrediction}
          />
        </div>
      </main>
          <section id="samples" className="selector-card" aria-label="动作样本选择">
            <h2>动作样本库</h2>
            <div className="selector-bar">
              <div className="action-buttons">
                {regularSamples.map((s) => {
                  const active = s.id === currentSample.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`sample-btn ${active ? 'active' : ''}`}
                      onClick={() => setSelectedId(s.id)}
                      aria-pressed={active}
                      data-testid={`sample-btn-${s.trueClass}`}
                    >
                      <img className="sample-thumb" src={`./thumbnails/${s.id}.png`} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />
                      <span>{s.title}<small>{s.durationSec.toFixed(1)} s</small></span>
                    </button>
                  );
                })}

                {uploadedSample && (
                  <button
                    type="button"
                    className={`sample-btn ${uploadedSample.id === currentSample.id ? 'active' : ''}`}
                    onClick={() => setSelectedId(uploadedSample.id)}
                    aria-pressed={uploadedSample.id === currentSample.id}
                    data-testid="sample-btn-uploaded"
                  >
                    {getActionIcon('uploaded', 18)}
                    <span>{uploadedSample.title}</span>
                  </button>
                )}
              </div>

              {errorSample && (
                <button
                  type="button"
                  className={`error-sample-btn ${currentSample.id === errorSample.id ? 'active' : ''}`}
                  onClick={() => setSelectedId(errorSample.id)}
                  aria-pressed={currentSample.id === errorSample.id}
                  data-testid="error-sample-btn"
                >
                  <AlertCircleIcon size={18} />
                  <span>查看误判示例</span>
                </button>
              )}
            </div>
          </section>

      <section id="experiments" className="showcase-section" aria-label="方法流程与实验对比">
        <h2 className="section-title">方法与实验结果</h2>
        <div className="pipeline-grid">
          {pipelineSteps.map((step, idx) => (
            <React.Fragment key={step.title}>
              <div className="pipeline-card">
                <div className="pipeline-icon">{step.icon}</div>
                <strong className="pipeline-title">{step.title}</strong>
                <p className="pipeline-desc">{step.desc}</p>
              </div>
              {idx < pipelineSteps.length - 1 && (
                <div className="pipeline-arrow" aria-hidden="true">
                  <ArrowRightIcon size={20} />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="analytics-grid">
          <div className="analytics-card">
            <div className="analytics-head">
              <BarChartIcon size={20} />
              <h2>初始化与迁移效果</h2>
            </div>
            <div className="bar-stack">
              {(manifest.experiment.experimentComparison ?? []).map((item) => (
                <div key={item.name} className="metric-bar-row">
                  <span className={`metric-label ${item.highlight ? 'highlight' : ''}`}>
                    {item.name}
                  </span>
                  <div className="metric-track">
                    <div
                      className={`metric-fill ${item.highlight ? 'highlight' : ''}`}
                      style={{ width: `${item.acc}%` }}
                    />
                  </div>
                  <strong className={`metric-val ${item.highlight ? 'highlight' : ''}`}>
                    {item.acc.toFixed(2)}%
                  </strong>
                </div>
              ))}
            </div>
          </div>

          <div className="analytics-card">
            <div className="analytics-head">
              <LayersIcon size={20} />
              <h2>各动作测试准确率</h2>
            </div>
            <div className="bar-stack">
              {(manifest.experiment.perClassAcc ?? []).map((item) => {
                const target = regularSamples.find((s) => s.trueClass === item.cls);
                const isSelected =
                  currentSample.trueClass === item.cls && !currentSample.isError;
                return (
                  <button
                    key={item.cls}
                    type="button"
                    className={`metric-bar-row clickable ${isSelected ? 'selected' : ''}`}
                    onClick={() => target && setSelectedId(target.id)}
                  >
                    <span className="metric-label with-icon">
                      {getActionIcon(item.cls, 17)}
                      <span>{item.labelZh}</span>
                    </span>
                    <div className="metric-track">
                      <div
                        className="metric-fill highlight"
                        style={{ width: `${item.acc}%` }}
                      />
                    </div>
                    <strong className="metric-val">{item.acc.toFixed(1)}%</strong>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="kpi-strip">
          <div className="kpi-card primary">
            <strong className="kpi-num">
              {manifest.experiment.sixFoldMeanAcc.toFixed(2)}%
            </strong>
            <span className="kpi-label">六折平均准确率</span>
          </div>
          <div className="kpi-card">
            <strong className="kpi-num">
              {manifest.experiment.meanClassAcc.toFixed(2)}%
            </strong>
            <span className="kpi-label">平均类别准确率</span>
          </div>
          <div className="kpi-card">
            <strong className="kpi-num">{manifest.experiment.totalClips}</strong>
            <span className="kpi-label">自采动作片段总数</span>
          </div>
          <div className="kpi-card">
            <strong className="kpi-num">
              {manifest.experiment.ucfReproTop1.toFixed(2)}%
            </strong>
            <span className="kpi-label">UCF101 复现 Top-1</span>
          </div>
        </div>
      </section>
    </div>
  );
};

export default App;
