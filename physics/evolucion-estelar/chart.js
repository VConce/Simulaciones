import { mainSequence, solar } from "./model.js";

const log = Math.log10;
const initial = { hot: log(85000), cool: log(1400), faint: -5.8, bright: 6.3 };
const observed = [
  { name: "Sol", temperature: 5772, luminosity: 1 },
  { name: "Próxima Centauri", temperature: 3050, luminosity: .0017 },
  { name: "Vega", temperature: 9600, luminosity: 40 },
  { name: "Mirach", temperature: 3800, luminosity: 1800 },
  { name: "Sirio B", temperature: 25200, luminosity: .025 },
];
const superscript = value => String(value).replace(/[\d-]/g, c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] || "⁻");
const pointData = ([temperature, luminosity]) => ({ temperature, luminosity });

function surface(canvas) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const dpi = Math.min(3, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * dpi) || canvas.height !== Math.round(height * dpi)) {
    canvas.width = Math.round(width * dpi);
    canvas.height = Math.round(height * dpi);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

export function createHR(canvas, info) {
  let bounds = { ...initial };
  let state;
  let plot;
  let activeObserved = null;
  const pointers = new Map();
  const toX = t => plot.left + (bounds.hot - log(t)) / (bounds.hot - bounds.cool) * plot.width;
  const toY = l => plot.top + (bounds.bright - log(l)) / (bounds.bright - bounds.faint) * plot.height;

  function draw() {
    if (!canvas.clientWidth || !state) return;
    const { ctx, width, height } = surface(canvas);
    const compact = width < 440;
    plot = { left: compact ? 46 : 62, top: 21, width: width - (compact ? 59 : 81), height: height - 79 };
    const { left, top } = plot, right = left + plot.width, bottom = top + plot.height;
    const text = (value, x, y, color = "#aec4da", align = "left", size = 12) => {
      ctx.font = size + "px system-ui, sans-serif"; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    };
    const line = (x1, y1, x2, y2, color, size = 1) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = size; ctx.stroke();
    };
    const path = (points, color, size, dash = []) => {
      let move = true;
      ctx.beginPath();
      for (const q of points) {
        if (q.temperature === null) { move = true; continue; }
        const x = toX(q.temperature), y = toY(q.luminosity);
        if (move) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        move = false;
      }
      ctx.strokeStyle = color; ctx.lineWidth = size; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
    };

    ctx.fillStyle = "#0e1e32"; ctx.fillRect(left, top, plot.width, plot.height);
    const tickT = compact ? [80000, 30000, 12000, 5000, 2000] : [80000, 50000, 30000, 20000, 10000, 7000, 5000, 3000, 2000, 1500];
    for (const t of tickT) {
      const x = toX(t);
      if (x < left + 6 || x > right - 6) continue;
      line(x, top, x, bottom, "#263e54");
      text(String(t), x, bottom + 14, "#b2c7dc", "center", compact ? 10 : 11);
    }
    const spacing = bounds.bright - bounds.faint > 9 ? 2 : 1;
    for (let n = -12; n <= 12; n += spacing) {
      const y = toY(10 ** n);
      if (y < top || y > bottom) continue;
      line(left, y, right, y, n === 0 ? "#42617e" : "#263e54");
      text(n === 0 ? "1" : "10" + superscript(n), left - 6, y, "#b2c7dc", "right", 11);
    }
    text("Temperatura superficial (K)  →  más fría", left + plot.width / 2, height - 13, "#e5f1ff", "center", compact ? 10 : 12);
    ctx.save(); ctx.translate(11, top + plot.height / 2); ctx.rotate(-Math.PI / 2);
    text("Luminosidad (L / L☉)", 0, 0, "#e5f1ff", "center", compact ? 10 : 12); ctx.restore();

    ctx.save(); ctx.beginPath(); ctx.rect(left, top, plot.width, plot.height); ctx.clip();
    if (state.radii) {
      for (const radius of [.001, .01, .1, 1, 10, 100, 1000]) {
        const luminosityAt = t => radius ** 2 * (t / solar.temperature) ** 4;
        path([pointData([10 ** bounds.hot, luminosityAt(10 ** bounds.hot)]), pointData([10 ** bounds.cool, luminosityAt(10 ** bounds.cool)])], "#708895", 1, [4, 5]);
        const l = luminosityAt(10 ** bounds.hot);
        const y = toY(l);
        if (top + 9 < y && y < bottom - 8) text(radius + " R☉", left + 5, y - 6, "#96aab6", "left", compact ? 8 : 10);
      }
    }
    path(mainSequence, "#42749566", compact ? 19 : 24);
    path(mainSequence, "#618caa", 1.4);
    for (const [label, t, l, color] of [
      ["Secuencia principal", 8300, .13, "#a9c8e0"], ["Gigantes rojas", 3500, 130, "#ffc5ae"],
      ["Supergigantes", 4450, 4e5, "#ffdab2"], ["Enanas blancas", 16000, .0009, "#c8d6ff"],
    ]) text(label, toX(t), toY(l), color, "center", compact ? 9 : 12);

    if (state.comparison) path(state.comparison, "#c9abfa", 2, [6, 4]);
    path(state.phases, "#ffbd69", 2.4);
    for (const q of state.phases.filter(q => q.temperature !== null)) {
      ctx.beginPath(); ctx.arc(toX(q.temperature), toY(q.luminosity), 3.2, 0, 2 * Math.PI);
      ctx.fillStyle = "#ffca8d"; ctx.fill();
    }
    if (state.examples) {
      for (const star of observed) {
        const x = toX(star.temperature), y = toY(star.luminosity);
        ctx.fillStyle = "#e7f2ff"; ctx.fillRect(x - 2, y - 2, 4, 4);
        text(star.name, x + 5, y - 7, "#ecf4ff", "left", compact ? 9 : 10);
      }
    }
    if (state.current.temperature !== null) {
      const x = toX(state.current.temperature), y = toY(state.current.luminosity);
      ctx.beginPath(); ctx.arc(x, y, 7, 0, 2 * Math.PI); ctx.fillStyle = "#8ff6ee"; ctx.fill();
      ctx.strokeStyle = "#14283b"; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = "#53718b"; ctx.lineWidth = 1; ctx.strokeRect(left, top, plot.width, plot.height);
  }
  function pan(dx, dy) {
    const scaleX = dx * (bounds.hot - bounds.cool) / plot.width;
    const scaleY = dy * (bounds.bright - bounds.faint) / plot.height;
    bounds = { hot: bounds.hot + scaleX, cool: bounds.cool + scaleX, bright: bounds.bright + scaleY, faint: bounds.faint + scaleY };
    draw();
  }
  function zoom(factor, x, y) {
    if (!plot) return;
    const rx = Math.min(1, Math.max(0, (x - plot.left) / plot.width));
    const ry = Math.min(1, Math.max(0, (y - plot.top) / plot.height));
    const horizontal = bounds.hot - bounds.cool, vertical = bounds.bright - bounds.faint;
    const actual = Math.max(.22 / horizontal, Math.min(3.2 / horizontal, factor));
    const w = horizontal * (1 - actual), h = vertical * (1 - actual);
    bounds = { hot: bounds.hot - w * rx, cool: bounds.cool + w * (1 - rx), bright: bounds.bright - h * ry, faint: bounds.faint + h * (1 - ry) };
    draw();
  }
  function describe() {
    const s = activeObserved;
    const message = s && state.examples ? s.name + " · " + s.temperature + " K · " + s.luminosity + " L☉ (valores aproximados)."
      : "Curva naranja: estrella elegida. " + (state.comparison ? "Curva violeta: comparación. " : "") + "Punto turquesa: etapa actual.";
    if (info.textContent !== message) info.textContent = message;
  }
  new ResizeObserver(draw).observe(canvas);
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    zoom(Math.exp(event.deltaY * .002), event.offsetX, event.offsetY);
  }, { passive: false });
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !plot) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.offsetX, y: event.offsetY, dragged: false });
  });
  canvas.addEventListener("pointermove", event => {
    const old = pointers.get(event.pointerId);
    if (!old) return;
    const x = event.offsetX, y = event.offsetY;
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    const dx = x - old.x, dy = y - old.y;
    pointers.set(event.pointerId, { x, y, dragged: old.dragged || !!other || Math.hypot(dx, dy) > 2 });
    if (other) {
      other.dragged = true;
      const distance = Math.hypot(x - other.x, y - other.y);
      if (distance > 4) zoom(Math.hypot(old.x - other.x, old.y - other.y) / distance, (x + other.x) / 2, (y + other.y) / 2);
    } else pan(dx, dy);
  });
  canvas.addEventListener("pointerup", event => {
    const old = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (!state?.examples || !old || old.dragged) return;
    activeObserved = observed.find(s => Math.hypot(toX(s.temperature) - old.x, toY(s.luminosity) - old.y) < 14) ?? null;
    describe();
  });
  canvas.addEventListener("lostpointercapture", event => pointers.delete(event.pointerId));
  const centerZoom = factor => zoom(factor, canvas.clientWidth / 2, canvas.clientHeight / 2);
  canvas.addEventListener("keydown", event => {
    const arrows = { ArrowLeft: [28, 0], ArrowRight: [-28, 0], ArrowUp: [0, 28], ArrowDown: [0, -28] };
    if (arrows[event.key] && plot) pan(...arrows[event.key]);
    else if (event.key === "+" || event.key === "=") centerZoom(.77);
    else if (event.key === "-") centerZoom(1.3);
    else return;
    event.preventDefault();
  });
  return { update(next) { state = next; describe(); draw(); }, zoom: centerZoom, reset() { bounds = { ...initial }; draw(); } };
}

