'use strict';

const byId = id => document.getElementById(id);
const canvas = byId('argand');
const ctx = canvas.getContext('2d');
const editors = byId('coefficient-inputs');
const rangeControl = byId('slider-range');
const rootList = byId('root-list');
const presets = {
  four: [[-1, 0], [0, 0], [0, 0], [0, 0], [1, 0]],
  eight: [[-1, 0], ...Array.from({ length: 7 }, () => [0, 0]), [1, 0]],
  double: [[1, 0], [-2, 0], [1, 0]],
  complex: [[0, 1], [-1, -1], [1, 0]],
  zero: [[0, 0], [0, 0], [0, 0], [1, 0]]
};
const ranges = [2, 10, 25, 100];
const coeffs = Array.from({ length: 9 }, () => [0, 0]);
const view = { x: 0, y: 0, radius: 1.45, automatic: true };
let configuredDegree = 4;
let roots = [];
let selected = null;
let pendingFrame = 0;
let mustFit = false;
let width = 300;
let height = 150;
let dpr = 1;
const math = (element, latex) => katex.render(latex, element);
const renderMath = latex => katex.renderToString(latex);
const zPower = power => power === 1 ? 'z' : 'z^{' + power + '}';
const realColor = '#087c78';
const complexColor = '#6944bd';
const pixelsPerUnit = () => Math.min(width, height) / (2 * view.radius);
const screenX = x => width / 2 + (x - view.x) * pixelsPerUnit();
const screenY = y => height / 2 - (y - view.y) * pixelsPerUnit();

function latexNumber(value) {
  const numeral = Number(value.toPrecision(8)).toString();
  const [mantissa, exponent] = numeral.split('e');
  return exponent ? mantissa + '\\times 10^{' + Number(exponent) + '}' : mantissa;
}

function complexLatex(re, im) {
  if (!im) return latexNumber(re);
  const imaginary = (Math.abs(im) === 1 ? '' : latexNumber(Math.abs(im))) + 'i';
  return (re ? latexNumber(re) + (im < 0 ? '-' : '+') : im < 0 ? '-' : '') + imaginary;
}

function polynomialLatex() {
  const terms = [];
  for (let power = configuredDegree; power >= 0; power--) {
    const [re, im] = coeffs[power].map(value => value / 1000);
    if (!re && !im) continue;
    const mixed = Boolean(re && im);
    const negative = !mixed && (re || im) < 0;
    const sign = negative ? '-' : terms.length ? '+' : '';
    const magnitude = mixed ? '\\left(' + complexLatex(re, im) + '\\right)'
      : !im && power && Math.abs(re) === 1 ? '' : complexLatex(Math.abs(re), Math.abs(im));
    terms.push(sign + magnitude + (power ? zPower(power) : ''));
  }
  return 'P(z)=' + (terms.join(' ') || '0');
}

function parseInput(text) {
  const value = text.trim().replace('−', '-').replace(',', '.');
  if (!/^[+-]?(?:\d{1,3}(?:\.\d{0,3})?|\.\d{1,3})$/.test(value) || Math.abs(Number(value)) > 100) return null;
  return Math.round(1000 * Number(value));
}

function sliderInput(power, channel) {
  const aria = 'Parte ' + (channel === 0 ? 'real' : 'imaginaria') + ' del coeficiente de ' + (power ? 'z elevado a ' + power : 'la constante');
  const key = power + '-' + channel;
  const value = coeffs[power][channel] / 1000;
  const range = Number(rangeControl.value);
  return '<div class="coefficient-input' + (channel === 1 ? ' imaginary' : '') + '">'
    + '<input aria-label="' + aria + '" type="range" min="-' + range + '" max="' + range
    + '" step="0.1" value="' + value + '" data-coefficient="' + key + '">'
    + '<input aria-label="' + aria + ' (valor exacto)" type="text" class="number-input" maxlength="8"'
    + ' spellcheck="false" value="' + value + '" data-coefficient="' + key + '"></div>';
}

function renderEditors() {
  editors.innerHTML = Array.from({ length: configuredDegree + 1 }, (_, index) => {
    const power = configuredDegree - index;
    return '<div class="coeff-row"><span class="power-tag">' + renderMath(power ? zPower(power) : '1')
      + '</span>' + sliderInput(power, 0) + sliderInput(power, 1) + '</div>';
  }).join('');
  byId('input-error').hidden = true;
  byId('degree-value').value = String(configuredDegree);
}

