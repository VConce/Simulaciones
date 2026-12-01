'use strict';

const parts = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const palettes = [
  ['#ffd4c0', '#873414'], ['#c5eafb', '#105373'], ['#e1d6ff', '#523092'],
  ['#c5eedb', '#16583f'], ['#ffe2a6', '#6e4a09'], ['#ffd8ed', '#7f2e5e']
];
const presets = {
  quadratic: { values: [2, 5], scale: 1 },
  cubic: { values: [2, -1, 3], scale: 1 },
  quintic: { values: [2, -1, 3, 1, -2], scale: -2 },
  repeated: { values: [2, 2, 0, -1], scale: 1 }
};

// Each input is stored as integer thousandths, so cancellations and coefficients are exact.
const unit = 1000n;
const scaled = n => BigInt(n) * unit;
const options = { degree: 3, power: 2, roots: [2, -1, 3, 1, -2, 4].map(scaled), monic: true, leading: scaled(2) };
let accumulated = 0;
let phase = 'ready';
let playing = false;
let timer;
let deadline;
let remainingDelay = null;
let flights = [];
const stageDelay = { ready: 660, highlight: 1000, transfer: 1130 };

function parseDecimal(raw) {
  const value = raw.trim().replace('−', '-').replace(',', '.');
  if (!/^[+-]?(?:\d{1,2}(?:\.\d{0,3})?|\.\d{1,3})$/.test(value)) return null;
  const [whole, fraction = ''] = value.replace(/^[+-]/, '').split('.');
  return (value.startsWith('-') ? -1n : 1n) * (BigInt(whole || '0') * unit + BigInt(fraction.padEnd(3, '0')));
}

function decimal(value, places = 3) {
  const negative = value < 0n;
  const digits = (negative ? -value : value).toString().padStart(places + 1, '0');
  const whole = places ? digits.slice(0, -places) : digits;
  const fraction = places ? digits.slice(-places).replace(/0+$/, '') : '';
  return (negative ? '−' : '') + whole + (fraction ? '.' + fraction : '');
}

function combinations(size, take, first = 0) {
  if (!take) return [[]];
  const choices = [];
  for (let index = first; index <= size - take; index++) {
    for (const tail of combinations(size, take - 1, index + 1)) choices.push([index, ...tail]);
  }
  return choices;
}

const roots = () => options.roots.slice(0, options.degree);
const principal = () => options.monic ? unit : options.leading;
const weight = power => options.degree - power;
const choicesFor = power => combinations(options.degree, weight(power));
const parity = count => count % 2 ? -1n : 1n;
const productOf = indices => indices.reduce((product, index) => product * options.roots[index], 1n);
const sumOf = choices => choices.reduce((sum, choice) => sum + productOf(choice), 0n);
const coefficient = power => principal() * parity(weight(power)) * sumOf(choicesFor(power));
const math = (source, displayMode = false) => katex.renderToString(source, { displayMode });
const latexNumber = (value, places) => decimal(value, places).replace('−', '-');
const xPower = power => power === 1 ? 'x' : 'x^{' + power + '}';
const coefficientName = power => 'a_{' + power + '}';
const rootId = index => 'r_{' + (index + 1) + '}';
const parentheses = text => '(' + text + ')';
const factorValue = value => value < 0n ? parentheses(latexNumber(value)) : latexNumber(value);
const noun = (count, singular, plural) => count + ' ' + (count === 1 ? singular : plural);
const inkStyle = index => '--root-fill:' + palettes[index][0] + ';--root-ink:' + palettes[index][1];
const dot = '\\cdot ';

function piece(index, isRoot, attributes = '') {
  const color = isRoot ? 'root-color' : 'x';
  const style = isRoot ? ' style="' + inkStyle(index) + '"' : '';
  return '<span class="piece ' + color + '"' + style + ' ' + attributes + '>' + math(isRoot ? '-' + rootId(index) : 'x') + '</span>';
}

