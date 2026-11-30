export interface ExperimentBar {
  name: string;
  acc: number;
  origin: 'official' | 'ours';
  tagZh: string;
  highlight: boolean;
}

export interface PerClassMetric {
  cls: string;
  labelZh: string;
  acc: number;
  correct: number;
  total: number;
}

export interface ExperimentSummary {
  folds: number;
  totalClips: number;
  sixFoldMeanAcc: number;
  zeroShotMeanAcc: number;
  meanClassAcc: number;
  ucfReproTop1: number;
  experimentComparison: ExperimentBar[];
  perClassAcc: PerClassMetric[];
}

export interface SampleMeta {
  id: string;
  title: string;
  trueClass: string;
  trueLabelZh: string;
  predClass: string;
  predLabelZh: string;
  confKway: number;
  zeroShotPredClass: string;
  zeroShotPredLabelZh: string;
  zeroShotConf: number;
  minePredClass: string;
  minePredLabelZh: string;
  mineConf: number;
  isError: boolean;
  durationSec: number;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  orientation: 'portrait' | 'landscape';
  pose: string;
  video: string | null;
  isUploaded?: boolean;
}

export interface Manifest {
  experiment: ExperimentSummary;
  defaultDisplayMode: 'video' | 'skeleton-only';
  classifier: string;
  samples: SampleMeta[];
}

export interface PoseFrame {
  t: number;
  /** Array of 17 COCO keypoints: [x, y, score] */
  keypoints: [number, number, number][];
}

export interface PoseData {
  frameDir: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  fps: number;
  duration: number;
  frames: PoseFrame[];
}

export interface ClassProb {
  cls: string;
  labelZh: string;
  prob: number;
}

export interface ClassifierModel {
  classes: string[];
  labelsZh: string[];
  featureMean: number[];
  featureStd: number[];
  weights: number[][];
  bias: number[];
}

export interface PosePrediction {
  predClass: string;
  predLabelZh: string;
  conf: number;
  probs: ClassProb[];
}

export type DisplayMode = 'video' | 'skeleton-only';
export type ViewLayoutMode = 'single' | 'compare';
export type CompareRightMode = 'skeleton' | 'heatmap' | 'sample';