function updateRange() {
  let ordered = Number(rangeControl.value);
  const maximum = Math.max(...coeffs.slice(0, configuredDegree + 1).flat().map(Math.abs)) / 1000;
  if (maximum > ordered) ordered = ranges.find(number => number >= maximum);
  rangeControl.value = String(ordered);
  for (const slider of editors.querySelectorAll('input[type="range"]')) {
    const [power, channel] = slider.dataset.coefficient.split('-').map(Number);
    slider.min = String(-ordered);
    slider.max = String(ordered);
    slider.value = String(coeffs[power][channel] / 1000);
  }
}

function loadPreset(name) {
  const values = presets[name];
  if (!values) return;
  configuredDegree = values.length - 1;
  for (let i = 0; i < coeffs.length; i++) coeffs[i] = (values[i] || [0, 0]).map(value => value * 1000);
  byId('degree').value = String(configuredDegree);
  selected = null;
  renderEditors();
  updateRange();
  queueSolve(true);
}

function rootLatex(root) {
  const shownReal = !root.real && Math.abs(root.re) < 1e-14 ? 0 : root.re;
  return complexLatex(shownReal, root.im);
}

function rootSummary(degree) {
  if (degree < 0) return 'Polinomio nulo. Todo número complejo es raíz.';
  if (degree === 0) return 'Constante distinta de cero. No tiene raíces.';
  const real = roots.reduce((count, root) => count + (root.real ? root.multiplicity : 0), 0);
  const complex = roots.reduce((count, root) => count + (root.real ? 0 : root.multiplicity), 0);
  return real + (real === 1 ? ' real' : ' reales') + ' · ' + complex
    + (complex === 1 ? ' compleja no real' : ' complejas no reales') + ' (con multiplicidad)';
}

function renderRoots() {
  rootList.innerHTML = roots.map((root, index) => {
    const multiplicity = root.multiplicity > 1
      ? '<span class="root-multiplicity">' + renderMath('\\times ' + root.multiplicity) + '</span>' : '';
    return '<button type="button" class="root-button ' + (root.real ? 'real' : 'complex') + '" data-root="' + index
      + '" aria-pressed="' + (selected === index) + '"><span class="root-index"><span class="sr-only">Raíz </span>' + (index + 1)
      + '</span>' + renderMath(rootLatex(root)) + multiplicity + '</button>';
  }).join('');
  renderSelection();
}

function renderSelection() {
  const panel = byId('selection');
  const root = roots[selected];
  panel.hidden = !root;
  if (root) {
    panel.innerHTML = 'Raíz ' + (selected + 1) + (root.real ? ' · Real · ' : ' · Compleja no real · ')
      + renderMath('z_{' + (selected + 1) + '}\\approx ' + rootLatex(root));
  }
  for (const button of rootList.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', Number(button.dataset.root) === selected);
  }
}

function fitRoots() {
  view.x = 0;
  view.y = 0;
  view.radius = Math.max(1.45, ...roots.map(root => Math.max(Math.abs(root.re), Math.abs(root.im)) * 1.25));
  view.automatic = true;
}

function queueSolve(fit = false) {
  mustFit ||= fit;
  if (pendingFrame) return;
  pendingFrame = requestAnimationFrame(() => {
    pendingFrame = 0;
    const model = polynomialZeros.solve(coeffs.slice(0, configuredDegree + 1).map(pair => pair.map(BigInt)));
    roots = model.roots;
    selected = null;
    math(byId('polynomial'), polynomialLatex());
    const note = byId('degree-note');
    note.hidden = model.degree < 0 || model.degree === configuredDegree;
    note.textContent = 'Grado efectivo ' + model.degree + '. Los coeficientes de las potencias superiores son cero.';
    byId('root-summary').textContent = rootSummary(model.degree);
    byId('precision-note').hidden = model.accurate;
    renderRoots();
    if (mustFit || (view.automatic && roots.some(root => !inside(screenX(root.re), screenY(root.im), 15)))) fitRoots();
    mustFit = false;
    paint();
  });
}