function caption(power) {
  if (power === options.degree) return 'Principal';
  if (power === options.degree - 1) return 'Suma';
  if (!power) return 'Producto';
  return noun(weight(power), 'raíz', 'raíces');
}

function renderCoefficients() {
  parts.coefficients.innerHTML = Array.from({ length: options.degree + 1 }, (_, index) => {
    const power = options.degree - index;
    const label = caption(power);
    return '<button type="button" class="coefficient" data-power="' + power + '" aria-label="Coeficiente a sub ' + power
      + ', ' + label + '" aria-pressed="'
      + (power === options.power) + '"><span class="coefficient-symbol">' + math(coefficientName(power))
      + '</span><small>' + label + '</small></button>';
  }).join('');
}

function renderFactors(choice) {
  parts.factors.classList.toggle('is-highlighting', phase === 'highlight');
  parts.factors.classList.toggle('is-transferring', phase === 'transfer');
  const leadingFactor = options.monic ? '' : '<span class="factor scale">' + math('a_n') + '</span>';
  const open = math('(');
  const close = math(')');
  parts.factors.innerHTML = leadingFactor + roots().map((_, index) => {
    const origin = 'data-origin="' + index + '"';
    const selected = choice ? choice.includes(index) : undefined;
    return '<span class="factor">' + open + piece(index, false, selected === false ? origin : '')
      + piece(index, true, selected === true ? origin : '') + close + '</span>';
  }).join('');
}

function productChip(choice, newest) {
  const power = options.power;
  const terms = choice.map(index => '\\textcolor{' + palettes[index][0] + '}{' + rootId(index) + '}');
  if (power) terms.push(xPower(power));
  const product = terms.join(dot) || '1';
  const signedProduct = choice.length % 2 ? parentheses('-' + product) : product;
  return '<span class="product-chip' + (newest ? ' new' : '') + '">' + math(signedProduct) + '</span>';
}

function flightProduct(choice) {
  const open = math('(');
  const close = math(')');
  const multiplication = '<span class="multiply">' + math(dot) + '</span>';
  return '<span class="active-expression">' + roots().map((_, index) => {
    const isRoot = choice.includes(index);
    const tile = piece(index, isRoot, 'data-destination="' + index + '"');
    return '<span class="assembled-factor">' + (index ? multiplication : '')
      + (isRoot ? open + tile + close : tile) + '</span>';
  }).join('') + '</span>';
}

const factorTiles = () => [...parts.factors.querySelectorAll('[data-origin]')];
const stageTiles = () => [...parts['active-product'].querySelectorAll('[data-destination]')];
const positionsOf = tiles => tiles.map(tile => tile.getBoundingClientRect());

function moveTiles(start, targets, duration, stagger) {
  const end = positionsOf(targets);
  const speed = 1 / Number(parts.rate.value);
  flights = targets.map((tile, index) => {
    const from = start[index];
    const to = end[index];
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    const flight = tile.animate([
      { transform: 'translate(' + dx + 'px, ' + dy + 'px)' },
      { transform: 'translate(0, 0)' }
    ], { duration, delay: index * stagger, easing: 'cubic-bezier(.36,.03,.24,1)', fill: 'backwards' });
    flight.playbackRate = speed;
    return flight;
  });
}

function stopFlights() {
  for (const flight of flights) flight.cancel();
  flights = [];
}

function renderSymbolic(choices) {
  const power = options.power;
  const count = weight(power);
  if (accumulated !== choices.length) {
    parts['symbolic-result'].innerHTML = 'Coeficiente de destino <strong>' + math(coefficientName(power)) + '</strong>';
    return;
  }
  const target = coefficientName(power) + ' = ';
  if (!count) {
    parts['symbolic-result'].innerHTML = math(target + (options.monic ? '1' : 'a_n'));
    return;
  }
  const scale = options.monic ? '' : 'a_n';
  const sign = count % 2 ? '-' : '';
  const items = choices.map(choice => choice.map(rootId).join(dot));
  const mustGroup = choices.length > 1 && (sign || scale);
  const sum = items.join(' + ');
  parts['symbolic-result'].innerHTML = math(target + sign + scale
    + (mustGroup ? '\\bigl(' + sum + '\\bigr)' : (scale ? dot : '') + sum));
}

