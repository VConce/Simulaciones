import { MAX_LEVEL, transition, hydrogen, colorAt } from "./model.js";
import { graphDimensions, drawEnergy, drawSpectrum } from "./plots.js";
import { vega } from "./vega.js";

const byId = id => document.getElementById(id);
const canvas = byId("spectrum");
const ranges = { uv: [88, 402], visible: [380, 780], ir: [780, 1960] };
const limits = [85, 24000];
const initial = byId("initial");
const final = byId("final");
const rangeButtons = [...byId("ranges").querySelectorAll("button")];
const balmer = [...byId("balmer").querySelectorAll("button")];
const pointers = new Map();
const motion = matchMedia("(prefers-reduced-motion: reduce)");

let emission = true;
let selected = transition(3, 2);
let view = ranges.visible.slice();
let cursor = null;
let gesture = null;
let animation = null;
let frameId = 0;

function options(control, values, active) {
  control.replaceChildren(...values.map(n => new Option(`n = ${n}`, n, false, n === active)));
}

function levels(from, to) {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

function selectTransition(from, to) {
  cancelAnimationFrame(frameId);
  animation = null;
  selected = transition(from, to);
  options(initial, emission ? levels(2, MAX_LEVEL) : levels(1, MAX_LEVEL - 1), from);
  options(final, emission ? levels(1, from - 1) : levels(from + 1, MAX_LEVEL), to);
  byId("emission").setAttribute("aria-pressed", emission);
  byId("absorption").setAttribute("aria-pressed", !emission);
  for (const button of balmer) {
    button.setAttribute("aria-pressed", selected.lower === 2 && selected.upper === Number(button.dataset.upper));
  }
  const label = selected.label || selected.family || selected.band;
  byId("transition").textContent = `n = ${from} → n = ${to} · ${label}${selected.family ? ` · ${selected.band}` : ""}`;
  byId("wave").textContent = `${selected.nm.toFixed(2)} nm`;
  byId("photon").textContent = `${selected.ev.toFixed(3)} eV`;
  byId("frequency").textContent = `${(selected.hz / 1e12).toFixed(1)} THz`;
  if (selected.nm < view[0] || selected.nm > view[1]) centerLine();
  render();
}

function setMode(mode) {
  if (emission === mode) return;
  emission = mode;
  selectTransition(selected.final, selected.initial);
}

function setView(lo, hi) {
  const size = Math.min(limits[1] - limits[0], Math.max(12, hi - lo));
  const min = Math.max(limits[0], Math.min(limits[1] - size, lo));
  view = [min, min + size];
  for (const button of rangeButtons) {
    const [a,b] = ranges[button.dataset.range];
    button.setAttribute("aria-pressed", a === view[0] && b === view[1]);
  }
  render();
}

function centerLine() {
  const half = Math.max(19, selected.nm * .065);
  setView(selected.nm - half, selected.nm + half);
}

function zoom(factor, anchor, bias = .5) {
  const span = Math.max(12, Math.min(limits[1] - limits[0], (view[1] - view[0]) * factor));
  const start = anchor - bias * span;
  setView(start, start + span);
}

function zoomCenter(factor) {
  zoom(factor, (view[0] + view[1]) / 2);
}

function pan(amount) {
  setView(view[0] + amount, view[1] + amount);
}

function nearestSample(nm) {
  if (nm === null || nm < vega[0][0] || nm > vega.at(-1)[0]) return null;
  let low = 0;
  let high = vega.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (vega[middle][0] < nm) low = middle;
    else high = middle;
  }
  const nearest = nm - vega[low][0] < vega[high][0] - nm ? vega[low] : vega[high];
  return Math.abs(nm - nearest[0]) < 2 ? nearest : null;
}

function render() {
  const sample = nearestSample(cursor);
  drawEnergy(byId("energy"), selected, animation);
  drawSpectrum(canvas, { view, lines: hydrogen, selected, guides: byId("guides").checked, cursor, measured: sample, vega });
  byId("probe").textContent = cursor === null
    ? "Pulsa en el espectro para medir una longitud de onda."
    : `Cursor ${cursor.toFixed(2)} nm · ${sample ? `Vega ${sample[1].toFixed(3)} a ${sample[0].toFixed(2)} nm` : "Tramo sin datos de Vega"}`;
  byId("clear-probe").hidden = cursor === null;
  byId("coverage").textContent = `Vista ${view[0].toFixed(0)}–${view[1].toFixed(0)} nm · Las muestras de Vega abarcan ${vega[0][0].toFixed(0)}–${vega.at(-1)[0].toFixed(0)} nm.`;
}