function inside(x, y, padding = 0) {
  return x >= padding && x <= width - padding && y >= padding && y <= height - padding;
}

function tickStep() {
  const approximate = 58 / pixelsPerUnit();
  const power = 10 ** Math.floor(Math.log10(approximate));
  const lead = approximate / power;
  return (lead > 5 ? 10 : lead > 2 ? 5 : lead > 1 ? 2 : 1) * power;
}

function axisLabel(val) {
  return Number(val.toPrecision(4)).toString().replace('-', '−');
}

function line(x1, y1, x2, y2, color) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function paintGrid() {
  const scale = pixelsPerUnit();
  const step = tickStep();
  const xStart = Math.ceil((view.x - width / (2 * scale)) / step);
  const xStop = Math.floor((view.x + width / (2 * scale)) / step);
  const yStart = Math.ceil((view.y - height / (2 * scale)) / step);
  const yStop = Math.floor((view.y + height / (2 * scale)) / step);
  const originX = screenX(0);
  const originY = screenY(0);
  const xLabelY = Math.min(height - 8, Math.max(14, originY + 15));
  const yLabelX = Math.min(width - 6, Math.max(35, originX - 6));
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = '#4d617d';
  ctx.textAlign = 'center';
  for (let i = xStart; i <= xStop; i++) {
    const x = screenX(i * step);
    line(x, 0, x, height, i ? '#dce7f3' : '#7188a5');
    if (x > 14 && x < width - 18) ctx.fillText(axisLabel(i * step), x, xLabelY);
  }
  ctx.textAlign = 'right';
  for (let i = yStart; i <= yStop; i++) {
    const y = screenY(i * step);
    line(0, y, width, y, i ? '#dce7f3' : '#7188a5');
    if (i && y > 11 && y < height - 6) ctx.fillText(axisLabel(i * step), yLabelX, y + 3);
  }
  ctx.font = '650 12px system-ui, sans-serif';
  ctx.fillStyle = '#263f63';
  ctx.textAlign = 'right';
  ctx.fillText('Re(z)', width - 8, Math.min(height - 9, Math.max(15, originY - 7)));
  ctx.textAlign = 'left';
  ctx.fillText('Im(z)', Math.min(width - 40, Math.max(8, originX + 8)), 16);
}

function paint() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  paintGrid();
  const order = roots.map((_, index) => index).filter(index => index !== selected);
  if (selected !== null && roots[selected]) order.push(selected);
  let hidden = 0;
  for (const index of order) {
    const root = roots[index];
    const x = screenX(root.re);
    const y = screenY(root.im);
    if (!inside(x, y)) {
      hidden++;
      continue;
    }
    const radius = root.multiplicity > 1 ? 10 : 8;
    ctx.beginPath();
    ctx.arc(x, y, radius + (index === selected ? 2 : 0), 0, Math.PI * 2);
    ctx.fillStyle = root.real ? realColor : complexColor;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = index === selected ? 3 : 1.5;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText(String(index + 1), x, y + 3);
    if (root.multiplicity > 1) {
      ctx.font = '680 11px system-ui, sans-serif';
      ctx.fillStyle = '#263f63';
      ctx.textAlign = 'left';
      ctx.fillText('×' + root.multiplicity, x + 12, y - 7);
    }
  }
  const note = byId('plot-note');
  note.hidden = hidden === 0;
  note.textContent = hidden + (hidden === 1 ? ' punto fuera de la vista' : ' puntos fuera de la vista');
}

function resizePlot() {
  width = Math.max(1, canvas.clientWidth);
  height = Math.max(1, canvas.clientHeight);
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  paint();
}

function zoom(factor, x = width / 2, y = height / 2) {
  const previous = pixelsPerUnit();
  view.automatic = false;
  view.radius = Math.max(1e-8, Math.min(1e8, view.radius * factor));
  const difference = 1 / previous - 1 / pixelsPerUnit();
  view.x += (x - width / 2) * difference;
  view.y -= (y - height / 2) * difference;
  paint();
}

function pan(dx, dy) {
  view.automatic = false;
  view.x -= dx / pixelsPerUnit();
  view.y += dy / pixelsPerUnit();
  paint();
}

function chooseRoot(index) {
  selected = index === selected ? null : index;
  renderSelection();
  paint();
}