function renderStep({ animate = false, returned } = {}) {
  const motion = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const returnStart = motion && returned ? positionsOf(stageTiles()) : null;
  stopFlights();
  const power = options.power;
  const count = weight(power);
  const choices = choicesFor(power);
  const current = phase === 'ready' ? undefined : choices[accumulated];
  const complete = accumulated === choices.length;
  renderFactors(current ?? returned);
  const task = count === 0 ? 'toma solo las letras ' + math('x')
    : power === 0 ? 'toma todas las raíces'
      : 'toma ' + noun(count, 'raíz', 'raíces') + ' y elige ' + math('x') + ' en '
        + (power === 1 ? 'el factor que queda' : 'los otros ' + power + ' factores');
  parts['term-hint'].innerHTML = 'Para ' + (power ? math(xPower(power)) : 'el término independiente')
    + ', ' + task + '.';
  parts.progress.textContent = accumulated + ' / ' + noun(choices.length, 'producto', 'productos');
  const label = phase === 'highlight' ? 'Fíjate en las piezas iluminadas'
    : phase === 'transfer' ? 'Las piezas se juntan para multiplicarse'
      : complete ? 'Ya están todos los productos'
        : accumulated ? 'Producto incorporado' : 'Pulsa «Iniciar» o avanza paso a paso';
  const scaleNote = complete && !options.monic ? ' El factor ' + math('a_n') + ' multiplica el resultado.' : '';
  parts['active-product'].innerHTML = '<span>' + label + '.' + scaleNote + '</span>'
    + (phase === 'transfer' ? flightProduct(current) : '');
  const shelf = parts.products;
  const plus = '<span class="product-plus">' + math('+') + '</span>';
  shelf.innerHTML = choices.slice(0, accumulated).map((choice, index) => '<span class="sum-item">'
    + (index ? plus : '') + productChip(choice, Boolean(returned) && index === accumulated - 1) + '</span>').join('');
  shelf.scrollTop = shelf.scrollHeight;
  parts['step-status'].textContent = label + '. ' + parts.progress.textContent + '.';
  renderSymbolic(choices);
  renderControls(complete);
  if (motion && phase === 'transfer') moveTiles(positionsOf(factorTiles()), stageTiles(), 720, 36);
  if (returnStart) moveTiles(returnStart, factorTiles(), 420, 22);
}

function renderControls(complete = accumulated === choicesFor(options.power).length) {
  parts.play.textContent = playing ? 'Ⅱ Pausar' : complete ? '▶ Volver a ver'
    : accumulated || phase !== 'ready' ? '▶ Continuar' : '▶ Iniciar';
  parts.previous.disabled = phase === 'ready' && accumulated === 0;
  parts.next.disabled = complete;
}

