import { useCallback, useEffect, useRef, useState } from 'react';
import type { PoseData, PoseFrame } from '../types';
import { BarChartIcon, CompareIcon, PauseIcon, PlayIcon, ReplayIcon, SkeletonIcon } from './Icons';

export interface ModelCompareInfo {
  officialLabel: string;
  officialConf: number;
  mineLabel: string;
  mineConf: number;
  finetunedLabel: string;
  finetunedConf: number;
  isError: boolean;
  zeroShotFixed: boolean;
}

export interface PosePlayerProps {
  title: string;
  url: string;
  pose: PoseData;
  result: string;
  modelCompare?: ModelCompareInfo;
  autoCycle?: boolean;
  onToggleAutoCycle?: () => void;
  onEnded?: () => void;
  showModelCompare?: boolean;
  onToggleModelCompare?: () => void;
}

type PlayerViewMode = 'split' | 'overlay';

const KPT_THRESHOLD = 0.3;

const HEAD_BONES: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 4],
];

const TORSO_BONES: [number, number][] = [
  [0, 5],
  [0, 6],
  [5, 6],
  [5, 11],
  [6, 12],
  [11, 12],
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

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  frame: PoseFrame,
  poseW: number,
  poseH: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const mapped = frame.keypoints.map(([kx, ky, sc]): [number, number, number] => [
    dx + (kx / poseW) * dw,
    dy + (ky / poseH) * dh,
    sc,
  ]);

  const baseLine = Math.max(2.4, Math.min(dw, dh) * 0.0085);
  const jointRadius = Math.max(3.6, Math.min(dw, dh) * 0.012);

  const drawBoneGroup = (bones: [number, number][], color: string) => {
    for (const [a, b] of bones) {
      const pa = mapped[a];
      const pb = mapped[b];
      if (!pa || !pb || pa[2] < KPT_THRESHOLD || pb[2] < KPT_THRESHOLD) continue;

      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.strokeStyle = 'rgba(10, 10, 14, 0.72)';
      ctx.lineWidth = baseLine + 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.strokeStyle = color;
      ctx.lineWidth = baseLine;
      ctx.stroke();
    }
  };

  drawBoneGroup(HEAD_BONES, '#a1a1aa');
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
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#101012';
    ctx.stroke();
  }
}

function drawPanePill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.save();
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Microsoft YaHei", sans-serif';
  const metrics = ctx.measureText(text);
  const w = metrics.width + 20;
  const h = 26;
  ctx.fillStyle = 'rgba(16, 16, 20, 0.72)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 13);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f5f5f7';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 10, y + h / 2 + 0.5);
  ctx.restore();
}

