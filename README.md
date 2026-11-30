# PoseC3D 健身动作识别 · 课堂展示前端

基于 React + TypeScript + Vite 构建的静态单页应用，用于回放 PoseC3D 在自采健身动作数据集上的六折留一受试者交叉验证结果（平均准确率 **96.97%**）。

## 演示

选择“上传视频”在浏览器本地使用 MediaPipe 提取骨架，并由轻量动作分类器给出预测。右上角可以切换六段已获准公开的实拍示例，示例使用项目原有骨架与 PoseC3D 逐片段预测。播放器同时显示同一帧的原视频和骨架叠加，支持全屏和导出 PNG。

GitHub Pages 使用 `npm run build:public`。发布脚本在构建产物里核对获准的六个 MP4 文件，用户选择的本地文件仅在浏览器内处理。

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

# 可选：为其他用途导出匿名骨架 JSON
python demo/scripts/prepare_samples.py --public-only --out-dir <目标目录>/public/samples
```