function renderExample() {
  const values = roots();
  const n = options.degree;
  const power = options.power;
  const chosen = choicesFor(power);
  const count = weight(power);
  const a = principal();
  const prefix = a === unit ? '' : latexNumber(a) + ' ';
  const factors = values.map(value => '(x ' + (value < 0n ? '+ ' + latexNumber(-value) : '- ' + latexNumber(value)) + ')')
    .join('\\allowbreak ');
  const expanded = [];
  for (let exponent = n; exponent >= 0; exponent--) {
    const value = coefficient(exponent);
    if (!value) continue;
    const magnitude = value < 0n ? -value : value;
    const suppressOne = exponent > 0 && magnitude === unit ** BigInt(n - exponent + 1);
    const term = (suppressOne ? '' : latexNumber(magnitude, 3 * (n - exponent + 1))) + (exponent ? xPower(exponent) : '');
    expanded.push((value < 0n ? '-' : expanded.length ? '+' : '') + ' ' + term);
  }
  parts.polynomial.innerHTML = '<div class="equation">' + math('P(x) = ' + prefix + factors)
    + '</div><div class="equation">' + math('{}= ' + expanded.join(' ')) + '</div>';
  const terms = chosen.map(choice => choice.map(index => factorValue(values[index])).join(dot) || '1');
  const signedScale = a * parity(count);
  const sum = terms.join(' + ');
  let numeric = sum;
  if (signedScale !== unit) {
    const multiplier = signedScale === -unit ? '-' : factorValue(signedScale) + dot;
    numeric = multiplier + (terms.length > 1 || signedScale === -unit ? '\\bigl(' + sum + '\\bigr)' : sum);
  }
  const result = latexNumber(coefficient(power), 3 * (count + 1));
  parts['numeric-label'].innerHTML = caption(power) === 'Principal' ? 'Coeficiente principal' : 'Cálculo de ' + math(coefficientName(power));
  parts.numeric.innerHTML = math(coefficientName(power) + ' = ' + (count ? numeric + ' = ' : '') + result);
  const leadingValue = latexNumber(a);
  const secondValue = latexNumber(coefficient(n - 1), 6);
  const constant = latexNumber(coefficient(0), 3 * (n + 1));
  const sumFormula = '-\\frac{' + coefficientName(n - 1) + '}{' + coefficientName(n) + '}';
  const signedPower = '(-1)^{' + n + '}';
  const productFormula = signedPower + '\\frac{a_0}{' + coefficientName(n) + '}';
  parts.sum.innerHTML = math(values.map(factorValue).join(' + ') + ' = ' + latexNumber(values.reduce((acc, value) => acc + value, 0n)))
    + '<br>' + math(sumFormula + ' = -\\frac{' + secondValue + '}{' + leadingValue + '}');
  parts.product.innerHTML = math(values.map(factorValue).join(dot) + ' = ' + latexNumber(productOf(combinations(n, n)[0]), 3 * n))
    + '<br>' + math(productFormula + ' = ' + signedPower + '\\frac{' + constant + '}{' + leadingValue + '}');
}

function renderFields() {
  parts['leading-option'].hidden = options.monic;
  parts.leading.value = decimal(options.leading).replace('−', '-');
  parts.roots.innerHTML = roots().map((value, index) => '<label class="root-color" style="' + inkStyle(index)
    + '"><span aria-hidden="true">' + math(rootId(index)) + '</span><input aria-label="Raíz ' + (index + 1)
    + '" aria-describedby="validation" inputmode="decimal" maxlength="7" type="text" data-root="' + index
    + '" value="' + decimal(value).replace('−', '-') + '"></label>').join('');
  parts.leading.removeAttribute('aria-invalid');
  updateValidation();
}

function updateValidation() {
  const invalid = document.querySelector('[aria-invalid="true"]');
  parts.validation.hidden = !invalid;
  parts.validation.textContent = invalid === parts.leading
    ? 'Escribe un coeficiente principal distinto de cero, de hasta dos cifras enteras y tres decimales.'
    : invalid ? 'Escribe raíces reales de hasta dos cifras enteras y tres decimales.' : '';
}

function pause() {
  if (timer !== undefined) remainingDelay = Math.max(0, deadline - performance.now());
  playing = false;
  clearTimeout(timer);
  timer = undefined;
}

function clearSteps() {
  pause();
  stopFlights();
  remainingDelay = null;
  accumulated = 0;
  phase = 'ready';
}

function advance() {
  const choices = choicesFor(options.power);
  if (accumulated === choices.length) return;
  let returned;
  if (phase === 'ready') {
    phase = 'highlight';
  } else if (phase === 'highlight') {
    phase = 'transfer';
  } else {
    returned = choices[accumulated];
    accumulated++;
    phase = 'ready';
  }
  if (accumulated === choices.length) pause();
  remainingDelay = null;
  renderStep({ animate: true, returned });
}