export function PosePlayer({
  title,
  url,
  pose,
  result,
  modelCompare,
  autoCycle = false,
  onToggleAutoCycle,
  onEnded,
  showModelCompare = false,
  onToggleModelCompare,
}: PosePlayerProps) {
  const viewerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [viewMode, setViewMode] = useState<PlayerViewMode>('split');
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(pose.duration || 6);
  const [expanded, setExpanded] = useState(false);

  const playingRef = useRef(true);
  const viewModeRef = useRef<PlayerViewMode>(viewMode);
  const showSkeletonRef = useRef(showSkeleton);
  const sizeRef = useRef({ width: 0, height: 0 });

  viewModeRef.current = viewMode;
  showSkeletonRef.current = showSkeleton;

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas) return;

    const { width: cw, height: ch } = sizeRef.current;
    if (cw <= 0 || ch <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const tw = Math.round(cw * dpr);
    const th = Math.round(ch * dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#101012';
    ctx.fillRect(0, 0, cw, ch);

    const srcW = video && video.videoWidth > 0 ? video.videoWidth : pose.originalWidth || pose.width;
    const srcH = video && video.videoHeight > 0 ? video.videoHeight : pose.originalHeight || pose.height;
    const t = video ? video.currentTime : 0;
    const frame = findNearestFrame(pose.frames, t);
    const hasVideoFrame = Boolean(video && video.readyState >= 2);

    if (viewModeRef.current === 'split') {
      const pad = 12;
      const gap = 12;
      const horizontal = cw >= 640;
      const leftRect = horizontal
        ? { x: pad, y: pad, w: (cw - pad * 2 - gap) / 2, h: ch - pad * 2 }
        : { x: pad, y: pad, w: cw - pad * 2, h: (ch - pad * 2 - gap) / 2 };
      const rightRect = horizontal
        ? { x: leftRect.x + leftRect.w + gap, y: pad, w: leftRect.w, h: leftRect.h }
        : { x: pad, y: leftRect.y + leftRect.h + gap, w: leftRect.w, h: leftRect.h };

      // Left pane: original video + optional skeleton overlay
      const lScale = Math.min(leftRect.w / srcW, leftRect.h / srcH);
      const ldw = srcW * lScale;
      const ldh = srcH * lScale;
      const ldx = leftRect.x + (leftRect.w - ldw) / 2;
      const ldy = leftRect.y + (leftRect.h - ldh) / 2;

      ctx.save();
      ctx.fillStyle = '#16161a';
      ctx.beginPath();
      ctx.roundRect(leftRect.x, leftRect.y, leftRect.w, leftRect.h, 12);
      ctx.fill();
      ctx.clip();
      if (hasVideoFrame && video) {
        ctx.drawImage(video, ldx, ldy, ldw, ldh);
      }
      if (showSkeletonRef.current && frame) {
        drawSkeleton(ctx, frame, pose.width, pose.height, ldx, ldy, ldw, ldh);
      }
      ctx.restore();
      drawPanePill(
        ctx,
        showSkeletonRef.current ? `原视频 + 骨架 · ${title}` : `原始视频 · ${title}`,
        leftRect.x + 12,
        leftRect.y + 12,
      );

      // Right pane: synchronized pure 2D skeleton
      const rScale = Math.min(rightRect.w / srcW, rightRect.h / srcH);
      const rdw = srcW * rScale;
      const rdh = srcH * rScale;
      const rdx = rightRect.x + (rightRect.w - rdw) / 2;
      const rdy = rightRect.y + (rightRect.h - rdh) / 2;

      ctx.save();
      ctx.fillStyle = '#16161a';
      ctx.beginPath();
      ctx.roundRect(rightRect.x, rightRect.y, rightRect.w, rightRect.h, 12);
      ctx.fill();
      ctx.clip();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i += 1) {
        const gx = rdx + (rdw * i) / 6;
        ctx.beginPath();
        ctx.moveTo(gx, rdy);
        ctx.lineTo(gx, rdy + rdh);
        ctx.stroke();
      }
      for (let j = 1; j < 8; j += 1) {
        const gy = rdy + (rdh * j) / 8;
        ctx.beginPath();
        ctx.moveTo(rdx, gy);
        ctx.lineTo(rdx + rdw, gy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.strokeRect(rdx + 0.5, rdy + 0.5, rdw - 1, rdh - 1);

      if (frame) {
        drawSkeleton(ctx, frame, pose.width, pose.height, rdx, rdy, rdw, rdh);
      }
      ctx.restore();
      drawPanePill(ctx, '提取骨架（COCO-17）', rightRect.x + 12, rightRect.y + 12);
      return;
    }

    // Overlay mode: full canvas video + skeleton overlay
    const scale = Math.min(cw / srcW, ch / srcH);
    const dw = srcW * scale;
    const dh = srcH * scale;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;

    if (hasVideoFrame && video) {
      ctx.drawImage(video, dx, dy, dw, dh);
    }
    if (showSkeletonRef.current && frame) {
      drawSkeleton(ctx, frame, pose.width, pose.height, dx, dy, dw, dh);
    }
  }, [pose, title]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      sizeRef.current = { width: rect.width, height: rect.height };
      drawFrame();
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [drawFrame]);

  useEffect(() => {
    const video = videoRef.current;
    playingRef.current = true;
    setIsPlaying(true);
    setCurrentTime(0);
    setDuration(pose.duration || 6);
    if (video) {
      video.currentTime = 0;
      void video.play().catch(() => {
        playingRef.current = false;
        setIsPlaying(false);
      });
    }
    drawFrame();
  }, [url, pose, drawFrame]);

  useEffect(() => {
    drawFrame();
  }, [viewMode, showSkeleton, drawFrame]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;

    const tick = () => {
      if (!playingRef.current) return;
      const video = videoRef.current;
      if (video) {
        setCurrentTime(video.currentTime);
      }
      drawFrame();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, drawFrame]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      try {
        await video.play();
        playingRef.current = true;
        setIsPlaying(true);
      } catch {
        playingRef.current = false;
        setIsPlaying(false);
      }
    } else {
      video.pause();
      playingRef.current = false;
      setIsPlaying(false);
      setCurrentTime(video.currentTime);
      drawFrame();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const target = Number(e.target.value);
    setCurrentTime(target);
    if (videoRef.current) {
      videoRef.current.currentTime = target;
    }
    drawFrame();
  };

  const toggleFullscreen = async () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setExpanded(false);
      return;
    }
    if (viewer.requestFullscreen) {
      try {
        await viewer.requestFullscreen();
        setExpanded(true);
        return;
      } catch {
        // fallback to CSS expanded mode
      }
    }
    setExpanded((v) => !v);
  };

  return (
    <section
      ref={viewerRef}
      className={`viewer ${expanded ? 'expanded' : ''}`}
      aria-label={`${title} 播放器`}
    >
      <video
        ref={videoRef}
        className="decoder"
        src={url}
        autoPlay
        muted
        playsInline
        loop={!autoCycle}
        preload="auto"
        onLoadedMetadata={(e) => {
          const vid = e.currentTarget;
          if (Number.isFinite(vid.duration) && vid.duration > 0) {
            setDuration(vid.duration);
          }
          if (playingRef.current && vid.paused) {
            void vid.play().catch(() => {});
          }
          drawFrame();
        }}
        onLoadedData={() => {
          drawFrame();
        }}
        onCanPlay={(e) => {
          const vid = e.currentTarget;
          if (playingRef.current && vid.paused) {
            void vid.play().catch(() => {});
          }
        }}
        onSeeked={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
          drawFrame();
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
          drawFrame();
        }}
        onPlay={() => {
          playingRef.current = true;
          setIsPlaying(true);
        }}
        onPause={() => {
          const vid = videoRef.current;
          if (vid && vid.ended && autoCycle) return;
          if (playingRef.current) {
            playingRef.current = false;
            setIsPlaying(false);
          }
          drawFrame();
        }}
        onEnded={() => {
          if (autoCycle) {
            onEnded?.();
          }
        }}
      />

      <canvas
        ref={canvasRef}
        onClick={() => void togglePlay()}
        data-testid="pose-canvas"
      />

      <div className="transport">
        <button
          type="button"
          onClick={() => void togglePlay()}
          aria-label={isPlaying ? '暂停' : '播放'}
          data-testid="play-pause-btn"
        >
          {isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
        </button>

        <input
          type="range"
          min={0}
          max={duration || pose.duration || 6}
          step={0.01}
          value={Math.min(currentTime, duration || pose.duration || 6)}
          onChange={handleSeek}
          aria-label="播放进度"
          data-testid="seek-slider"
        />

        <span className="time" data-testid="time-readout">
          {formatTime(currentTime)} / {formatTime(duration || pose.duration || 6)}
        </span>

        <button type="button" onClick={() => void toggleFullscreen()}>
          {expanded ? '退出' : '全屏'}
        </button>
      </div>

      <footer>
        <div className="footer-main">
          <strong data-testid="footer-result">{result}</strong>
          {showModelCompare && modelCompare && (
            <div className="footer-compare" data-testid="footer-model-compare">
              <span>
                <em className="origin-badge official">官方原模型</em>
                UCF101 零样本：{modelCompare.officialLabel} {(modelCompare.officialConf * 100).toFixed(1)}%
              </span>
              <span>
                <em className="origin-badge ours">本组训练</em>
                单卡复现：{modelCompare.mineLabel} {(modelCompare.mineConf * 100).toFixed(1)}%
              </span>
              <span>
                <em className="origin-badge ours">本组训练</em>
                迁移微调：{modelCompare.finetunedLabel} {(modelCompare.finetunedConf * 100).toFixed(1)}%
              </span>
              {modelCompare.zeroShotFixed && (
                <em className="origin-badge fixed">微调纠偏</em>
              )}
            </div>
          )}
        </div>

        <div className="footer-actions">
          {onToggleAutoCycle && (
            <button
              type="button"
              className={autoCycle ? 'active' : ''}
              onClick={onToggleAutoCycle}
              data-testid="toggle-auto-cycle"
            >
              <ReplayIcon size={15} />
              <span>{autoCycle ? '自动切换' : '单段循环'}</span>
            </button>
          )}

          <button
            type="button"
            className={showSkeleton ? 'active' : ''}
            onClick={() => setShowSkeleton((v) => !v)}
            data-testid="toggle-skeleton"
          >
            <SkeletonIcon size={16} />
            <span>{showSkeleton ? '原视频骨架：开' : '原视频骨架：关'}</span>
          </button>

          <button
            type="button"
            className={viewMode === 'split' ? 'active' : ''}
            onClick={() => setViewMode((m) => (m === 'split' ? 'overlay' : 'split'))}
            data-testid="toggle-compare-mode"
          >
            <CompareIcon size={16} />
            <span>{viewMode === 'split' ? '骨架对比中' : '视频叠加中'}</span>
          </button>

          {onToggleModelCompare && (
            <button
              type="button"
              className={showModelCompare ? 'active' : ''}
              onClick={onToggleModelCompare}
              data-testid="toggle-model-compare"
            >
              <BarChartIcon size={16} />
              <span>{showModelCompare ? '收起模型对比' : '查看模型对比'}</span>
            </button>
          )}
        </div>
      </footer>
    </section>
  );
}
