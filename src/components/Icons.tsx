import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true as const,
});

export const PlayIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)} fill="currentColor" stroke="none">
    <path d="M7.5 5.25a.75.75 0 0 1 1.14-.64l10.25 6.25a.75.75 0 0 1 0 1.28L8.64 18.39a.75.75 0 0 1-1.14-.64V5.25Z" />
  </svg>
);

export const PauseIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)} fill="currentColor" stroke="none">
    <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
    <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
  </svg>
);

export const ReplayIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

export const SkeletonIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="4.5" r="2" />
    <path d="M12 6.5v5.5" />
    <path d="M7 9.5 12 8.5l5 1" />
    <path d="M12 12l-3.5 7.5" />
    <path d="M12 12l3.5 7.5" />
  </svg>
);

export const SingleViewIcon: React.FC<IconProps> = ({ size = 17, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
  </svg>
);

export const CompareIcon: React.FC<IconProps> = ({ size = 17, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <path d="M12 4.5v15" />
  </svg>
);

export const HeatmapIcon: React.FC<IconProps> = ({ size = 17, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

export const UploadIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M12 15V4" />
    <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
    <path d="M4 16.5v2A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-2" />
  </svg>
);

export const CheckCircleIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12.5 2.4 2.4 4.8-5.2" />
  </svg>
);

export const AlertCircleIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5" />
    <circle cx="12" cy="16.2" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);

export const SparklesIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3Z" />
    <path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
  </svg>
);

export const FilmIcon: React.FC<IconProps> = ({ size = 17, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4" />
  </svg>
);

export const VideoIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="3" y="6" width="13" height="12" rx="2.5" />
    <path d="m16 10 5-3v10l-5-3v-4Z" />
  </svg>
);

export const CpuIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="6" y="6" width="12" height="12" rx="2" />
    <rect x="9.5" y="9.5" width="5" height="5" rx="0.8" />
    <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
  </svg>
);

export const LayersIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" />
    <path d="m3 12 9 4.5 9-4.5" />
    <path d="m3 16.5 9 4.5 9-4.5" />
  </svg>
);

export const BarChartIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M4 20h16" />
    <rect x="5.5" y="12" width="3.5" height="8" rx="1" />
    <rect x="10.25" y="7" width="3.5" height="13" rx="1" />
    <rect x="15" y="4" width="3.5" height="16" rx="1" />
  </svg>
);

export const ArrowRightIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </svg>
);

export const SquatIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="11" cy="5" r="2" />
    <path d="M11 7l-2.5 5.5 4.5 2v5" />
    <path d="M10.5 9.5 16 10.5" />
  </svg>
);

export const JumpingJackIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="4.5" r="2" />
    <path d="M12 6.5v6.5" />
    <path d="M6 5.5 12 8.5l6-3" />
    <path d="M12 13l-4.5 6.5M12 13l4.5 6.5" />
  </svg>
);

export const LungeIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="11" cy="5" r="2" />
    <path d="M11 7v5.5" />
    <path d="M11 12.5l4.5 1.5v5.5" />
    <path d="M11 12.5l-5 4-2 2.5" />
  </svg>
);

export const PushUpIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="17.5" cy="9.5" r="1.8" />
    <path d="M4 16h16" />
    <path d="M5 16l9.5-4.5 1.5 4.5" />
  </svg>
);

export const WallPushUpIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M18 3.5v17" />
    <circle cx="10.5" cy="6" r="1.8" />
    <path d="M11 8l-3.5 11.5" />
    <path d="M10.5 9.5 18 10" />
  </svg>
);

export function getActionIcon(cls: string, size = 18): React.ReactNode {
  switch (cls) {
    case 'squat':
      return <SquatIcon size={size} />;
    case 'jumping_jack':
      return <JumpingJackIcon size={size} />;
    case 'lunge':
      return <LungeIcon size={size} />;
    case 'push_up':
      return <PushUpIcon size={size} />;
    case 'wall_push_up':
      return <WallPushUpIcon size={size} />;
    default:
      return <SparklesIcon size={size} />;
  }
}
