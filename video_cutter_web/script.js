import { FFmpeg } from "https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js";
import { fetchFile, toBlobURL } from "https://unpkg.com/@ffmpeg/util@0.12.1/dist/esm/index.js";

const fileInput = document.getElementById("fileInput");
const clipList = document.getElementById("clipList");
const exportButton = document.getElementById("exportButton");
const status = document.getElementById("status");
const downloadLink = document.getElementById("downloadLink");

let clips = [];
let nextId = 1;
let ffmpeg = null;

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

async function loadFFmpeg() {
  if (ffmpeg) return ffmpeg;

  status.textContent = "エンジンを読み込み中...";
  ffmpeg = new FFmpeg();
  ffmpeg.on("progress", ({ progress }) => {
    status.textContent = `処理中... ${Math.round(progress * 100)}%`;
  });

  const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";
  await ffmpeg.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
  });

  status.textContent = "";
  return ffmpeg;
}

function updateExportState() {
  const hasClips = clips.length > 0;
  exportButton.classList.toggle("hidden", !hasClips);
  exportButton.disabled = !hasClips;

  clips.forEach((clip, index) => {
    clip.upButton.disabled = index === 0;
    clip.downButton.disabled = index === clips.length - 1;
  });
}

function reorderDom() {
  clips.forEach((clip) => clipList.appendChild(clip.li));
  updateExportState();
}

function moveClip(id, direction) {
  const index = clips.findIndex((c) => c.id === id);
  const target = index + direction;
  if (target < 0 || target >= clips.length) return;
  [clips[index], clips[target]] = [clips[target], clips[index]];
  reorderDom();
}

function removeClip(id) {
  const index = clips.findIndex((c) => c.id === id);
  if (index === -1) return;
  const [clip] = clips.splice(index, 1);
  clip.li.remove();
  URL.revokeObjectURL(clip.url);
  updateExportState();
}

function createClip(file) {
  const clip = {
    id: nextId++,
    file,
    url: URL.createObjectURL(file),
    duration: 0,
    start: 0,
    end: 0,
  };

  const li = document.createElement("li");
  li.className = "clip";

  const video = document.createElement("video");
  video.className = "clip-preview";
  video.src = clip.url;
  video.controls = true;

  const controls = document.createElement("div");
  controls.className = "clip-controls";

  const name = document.createElement("div");
  name.className = "clip-name";
  name.textContent = file.name;

  const startRow = document.createElement("div");
  startRow.className = "range-row";
  const startLabel = document.createElement("label");
  const startSpan = document.createElement("span");
  startSpan.textContent = "0:00";
  startLabel.append("開始: ", startSpan);
  const startRange = document.createElement("input");
  startRange.type = "range";
  startRange.min = "0";
  startRange.step = "0.1";
  startRange.value = "0";
  startRow.append(startLabel, startRange);

  const endRow = document.createElement("div");
  endRow.className = "range-row";
  const endLabel = document.createElement("label");
  const endSpan = document.createElement("span");
  endSpan.textContent = "0:00";
  endLabel.append("終了: ", endSpan);
  const endRange = document.createElement("input");
  endRange.type = "range";
  endRange.min = "0";
  endRange.step = "0.1";
  endRange.value = "0";
  endRow.append(endLabel, endRange);

  const actions = document.createElement("div");
  actions.className = "clip-actions";
  const upButton = document.createElement("button");
  upButton.textContent = "↑";
  const downButton = document.createElement("button");
  downButton.textContent = "↓";
  const removeButton = document.createElement("button");
  removeButton.textContent = "削除";
  actions.append(upButton, downButton, removeButton);

  controls.append(name, startRow, endRow, actions);
  li.append(video, controls);

  video.addEventListener(
    "loadedmetadata",
    () => {
      clip.duration = video.duration;
      clip.end = video.duration;
      startRange.max = String(video.duration);
      endRange.max = String(video.duration);
      endRange.value = String(video.duration);
      endSpan.textContent = formatTime(video.duration);
    },
    { once: true }
  );

  startRange.addEventListener("input", () => {
    let value = parseFloat(startRange.value);
    if (value >= clip.end) value = Math.max(0, clip.end - 0.1);
    clip.start = value;
    startRange.value = String(value);
    startSpan.textContent = formatTime(value);
    video.currentTime = value;
  });

  endRange.addEventListener("input", () => {
    let value = parseFloat(endRange.value);
    if (value <= clip.start) {
      value = Math.min(clip.duration, clip.start + 0.1);
    }
    clip.end = value;
    endRange.value = String(value);
    endSpan.textContent = formatTime(value);
    video.currentTime = value;
  });

  upButton.addEventListener("click", () => moveClip(clip.id, -1));
  downButton.addEventListener("click", () => moveClip(clip.id, 1));
  removeButton.addEventListener("click", () => removeClip(clip.id));

  clip.li = li;
  clip.upButton = upButton;
  clip.downButton = downButton;

  return clip;
}

