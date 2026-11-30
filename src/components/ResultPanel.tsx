import { useEffect } from 'react';
import type { ExperimentSummary } from '../types';
import type { ModelCompareInfo } from './PosePlayer';

interface ResultPanelProps {
  open: boolean;
  onClose: () => void;
  experiment: ExperimentSummary;
  resultText?: string;
  modelCompare?: ModelCompareInfo;
}

export function ResultPanel({
  open,
  onClose,
  experiment,
  resultText,
  modelCompare,
}: ResultPanelProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const models = experiment.experimentComparison ?? [];

  return (
    <div
      className="drawer-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label="模型对比与实验结果"
        data-testid="model-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-head">
          <div>
            <h2>模型来源与实验对比</h2>
            <p className="model-section-sub">
              明确区分 PySKL 官方原模型与本组单卡复现、自采数据微调模型
            </p>
          </div>
          <button
            type="button"
            className="drawer-close"
            onClick={onClose}
            aria-label="关闭菜单"
            data-testid="close-model-menu"
          >
            ✕
          </button>
        </div>

        <div className="drawer-body">
          {modelCompare && (
            <section className="drawer-block" data-testid="drawer-clip-compare">
              <div className="drawer-block-head">
                <h3>当前片段预测对比</h3>
                {modelCompare.zeroShotFixed && (
                  <span className="origin-badge fixed">微调纠偏</span>
                )}
              </div>
              {resultText && <p className="drawer-clip-verdict">{resultText}</p>}

              <div className="drawer-clip-rows">
                <div className="drawer-clip-row">
                  <span className="origin-badge official">官方原模型</span>
                  <span className="drawer-clip-name">UCF101 零样本</span>
                  <strong className="drawer-clip-pred">
                    {modelCompare.officialLabel} {(modelCompare.officialConf * 100).toFixed(1)}%
                  </strong>
                </div>
                <div className="drawer-clip-row">
                  <span className="origin-badge ours">本组训练</span>
                  <span className="drawer-clip-name">单卡复现</span>
                  <strong className="drawer-clip-pred">
                    {modelCompare.mineLabel} {(modelCompare.mineConf * 100).toFixed(1)}%
                  </strong>
                </div>
                <div className="drawer-clip-row highlight">
                  <span className="origin-badge ours">本组训练</span>
                  <span className="drawer-clip-name">迁移微调</span>
                  <strong className="drawer-clip-pred">
                    {modelCompare.finetunedLabel} {(modelCompare.finetunedConf * 100).toFixed(1)}%
                  </strong>
                </div>
              </div>
            </section>
          )}

          <section className="drawer-block" data-testid="model-origin-section">
            <div className="drawer-block-head">
              <h3>六折实验总览</h3>
              <div className="origin-legend">
                <span className="origin-badge official">官方原模型</span>
                <span className="origin-badge ours">本组训练</span>
              </div>
            </div>

            <div className="model-bars">
              {models.map((item) => (
                <div
                  key={item.name}
                  className={`model-bar-row ${item.highlight ? 'best' : ''}`}
                >
                  <div className="model-bar-left">
                    <span className={`origin-badge ${item.origin}`}>{item.tagZh}</span>
                    <span className="model-bar-name">{item.name}</span>
                    <strong className="model-bar-acc">{item.acc.toFixed(2)}%</strong>
                  </div>
                  <div className="model-bar-track">
                    <div
                      className={`model-bar-fill ${item.origin} ${item.highlight ? 'best' : ''}`}
                      style={{ width: `${item.acc}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="model-stats-strip">
              <div className="model-stat">
                <strong>{experiment.sixFoldMeanAcc.toFixed(2)}%</strong>
                <span>本组迁移微调六折准确率</span>
              </div>
              <div className="model-stat">
                <strong>{experiment.zeroShotMeanAcc.toFixed(2)}%</strong>
                <span>官方 UCF101 原模型零样本</span>
              </div>
              <div className="model-stat">
                <strong>{experiment.ucfReproTop1.toFixed(2)}%</strong>
                <span>本组单卡复现 UCF101 Top-1</span>
              </div>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
