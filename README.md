# LUMEN 流明

> 一个在浏览器里实时生成的光场。<br>
> 九万五千个粒子沿着同一条河流下，每一次相遇都不重复。

**Live → https://i3ayjrc.github.io/lumen/**

![LUMEN](assets/og.jpg)

---

## 它是什么

一个单页的作品集站点，首屏是一块完全由代码生成的光场：粒子沿一条看不见的曲线流动，
在一处光源处被点亮，随后散开、变暗、消失。没有视频，没有贴图，没有预渲染帧 ——
每一帧都是 GPU 当场算出来的。

- **95,000 个粒子**：位置、尺寸、闪烁、颜色全部在顶点着色器里由 `seed + time` 解析求得
- **加法混合 HDR**：半浮点 framebuffer，亮部可以超过 1.0，再由泛光把它晕开
- **两级泛光**：阈值提取 → 1/2 分辨率 9-tap 高斯 → 1/4 分辨率再模糊
- **电影级合成**：ACES 色调映射 → gamma → 胶片颗粒 → 暗角
- **有反应**：光标带来轻微视差，滚动时淡出，标签页隐藏时暂停
- **自适应**：帧率低于 46fps 时自动减少粒子；不支持 WebGL2 时退回 Canvas2D；尊重 `prefers-reduced-motion`

## 技术笔记

没有使用 Three.js 或任何运行时依赖 —— 全部是手写的 WebGL2。

| 文件 | 作用 |
| --- | --- |
| `js/flow.js` | 渲染器：4 个着色器程序（粒子 / 光带 / 散景 / 泛光 + 合成） |
| `js/app.js` | 页面行为：入场序列、滚动、双语、渐显 |
| `css/style.css` | 排版与版式 |
| `tools/build_assets.py` | 字体子集化、OG 图生成 |

几个实现上的选择：

- **解析式的流，而不是物理模拟。** 粒子的位置是 `f(seed, t)` 而不是积分出来的速度场。
  好处是可以在任意时刻 `?still=1&t=13` 冻结、截图、对比，也省掉了 GPGPU ping-pong 的开销。
- **一个交错 buffer。** `[seed, lane, r0, r1, r2, r3] × N` 一次上传，`gl.drawArrays(POINTS)` 画完。
- **全屏三角形。** 后期用 `gl_VertexID` 生成覆盖屏幕的三角形，不需要顶点 buffer。
- **条带光晕。** 一条 260 段的三角带沿同一条曲线铺开，给粒子一个连续的底光（默认关闭，见 `layers.band`）。

## 本地运行

不需要构建，不需要 npm：

```bash
python -m http.server 8080
# http://127.0.0.1:8080
```

部署在 GitHub Pages 上，直接推 `main` 即可。

## 调试参数

| 参数 | 作用 |
| --- | --- |
| `?still=1&t=13` | 冻结时间在 13s，渲染一张静帧 |
| `?sections=1` | 隐藏画布，检查版式 |
| `?debug=1` | 显示 WebGL 状态与采样探针 |
| `?only=particles` | 只渲染某一层（`particles` / `bokeh` / `band`） |
| `?nobloom=1` | 关闭泛光 |

## 字体

中文标题使用 Noto Serif SC，界面文字使用 Noto Sans SC。为了让首屏足够轻，
`tools/build_assets.py` 会扫描页面实际用到的字符，把它们子集化成 woff2（约 140 KB 两个文件）。

## 关于这个特效

首屏的视觉方向参考了 [ponder.art](https://ponder.art) 的流光粒子：一条被光源照亮的粒子河流。
但代码是从零写的 —— 曲线、着色器、后期管线与排版都是这个项目自己的实现。

## License

[MIT](LICENSE) © 2026 LUMEN