export function drawParallax(canvas, phase, parallax) {
  if (!canvas.clientWidth) return;
  const { ctx, width, height } = surface(canvas);
  const center = width * .50, far = height * .21, near = height * .82;
  const extent = Math.max(.04, Math.min(.95, (log(parallax) + 3.7) / 4.7));
  const starY = far + (near - far) * (.15 + .51 * extent);
  const baseline = width * .265;
  const earth = center + baseline * Math.cos(phase * Math.PI / 6);
  const projected = center - (earth - center) * (starY - far) / (near - starY);
  function segment(x, y, x2, y2, stroke, dashed = false) {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2);
    ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.setLineDash(dashed ? [4, 5] : []); ctx.stroke(); ctx.setLineDash([]);
  }
  function dot(x, y, radius, color) {
    ctx.beginPath(); ctx.arc(x, y, radius, 0, 2 * Math.PI); ctx.fillStyle = color; ctx.fill();
  }
  function label(msg, x, y, color = "#bdd3e8", align = "center") {
    ctx.font = "12px system-ui"; ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(msg, x, y);
  }
  label("Fondo de estrellas lejanas", center, far - 15);
  segment(16, far, width - 16, far, "#4e6881");
  for (const fraction of [.14, .28, .4, .58, .7, .86]) dot(width * fraction, far, 2.6, "#a3b8d4");
  segment(center - baseline, near, center + baseline, near, "#6586a6");
  segment(earth, near, projected, far, "#6ee1ef", true);
  segment(center, near, center, far, "#526d83", true);
  dot(center, near, 8, "#ffca79"); dot(earth, near, 5.6, "#72dceb");
  dot(center, starY, 6, "#ffcc7b"); dot(projected, far, 5, "#86ebf6");
  label("Estrella", center + 11, starY - 5, "#fff0c8", "left");
  label("Tierra", earth, near - 11, "#8bf5f5"); label("Sol", center, near + 24, "#ffca79");
  label("2 UA entre los extremos", center, height - 8);
}
