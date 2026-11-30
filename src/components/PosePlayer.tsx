import { useCallback, useEffect, useRef, useState } from 'react';
import { PauseIcon, PlayIcon } from './Icons';
import type { PoseData, PoseFrame } from '../types';

interface Props { title: string; url: string; pose: PoseData; result: string }
const bones = [[0,1],[0,2],[1,3],[2,4],[0,5],[0,6],[5,6],[5,7],[7,9],[6,8],[8,10],[5,11],[6,12],[11,12],[11,13],[13,15],[12,14],[14,16]];

function nearest(frames: PoseFrame[], t: number) {
  let lo = 0, hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo && t - frames[lo - 1].t < frames[lo].t - t) return frames[lo - 1];
  return frames[lo];
}

function drawComparison(canvas: HTMLCanvasElement, video: HTMLVideoElement, pose: PoseData,
  ambient: HTMLCanvasElement, width: number, height: number, labelSize: number) {
  if (video.readyState < 2 || !video.videoWidth || !width || !height) return;
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const ctx = canvas.getContext('2d');
  const tiny = ambient.getContext('2d');
  if (!ctx || !tiny) return;
  const pane = width / 2;
  const scale = Math.min(pane / video.videoWidth, height / video.videoHeight);
  const w = video.videoWidth * scale, h = video.videoHeight * scale;
  const x = (pane - w) / 2, y = (height - h) / 2;
  const frame = nearest(pose.frames, video.currentTime);
  // Sample a tiny copy of this exact frame for the soft side fill without a second decoder.
  tiny.drawImage(video, 0, 0, ambient.width, ambient.height);
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.translate(i * pane, 0);
    ctx.beginPath(); ctx.rect(0, 0, pane, height); ctx.clip();
    ctx.drawImage(ambient, 0, 0, pane, height);
    ctx.fillStyle = 'rgba(18,18,22,.66)';
    ctx.fillRect(0, 0, pane, height);
    ctx.drawImage(video, x, y, w, h);
    if (i === 1 && frame) {
      ctx.fillStyle = 'rgba(15,17,24,.55)';
      ctx.fillRect(x,y,w,h);
      const points = frame.keypoints.map(([px,py,score]) => [x + px / pose.width*w, y + py / pose.height*h,score]);
      ctx.strokeStyle = '#99d8ff'; ctx.lineWidth = Math.max(2, h/155); ctx.lineCap = 'round';
      for (const [a,b] of bones) {
        if (points[a][2] < .3 || points[b][2] < .3) continue;
        ctx.beginPath(); ctx.moveTo(points[a][0],points[a][1]); ctx.lineTo(points[b][0],points[b][1]); ctx.stroke();
      }
      ctx.fillStyle = 'white';
      for (const [px,py,score] of points) {
        if (score < .3) continue;
        ctx.beginPath(); ctx.arc(px,py,ctx.lineWidth*1.08,0,Math.PI*2);ctx.fill();
      }
    }
    const label = i ? '骨架叠加' : '原视频';
    ctx.font = `600 ${labelSize}px "Microsoft YaHei", sans-serif`;
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    const inset = labelSize*.8;
    ctx.fillRect(inset,inset,ctx.measureText(label).width+inset*1.4,labelSize*1.85);
    ctx.fillStyle = 'white';ctx.textBaseline = 'middle';ctx.fillText(label,inset*1.7,inset+labelSize*.92);
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff66';ctx.fillRect(pane-1,0,2,height);
}

