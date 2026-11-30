import type { ExperimentSummary } from '../types';

interface ResultPanelProps {
  experiment: ExperimentSummary;
}

export function ResultPanel({ experiment }: ResultPanelProps) {
  const models = experiment.experimentComparison ?? [];

  return (
    <section className="model-section" aria-label="模型来源与实验对比" data-testid="model-origin-section">
      <div className="model-section-head">
        <div>
          <h2>模型来源与六折实验对比</h2>
          <p className="model-section-sub">
            明确区分 PySKL 官方原模型与本组单卡复现、自采数据微调模型
          </p>
        </div>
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
            </div>
            <div className="model-bar-track">
              <div
                className={`model-bar-fill ${item.origin} ${item.highlight ? 'best' : ''}`}
                style={{ width: `${item.acc}%` }}
              />
            </div>
            <strong className="model-bar-acc">{item.acc.toFixed(2)}%</strong>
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
  );
}