function schedule() {
  if (playing) {
    const delay = remainingDelay ?? stageDelay[phase] * Number(parts.rate.value);
    remainingDelay = null;
    deadline = performance.now() + delay;
    timer = setTimeout(() => {
      timer = undefined;
      advance();
      schedule();
    }, delay);
  }
}

function changeStructure(power) {
  options.power = power;
  clearSteps();
  renderFields();
  renderCoefficients();
  renderStep();
  renderExample();
}

parts.play.addEventListener('click', () => {
  if (playing) {
    pause();
    for (const flight of flights) if (flight.playState === 'running') flight.pause();
    renderControls();
    return;
  }
  if (accumulated === choicesFor(options.power).length) clearSteps();
  playing = true;
  if (phase === 'ready' && remainingDelay === null && !flights.some(flight => flight.playState === 'running')) advance();
  else {
    for (const flight of flights) if (flight.playState === 'paused') flight.play();
    renderControls();
  }
  schedule();
});
parts.rate.addEventListener('change', () => {
  const rate = Number(parts.rate.value);
  for (const flight of flights) flight.updatePlaybackRate(1 / rate);
  clearTimeout(timer);
  timer = undefined;
  remainingDelay = null;
  schedule();
});
parts.next.addEventListener('click', () => { pause(); advance(); });
parts.previous.addEventListener('click', () => {
  pause();
  remainingDelay = null;
  if (phase === 'ready') {
    accumulated--;
    phase = 'transfer';
  } else {
    phase = phase === 'transfer' ? 'highlight' : 'ready';
  }
  renderStep();
});
parts.reset.addEventListener('click', () => { clearSteps(); renderStep(); });
parts.coefficients.addEventListener('click', event => {
  const button = event.target.closest('button[data-power]');
  if (!button || Number(button.dataset.power) === options.power) return;
  options.power = Number(button.dataset.power);
  clearSteps();
  for (const item of parts.coefficients.children) item.setAttribute('aria-pressed', item === button);
  renderStep();
  renderExample();
});
parts.degree.addEventListener('change', () => {
  const wasIndependent = options.power === 0;
  const rootCount = weight(options.power);
  options.degree = Number(parts.degree.value);
  parts.preset.value = '';
  changeStructure(wasIndependent ? 0 : Math.max(0, options.degree - rootCount));
});
parts.monic.addEventListener('change', () => {
  options.monic = parts.monic.checked;
  parts['leading-option'].hidden = options.monic;
  if (options.monic) {
    parts.leading.removeAttribute('aria-invalid');
    parts.leading.value = decimal(options.leading).replace('−', '-');
  }
  updateValidation();
  parts.preset.value = '';
  renderStep();
  renderExample();
});
parts.preset.addEventListener('change', () => {
  const preset = presets[parts.preset.value];
  if (!preset) return;
  options.degree = preset.values.length;
  preset.values.forEach((value, index) => { options.roots[index] = scaled(value); });
  options.monic = preset.scale === 1;
  options.leading = scaled(options.monic ? 2 : preset.scale);
  parts.degree.value = options.degree;
  parts.monic.checked = options.monic;
  changeStructure(options.degree - 1);
});

function updateNumber(event) {
  const input = event.target;
  if (input.tagName !== 'INPUT') return;
  const leading = input === parts.leading;
  const value = parseDecimal(input.value);
  const valid = value !== null && (!leading || value !== 0n);
  input.setAttribute('aria-invalid', !valid);
  updateValidation();
  if (!valid) return;
  if (leading) options.leading = value;
  else options.roots[Number(input.dataset.root)] = value;
  parts.preset.value = '';
  renderExample();
}
parts.leading.addEventListener('input', updateNumber);
parts.roots.addEventListener('input', updateNumber);

for (const element of document.querySelectorAll('[data-tex]')) {
  element.innerHTML = math(element.dataset.tex, element.hasAttribute('data-display'));
}
changeStructure(options.power);