function play() {
  cancelAnimationFrame(frameId);
  animation = 0;
  if (motion.matches) {
    animation = 1;
    drawEnergy(byId("energy"), selected, animation);
    return;
  }
  const start = performance.now();
  const tick = time => {
    animation = Math.min(1, Math.max(0, (time - start) / 720));
    drawEnergy(byId("energy"), selected, animation);
    if (animation < 1) frameId = requestAnimationFrame(tick);
  };
  frameId = requestAnimationFrame(tick);
}

function ratioAt(clientX) {
  const { left, right } = graphDimensions(canvas);
  const percent = (clientX - canvas.getBoundingClientRect().left - left) / (right - left);
  return Math.min(1, Math.max(0, percent));
}

function placeCursor(clientX) {
  cursor = view[0] + ratioAt(clientX) * (view[1] - view[0]);
  render();
}

function pinchPair() {
  const [a,b] = pointers.values();
  return { center: (a.x + b.x) / 2, distance: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)) };
}

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0 || pointers.size >= 2) return;
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 1) {
    gesture = { start: event.clientX, last: event.clientX, moved: false };
  } else {
    gesture = { pinch: pinchPair(), moved: true };
  }
});

canvas.addEventListener("pointermove", event => {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 2) {
    const next = pinchPair();
    const old = ratioAt(gesture.pinch.center);
    zoom(gesture.pinch.distance / next.distance, view[0] + old * (view[1] - view[0]), ratioAt(next.center));
    gesture.pinch = next;
  } else if (gesture.moved || Math.abs(event.clientX - gesture.start) > 5) {
    const { left, right } = graphDimensions(canvas);
    pan((gesture.last - event.clientX) * (view[1] - view[0]) / (right - left));
    gesture.last = event.clientX;
    gesture.moved = true;
  }
});

function endPointer(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (pointers.size) {
    const { x } = pointers.values().next().value;
    gesture = { start: x, last: x, moved: true };
  } else {
    if (!gesture.moved && event.type === "pointerup") placeCursor(event.clientX);
    gesture = null;
  }
}

canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("lostpointercapture", endPointer);
canvas.addEventListener("wheel", event => {
  event.preventDefault();
  const t = ratioAt(event.clientX);
  zoom(event.deltaY > 0 ? 1.18 : .85, view[0] + t * (view[1] - view[0]), t);
}, { passive: false });

canvas.addEventListener("keydown", event => {
  const delta = .12 * (view[1] - view[0]);
  switch (event.key) {
    case "+": case "=": zoomCenter(.74); break;
    case "-": zoomCenter(1.34); break;
    case "ArrowLeft": pan(-delta); break;
    case "ArrowRight": pan(delta); break;
    case "Enter":
      cursor = (view[0] + view[1]) / 2;
      render();
      break;
    case "Home": setView(...ranges.visible); break;
    default: return;
  }
  event.preventDefault();
});

byId("emission").onclick = () => setMode(true);
byId("absorption").onclick = () => setMode(false);
byId("play").onclick = play;
byId("go-line").onclick = centerLine;
byId("zoom-in").onclick = () => zoomCenter(.74);
byId("zoom-out").onclick = () => zoomCenter(1.34);
byId("reset").onclick = () => { cursor = null; setView(...ranges.visible); };
byId("guides").onchange = render;
byId("clear-probe").onclick = () => { cursor = null; render(); canvas.focus(); };
initial.onchange = () => {
  const from = Number(initial.value);
  const to = Number(final.value);
  selectTransition(from, emission ? Math.min(to, from - 1) : Math.max(to, from + 1));
};
final.onchange = () => selectTransition(Number(initial.value), Number(final.value));

for (const button of rangeButtons) {
  button.onclick = () => setView(...ranges[button.dataset.range]);
}
for (const button of balmer) {
  const n = Number(button.dataset.upper);
  const item = transition(n, 2);
  button.setAttribute("aria-label", `${item.label} · ${item.nm.toFixed(2)} nm`);
  button.style.setProperty("--chip", colorAt(item.nm));
  button.onclick = () => {
    setView(...ranges.visible);
    selectTransition(emission ? n : 2, emission ? 2 : n);
  };
}

for (const element of document.querySelectorAll("[data-tex]")) {
  if (window.katex) {
    window.katex.render(element.dataset.tex, element, { displayMode: true, throwOnError: false });
  } else {
    element.textContent = element.dataset.tex;
  }
}

new ResizeObserver(render).observe(canvas);
new ResizeObserver(render).observe(byId("energy"));
selectTransition(3, 2);
