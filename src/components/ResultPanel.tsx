import React from 'react';
import type { ExperimentSummary, PosePrediction, SampleMeta } from '../types';
import { AlertCircleIcon, CheckCircleIcon, SparklesIcon } from './Icons';

interface ResultPanelProps {
  sample: SampleMeta;
  experiment: ExperimentSummary;
  comparingSample: SampleMeta | null;
  uploadAnalyzing: boolean;
  uploadProgress: number;
  uploadPrediction: PosePrediction | null;
}

export const ResultPanel: React.FC<ResultPanelProps> = ({
  sample,
  experiment,
  comparingSample,
  uploadAnalyzing,
  uploadProgress,
  uploadPrediction,
}) => {
  const isUploaded = Boolean(sample.isUploaded);
  const isError = !isUploaded && sample.isError;
  const sidePrefix = comparingSample ? '左侧主样本 · ' : '';

  const predLabel = isUploaded
    ? uploadPrediction?.predLabelZh ?? (uploadAnalyzing ? '识别中…' : '等待识别')
    : sample.predLabelZh;

  const confValue = isUploaded
    ? uploadPrediction?.conf ?? 0
    : sample.confKway;

  const confPct = (confValue * 100).toFixed(1);
  const zsPct = (sample.zeroShotConf * 100).toFixed(1);
  const zeroShotFixed =
    !isUploaded &&
    sample.zeroShotPredClass !== sample.trueClass &&
    sample.predClass === sample.trueClass;

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const ringRatio = isUploaded && uploadAnalyzing ? 0 : Math.min(1, Math.max(0, confValue));
  const strokeDashoffset = circumference * (1 - ringRatio);

  return (
    <aside className="result-panel" aria-label="动作识别结果" data-testid="result-panel">
      <div className="result-header">
        {isUploaded ? (
          <span className="status-pill upload" data-testid="status-pill">
            <SparklesIcon size={17} />
            <span>{sidePrefix}实时上传识别</span>
          </span>
        ) : isError ? (
          <span className="status-pill err" data-testid="status-pill">
            <AlertCircleIcon size={17} />
            <span>{sidePrefix}误判示例</span>
          </span>
        ) : (
          <span className="status-pill ok" data-testid="status-pill">
            <CheckCircleIcon size={17} />
            <span>{sidePrefix}识别正确</span>
          </span>
        )}
      </div>

      {isUploaded ? (
        <div className="verdict-single">
          <span className="verdict-label">模型预测</span>
          <strong className="verdict-hero" data-testid="pred-label">
            {predLabel}
          </strong>
          {uploadAnalyzing && (
            <div className="upload-progress-wrap">
              <div className="meter-track">
                <div
                  className="meter-fill accent"
                  style={{ width: `${Math.round(uploadProgress * 100)}%` }}
                />
              </div>
              <span className="upload-progress-text">
                提取人体骨架 {Math.round(uploadProgress * 100)}%
              </span>
            </div>
          )}
        </div>
      ) : isError ? (
        <div className="verdict-grid" data-testid="error-verdict">
          <div className="verdict-box">
            <span className="verdict-label">实际动作</span>
            <strong className="verdict-value" data-testid="true-label">
              {sample.trueLabelZh}
            </strong>
          </div>
          <div className="verdict-box error-highlight">
            <span className="verdict-label">模型判为</span>
            <strong className="verdict-value" data-testid="pred-label">
              {sample.predLabelZh}
            </strong>
          </div>
        </div>
      ) : (
        <div className="verdict-grid">
          <div className="verdict-box primary">
            <span className="verdict-label">模型预测</span>
            <strong className="verdict-value" data-testid="pred-label">
              {sample.predLabelZh}
            </strong>
          </div>
          <div className="verdict-box">
            <span className="verdict-label">真实动作</span>
            <strong className="verdict-value" data-testid="true-label">
              {sample.trueLabelZh}
            </strong>
          </div>
        </div>
      )}

      <div className="confidence-ring-card">
        <div className="ring-wrap">
          <svg className="ring-svg" viewBox="0 0 108 108" aria-hidden="true">
            <circle className="ring-bg" cx="54" cy="54" r={radius} />
            <circle
              className={`ring-fg ${isError ? 'err' : 'accent'}`}
              cx="54"
              cy="54"
              r={radius}
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <span
            className={`ring-center-value ${isError ? 'err' : 'accent'}`}
            data-testid="clip-confidence"
          >
            {isUploaded && uploadAnalyzing ? '—' : `${confPct}%`}
          </span>
        </div>

        <div className="ring-info">
          <span className="card-label">预测置信度</span>
          <span className="ring-sub">
            {isUploaded ? '实时骨架推理' : '当前片段得分'}
          </span>
        </div>
      </div>

      {comparingSample && (
        <div
          className={`right-compare-summary ${comparingSample.isError ? 'err' : 'ok'}`}
          data-testid="right-compare-summary"
        >
          <div className="right-compare-top">
            <span className="right-compare-title">右侧对比样本</span>
            <span className={`right-compare-badge ${comparingSample.isError ? 'err' : 'ok'}`}>
              {comparingSample.isError ? '误判示例' : '识别正确'}
            </span>
          </div>
          <div className="right-compare-body">
            {comparingSample.isError ? (
              <strong>
                实际 {comparingSample.trueLabelZh} → 判为 {comparingSample.predLabelZh}
              </strong>
            ) : (
              <strong>
                预测 {comparingSample.predLabelZh}（真实 {comparingSample.trueLabelZh}）
              </strong>
            )}
            <span className="right-compare-conf">
              {(comparingSample.confKway * 100).toFixed(1)}%
            </span>
          </div>
        </div>
      )}

      {isUploaded && uploadPrediction ? (
        <div className="compare-card">
          <span className="card-label">动作概率分布</span>
          <div className="prob-list">
            {uploadPrediction.probs.map((item, idx) => (
              <div key={item.cls} className="prob-row">
                <span className={`prob-name ${idx === 0 ? 'top' : ''}`}>
                  {item.labelZh}
                </span>
                <div className="prob-bar-bg">
                  <div
                    className={`prob-bar-fill ${idx === 0 ? 'top' : ''}`}
                    style={{ width: `${Math.max(3, item.prob * 100)}%` }}
                  />
                </div>
                <span className="prob-pct">{(item.prob * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      ) : !isUploaded ? (
        <div className="compare-card">
          <div className="compare-head">
            <span className="card-label">迁移微调对比</span>
            {zeroShotFixed && <span className="gain-badge">微调纠偏</span>}
          </div>
          <div className="prob-list">
            <div className="prob-row">
              <span className="prob-name">UCF101 零样本</span>
              <span className="model-pred-tag">{sample.zeroShotPredLabelZh}</span>
              <span className="prob-pct">{zsPct}%</span>
            </div>
            <div className="prob-row">
              <span className="prob-name top">PoseC3D 微调</span>
              <span className={`model-pred-tag ${isError ? 'err' : 'top'}`}>
                {sample.predLabelZh}
              </span>
              <span className="prob-pct top">{confPct}%</span>
            </div>
          </div>
        </div>
      ) : null}

      <div className="benchmark-card" data-testid="benchmark-card">
        <span className="benchmark-label">六折平均准确率</span>
        <strong className="benchmark-value">
          {experiment.sixFoldMeanAcc.toFixed(2)}%
        </strong>
      </div>
    </aside>
  );
};
