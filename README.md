# PoseC3D 健身动作识别 · 课堂展示前端

基于 React + TypeScript + Vite 构建的静态单页应用，用于回放 PoseC3D 在自采健身动作数据集上的六折留一受试者交叉验证结果（平均准确率 **96.97%**）。

## 目录结构

```text
src/
  App.tsx                     页面布局与样本切换
  components/
    PosePlayer.tsx            视频 / 匿名骨架播放、进度控制与 Canvas 2D 骨架绘制
    ResultPanel.tsx           模型预测、真实标签、片段置信度与六折实验基准
  types.ts                    数据结构定义
  styles.css                  原生 CSS 响应式布局
public/samples/               离线导出的演示数据（manifest.json、pose JSON、可选本地 MP4）
scripts/prepare_samples.py    从原项目预测表与骨架缓存导出演示数据
vite.config.ts                Vite 配置（base: './'）
.github/workflows/deploy.yml  GitHub Actions 自动构建并部署至 GitHub Pages
```

## 隐私与展示模式

- **本地课堂模式**：运行 `python scripts/prepare_samples.py` 后，导出无音轨 H.264 MP4 与 COCO-17 骨架 JSON，前端默认以实拍视频叠加 2D 骨架的方式播放（也可一键切换为匿名骨架模式）。
- **公开网页模式（GitHub Pages）**：遵循原项目 `selfdata/README.md` 隐私约定（原视频仅限组内使用），公开仓库不提交 `.mp4` 实拍视频，使用 `--public-only` 仅导出真实关键点序列与 `manifest.json`，线上默认展示由真实关键点驱动的**匿名骨架动画**。

## 本地运行与构建

```bash
npm ci
npm run dev      # 开发预览
npm run build    # TypeScript 类型检查 + Vite 静态打包至 dist/
```

## 重新导出演示数据

在原项目 `HAR_PoseC3D/` 根目录下运行：

```bash
# 本地版（含 H.264 MP4 与骨架 JSON）
python demo/scripts/prepare_samples.py

# 公开版（仅匿名骨架 JSON）
python demo/scripts/prepare_samples.py --public-only --out-dir <目标目录>/public/samples
```
