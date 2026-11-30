import { MotionTrace } from './MotionTrace';
import React from 'react';
import type { PoseData, PosePrediction, SampleMeta } from '../types';
import { AlertCircleIcon, CheckCircleIcon, SparklesIcon } from './Icons';

interface ResultPanelProps {
  sample: SampleMeta;
  pose: PoseData | null;
  comparingSample: SampleMeta | null;
  uploadAnalyzing: boolean;
  uploadProgress: number;
  uploadPrediction: PosePrediction | null;
}

export const ResultPanel: React.FC<ResultPanelProps> = ({
  sample,
  pose,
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

  const hasScore = !isUploaded || Boolean(uploadPrediction);
  return (
    <aside className="result-panel" aria-label="动作识别结果" data-testid="result-panel">
      <div className="prediction-cover">
        <div className="result-header"><h2>识别结果</h2>
          <span className={`status-pill ${isError ? 'err' : 'ok'}`} data-testid="status-pill">
            {isUploaded ? <SparklesIcon size={14}/> : isError ? <AlertCircleIcon size={14}/> : <CheckCircleIcon size={14}/>}
            {sidePrefix}{isUploaded ? '上传分析' : isError ? '误判示例' : '识别正确'}
          </span>
        </div>
        <div className="prediction-body" data-testid={isError ? 'error-verdict' : undefined}>
          <div><span className="cover-label">模型预测</span><strong className="verdict-hero" data-testid="pred-label">{predLabel}</strong></div>
          {pose && <MotionTrace pose={pose}/>}
        </div>
        {!isUploaded && <div className="truth">真实动作 <strong data-testid="true-label">{sample.trueLabelZh}</strong></div>}
      </div>
      <section className="readout">
        <div className="score-line"><span>{isUploaded ? '上传片段置信度' : '当前片段置信度'}</span>
          <strong data-testid="clip-confidence">{hasScore ? confPct : '—'}{hasScore && <small>%</small>}</strong></div>
        <div className="score-track"><i style={{width: `${hasScore ? confPct : 0}%`}} /></div>
        {isUploaded && uploadAnalyzing && <p role="status">正在提取骨架 · {Math.round(uploadProgress * 100)}%</p>}
      </section>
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

      <div className="clip-info"><span>片段时长</span><strong>{sample.durationSec.toFixed(1)} s</strong>
        <span>画面尺寸</span><strong>{sample.originalWidth} × {sample.originalHeight}</strong></div>
    </aside>
  );
};
