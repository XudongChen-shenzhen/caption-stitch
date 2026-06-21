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

const el = {
  fileInput: document.querySelector("#fileInput"),
  clearImagesBtn: document.querySelector("#clearImagesBtn"),
  imageList: document.querySelector("#imageList"),
  outputWidth: document.querySelector("#outputWidth"),
  columns: document.querySelector("#columns"),
  gap: document.querySelector("#gap"),
  background: document.querySelector("#background"),
  emptyFill: document.querySelector("#emptyFill"),
  emptyColor: document.querySelector("#emptyColor"),
  stackGapFill: document.querySelector("#stackGapFill"),
  defaultFit: document.querySelector("#defaultFit"),
  exportType: document.querySelector("#exportType"),
  calibrationImage: document.querySelector("#calibrationImage"),
  calibrationPreview: document.querySelector("#calibrationPreview"),
  calibrationImg: document.querySelector("#calibrationImg"),
  calibrationLine: document.querySelector("#calibrationLine"),
  splitPercent: document.querySelector("#splitPercent"),
  calibrationMeta: document.querySelector("#calibrationMeta"),
  groupSize: document.querySelector("#groupSize"),
  updateBoardBtn: document.querySelector("#updateBoardBtn"),
  exportBtn: document.querySelector("#exportBtn"),
  saveConfigBtn: document.querySelector("#saveConfigBtn"),
  loadConfigInput: document.querySelector("#loadConfigInput"),
  resetBtn: document.querySelector("#resetBtn"),
  addRowBtn: document.querySelector("#addRowBtn"),
  toggleLayoutBtn: document.querySelector("#toggleLayoutBtn"),
  workspace: document.querySelector(".workspace"),
  rowsEditor: document.querySelector("#rowsEditor"),
  outputCanvas: document.querySelector("#outputCanvas"),
  canvasMeta: document.querySelector("#canvasMeta"),
  fitPreviewBtn: document.querySelector("#fitPreviewBtn"),
  zoomOutBtn: document.querySelector("#zoomOutBtn"),
  zoomInBtn: document.querySelector("#zoomInBtn"),
  zoomLevel: document.querySelector("#zoomLevel"),
  previewStage: document.querySelector("#previewStage"),
  exportDialog: document.querySelector("#exportDialog"),
  exportForm: document.querySelector("#exportForm"),
  exportSourceSize: document.querySelector("#exportSourceSize"),
  exportWidth: document.querySelector("#exportWidth"),
  exportHeight: document.querySelector("#exportHeight"),
  exportScale: document.querySelector("#exportScale"),
  exportKeepRatio: document.querySelector("#exportKeepRatio"),
  directExportBtn: document.querySelector("#directExportBtn"),
  cancelExportBtn: document.querySelector("#cancelExportBtn"),
};

const ctx = el.outputCanvas.getContext("2d");
let exportAspectRatio = 1;
let syncingExportInputs = false;
const SEAM_OVERLAP = 0.75;

document.querySelectorAll(".settings-panel details").forEach((details) => {
  details.open = false;
});

document.querySelectorAll(".info-dot[data-tooltip]").forEach((dot) => {
  dot.title = dot.dataset.tooltip;
});

function makeCell(imageRefs = "") {
  return {
    refs: imageRefs,
    mode: "stack",
    fit: "default",
    stripHeight: state.settings.defaultStripHeight,
    sourceCrop: state.settings.defaultSourceCrop,
    focusX: 50,
    focusY: 50,
  };
}

