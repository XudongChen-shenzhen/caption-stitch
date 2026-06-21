# CaptionStitch 技术方案

CaptionStitch 是一个无构建步骤的静态 Web App。它只依赖浏览器原生能力，不依赖 npm、打包器、后端服务或外部 CDN。

在线示例部署在 [https://xudongchen-shenzhen.github.io/CaptionStitch/](https://xudongchen-shenzhen.github.io/CaptionStitch/)。该地址可用于快速验证静态部署效果，也可作为 README、GitHub Pages 和项目展示页的演示入口。

## 技术栈与约束

- HTML：`index.html`
- CSS：`styles.css`
- JavaScript：`app.js`
- 渲染：Canvas 2D
- 文件能力：File API、Object URL、Blob 下载
- 弹窗：原生 `<dialog>`

核心约束：

- 所有图片处理都在本地浏览器完成，不上传文件。
- 配置 JSON 只保存布局参数，不保存图片文件。
- 优先支持现代桌面浏览器，建议使用最新版 Chrome、Edge 或 Firefox。
- 当前版本不包含视频抽帧、字幕 OCR、云端存储或多人协作。

## 文件职责

### `index.html`

定义工具界面结构：

- 左侧侧栏：素材、字幕高度校准、布局调整、底部固定操作区。
- 中间详细布局：行和格子的细粒度编辑。
- 右侧预览：Canvas 预览、缩放、导出弹窗。

关键 DOM id：

- `fileInput`：导入截图。
- `imageList`：素材缩略图列表。
- `columns`：列数。
- `groupSize`：每格张数，支持 `3` 或 `2,3,1`。
- `stackGapFill`：短格补齐策略。
- `calibrationPreview` / `calibrationLine` / `splitPercent`：字幕高度校准。
- `rowsEditor`：详细布局编辑器。
- `outputCanvas`：最终绘制画布。
- `exportDialog`：导出尺寸弹窗。

### `styles.css`

负责三栏工作台布局、紧凑左栏、详细布局折叠侧栏、预览区和导出弹窗样式。

关键类：

- `.app`：整体布局容器。
- `.sidebar-main`：左侧可滚动内容区。
- `.action-panel`：左下固定操作区，包含独占一行的更新拼图按钮，以及导出图片、导出配置、导入配置三按钮。
- `.workspace.layout-collapsed`：详细布局折叠状态。
- `.preview-stage.fit`：预览适应窗口状态。
- `.export-dialog`：导出弹窗。
- `.info-dot`：纯 CSS 悬浮说明气泡。

### `app.js`

负责状态、图片导入、自动分组、字幕高度校准、Canvas 渲染、预览缩放、导入导出配置。

## 核心状态模型

全局状态集中在 `state`：

```js
const state = {
  images: [],
  settings: {
    outputWidth: 1536,
    columns: 2,
    gap: 0,
    background: "#000000",
    emptyFill: "color",
    emptyColor: "#000000",
    stackGapFill: "stretch",
    defaultFit: "cover",
    exportType: "image/png",
    calibrationImage: 1,
    splitPercent: 76,
    defaultStripHeight: 96,
    defaultSourceCrop: 24,
    groupSizes: "3",
  },
  preview: {
    zoom: 1,
  },
  rows: [],
};
```

### 图片对象

导入的每张截图会被包装为：

```js
{
  name,
  url,
  element,
  width,
  height
}
```

`url` 由 `URL.createObjectURL(file)` 生成，`element` 是加载后的 `Image`。图片编号来自 `state.images` 中的顺序，用户在布局里看到的编号从 1 开始。

### 布局对象

每一行：

```js
{
  height,
  cells: [...]
}
```

每个格子：

```js
{
  refs: "1,2,3",
  mode: "stack",
  fit: "default",
  stripHeight,
  sourceCrop,
  focusX,
  focusY
}
```

`refs` 是截图编号字符串，渲染前由 `parseRefs()` 解析为实际图片对象。

## 数据流

1. 用户通过 `fileInput` 选择截图。
2. JS 用 File API 创建本地 Object URL，并加载成 `Image`。
3. 用户先完成字幕高度校准，再调整列数、每格张数等布局设置。
4. `fillGroupedCells()` 根据图片顺序生成 `rows/cells`。
5. `setRowsToContentHeight()` 根据格子内容计算行高。
6. `renderCanvas()` 把当前状态绘制到 `outputCanvas`。
7. 预览区根据 `state.preview.zoom` 调整 Canvas 的 DOM 显示尺寸。
8. 导出时使用 `canvas.toBlob()` 或离屏 Canvas 生成最终文件。

## 自动分组

入口函数：`fillGroupedCells()`

每格张数由 `groupSize` 输入框决定：

- 输入 `3`，得到模式 `[3]`。
- 输入 `2,3,1`，得到模式 `[2, 3, 1]`。
- 后续格子沿用最后一个数字。

解析逻辑：

```js
function getGroupSizePattern() {
  const sizes = String(el.groupSize.value || state.settings.groupSizes || "3")
    .split(/[,\s，、]+/)
    .map((part) => clamp(Number.parseInt(part, 10) || 0, 0, 12))
    .filter((size) => size > 0);

  return sizes.length ? sizes : [3];
}
```

取第 N 格张数：

```js
function getGroupSizeForCell(pattern, index) {
  return pattern[Math.min(index, pattern.length - 1)] || 3;
}
```

示例：10 张截图，列数 2，每格张数 `3,4`：

- 第 1 格：`1,2,3`
- 第 2 格：`4,5,6,7`
- 第 3 格：`8,9,10`

## 字幕高度校准

字幕高度校准用 `splitPercent` 表示分割线在参考图中的纵向位置。当前允许范围是 5 到 99：

```js
state.settings.splitPercent = clamp(splitPercent, 5, 99);
```

源底部占比：

```js
sourceCrop = 100 - splitPercent;
```

换算后的字幕条高度：

```js
stripHeight = cellWidth * ((image.height * sourceCrop / 100) / image.width);
```

这意味着输出宽度变化时，字幕条高度会按原图比例缩放。

校准预览中的参考图写入 `.calibration-preview` 的背景图：

```js
el.calibrationPreview.style.backgroundImage = `url("${image.url}")`;
```

预览容器按参考图比例动态设置高度：

```js
const previewHeight = Math.max(
  120,
  Math.round(previewWidth * (image.height / image.width)),
);
el.calibrationPreview.style.setProperty("--calibration-height", `${previewHeight}px`);
```

对应 `<img>` 保留在 DOM 中但隐藏，并设置为不可拖拽，用来避免拖动分割线时误选中图片元素。

## 行高计算

相关入口：

- `getCellContentHeight(cell)`
- `getRowContentHeight(row)`
- `setRowsToContentHeight()`

字幕堆叠模式下，格子内容高度为：

```text
画面区高度 + 截图数量 * 字幕条高度
```

画面区高度由第一张图去掉底部字幕后的比例换算：

```js
contentHeight = cellWidth * ((image.height * (1 - sourceCrop)) / image.width);
```

同一行的行高取该行所有格子的最大内容高度。

## Canvas 渲染

入口函数：`renderCanvas()`

渲染流程：

1. 根据 `outputWidth`、`gap` 和 `rows.height` 设置 Canvas 宽高。
2. 填充整张画布背景色。
3. 逐行逐格调用 `drawCell()`。
4. 更新 `canvasMeta`。
5. 调用 `updatePreviewScale()` 同步预览缩放。

`drawCell()` 按 `cell.mode` 分发：

- `stack`：字幕堆叠。
- `vertical`：纵向切分。
- `horizontal`：横向切分。
- `grid`：宫格切分。

当前核心场景是 `stack`，由 `drawStackCell()` 处理。

## 字幕堆叠渲染

字幕堆叠由两部分组成：

1. 第一张图的画面区：`drawImageContentInRect()`
2. 每张图的底部字幕条：`drawSubtitleStrip()`

`drawImageContentInRect()` 裁掉原图底部字幕区，只保留画面区。

`drawSubtitleStrip()` 从每张截图底部裁出字幕条，依次堆叠到格子底部。

## 短格补齐策略

场景：同一行里左格 3 张、右格 4 张，行高会按右格 4 张计算，左格会多出一段空间。

设置项：

```js
state.settings.stackGapFill
```

可选值：

- `stretch`：画面延展。把第一张图的画面区延展到剩余高度，字幕条整体靠下。
- `background`：跟随背景。画面区保持真实高度，多余空间按背景处理；如果 `emptyFill` 是 `transparent`，该区域会 `clearRect()` 成透明。

核心位置：

```js
function drawStackCell(cell, images, x, y, w, h, fit, focusX, focusY)
```

关键逻辑：

```js
const baseHeight = getImageContentHeightAtWidth(...);
const naturalHeight = Math.ceil(baseHeight + effective * images.length);
const extraHeight = Math.max(0, h - naturalHeight);

const imageAreaHeight =
  state.settings.stackGapFill === "background"
    ? Math.min(baseHeight, Math.max(1, h - effective * images.length))
    : Math.max(1, h - effective * images.length);
```

选择 `background` 时，最后调用：

```js
drawBackgroundGap(x, y + imageAreaHeight + effective * images.length, w, extraHeight);
```

`drawBackgroundGap()` 会根据透明设置清空区域，或填充画布背景色。

## 预览与导出

预览缩放只影响 DOM 中 Canvas 的显示尺寸，不改变 Canvas 自身像素尺寸。

相关状态：

```js
state.preview.zoom
```

相关入口：

- `updatePreviewScale()`
- `setPreviewZoom(value)`

适应窗口时设置：

```js
canvas.style.width = `${zoom * 100}%`;
```

实际大小时设置：

```js
canvas.style.width = `${canvas.width * zoom}px`;
```

导出函数：

```js
downloadCanvas(targetWidth, targetHeight)
```

如果导出尺寸等于当前 Canvas 尺寸，直接调用 `toBlob()`。如果尺寸不同，创建离屏 Canvas 并缩放绘制：

```js
const canvas = document.createElement("canvas");
canvas.width = width;
canvas.height = height;
canvas.getContext("2d").drawImage(outputCanvas, 0, 0, width, height);
```

导出尺寸只影响下载文件，不回写布局参数。

## 配置导入导出

导出配置结构：

```js
{
  version: 2,
  settings: state.settings,
  rows: state.rows
}
```

配置不包含图片文件。导入配置前后需要保证截图导入顺序一致。

导入时通过 `normalizeCell()` 清洗格子字段，避免旧配置或未知字段破坏渲染。

## 扩展点

### 调整默认列数

修改：

```js
state.settings.columns = 2;
```

同时更新 `index.html` 中 `#columns` 的默认 `value`。

### 调整默认每格张数

修改：

```js
state.settings.groupSizes = "3";
```

同时更新 `index.html` 中 `#groupSize` 的默认 `value`。

### 调整默认短格补齐策略

默认画面延展：

```js
stackGapFill: "stretch"
```

默认跟随背景：

```js
stackGapFill: "background"
```

同时更新 `index.html` 中 `#stackGapFill` 的默认选中项。

### 新增一种格子模式

需要同步修改：

1. `normalizeCell()` 的 `validModes`。
2. `renderRowsEditor()` 中的模式 `<select>`。
3. `getCellContentHeight()` 中的新模式高度计算。
4. `drawCell()` 中的新模式分发和绘制实现。

### 新增导出格式

需要同步修改：

1. `index.html` 中 `#exportType` 的 option。
2. `downloadCanvas()` 中的扩展名和 `toBlob()` MIME。

## 后续可演进方向

- 将 `app.js` 按状态、布局、渲染、导入导出拆成模块。
- 为分组解析、行高计算、配置归一化补充单元测试。
- 增加示例配置和示例素材，方便贡献者复现问题。

## 许可

CaptionStitch 使用 MIT License。详情见仓库根目录的 `LICENSE` 文件。