fileInput.addEventListener("change", () => {
  const files = Array.from(fileInput.files);
  fileInput.value = "";
  if (files.length === 0) return;

  downloadLink.classList.add("hidden");
  status.textContent = "";

  for (const file of files) {
    const clip = createClip(file);
    clips.push(clip);
    clipList.appendChild(clip.li);
  }

  updateExportState();
});

async function exportSingleClip(engine, clip) {
  const ext = clip.file.name.match(/\.[^.]+$/)?.[0] ?? ".mp4";
  const inputName = `input0${ext}`;
  const outputName = "output.mp4";

  status.textContent = "動画を読み込み中...";
  await engine.writeFile(inputName, await fetchFile(clip.file));

  status.textContent = "カット処理中...";
  await engine.exec([
    "-i", inputName,
    "-ss", String(clip.start),
    "-to", String(clip.end),
    "-c", "copy",
    outputName,
  ]);

  return outputName;
}

async function exportMergedClips(engine, allClips) {
  const inputNames = [];

  for (let i = 0; i < allClips.length; i++) {
    const clip = allClips[i];
    const ext = clip.file.name.match(/\.[^.]+$/)?.[0] ?? ".mp4";
    const inputName = `input${i}${ext}`;
    status.textContent = `動画を読み込み中... (${i + 1}/${allClips.length})`;
    await engine.writeFile(inputName, await fetchFile(clip.file));
    inputNames.push(inputName);
  }

  const args = [];
  inputNames.forEach((name) => args.push("-i", name));

  let filter = "";
  let concatInputs = "";
  allClips.forEach((clip, i) => {
    filter += `[${i}:v]trim=start=${clip.start}:end=${clip.end},setpts=PTS-STARTPTS[v${i}];`;
    filter += `[${i}:a]atrim=start=${clip.start}:end=${clip.end},asetpts=PTS-STARTPTS[a${i}];`;
    concatInputs += `[v${i}][a${i}]`;
  });
  filter += `${concatInputs}concat=n=${allClips.length}:v=1:a=1[outv][outa]`;

  const outputName = "output.mp4";
  args.push("-filter_complex", filter, "-map", "[outv]", "-map", "[outa]", outputName);

  status.textContent = "結合・書き出し中...";
  await engine.exec(args);

  return outputName;
}

exportButton.addEventListener("click", async () => {
  if (clips.length === 0) return;

  exportButton.disabled = true;
  downloadLink.classList.add("hidden");

  try {
    const engine = await loadFFmpeg();
    const outputName =
      clips.length === 1
        ? await exportSingleClip(engine, clips[0])
        : await exportMergedClips(engine, clips);

    const data = await engine.readFile(outputName);
    const blob = new Blob([data.buffer], { type: "video/mp4" });
    downloadLink.href = URL.createObjectURL(blob);
    downloadLink.classList.remove("hidden");
    status.textContent = "完了しました。";
  } catch (err) {
    console.error(err);
    status.textContent = "エラーが発生しました: " + err.message;
  } finally {
    exportButton.disabled = false;
  }
});