function makeRow(index = 0) {
  const height = index % 3 === 0 ? 432 : 520;
  return {
    height,
    cells: Array.from({ length: state.settings.columns }, () => makeCell()),
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function normalizeCell(cell = {}) {
  const validModes = new Set(["stack", "vertical", "horizontal", "grid"]);
  const validFits = new Set(["default", "cover", "contain"]);
  return {
    refs: String(cell.refs || ""),
    mode: validModes.has(cell.mode) ? cell.mode : "stack",
    fit: validFits.has(cell.fit) ? cell.fit : "default",
    stripHeight: clamp(Number(cell.stripHeight) || 96, 1, 1200),
    sourceCrop: clamp(Number(cell.sourceCrop) || 24, 1, 95),
    focusX: clamp(Number(cell.focusX) || 50, 0, 100),
    focusY: clamp(Number(cell.focusY) || 50, 0, 100),
  };
}

function normalizeRows() {
  state.rows.forEach((row) => {
    row.height = Math.round(clamp(Number(row.height) || 432, 80, 20000));
    row.cells = Array.isArray(row.cells) ? row.cells.map(normalizeCell) : [];
    while (row.cells.length < state.settings.columns) row.cells.push(makeCell());
    if (row.cells.length > state.settings.columns) row.cells.length = state.settings.columns;
  });
}

function parseRefs(value) {
  return String(value || "")
    .split(/[,\s，、]+/)
    .map((part) => Number.parseInt(part, 10))
    .filter((num) => Number.isInteger(num) && num > 0 && num <= state.images.length)
    .map((num) => state.images[num - 1]);
}

function getCellWidth() {
  const width = clamp(Number(state.settings.outputWidth) || 1536, 1, 20000);
  const columns = clamp(Number(state.settings.columns) || 1, 1, 12);
  const gap = clamp(Number(state.settings.gap) || 0, 0, 200);
  return (width - gap * (columns - 1)) / columns;
}

function getCalibrationImage() {
  if (!state.images.length) return null;
  const index = clamp(Number(state.settings.calibrationImage) || 1, 1, state.images.length);
  return state.images[index - 1] || state.images[0];
}

function getCalibrationValues() {
  const image = getCalibrationImage();
  const sourceCrop = clamp(100 - Number(state.settings.splitPercent || 76), 1, 95);
  if (!image) {
    return { sourceCrop, stripHeight: 96 };
  }

  const sourceBottom = image.height * (sourceCrop / 100);
  const stripHeight = Math.max(1, Math.round(getCellWidth() * (sourceBottom / image.width)));
  return { sourceCrop, stripHeight };
}

function getImageHeightAtWidth(image, width) {
  if (!image?.width || !image?.height || !width) return 0;
  return width * (image.height / image.width);
}

function getImageContentHeightAtWidth(image, width, sourceCrop) {
  if (!image?.width || !image?.height || !width) return 0;
  const contentRatio = clamp(100 - Number(sourceCrop || state.settings.defaultSourceCrop), 5, 99) / 100;
  return width * ((image.height * contentRatio) / image.width);
}

function getCellContentHeight(cell) {
  const images = parseRefs(cell.refs);
  if (!images.length) return 80;

  const cellWidth = getCellWidth();

  if (cell.mode === "stack") {
    const baseHeight = getImageContentHeightAtWidth(images[0], cellWidth, cell.sourceCrop);
    return Math.ceil(baseHeight + images.length * (Number(cell.stripHeight) || state.settings.defaultStripHeight));
  }

  if (cell.mode === "vertical") {
    return Math.ceil(images.reduce((sum, image) => sum + getImageHeightAtWidth(image, cellWidth), 0));
  }

  if (cell.mode === "horizontal") {
    const partWidth = cellWidth / images.length;
    return Math.ceil(Math.max(...images.map((image) => getImageHeightAtWidth(image, partWidth))));
  }

  const gridColumns = Math.ceil(Math.sqrt(images.length));
  const gridRows = Math.ceil(images.length / gridColumns);
  const partWidth = cellWidth / gridColumns;
  const tallest = Math.max(...images.map((image) => getImageHeightAtWidth(image, partWidth)));
  return Math.ceil(tallest * gridRows);
}

function getRowContentHeight(row) {
  if (!row?.cells?.length) return 80;
  return Math.max(80, ...row.cells.map(getCellContentHeight));
}

function setRowsToContentHeight() {
  normalizeRows();
  state.rows.forEach((row) => {
    row.height = getRowContentHeight(row);
  });
}

function syncRowHeightInputs() {
  document.querySelectorAll('[data-action="row-height"]').forEach((input) => {
    const row = state.rows[Number(input.dataset.row)];
    if (row) input.value = row.height;
  });
}

function getCalibrationImageBox() {
  const image = getCalibrationImage();
  const previewWidth = el.calibrationPreview.clientWidth;
  const previewHeight = el.calibrationPreview.clientHeight;

  if (!image || !previewWidth || !previewHeight) {
    return { left: 0, top: 0, width: previewWidth, height: previewHeight };
  }

  const width = previewWidth;
  const height = previewWidth / (image.width / image.height);
  return {
    left: 0,
    top: (previewHeight - height) / 2,
    width,
    height,
  };
}

function updateCalibrationFromPointer(event) {
  if (!state.images.length) return;

  const rect = el.calibrationPreview.getBoundingClientRect();
  const imageBox = getCalibrationImageBox();
  const localY = event.clientY - rect.top;
  const splitPercent = ((localY - imageBox.top) / imageBox.height) * 100;

  state.settings.splitPercent = clamp(splitPercent, 5, 99);
  syncSettingsInputs();
  renderCalibration();
}

function drawImageInRect(image, x, y, w, h, fit, focusX, focusY) {
  if (!image?.element || w <= 0 || h <= 0) return;

  const img = image.element;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const targetRatio = w / h;
  const imageRatio = iw / ih;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  let dx = x;
  let dy = y;
  let dw = w;
  let dh = h;

  if (fit === "contain") {
    const scale = Math.min(w / iw, h / ih);
    dw = iw * scale;
    dh = ih * scale;
    dx = x + (w - dw) / 2;
    dy = y + (h - dh) / 2;
  } else if (imageRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) * (focusX / 100);
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) * (focusY / 100);
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawImageContentInRect(image, x, y, w, h, sourceCrop, focusX) {
  if (!image?.element || w <= 0 || h <= 0) return;

  const img = image.element;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const bandH = clamp(Math.round(ih * ((Number(sourceCrop) || state.settings.defaultSourceCrop) / 100)), 1, ih - 1);
  const contentH = ih - bandH;
  const targetRatio = w / h;
  const contentRatio = iw / contentH;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = contentH;
  let dx = x;
  let dy = y;
  let dw = w;
  let dh = h;

  if (contentRatio > targetRatio) {
    sw = contentH * targetRatio;
    sx = (iw - sw) * (focusX / 100);
  } else {
    const scale = Math.min(w / iw, h / contentH);
    dw = iw * scale;
    dh = contentH * scale;
    dx = x + (w - dw) / 2;
    dy = y + (h - dh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh + SEAM_OVERLAP);
}

function drawSubtitleStrip(image, x, y, w, h, sourceCrop, focusX) {
  if (!image?.element || w <= 0 || h <= 0) return;

  const img = image.element;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const bandH = clamp(Math.round(ih * (sourceCrop / 100)), 1, ih);
  const targetRatio = w / h;
  const bandRatio = iw / bandH;

  let sx = 0;
  let sy = ih - bandH;
  let sw = iw;
  let sh = bandH;

  if (bandRatio > targetRatio) {
    sw = bandH * targetRatio;
    sx = (iw - sw) * (focusX / 100);
  } else if (bandRatio < targetRatio) {
    sh = iw / targetRatio;
    sy = ih - sh;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h + SEAM_OVERLAP);
}

function drawEmptyCell(x, y, w, h) {
  if (state.settings.emptyFill === "transparent") {
    ctx.clearRect(x, y, w, h);
    return;
  }

  ctx.fillStyle = state.settings.emptyColor || state.settings.background;
  ctx.fillRect(x, y, w, h);
}

function drawBackgroundGap(x, y, w, h) {
  if (h <= 0) return;
  if (state.settings.emptyFill === "transparent") {
    ctx.clearRect(x, y, w, h);
    return;
  }

  ctx.fillStyle = state.settings.background;
  ctx.fillRect(x, y, w, h);
}

function drawStackCell(cell, images, x, y, w, h, fit, focusX, focusY) {
  if (!images.length) {
    drawImageInRect(images[0], x, y, w, h, fit, focusX, focusY);
    return;
  }

  const cellTop = Math.round(y);
  const cellBottom = Math.round(y + h);
  const cellHeight = Math.max(1, cellBottom - cellTop);
  const stripHeight = clamp(Number(cell.stripHeight) || 96, 1, cellHeight);
  const effective = Math.max(1, Math.min(stripHeight, Math.floor(cellHeight / images.length)));
  const baseHeight = Math.max(1, getImageContentHeightAtWidth(images[0], w, Number(cell.sourceCrop) || state.settings.defaultSourceCrop));
  const imageAreaHeight =
    state.settings.stackGapFill === "background"
      ? Math.min(Math.round(baseHeight), Math.max(1, cellHeight - effective * images.length))
      : Math.max(1, cellHeight - effective * images.length);
  const contentBottom = Math.min(cellBottom, cellTop + Math.round(imageAreaHeight));
  const stripStackBottom = Math.min(cellBottom, contentBottom + effective * images.length);

  drawImageContentInRect(images[0], x, cellTop, w, contentBottom - cellTop, Number(cell.sourceCrop) || state.settings.defaultSourceCrop, focusX);
  images.forEach((image, index) => {
    const slotY = contentBottom + effective * index;
    const slotBottom =
      index === images.length - 1 && state.settings.stackGapFill !== "background"
        ? cellBottom
        : Math.min(stripStackBottom, contentBottom + effective * (index + 1));
    drawSubtitleStrip(image, x, slotY, w, Math.max(1, slotBottom - slotY), Number(cell.sourceCrop) || state.settings.defaultSourceCrop, focusX);
  });

  if (state.settings.stackGapFill === "background") {
    drawBackgroundGap(x, stripStackBottom, w, cellBottom - stripStackBottom);
  }
}

function drawCell(cell, x, y, w, h) {
  const images = parseRefs(cell.refs);
  if (!images.length) {
    drawEmptyCell(x, y, w, h);
    return;
  }

  ctx.fillStyle = state.settings.background;
  ctx.fillRect(x, y, w, h);

  const fit = cell.fit === "default" ? state.settings.defaultFit : cell.fit;
  const focusX = Number(cell.focusX) || 50;
  const focusY = Number(cell.focusY) || 50;

  if (cell.mode === "stack") {
    drawStackCell(cell, images, x, y, w, h, fit, focusX, focusY);
    return;
  }

  if (cell.mode === "vertical") {
    const partHeight = h / images.length;
    images.forEach((image, index) => {
      drawImageInRect(image, x, y + partHeight * index, w, partHeight, fit, focusX, focusY);
    });
    return;
  }

  if (cell.mode === "horizontal") {
    const partWidth = w / images.length;
    images.forEach((image, index) => {
      drawImageInRect(image, x + partWidth * index, y, partWidth, h, fit, focusX, focusY);
    });
    return;
  }

  const columns = Math.ceil(Math.sqrt(images.length));
  const rows = Math.ceil(images.length / columns);
  const partWidth = w / columns;
  const partHeight = h / rows;
  images.forEach((image, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    drawImageInRect(image, x + col * partWidth, y + row * partHeight, partWidth, partHeight, fit, focusX, focusY);
  });
}

function updatePreviewScale() {
  const fit = el.previewStage.classList.contains("fit");
  const zoom = clamp(Number(state.preview.zoom) || 1, 0.25, 4);
  state.preview.zoom = zoom;
  el.zoomLevel.textContent = `${Math.round(zoom * 100)}%`;
  el.fitPreviewBtn.textContent = fit ? "实际大小" : "适合窗口";
  el.outputCanvas.style.height = "auto";

  if (fit) {
    el.outputCanvas.style.width = `${zoom * 100}%`;
    return;
  }

  el.outputCanvas.style.width = `${Math.max(1, Math.round(el.outputCanvas.width * zoom))}px`;
}

function setPreviewZoom(value) {
  state.preview.zoom = clamp(value, 0.25, 4);
  updatePreviewScale();
}

function updateLayoutToggle() {
  const collapsed = el.workspace.classList.contains("layout-collapsed");
  el.toggleLayoutBtn.textContent = collapsed ? "▶" : "◀";
  el.toggleLayoutBtn.title = collapsed ? "展开详细布局" : "折叠详细布局";
  el.toggleLayoutBtn.setAttribute("aria-label", el.toggleLayoutBtn.title);
}

function renderCanvas() {
  normalizeRows();

  const width = clamp(Number(state.settings.outputWidth) || 1536, 480, 20000);
  const gap = clamp(Number(state.settings.gap) || 0, 0, 200);
  const totalHeight = state.rows.reduce((sum, row) => sum + Math.round(Number(row.height || 0)), 0) + gap * Math.max(0, state.rows.length - 1);
  const height = Math.max(1, Math.round(totalHeight));

  el.outputCanvas.width = Math.round(width);
  el.outputCanvas.height = height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = state.settings.background;
  ctx.fillRect(0, 0, width, height);

  const columns = state.settings.columns;
  const cellWidth = getCellWidth();
  let y = 0;

  state.rows.forEach((row) => {
    const rowHeight = Math.round(Math.max(80, Number(row.height) || 432));
    row.cells.forEach((cell, colIndex) => {
      const x = colIndex * (cellWidth + gap);
      drawCell(cell, x, y, cellWidth, rowHeight);
    });
    y += rowHeight + gap;
  });

  el.canvasMeta.textContent = `${Math.round(width)} × ${height}`;
  updatePreviewScale();
}

function scheduleRender() {
  renderCanvas();
}

function renderImageList() {
  el.imageList.innerHTML = "";
  el.imageList.classList.toggle("empty", state.images.length === 0);

  if (!state.images.length) {
    el.imageList.textContent = "还没有截图";
    return;
  }

  state.images.forEach((image, index) => {
    const item = document.createElement("div");
    item.className = "thumb";
    item.title = image.name;
    item.innerHTML = `
      <img src="${image.url}" alt="" />
      <b>${index + 1}</b>
      <span>${escapeHtml(image.name)}</span>
    `;
    el.imageList.appendChild(item);
  });
}

function renderCalibration() {
  const current = clamp(Number(state.settings.calibrationImage) || 1, 1, Math.max(1, state.images.length));
  el.calibrationImage.innerHTML = "";

  if (!state.images.length) {
    const option = document.createElement("option");
    option.value = "1";
    option.textContent = "暂无截图";
    el.calibrationImage.appendChild(option);
    el.calibrationPreview.classList.remove("has-image");
    el.calibrationImg.removeAttribute("src");
    el.calibrationPreview.style.removeProperty("background-image");
    el.calibrationPreview.style.removeProperty("--calibration-height");
  } else {
    state.images.forEach((image, index) => {
      const option = document.createElement("option");
      option.value = String(index + 1);
      option.textContent = `${index + 1}. ${image.name}`;
      option.selected = index + 1 === current;
      el.calibrationImage.appendChild(option);
    });

    const image = getCalibrationImage();
    const previewWidth = el.calibrationPreview.clientWidth || 1;
    const previewHeight = Math.max(120, Math.round(previewWidth * (image.height / image.width)));
    el.calibrationPreview.classList.add("has-image");
    el.calibrationImg.src = image.url;
    el.calibrationPreview.style.backgroundImage = `url("${image.url}")`;
    el.calibrationPreview.style.setProperty("--calibration-height", `${previewHeight}px`);
  }

  state.settings.splitPercent = clamp(Number(state.settings.splitPercent) || 76, 5, 99);
  el.splitPercent.value = state.settings.splitPercent;
  const imageBox = getCalibrationImageBox();
  const splitY = imageBox.top + imageBox.height * (state.settings.splitPercent / 100);
  el.calibrationPreview.style.setProperty("--image-left", `${imageBox.left}px`);
  el.calibrationPreview.style.setProperty("--image-width", `${imageBox.width}px`);
  el.calibrationPreview.style.setProperty("--split-y", `${splitY}px`);

  const values = getCalibrationValues();
  el.calibrationMeta.textContent = `源底部 ${values.sourceCrop.toFixed(1)}%，建议字幕条高 ${values.stripHeight}px`;
}

function renderRowsEditor() {
  normalizeRows();
  el.rowsEditor.innerHTML = "";
  const template = document.createDocumentFragment();

  state.rows.forEach((row, rowIndex) => {
    const rowCard = document.createElement("article");
    rowCard.className = "row-card";

    const tools = document.createElement("div");
    tools.className = "row-tools";
    tools.innerHTML = `
      <h3>第 ${rowIndex + 1} 行</h3>
      <label>
        <span>行高</span>
        <input data-action="row-height" data-row="${rowIndex}" type="number" min="80" max="20000" step="8" value="${row.height}" />
      </label>
      <button data-action="duplicate-row" data-row="${rowIndex}" type="button">复制</button>
      <button data-action="remove-row" data-row="${rowIndex}" class="danger" type="button">删除</button>
    `;

    const cellGrid = document.createElement("div");
    cellGrid.className = "cell-grid";
    cellGrid.style.gridTemplateColumns = `repeat(${state.settings.columns}, minmax(0, 1fr))`;

    row.cells.forEach((cell, cellIndex) => {
      const images = parseRefs(cell.refs);
      const preview = images[0]?.url
        ? `<img src="${images[0].url}" alt="" />`
        : `<em>${rowIndex + 1}-${cellIndex + 1}</em>`;
      const item = document.createElement("div");
      item.className = "cell";
      item.innerHTML = `
        <div class="cell-preview">${preview}</div>
        <div class="cell-fields">
          <label>
            <span>截图编号</span>
            <input data-action="cell-refs" data-row="${rowIndex}" data-cell="${cellIndex}" type="text" value="${escapeHtml(cell.refs)}" placeholder="1,2,3" />
          </label>
          <label>
            <span>模式</span>
            <select data-action="cell-mode" data-row="${rowIndex}" data-cell="${cellIndex}">
              <option value="stack"${cell.mode === "stack" ? " selected" : ""}>字幕堆叠</option>
              <option value="vertical"${cell.mode === "vertical" ? " selected" : ""}>纵向切分</option>
              <option value="horizontal"${cell.mode === "horizontal" ? " selected" : ""}>横向切分</option>
              <option value="grid"${cell.mode === "grid" ? " selected" : ""}>宫格切分</option>
            </select>
          </label>
          <label>
            <span>适配</span>
            <select data-action="cell-fit" data-row="${rowIndex}" data-cell="${cellIndex}">
              <option value="default"${cell.fit === "default" ? " selected" : ""}>跟随全局</option>
              <option value="cover"${cell.fit === "cover" ? " selected" : ""}>填满裁切</option>
              <option value="contain"${cell.fit === "contain" ? " selected" : ""}>完整留边</option>
            </select>
          </label>
          <details>
            <summary>字幕和裁切</summary>
            <div class="advanced-fields">
              <label>
                <span>字幕条高</span>
                <input data-action="strip-height" data-row="${rowIndex}" data-cell="${cellIndex}" type="number" min="1" max="1200" step="1" value="${cell.stripHeight}" />
              </label>
              <label>
                <span>源底部%</span>
                <input data-action="source-crop" data-row="${rowIndex}" data-cell="${cellIndex}" type="number" min="1" max="95" step="0.1" value="${cell.sourceCrop}" />
              </label>
              <label>
                <span>水平焦点</span>
                <input data-action="focus-x" data-row="${rowIndex}" data-cell="${cellIndex}" type="range" min="0" max="100" step="1" value="${cell.focusX}" />
              </label>
              <label>
                <span>垂直焦点</span>
                <input data-action="focus-y" data-row="${rowIndex}" data-cell="${cellIndex}" type="range" min="0" max="100" step="1" value="${cell.focusY}" />
              </label>
            </div>
          </details>
        </div>
      `;
      cellGrid.appendChild(item);
    });

    rowCard.append(tools, cellGrid);
    template.appendChild(rowCard);
  });

  el.rowsEditor.appendChild(template);
}

function renderAll() {
  renderImageList();
  renderCalibration();
  renderRowsEditor();
  scheduleRender();
}

async function loadImageFile(file) {
  const url = URL.createObjectURL(file);
  const element = new Image();
  await new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = () => reject(new Error(`无法读取图片：${file.name}`));
    element.src = url;
  }).catch((error) => {
    URL.revokeObjectURL(url);
    throw error;
  });

  return {
    name: file.name,
    url,
    element,
    width: element.naturalWidth,
    height: element.naturalHeight,
  };
}

function applySettingsFromInputs() {
  state.settings.outputWidth = Number(el.outputWidth.value);
  state.settings.columns = clamp(Number(el.columns.value) || 2, 1, 6);
  state.settings.gap = Number(el.gap.value);
  state.settings.background = el.background.value;
  state.settings.emptyFill = el.emptyFill.value;
  state.settings.emptyColor = el.emptyColor.value;
  state.settings.stackGapFill = el.stackGapFill.value;
  state.settings.defaultFit = el.defaultFit.value;
  state.settings.exportType = el.exportType.value;
  state.settings.calibrationImage = Number(el.calibrationImage.value) || 1;
  state.settings.splitPercent = clamp(Number(el.splitPercent.value) || 76, 5, 99);
  state.settings.groupSizes = el.groupSize.value.trim() || "3";
  normalizeRows();
}

function syncSettingsInputs() {
  el.outputWidth.value = state.settings.outputWidth;
  el.columns.value = state.settings.columns;
  el.groupSize.value = state.settings.groupSizes || "3";
  el.gap.value = state.settings.gap;
  el.background.value = state.settings.background;
  el.emptyFill.value = state.settings.emptyFill;
  el.emptyColor.value = state.settings.emptyColor;
  el.stackGapFill.value = state.settings.stackGapFill || "stretch";
  el.defaultFit.value = state.settings.defaultFit;
  el.exportType.value = state.settings.exportType;
  state.settings.splitPercent = clamp(Number(state.settings.splitPercent) || 76, 5, 99);
  el.splitPercent.value = state.settings.splitPercent;
}

function getGroupSizePattern() {
  const sizes = String(el.groupSize.value || state.settings.groupSizes || "3")
    .split(/[,\s，、]+/)
    .map((part) => clamp(Number.parseInt(part, 10) || 0, 0, 12))
    .filter((size) => size > 0);

  return sizes.length ? sizes : [3];
}

function getGroupSizeForCell(pattern, index) {
  return pattern[Math.min(index, pattern.length - 1)] || 3;
}

function fillGroupedCells() {
  state.settings.groupSizes = el.groupSize.value.trim() || "3";
  const pattern = getGroupSizePattern();
  const groups = [];
  let imageIndex = 1;
  let cellIndex = 0;

  while (imageIndex <= state.images.length) {
    const groupSize = getGroupSizeForCell(pattern, cellIndex);
    const count = Math.min(groupSize, state.images.length - imageIndex + 1);
    groups.push(Array.from({ length: count }, (_, offset) => imageIndex + offset).join(","));
    imageIndex += count;
    cellIndex += 1;
  }

  const columns = state.settings.columns;
  const rowCount = Math.max(1, Math.ceil(groups.length / columns));
  state.rows = Array.from({ length: rowCount }, (_, rowIndex) => {
    const row = makeRow(rowIndex);
    row.height = 520;
    row.cells = row.cells.map((cell, cellIndex) => {
      const group = groups[rowIndex * columns + cellIndex] || "";
      return { ...cell, refs: group, mode: "stack" };
    });
    return row;
  });
  setRowsToContentHeight();
}

function updateBoard() {
  applySettingsFromInputs();
  const values = getCalibrationValues();
  state.settings.defaultSourceCrop = Number(values.sourceCrop.toFixed(1));
  state.settings.defaultStripHeight = values.stripHeight;
  if (state.images.length) {
    fillGroupedCells();
  } else {
    setRowsToContentHeight();
  }
  renderAll();
}

function downloadCanvas(targetWidth = el.outputCanvas.width, targetHeight = el.outputCanvas.height) {
  renderCanvas();
  const type = state.settings.exportType;
  const extension = type === "image/jpeg" ? "jpg" : "png";
  const width = clamp(Math.round(Number(targetWidth) || el.outputCanvas.width), 1, 40000);
  const height = clamp(Math.round(Number(targetHeight) || el.outputCanvas.height), 1, 40000);
  let canvas = el.outputCanvas;

  if (width !== el.outputCanvas.width || height !== el.outputCanvas.height) {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const exportCtx = canvas.getContext("2d");
    if (type === "image/jpeg") {
      exportCtx.fillStyle = state.settings.background || "#ffffff";
      exportCtx.fillRect(0, 0, width, height);
    }
    exportCtx.drawImage(el.outputCanvas, 0, 0, width, height);
  }

  canvas.toBlob(
    (blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `screenshot-board-${width}x${height}-${Date.now()}.${extension}`;
      link.click();
      URL.revokeObjectURL(url);
    },
    type,
    0.94
  );
}

function setExportInputs(width, height) {
  syncingExportInputs = true;
  el.exportWidth.value = Math.max(1, Math.round(width));
  el.exportHeight.value = Math.max(1, Math.round(height));
  syncingExportInputs = false;
}

function openExportDialog() {
  renderCanvas();
  const width = el.outputCanvas.width;
  const height = el.outputCanvas.height;
  exportAspectRatio = width / Math.max(1, height);
  el.exportSourceSize.textContent = `当前尺寸 ${width} × ${height}`;
  el.exportScale.value = "1";
  el.exportKeepRatio.checked = true;
  setExportInputs(width, height);

  if (typeof el.exportDialog.showModal === "function") {
    el.exportDialog.showModal();
  } else {
    downloadCanvas(width, height);
  }
}

function syncExportWidth() {
  if (syncingExportInputs) return;
  el.exportScale.value = "custom";
  if (!el.exportKeepRatio.checked) return;
  const height = Math.max(1, Math.round((Number(el.exportWidth.value) || 1) / exportAspectRatio));
  setExportInputs(el.exportWidth.value, height);
}

function syncExportHeight() {
  if (syncingExportInputs) return;
  el.exportScale.value = "custom";
  if (!el.exportKeepRatio.checked) return;
  const width = Math.max(1, Math.round((Number(el.exportHeight.value) || 1) * exportAspectRatio));
  setExportInputs(width, el.exportHeight.value);
}

function applyExportScale() {
  const scale = Number(el.exportScale.value);
  if (!Number.isFinite(scale) || scale <= 0) return;
  setExportInputs(el.outputCanvas.width * scale, el.outputCanvas.height * scale);
}

function exportConfig() {
  const config = {
    version: 2,
    settings: state.settings,
    rows: state.rows,
  };
  const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `screenshot-board-layout-${Date.now()}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function importConfig(file) {
  const text = await file.text();
  const config = JSON.parse(text);
  if (!config?.settings || !Array.isArray(config.rows)) {
    throw new Error("配置格式不正确");
  }

  state.settings = {
    ...state.settings,
    ...config.settings,
    columns: clamp(Number(config.settings.columns) || 2, 1, 6),
  };
  state.rows = config.rows.map((row) => ({
    height: clamp(Number(row.height) || 432, 80, 20000),
    cells: Array.from({ length: state.settings.columns }, (_, cellIndex) => normalizeCell(row.cells?.[cellIndex] || {})),
  }));
  if (!state.rows.length) state.rows = [makeRow(0)];
  syncSettingsInputs();
  renderAll();
}

function resetLayout() {
  state.rows = [makeRow(0), makeRow(1), makeRow(2)];
  state.rows[0].height = 432;
  state.rows[1].height = 520;
  state.rows[2].height = 432;
  renderAll();
}

el.fileInput.addEventListener("change", async (event) => {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  try {
    const loaded = await Promise.all(files.map(loadImageFile));
    state.images = state.images.concat(loaded);
    state.settings.calibrationImage = 1;
    renderAll();
  } catch (error) {
    alert(error.message || "图片读取失败");
  } finally {
    event.target.value = "";
  }
});

[el.outputWidth, el.columns, el.gap, el.background, el.emptyFill, el.emptyColor, el.stackGapFill, el.defaultFit, el.exportType].forEach((input) => {
  input.addEventListener("input", () => {
    applySettingsFromInputs();
    if ([el.outputWidth, el.columns, el.gap].includes(input)) {
      setRowsToContentHeight();
    }
    renderCalibration();
    renderRowsEditor();
    scheduleRender();
  });
});

el.groupSize.addEventListener("input", () => {
  state.settings.groupSizes = el.groupSize.value.trim() || "3";
});

el.clearImagesBtn.addEventListener("click", () => {
  state.images.forEach((image) => URL.revokeObjectURL(image.url));
  state.images = [];
  state.settings.calibrationImage = 1;
  renderAll();
});

el.calibrationImage.addEventListener("input", () => {
  applySettingsFromInputs();
  renderCalibration();
});

el.splitPercent.addEventListener("input", () => {
  applySettingsFromInputs();
  renderCalibration();
});

el.calibrationPreview.addEventListener("pointerdown", (event) => {
  if (!state.images.length) return;
  el.calibrationPreview.setPointerCapture(event.pointerId);
  updateCalibrationFromPointer(event);
});

el.calibrationPreview.addEventListener("pointermove", (event) => {
  if (!el.calibrationPreview.hasPointerCapture(event.pointerId)) return;
  updateCalibrationFromPointer(event);
});

el.updateBoardBtn.addEventListener("click", updateBoard);

el.addRowBtn.addEventListener("click", () => {
  state.rows.push(makeRow(state.rows.length));
  renderAll();
});

el.toggleLayoutBtn.addEventListener("click", () => {
  el.workspace.classList.toggle("layout-collapsed");
  updateLayoutToggle();
});

el.resetBtn.addEventListener("click", resetLayout);
el.exportBtn.addEventListener("click", openExportDialog);
el.saveConfigBtn.addEventListener("click", exportConfig);
el.fitPreviewBtn.addEventListener("click", () => {
  el.previewStage.classList.toggle("fit");
  state.preview.zoom = 1;
  updatePreviewScale();
});
el.zoomOutBtn.addEventListener("click", () => setPreviewZoom(state.preview.zoom - 0.25));
el.zoomInBtn.addEventListener("click", () => setPreviewZoom(state.preview.zoom + 0.25));

el.cancelExportBtn.addEventListener("click", () => el.exportDialog.close());
el.directExportBtn.addEventListener("click", () => {
  downloadCanvas();
  el.exportDialog.close();
});
el.exportForm.addEventListener("submit", (event) => {
  event.preventDefault();
  downloadCanvas(el.exportWidth.value, el.exportHeight.value);
  el.exportDialog.close();
});
el.exportWidth.addEventListener("input", syncExportWidth);
el.exportHeight.addEventListener("input", syncExportHeight);
el.exportScale.addEventListener("change", applyExportScale);

el.loadConfigInput.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    await importConfig(file);
  } catch (error) {
    alert(error.message || "配置导入失败");
  } finally {
    event.target.value = "";
  }
});

el.rowsEditor.addEventListener("input", (event) => {
  const target = event.target;
  const action = target.dataset.action;
  if (!action) return;

  const rowIndex = Number(target.dataset.row);
  const cellIndex = Number(target.dataset.cell);
  const row = state.rows[rowIndex];
  const cell = row?.cells?.[cellIndex];

  if (action === "row-height") row.height = clamp(Number(target.value) || 432, 80, 20000);
  if (action === "cell-refs" && cell) cell.refs = target.value;
  if (action === "cell-mode" && cell) cell.mode = target.value;
  if (action === "cell-fit" && cell) cell.fit = target.value;
  if (action === "strip-height" && cell) cell.stripHeight = clamp(Number(target.value) || 96, 1, 1200);
  if (action === "source-crop" && cell) cell.sourceCrop = clamp(Number(target.value) || 24, 1, 95);
  if (action === "focus-x" && cell) cell.focusX = clamp(Number(target.value) || 50, 0, 100);
  if (action === "focus-y" && cell) cell.focusY = clamp(Number(target.value) || 50, 0, 100);

  if (["cell-refs", "cell-mode", "strip-height", "source-crop"].includes(action)) {
    setRowsToContentHeight();
    syncRowHeightInputs();
  }
  scheduleRender();
});

el.rowsEditor.addEventListener("change", (event) => {
  const action = event.target.dataset.action;
  if (["cell-mode", "cell-fit", "cell-refs"].includes(action)) {
    if (["cell-mode", "cell-refs"].includes(action)) {
      setRowsToContentHeight();
    }
    renderRowsEditor();
    scheduleRender();
  }
});

el.rowsEditor.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const rowIndex = Number(button.dataset.row);
  const action = button.dataset.action;

  if (action === "duplicate-row") {
    state.rows.splice(rowIndex + 1, 0, JSON.parse(JSON.stringify(state.rows[rowIndex])));
  }

  if (action === "remove-row") {
    state.rows.splice(rowIndex, 1);
    if (!state.rows.length) state.rows.push(makeRow(0));
  }

  renderAll();
});

syncSettingsInputs();
updateLayoutToggle();
resetLayout();
