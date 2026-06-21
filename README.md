# CaptionStitch / 字幕分镜拼图

一个本地运行的字幕截图拼图工具，把连续视频截图快速整理成可分享的分镜长图。

![CaptionStitch preview](docs/assets/preview.png)

CaptionStitch 适合用来整理影视台词截图、剧集高光、学习笔记、播客或课程片段。它不需要安装依赖，也不上传图片：直接在浏览器里导入截图、校准字幕高度、调整布局，然后导出 PNG 或 JPG。

## 在线示例

可以直接访问 [https://xudongchen-shenzhen.github.io/CaptionStitch/](https://xudongchen-shenzhen.github.io/CaptionStitch/) 体验在线版本。示例站点托管在 GitHub Pages 上，图片处理仍然在浏览器本地完成，不会上传截图。

## 为什么用它

- 本地优先：截图读取、拼图生成、配置导入导出都在浏览器内完成。
- 面向字幕截图：拖动分割线校准画面区和字幕区，适合把多张带字幕截图压成紧凑长图。
- 多列多行排版：按列数和每格张数自动分组，也可以手动微调每一行、每一格。
- 灵活处理不齐的格子：同一行里截图数量不一致时，可选择画面延展或跟随背景。
- 可复用配置：导出布局 JSON，下次按相同截图顺序导入后继续调整。
- 无构建步骤：纯 HTML、CSS、JavaScript，打开 `index.html` 就能用。

## 适合谁

- 想把一段台词、对话或剧情高光做成长图的内容创作者。
- 想整理外语学习、视频课程、访谈片段的学习者。
- 想把多张截图排成干净对照图、但不想打开复杂设计软件的用户。
- 想研究或改造一个轻量 Canvas 拼图工具的前端开发者。

## 快速开始

1. 打开项目里的 `index.html`。
2. 点击“新增导入”，按顺序选择一组带字幕截图。
3. 拖动“字幕高度校准”分割线，设置“布局调整”，点击左下固定操作区里的“更新拼图”，满意后导出图片。

也可以用任意静态服务器打开，方便调试：

```bash
python -m http.server 8765
```

然后访问：

```text
http://127.0.0.1:8765/
```

## 常用玩法

- 两列台词长图：列数设为 `2`，每格张数设为 `3` 或 `4`。
- 不规则分镜：每格张数写成 `3,3,4,3,2`，后续格子会沿用最后一个数字。
- 透明留白：把空格子设为“透明”，适合后续放到其他设计稿里。
- 复用模板：导出配置 JSON，下一组截图按相同顺序导入后再导入配置。

完整操作说明见 [docs/USAGE.md](docs/USAGE.md)。

## 文档

- [使用说明](docs/USAGE.md)：从导入截图到导出长图的完整工作流、常见配方和排错。
- [技术方案](docs/TECHNICAL.md)：状态结构、分组算法、字幕高度校准、Canvas 渲染和扩展点。

## 浏览器兼容

建议使用最新版 Chrome、Edge 或 Firefox。项目依赖浏览器原生 Canvas 2D、File API、Object URL、`<dialog>` 和 Blob 下载能力，现代桌面浏览器均可运行。

## 隐私说明

CaptionStitch 不会把图片上传到服务器。所有图片只作为浏览器本地对象 URL 加载，导出的配置文件也只包含布局参数，不包含图片文件本身。

## 项目结构

```text
caption-stitch/
  index.html
  styles.css
  app.js
  docs/
    USAGE.md
    TECHNICAL.md
    assets/
      preview.png
```

## 许可

本项目使用 MIT License。详情见 [LICENSE](LICENSE)。

## 参考

- [AnLi-image-stitching](https://github.com/xfgryujk/AnLi-image-stitching)
- [Pilko Frame Capture Studio](https://github.com/LandoNikko/Pilko-Frame-Capture-Studio)
- [Simple Photo Collage](https://github.com/ongxeno/web-collage)
- [Photo Collage Maker](https://github.com/al3xsus/photo-collage)
- [GitHub README 文档](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)