function selectAt(x, y) {
  let nearest = null;
  let distance = 15;
  roots.forEach((root, index) => {
    const candidate = Math.hypot(x - screenX(root.re), y - screenY(root.im));
    if (candidate < distance) {
      nearest = index;
      distance = candidate;
    }
  });
  chooseRoot(nearest);
}

const pointerPosition = event => {
  const rect = canvas.getBoundingClientRect();
  return [event.clientX - rect.left - canvas.clientLeft, event.clientY - rect.top - canvas.clientTop];
};
const pointers = new Map();
let dragged = false;
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || pointers.size >= 2) return;
  dragged = pointers.size > 0;
  pointers.set(event.pointerId, pointerPosition(event));
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const next = pointerPosition(event);
  const dx = next[0] - previous[0];
  const dy = next[1] - previous[1];
  if (!dragged && Math.hypot(dx, dy) < 4) return;
  dragged = true;
  const companion = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
  pointers.set(event.pointerId, next);
  if (companion) {
    const oldDistance = Math.hypot(previous[0] - companion[0], previous[1] - companion[1]);
    const newDistance = Math.hypot(next[0] - companion[0], next[1] - companion[1]);
    pan(dx / 2, dy / 2);
    if (newDistance > 5 && oldDistance > 5) zoom(oldDistance / newDistance, (next[0] + companion[0]) / 2, (next[1] + companion[1]) / 2);
  } else {
    pan(dx, dy);
  }
});
canvas.addEventListener('pointerup', event => {
  if (!pointers.has(event.pointerId)) return;
  pointers.delete(event.pointerId);
  if (!dragged) selectAt(...pointerPosition(event));
});
canvas.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId));
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  const delta = event.deltaMode ? event.deltaY * 26 : event.deltaY;
  zoom(Math.exp(Math.max(-0.5, Math.min(0.5, delta / 420))), ...pointerPosition(event));
}, { passive: false });
canvas.addEventListener('keydown', event => {
  const navigation = {
    ArrowUp: () => pan(0, 35), ArrowDown: () => pan(0, -35),
    ArrowLeft: () => pan(35, 0), ArrowRight: () => pan(-35, 0),
    '+': () => zoom(0.7), '-': () => zoom(1.4),
    Home: () => { fitRoots(); paint(); }
  };
  if (!Object.hasOwn(navigation, event.key)) return;
  event.preventDefault();
  navigation[event.key]();
});

byId('zoom-in').addEventListener('click', () => zoom(0.7));
byId('zoom-out').addEventListener('click', () => zoom(1.4));
byId('fit').addEventListener('click', () => { fitRoots(); paint(); });
byId('degree').addEventListener('input', event => {
  const changed = Number(event.target.value);
  if (changed > configuredDegree && coeffs[changed].every(value => value === 0)) coeffs[changed][0] = 1000;
  configuredDegree = changed;
  byId('preset').value = '';
  renderEditors();
  updateRange();
  queueSolve(true);
});
byId('preset').addEventListener('change', event => loadPreset(event.target.value));
rangeControl.addEventListener('change', updateRange);
editors.addEventListener('input', event => {
  const input = event.target;
  if (!input.matches('input[data-coefficient]')) return;
  const [power, channel] = input.dataset.coefficient.split('-').map(Number);
  const value = parseInput(input.value);
  if (value === null) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  byId('input-error').hidden = !editors.querySelector('[aria-invalid="true"]');
  byId('input-error').textContent = 'Escribe un número entre −100 y 100, con hasta tres decimales.';
  if (value === null) return;
  coeffs[power][channel] = value;
  byId('preset').value = '';
  if (input.type === 'range') {
    const number = input.nextElementSibling;
    number.value = String(value / 1000);
    number.removeAttribute('aria-invalid');
    byId('input-error').hidden = !editors.querySelector('[aria-invalid="true"]');
  } else {
    updateRange();
  }
  queueSolve();
});
rootList.addEventListener('click', event => {
  const button = event.target.closest('button[data-root]');
  if (button) chooseRoot(Number(button.dataset.root));
});

for (const element of document.querySelectorAll('[data-tex]')) math(element, element.dataset.tex);
new ResizeObserver(resizePlot).observe(canvas);
loadPreset('four');
