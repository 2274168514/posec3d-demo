import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CompareRightMode,
  DisplayMode,
  PoseData,
  PoseFrame,
  SampleMeta,
  ViewLayoutMode,
} from '../types';
import {
  CompareIcon,
  FilmIcon,
  HeatmapIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  SingleViewIcon,
  SkeletonIcon,
  UploadIcon,
} from './Icons';

interface PosePlayerProps {
  sample: SampleMeta;
  pose: PoseData | null;
  poseLoading: boolean;
  poseError: string | null;
  displayMode: DisplayMode;
  onToggleDisplayMode: ((mode: DisplayMode) => void) | null;
  layoutMode: ViewLayoutMode;
  onChangeLayoutMode: (mode: ViewLayoutMode) => void;
  compareRightMode: CompareRightMode;
  onChangeCompareRightMode: (mode: CompareRightMode) => void;
  allSamples: SampleMeta[];
  compareSample: SampleMeta | null;
  comparePose: PoseData | null;
  onSelectCompareSample: (id: string) => void;
  onUploadFile: (file: File) => void;
}

const KPT_THRESHOLD = 0.3;

const TORSO_BONES: [number, number][] = [
  [0, 5],
  [0, 6],
  [5, 6],
  [5, 11],
  [6, 12],
  [11, 12],
];

const HEAD_BONES: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 4],
];

const LEFT_BONES: [number, number][] = [
  [5, 7],
  [7, 9],
  [11, 13],
  [13, 15],
];

const RIGHT_BONES: [number, number][] = [
  [6, 8],
  [8, 10],
  [12, 14],
  [14, 16],
];

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
}

function findNearestFrame(frames: PoseFrame[], t: number): PoseFrame | null {
  if (!frames.length) return null;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(frames[lo - 1].t - t) <= Math.abs(frames[lo].t - t)) {
    return frames[lo - 1];
  }
  return frames[lo];
}

