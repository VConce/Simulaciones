import { MAX_LEVEL, energy, colorAt } from "./model.js";

function frame(canvas) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return null;
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

function line(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function text(ctx, value, x, y, color, align = "left", font = "12px system-ui") {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

export function drawEnergy(canvas, selected, animation) {
  const info = frame(canvas);
  if (!info) return;
  const { ctx, width, height } = info;
  const center = width * .53;
  const scale = (height - 41) / Math.abs(energy(1));
  const y = level => 19 - energy(level) * scale;
  const start = y(selected.initial);
  const end = y(selected.final);
  const color = "#17647b";
  text(ctx, "Energía (eV)", 9, height - 7, "#4c6177", "left", "11px system-ui");
  ctx.setLineDash([3,3]);
  line(ctx, 10, 19, width - 10, 19, "#a9bed1");
  ctx.setLineDash([]);
  text(ctx, "0", width - 13, 14, "#39516a", "right");

  for (let n = 1; n <= MAX_LEVEL; n++) {
    const active = selected.initial === n || selected.final === n;
    line(ctx, 13, y(n), width - 13, y(n), active ? color : "#9cb1c7", active ? 2 : 1);
    if (n <= 2 && !active) text(ctx, `n = ${n}`, 17, y(n) - 4, "#415973");
  }
  const labels = [[selected.initial, 17, "left"], [selected.final, width - 16, "right"]];
  for (const [level, x, align] of labels) {
    text(ctx, `n = ${level}`, x, y(level) + (y(level) < 38 ? 14 : -4), color, align, "bold 12px system-ui");
  }
  const sign = Math.sign(end - start);
  line(ctx, center, start, center, end, color, 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(center, end);
  ctx.lineTo(center - 4, end - sign * 6);
  ctx.lineTo(center + 4, end - sign * 6);
  ctx.fill();
  const position = animation === null ? start : start + (end - start) * animation;
  ctx.beginPath();
  ctx.arc(center, position, 4.5, 0, 2 * Math.PI);
  ctx.fillStyle = "#fed474";
  ctx.fill();
  ctx.strokeStyle = "#82531c";
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function graphDimensions(canvas) {
  return { left: 43, right: canvas.clientWidth - 16 };
}

function tickUnit(span, plotWidth) {
  const raw = span / Math.max(2, Math.floor(plotWidth / 70));
  const power = 10 ** Math.floor(Math.log10(raw));
  return (raw / power <= 2 ? 2 : raw / power <= 5 ? 5 : 10) * power;
}

export function drawSpectrum(canvas, { view, lines, selected, guides, cursor, measured, vega }) {
  const info = frame(canvas);
  if (!info) return;
  const { ctx, height } = info;
  const { left, right } = graphDimensions(canvas);
  const [lo, hi] = view;
  const span = hi - lo;
  const x = nm => left + (nm - lo) / span * (right - left);
  const emissionY = 29;
  const absorptionY = 80;
  const vegaY = 132;
  const strip = 23;
  const floor = height - 41;
  const visible = vega.filter(p => p[0] >= lo && p[0] <= hi);
  const max = Math.max(1, ...visible.map(p => p[1]));
  const fluxStep = tickUnit(max * 1.15, 290);
  const top = fluxStep * Math.ceil(max * 1.04 / fluxStep);
  const y = value => floor - value / top * (floor - vegaY - 5);
  const white = "#e3eefc";
  const muted = "#afc1d9";
  const emission = selected.initial > selected.final;

  text(ctx, "Emisión · hidrógeno", left, 19, emission ? white : muted, "left", "600 12px system-ui");
  text(ctx, "Absorción · hidrógeno", left, 70, emission ? muted : white, "left", "600 12px system-ui");
  text(ctx, "Vega · flujo relativo observado", left, 121, white, "left", "600 12px system-ui");
  ctx.fillStyle = "#060a15";
  ctx.fillRect(left, emissionY, right - left, strip);
  ctx.fillStyle = "#27364f";
  ctx.fillRect(left, absorptionY, right - left, strip);
  ctx.fillStyle = "#0e192c";
  ctx.fillRect(left, vegaY, right - left, floor - vegaY);

  const lightStart = Math.max(lo, 380);
  const lightEnd = Math.min(hi, 780);
  if (lightEnd > lightStart) {
    const gradient = ctx.createLinearGradient(x(lightStart), 0, x(lightEnd), 0);
    for (let i = 0; i <= 42; i++) gradient.addColorStop(i / 42, colorAt(lightStart + (lightEnd - lightStart) * i / 42));
    ctx.fillStyle = gradient;
    ctx.fillRect(x(lightStart), absorptionY, x(lightEnd) - x(lightStart), strip);
  }
  if (x(380) > left + 36) text(ctx, "UV", left + 9, absorptionY + 16, muted);
  if (x(780) < right - 28) text(ctx, "IR", right - 9, absorptionY + 16, muted, "right");

  for (let value = 0; value <= top + 1e-8; value += fluxStep) {
    const py = y(value);
    line(ctx, left, py, right, py, "#2a3952");
    text(ctx, Number(value.toPrecision(3)).toString(), left - 6, py + 4, muted, "right", "11px system-ui");
  }
  const step = tickUnit(span, right - left);
  for (let value = Math.ceil(lo / step) * step; value <= hi; value += step) {
    if (value >= 10000 && x(value) > right - 10) continue;
    const px = x(value);
    line(ctx, px, vegaY, px, floor + 4, "#2a3952");
    text(ctx, String(Math.round(value)), px, floor + 19, muted, "center", "11px system-ui");
  }
  text(ctx, "Longitud de onda (nm)", (left + right) / 2, height - 7, white, "center", "12px system-ui");

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, emissionY - 3, right - left, floor - emissionY + 4);
  ctx.clip();
  for (const feature of lines) {
    const { nm } = feature;
    if (nm < lo || nm > hi) continue;
    const active = feature.lower === selected.lower && feature.upper === selected.upper;
    const px = x(nm);
    line(ctx, px, emissionY, px, emissionY + strip, colorAt(nm, active ? 1 : .9), active ? 3.8 : 1.5);
    line(ctx, px, absorptionY, px, absorptionY + strip, "#05070e", active ? 4.1 : 2);
    if (guides && feature.lower === 2 && feature.upper <= 6 && !active) {
      ctx.setLineDash([3,5]);
      line(ctx, px, absorptionY + strip, px, floor, colorAt(nm, .6));
      ctx.setLineDash([]);
    }
  }
  if (visible.length) {
    const from = Math.max(0, vega.indexOf(visible[0]) - 1);
    const to = Math.min(vega.length - 1, vega.indexOf(visible.at(-1)) + 1);
    ctx.beginPath();
    for (let i = from; i <= to; i++) {
      const [nm, flux] = vega[i];
      if (i === from || nm - vega[i - 1][0] > 4) ctx.moveTo(x(nm), y(flux));
      else ctx.lineTo(x(nm), y(flux));
    }
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = "#b5f0ff";
    ctx.stroke();
  } else {
    text(ctx, "Sin observaciones de Vega en este tramo", (left + right) / 2, (vegaY + floor) / 2, muted, "center");
  }
  if (guides && selected.nm >= lo && selected.nm <= hi) {
    const px = x(selected.nm);
    ctx.setLineDash([5,4]);
    line(ctx, px, absorptionY + strip, px, floor, "#ffd071", 1.6);
    ctx.setLineDash([]);
    const label = selected.label || `${selected.nm.toFixed(1)} nm`;
    const side = px > right - 50 ? -7 : 7;
    text(ctx, label, px + side, vegaY + 13, "#ffd071", side < 0 ? "right" : "left", "bold 12px system-ui");
  }
  if (cursor !== null && cursor >= lo && cursor <= hi) {
    line(ctx, x(cursor), emissionY, x(cursor), floor, "#f7fbff", 1.25);
    if (measured) {
      ctx.fillStyle = "#f7fbff";
      ctx.beginPath();
      ctx.arc(x(measured[0]), y(measured[1]), 3.5, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  ctx.restore();
}