export function PosePlayer({title,url,pose,result}: Props) {
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const ambient = useRef<HTMLCanvasElement | null>(null);
  const [playing,setPlaying] = useState(false);
  const [time,setTime] = useState(0);
  const [ready,setReady] = useState(false);
  const [full,setFull] = useState(false);
  const [fallback,setFallback] = useState(false);
  const [error,setError] = useState('');
  const render = useCallback(() => {
    const target = canvas.current, media = video.current;
    if (!target || !media || media.readyState < 2) return;
    if (!ambient.current) {
      ambient.current = document.createElement('canvas');
      ambient.current.width = 10; ambient.current.height = 10;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    drawComparison(target,media,pose,ambient.current,Math.round(target.clientWidth*dpr),
      Math.round(target.clientHeight*dpr),Math.max(15, Math.min(target.clientWidth*.016, 22))*dpr);
  },[pose]);
  useEffect(() => {
    const observer = new ResizeObserver(render);
    if (canvas.current) observer.observe(canvas.current);
    const change = () => setFull(document.fullscreenElement === stage.current);
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setFallback(false); };
    document.addEventListener('fullscreenchange', change);window.addEventListener('keydown',escape);
    return () => { observer.disconnect();document.removeEventListener('fullscreenchange',change);window.removeEventListener('keydown',escape); };
  },[render]);
  useEffect(() => {
    if (!playing) return;
    let handle = 0;
    const tick = () => {
      const media = video.current;
      if (!media) return;
      if (media.currentTime >= pose.duration) { media.pause(); media.currentTime = pose.duration; return; }
      setTime(media.currentTime);render();
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  },[playing,pose.duration,render]);

  async function togglePlay() {
    const media = video.current;
    if (!media) return;
    if (!media.paused) return media.pause();
    if (media.ended || media.currentTime >= pose.duration - .04) media.currentTime = 0;
    try { await media.play(); } catch { setError('播放失败，请重新选择视频。'); }
  }
  async function toggleFull() {
    if (fallback) { setFallback(false); return; }
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (stage.current?.requestFullscreen) await stage.current.requestFullscreen();
      else setFallback(true);
    } catch { setFallback(true); }
  }
  function saveImage() {
    const media = video.current;
    if (!media || !ambient.current || media.readyState < 2) return;
    media.pause(); render();
    const image = document.createElement('canvas');
    const h = Math.min(1440,media.videoHeight);
    const w = Math.round(h * media.videoWidth / media.videoHeight);
    drawComparison(image,media,pose,ambient.current,w*2,h,Math.max(16,Math.round(h*.026)));
    image.toBlob(blob => {
      if (!blob) { setError('图片生成失败，请重试。'); return; }
      const href = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = href;link.download = title + '-' + media.currentTime.toFixed(1) + 's.png';link.click();
      window.setTimeout(() => URL.revokeObjectURL(href),30000);
    },'image/png');
  }
  return <section ref={stage} className={'viewer' + (fallback ? ' expanded' : '')} aria-label="视频效果对比">
    <video ref={video} src={url} muted playsInline preload="auto" className="decoder"
      onLoadedData={() => { setReady(true);render(); }} onSeeked={e => { setTime(e.currentTarget.currentTime);render(); }}
      onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} onEnded={() => { setPlaying(false); render(); }}
      onError={() => setError('视频无法解码，请使用浏览器支持的 MP4 或 WebM 视频。')} />
    <canvas ref={canvas} aria-label="同一帧的原视频和骨架叠加对比图" onClick={() => void togglePlay()}/>
    <div className="transport">
      <button onClick={() => void togglePlay()} disabled={!ready} aria-label={playing ? '暂停' : '播放'}>{playing ? <PauseIcon/> : <PlayIcon/>}</button>
      <input aria-label="播放进度" type="range" min="0" max={pose.duration} step=".01" value={time}
        onChange={e => { if (video.current) video.current.currentTime = Number(e.target.value); setTime(Number(e.target.value)); }}/>
      <span className="time">{time.toFixed(1)} / {pose.duration.toFixed(1)} s</span>
      <button onClick={() => void toggleFull()}>{full || fallback ? '退出全屏' : '全屏'}</button>
    </div>
    <footer><strong>{result}</strong><button disabled={!ready} onClick={saveImage}>保存对比图</button></footer>
    {error && <p role="alert">{error}</p>}
  </section>;
}