function renderStageCanvas(
  canvas: HTMLCanvasElement | null,
  cw: number,
  ch: number,
  sample: SampleMeta,
  pose: PoseData | null,
  timeSec: number,
  options: {
    showSkeleton: boolean;
    hasUnderlyingVideo: boolean;
    heatmapMode: boolean;
    videoEl: HTMLVideoElement | null;
  },
) {
  if (!canvas || cw <= 0 || ch <= 0) return;
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.round(cw * dpr);
  const targetH = Math.round(ch * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);

  const srcW =
    options.hasUnderlyingVideo && options.videoEl && options.videoEl.videoWidth > 0
      ? options.videoEl.videoWidth
      : sample.originalWidth || pose?.originalWidth || sample.width;
  const srcH =
    options.hasUnderlyingVideo && options.videoEl && options.videoEl.videoHeight > 0
      ? options.videoEl.videoHeight
      : sample.originalHeight || pose?.originalHeight || sample.height;

  const scale = Math.min(cw / srcW, ch / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const offsetX = (cw - drawW) / 2;
  const offsetY = (ch - drawH) / 2;

  if (!options.hasUnderlyingVideo) {
    ctx.save();
    ctx.fillStyle = options.heatmapMode ? '#081020' : '#0d1729';
    ctx.fillRect(offsetX, offsetY, drawW, drawH);

    ctx.strokeStyle = options.heatmapMode
      ? 'rgba(56, 189, 248, 0.12)'
      : 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const gx = offsetX + (drawW * i) / 6;
      ctx.beginPath();
      ctx.moveTo(gx, offsetY);
      ctx.lineTo(gx, offsetY + drawH);
      ctx.stroke();
    }
    for (let j = 1; j < 8; j += 1) {
      const gy = offsetY + (drawH * j) / 8;
      ctx.beginPath();
      ctx.moveTo(offsetX, gy);
      ctx.lineTo(offsetX + drawW, gy);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(offsetX + 0.75, offsetY + 0.75, drawW - 1.5, drawH - 1.5);
    ctx.restore();
  }

  if (!pose) return;
  const frame = findNearestFrame(pose.frames, timeSec);
  if (!frame) return;

  const mapped = frame.keypoints.map(([kx, ky, sc]): [number, number, number] => [
    offsetX + (kx / pose.width) * drawW,
    offsetY + (ky / pose.height) * drawH,
    sc,
  ]);

  if (options.heatmapMode) {
    const sigma = Math.max(14, Math.min(drawW, drawH) * 0.072);
    ctx.save();
    ctx.beginPath();
    ctx.rect(offsetX, offsetY, drawW, drawH);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';

    for (let j = 0; j < mapped.length; j += 1) {
      const [x, y, sc] = mapped[j];
      if (sc < KPT_THRESHOLD) continue;
      const intensity = Math.min(1, Math.max(0.28, sc));
      const grad = ctx.createRadialGradient(x, y, 0, x, y, sigma);
      grad.addColorStop(0, `rgba(125, 211, 252, ${0.95 * intensity})`);
      grad.addColorStop(0.45, `rgba(14, 165, 233, ${0.52 * intensity})`);
      grad.addColorStop(1, 'rgba(8, 16, 32, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, sigma, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (!options.showSkeleton && !options.heatmapMode) return;

  const baseLine = Math.max(2.6, Math.min(drawW, drawH) * 0.0085);
  const jointRadius = Math.max(3.8, Math.min(drawW, drawH) * 0.012);

  const drawBoneGroup = (bones: [number, number][], color: string) => {
    for (const [a, b] of bones) {
      const pa = mapped[a];
      const pb = mapped[b];
      if (!pa || !pb || pa[2] < KPT_THRESHOLD || pb[2] < KPT_THRESHOLD) continue;

      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.strokeStyle = 'rgba(8, 16, 32, 0.78)';
      ctx.lineWidth = baseLine + 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.strokeStyle = color;
      ctx.lineWidth = baseLine;
      ctx.stroke();
    }
  };

  ctx.save();
  ctx.globalAlpha = options.heatmapMode ? 0.78 : 1;
  drawBoneGroup(HEAD_BONES, '#cbd5e1');
  drawBoneGroup(TORSO_BONES, '#38bdf8');
  drawBoneGroup(LEFT_BONES, '#34d399');
  drawBoneGroup(RIGHT_BONES, '#fbbf24');

  for (let j = 0; j < mapped.length; j += 1) {
    const [x, y, sc] = mapped[j];
    if (sc < KPT_THRESHOLD) continue;
    ctx.beginPath();
    ctx.arc(x, y, jointRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#0b111e';
    ctx.stroke();
  }
  ctx.restore();
}

export const PosePlayer: React.FC<PosePlayerProps> = ({
  sample,
  pose,
  poseLoading,
  poseError,
  displayMode,
  onToggleDisplayMode,
  layoutMode,
  onChangeLayoutMode,
  compareRightMode,
  onChangeCompareRightMode,
  allSamples,
  compareSample,
  comparePose,
  onSelectCompareSample,
  onUploadFile,
}) => {
  const leftStageRef = useRef<HTMLDivElement | null>(null);
  const rightStageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const compareVideoRef = useRef<HTMLVideoElement | null>(null);
  const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rightCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(sample.durationSec);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const isVideoActive = displayMode === 'video' && Boolean(sample.video) && !videoFailed;
  const isCompareSampleVideo =
    layoutMode === 'compare' &&
    compareRightMode === 'sample' &&
    displayMode === 'video' &&
    Boolean(compareSample?.video);

  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const showSkeletonRef = useRef(showSkeleton);
  const isVideoActiveRef = useRef(isVideoActive);
  const layoutModeRef = useRef(layoutMode);
  const compareRightModeRef = useRef(compareRightMode);
  const isCompareSampleVideoRef = useRef(isCompareSampleVideo);
  const poseRef = useRef(pose);
  const sampleRef = useRef(sample);
  const compareSampleRef = useRef(compareSample);
  const comparePoseRef = useRef(comparePose);
  const durationRef = useRef(duration);
  const leftSizeRef = useRef({ width: 0, height: 0 });
  const rightSizeRef = useRef({ width: 0, height: 0 });

  showSkeletonRef.current = showSkeleton;
  isVideoActiveRef.current = isVideoActive;
  layoutModeRef.current = layoutMode;
  compareRightModeRef.current = compareRightMode;
  isCompareSampleVideoRef.current = isCompareSampleVideo;
  poseRef.current = pose;
  sampleRef.current = sample;
  compareSampleRef.current = compareSample;
  comparePoseRef.current = comparePose;
  durationRef.current = duration;

  const drawAll = useCallback((t: number) => {
    renderStageCanvas(
      leftCanvasRef.current,
      leftSizeRef.current.width,
      leftSizeRef.current.height,
      sampleRef.current,
      poseRef.current,
      t,
      {
        showSkeleton: showSkeletonRef.current,
        hasUnderlyingVideo: isVideoActiveRef.current,
        heatmapMode: false,
        videoEl: videoRef.current,
      },
    );

    if (layoutModeRef.current === 'compare') {
      const rightIsHeatmap = compareRightModeRef.current === 'heatmap';
      const targetSample = rightIsHeatmap
        ? sampleRef.current
        : compareSampleRef.current ?? sampleRef.current;
      const targetPose = rightIsHeatmap ? poseRef.current : comparePoseRef.current;
      const rightDur = targetPose?.duration || targetSample.durationSec || 6;
      const rightTime = rightIsHeatmap ? t : t % rightDur;

      renderStageCanvas(
        rightCanvasRef.current,
        rightSizeRef.current.width,
        rightSizeRef.current.height,
        targetSample,
        targetPose,
        rightTime,
        {
          showSkeleton: rightIsHeatmap ? true : showSkeletonRef.current,
          hasUnderlyingVideo: !rightIsHeatmap && isCompareSampleVideoRef.current,
          heatmapMode: rightIsHeatmap,
          videoEl: rightIsHeatmap ? null : compareVideoRef.current,
        },
      );
    }
  }, []);

  useEffect(() => {
    playingRef.current = false;
    setIsPlaying(false);
    setVideoFailed(false);
    timeRef.current = 0;
    setCurrentTime(0);
    setDuration(pose?.duration ?? sample.durationSec);

    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
    if (compareVideoRef.current) {
      compareVideoRef.current.pause();
      compareVideoRef.current.currentTime = 0;
    }
    drawAll(0);
  }, [sample.id, displayMode, sample.durationSec, drawAll]);

  useEffect(() => {
    if (pose) {
      setDuration(pose.duration);
    }
    drawAll(timeRef.current);
  }, [pose, comparePose, showSkeleton, isVideoActive, layoutMode, compareRightMode, drawAll]);

  useEffect(() => {
    const leftEl = leftStageRef.current;
    const rightEl = rightStageRef.current;

    const measure = () => {
      if (leftEl) {
        const r = leftEl.getBoundingClientRect();
        leftSizeRef.current = { width: r.width, height: r.height };
      }
      if (rightEl) {
        const r = rightEl.getBoundingClientRect();
        rightSizeRef.current = { width: r.width, height: r.height };
      }
      drawAll(timeRef.current);
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (leftEl) ro.observe(leftEl);
    if (rightEl) ro.observe(rightEl);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [layoutMode, drawAll]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      if (!playingRef.current) return;

      if (isVideoActiveRef.current && videoRef.current) {
        const t = videoRef.current.currentTime;
        timeRef.current = t;
        setCurrentTime(t);
        if (
          isCompareSampleVideoRef.current &&
          compareVideoRef.current &&
          Math.abs(
            compareVideoRef.current.currentTime -
              (t % (compareVideoRef.current.duration || 6)),
          ) > 0.25
        ) {
          compareVideoRef.current.currentTime =
            t % (compareVideoRef.current.duration || 6);
        }
        drawAll(t);
      } else {
        const dt = Math.min(0.1, (now - lastTs) / 1000);
        lastTs = now;
        const dur = durationRef.current || 6.0;
        const next = (timeRef.current + dt) % dur;
        timeRef.current = next;
        setCurrentTime(next);
        drawAll(next);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, drawAll]);

  const handlePlayPause = async () => {
    if (isVideoActive && videoRef.current) {
      const videoEl = videoRef.current;
      if (videoEl.paused) {
        try {
          await videoEl.play();
          if (isCompareSampleVideo && compareVideoRef.current) {
            void compareVideoRef.current.play().catch(() => {});
          }
          playingRef.current = true;
          setIsPlaying(true);
        } catch {
          playingRef.current = false;
          setIsPlaying(false);
        }
      } else {
        videoEl.pause();
        compareVideoRef.current?.pause();
        playingRef.current = false;
        setIsPlaying(false);
        timeRef.current = videoEl.currentTime;
        setCurrentTime(videoEl.currentTime);
        drawAll(videoEl.currentTime);
      }
      return;
    }

    const next = !playingRef.current;
    playingRef.current = next;
    setIsPlaying(next);
    if (isCompareSampleVideo && compareVideoRef.current) {
      if (next) void compareVideoRef.current.play().catch(() => {});
      else compareVideoRef.current.pause();
    }
  };

  const handleRestart = async () => {
    timeRef.current = 0;
    setCurrentTime(0);
    if (compareVideoRef.current) {
      compareVideoRef.current.currentTime = 0;
    }
    if (isVideoActive && videoRef.current) {
      videoRef.current.currentTime = 0;
      drawAll(0);
      try {
        await videoRef.current.play();
        if (isCompareSampleVideo && compareVideoRef.current) {
          void compareVideoRef.current.play().catch(() => {});
        }
        playingRef.current = true;
        setIsPlaying(true);
      } catch {
        playingRef.current = false;
        setIsPlaying(false);
      }
    } else {
      drawAll(0);
      playingRef.current = true;
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const target = Number(e.target.value);
    timeRef.current = target;
    setCurrentTime(target);
    if (isVideoActive && videoRef.current) {
      videoRef.current.currentTime = target;
    }
    if (isCompareSampleVideo && compareVideoRef.current) {
      const cd = compareVideoRef.current.duration || 6;
      compareVideoRef.current.currentTime = target % cd;
    }
    drawAll(target);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onUploadFile(file);
    }
  };

  const totalDur = duration || sample.durationSec || 6;
  const progressPct = Math.min(100, Math.max(0, (currentTime / totalDur) * 100));

  const isSampleCompare = layoutMode === 'compare' && compareRightMode === 'sample';

  const leftPaneLabel = isSampleCompare
    ? sample.isError
      ? `左侧 · 实际${sample.trueLabelZh}（误判${sample.predLabelZh} ${(sample.confKway * 100).toFixed(1)}%）`
      : `左侧 · ${sample.title} ${(sample.confKway * 100).toFixed(1)}%`
    : isVideoActive
      ? '实拍视频 + 骨架'
      : sample.title;

  const rightPaneLabel =
    compareRightMode === 'heatmap'
      ? 'PoseC3D 高斯热图'
      : compareSample
        ? compareSample.isError
          ? `右侧对比 · 实际${compareSample.trueLabelZh}→判为${compareSample.predLabelZh} ${(compareSample.confKway * 100).toFixed(1)}%`
          : `右侧对比 · ${compareSample.title} ${(compareSample.confKway * 100).toFixed(1)}%`
        : sample.title;

  return (
    <section
      className={`player-card ${isDraggingFile ? 'drag-active' : ''}`}
      aria-label="动作视频与骨架播放器"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      <div className="player-topbar">
        <div className="player-title-row">
          <span className="sample-title">{sample.title}</span>
          {sample.video && onToggleDisplayMode && !sample.isUploaded && (
            <button
              type="button"
              className="subtle-mode-btn"
              onClick={() =>
                onToggleDisplayMode(displayMode === 'video' ? 'skeleton-only' : 'video')
              }
              data-testid="toggle-display-mode"
            >
              <FilmIcon size={16} />
              <span>{displayMode === 'video' ? '实拍叠加' : '纯骨架'}</span>
            </button>
          )}
        </div>

        <div className="topbar-controls">
          {layoutMode === 'compare' && (
            <div className="segmented compact">
              <button
                type="button"
                className={`seg-btn ${compareRightMode === 'heatmap' ? 'active' : ''}`}
                onClick={() => onChangeCompareRightMode('heatmap')}
                data-testid="compare-heatmap-btn"
              >
                <HeatmapIcon size={16} />
                <span>骨架热图</span>
              </button>
              <button
                type="button"
                className={`seg-btn ${compareRightMode === 'sample' ? 'active' : ''}`}
                onClick={() => onChangeCompareRightMode('sample')}
                data-testid="compare-sample-btn"
              >
                <CompareIcon size={16} />
                <span>对比动作</span>
              </button>
            </div>
          )}

          <div className="segmented" role="group" aria-label="画面模式">
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'single' ? 'active' : ''}`}
              onClick={() => onChangeLayoutMode('single')}
              data-testid="layout-single-btn"
            >
              <SingleViewIcon size={16} />
              <span>单屏</span>
            </button>
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'compare' ? 'active' : ''}`}
              onClick={() => onChangeLayoutMode('compare')}
              data-testid="layout-compare-btn"
            >
              <CompareIcon size={16} />
              <span>双屏对比</span>
            </button>
          </div>
        </div>
      </div>

      {layoutMode === 'compare' && compareRightMode === 'sample' && (
        <div className="compare-toolbar">
          <span className="compare-label">右侧对比样本：</span>
          <div className="compare-sample-pills">
            {allSamples
              .filter((s) => s.id !== sample.id)
              .map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`mini-pill ${compareSample?.id === s.id ? 'active' : ''}`}
                  onClick={() => onSelectCompareSample(s.id)}
                >
                  {s.title}
                </button>
              ))}
          </div>
        </div>
      )}

      <div
        className={`stage-grid ${layoutMode === 'compare' ? 'split' : 'single'}`}
        data-orientation={sample.orientation}
      >
        <div
          ref={leftStageRef}
          className="player-stage"
          onClick={() => void handlePlayPause()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              void handlePlayPause();
            }
          }}
          aria-label={isPlaying ? '暂停播放' : '开始播放'}
        >
          {layoutMode === 'compare' && (
            <span className={`pane-badge ${isSampleCompare && sample.isError ? 'err' : ''}`}>
              {leftPaneLabel}
            </span>
          )}

          {isVideoActive && sample.video ? (
            <video
              ref={videoRef}
              className="stage-video"
              src={sample.isUploaded ? sample.video : `./${sample.video}`}
              muted
              playsInline
              loop
              preload="auto"
              onLoadedMetadata={(e) => {
                const vid = e.currentTarget;
                if (Number.isFinite(vid.duration) && vid.duration > 0) {
                  setDuration(vid.duration);
                }
                drawAll(vid.currentTime);
              }}
              onSeeked={(e) => {
                const t = e.currentTarget.currentTime;
                timeRef.current = t;
                setCurrentTime(t);
                drawAll(t);
              }}
              onTimeUpdate={(e) => {
                const t = e.currentTarget.currentTime;
                timeRef.current = t;
                setCurrentTime(t);
                drawAll(t);
              }}
              onPause={() => {
                if (playingRef.current) {
                  playingRef.current = false;
                  setIsPlaying(false);
                }
                if (videoRef.current) drawAll(videoRef.current.currentTime);
              }}
              onPlay={() => {
                playingRef.current = true;
                setIsPlaying(true);
              }}
              onError={() => setVideoFailed(true)}
            />
          ) : null}

          <canvas ref={leftCanvasRef} className="stage-canvas" data-testid="pose-canvas" />

          {poseLoading && (
            <div className="stage-overlay-msg">
              {sample.isUploaded ? '正在提取人体骨架…' : '正在加载骨架…'}
            </div>
          )}
          {poseError && <div className="stage-overlay-msg error">{poseError}</div>}

          {isDraggingFile && (
            <div className="drop-overlay">
              <UploadIcon size={34} />
              <span>松开即可分析上传视频</span>
            </div>
          )}
        </div>

        {layoutMode === 'compare' && (
          <div
            ref={rightStageRef}
            className="player-stage"
            onClick={() => void handlePlayPause()}
          >
            <span
              className={`pane-badge ${
                isSampleCompare && compareSample?.isError ? 'err' : 'accent'
              }`}
            >
              {rightPaneLabel}
            </span>

            {isCompareSampleVideo && compareSample?.video ? (
              <video
                ref={compareVideoRef}
                className="stage-video"
                src={compareSample.isUploaded ? compareSample.video : `./${compareSample.video}`}
                muted
                playsInline
                loop
                preload="auto"
                onLoadedMetadata={(e) => {
                  const vid = e.currentTarget;
                  const cd = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 6;
                  vid.currentTime = timeRef.current % cd;
                  if (playingRef.current) {
                    void vid.play().catch(() => {});
                  }
                  drawAll(timeRef.current);
                }}
                onSeeked={() => drawAll(timeRef.current)}
              />
            ) : null}

            <canvas ref={rightCanvasRef} className="stage-canvas" data-testid="compare-canvas" />
          </div>
        )}
      </div>

      <div className="player-controls">
        <div className="controls-row">
          <button
            type="button"
            className="icon-circle-btn primary"
            onClick={() => void handlePlayPause()}
            aria-label={isPlaying ? '暂停' : '播放'}
            data-testid="play-pause-btn"
          >
            {isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
          </button>

          <button
            type="button"
            className="icon-circle-btn"
            onClick={() => void handleRestart()}
            aria-label="重播"
          >
            <ReplayIcon size={17} />
          </button>

          <div className="scrubber-wrap">
            <input
              type="range"
              className="scrubber"
              min={0}
              max={totalDur}
              step={0.01}
              value={Math.min(currentTime, totalDur)}
              style={{ '--progress': `${progressPct}%` } as React.CSSProperties}
              onChange={handleSeek}
              aria-label="播放进度"
              data-testid="seek-slider"
            />
          </div>

          <span className="time-readout" data-testid="time-readout">
            {formatTime(currentTime)} / {formatTime(totalDur)}
          </span>

          <button
            type="button"
            role="switch"
            aria-checked={showSkeleton}
            className={`pill-switch ${showSkeleton ? 'on' : ''}`}
            onClick={() => setShowSkeleton((v) => !v)}
            data-testid="toggle-skeleton"
          >
            <SkeletonIcon size={16} />
            <span>显示骨架</span>
            <span className="switch-track" aria-hidden="true">
              <span className="switch-thumb" />
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
