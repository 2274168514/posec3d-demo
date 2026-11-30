import type { PoseData } from '../types';

const edges = [[0,5],[0,6],[5,6],[5,7],[7,9],[6,8],[8,10],[5,11],[6,12],[11,12],[11,13],[13,15],[12,14],[14,16]];

export function MotionTrace({ pose }: { pose: PoseData }) {
  if (!pose.frames.length) return null;
  const frames = [0.16, 0.4, 0.65].map(fraction =>
    pose.frames[Math.floor((pose.frames.length - 1) * fraction)].keypoints);
  const visible = frames.flat().filter(point => point[2] > 0.3);
  if (!visible.length) return null;
  const xs = visible.map(point => point[0]);
  const ys = visible.map(point => point[1]);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const bottom = Math.max(...ys);
  const scale = Math.min(68 / Math.max(1, Math.max(...xs) - Math.min(...xs)), 85 / Math.max(1, bottom - Math.min(...ys)));
  return (
    <svg viewBox="0 0 132 100" className="motion-trace" aria-label="当前片段的三帧骨架" role="img">
      {frames.map((points, index) => (
        <g key={index} transform={`translate(${34 + index * 30} 94) scale(${scale}) translate(${-x} ${-bottom})`} opacity={[0.25, 0.53, 1][index]}>
          {edges.map(([a,b]) => points[a][2] > 0.3 && points[b][2] > 0.3 && (
            <line key={a + '-' + b} x1={points[a][0]} y1={points[a][1]} x2={points[b][0]} y2={points[b][1]}
              stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
          {points.map(([px,py,score], i) => score > 0.3 && i !== 1 && i !== 2 && i !== 3 && i !== 4 &&
            <circle key={i} cx={px} cy={py} r={1.8 / scale} fill="currentColor" />)}
        </g>
      ))}
    </svg>
  );
}
