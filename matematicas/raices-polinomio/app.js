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
let selecting = false;
let playing = false;
let timer;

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
const sub = (letter, index) => letter + '<sub>' + index + '</sub>';
const xPower = power => '<span class="power">' + (power === 1 ? 'x' : 'x<sup>' + power + '</sup>') + '</span>';
const coefficientName = power => sub('a', power);
const rootId = index => sub('r', index + 1);
const parentheses = text => '(' + text + ')';
const factorValue = value => value < 0n ? parentheses(decimal(value)) : decimal(value);
const noun = (count, singular, plural) => count + ' ' + (count === 1 ? singular : plural);
const inkStyle = index => '--root-fill:' + palettes[index][0] + ';--root-ink:' + palettes[index][1];
const rootSpan = (index, label, extra = '', styles = '') => '<span class="root-color ' + extra
  + '" style="' + inkStyle(index) + styles + '">' + label + '</span>';

function caption(power) {
  if (power === options.degree) return 'Principal';
  if (power === options.degree - 1) return 'Suma';
  if (!power) return 'Producto';
  return noun(weight(power), 'raíz', 'raíces');
}

function renderCoefficients() {
  parts.coefficients.innerHTML = Array.from({ length: options.degree + 1 }, (_, index) => {
    const power = options.degree - index;
    return '<button type="button" class="coefficient" data-power="' + power + '" aria-pressed="'
      + (power === options.power) + '"><span class="math">' + coefficientName(power)
      + '</span><small>' + caption(power) + '</small></button>';
  }).join('');
}

function renderFactors(choice) {
  parts.factors.classList.toggle('is-selecting', Boolean(choice));
  const leadingFactor = options.monic ? '' : '<span class="factor scale"><span>' + sub('a', 'n') + '</span></span>';
  parts.factors.innerHTML = leadingFactor + roots().map((_, index) => {
    const choseRoot = choice?.includes(index);
    return '<span class="factor">(<span class="piece x ' + (choice && !choseRoot ? 'chosen' : '') + '">x</span>'
      + rootSpan(index, '−' + rootId(index), 'piece ' + (choseRoot ? 'chosen' : '')) + ')</span>';
  }).join('');
}

function productChip(choice, newest) {
  const items = choice.map(index => rootSpan(index, rootId(index)));
  const power = options.power;
  const commonFactor = power ? xPower(power) : '';
  const sign = choice.length % 2 ? '−' : '';
  return '<span class="product-chip' + (newest ? ' new' : '') + '">'
    + sign + (items.join('·') || (commonFactor ? '' : '1')) + commonFactor + '</span>';
}

function renderSymbolic(choices) {
  const power = options.power;
  const count = weight(power);
  if (accumulated !== choices.length) {
    parts['symbolic-result'].innerHTML = 'Coeficiente de destino <strong class="math">' + coefficientName(power) + '</strong>';
    return;
  }
  const target = coefficientName(power) + ' = ';
  if (!count) {
    parts['symbolic-result'].innerHTML = '<strong class="math">' + target + (options.monic ? '1' : sub('a', 'n')) + '</strong>';
    return;
  }
  const scale = options.monic ? '' : sub('a', 'n');
  const sign = count % 2 ? '−' : '';
  const items = choices.map(choice => '<span class="math">' + choice.map(rootId).join('·') + '</span>');
  const mustGroup = choices.length > 1 && (sign || scale);
  parts['symbolic-result'].innerHTML = '<strong class="math">' + target + sign + scale + (mustGroup ? '(' : '')
    + items.join(' + ') + (mustGroup ? ')' : '') + '</strong>';
}

function renderStep() {
  const power = options.power;
  const count = weight(power);
  const choices = choicesFor(power);
  const current = selecting ? choices[accumulated] : undefined;
  const complete = accumulated === choices.length;
  renderFactors(current);
  const task = count === 0 ? 'toma solo las letras <span class="math">x</span>'
    : power === 0 ? 'toma todas las raíces'
      : 'toma ' + noun(count, 'raíz', 'raíces') + ' y elige <span class="math">x</span> en '
        + (power === 1 ? 'el factor que queda' : 'los otros ' + power + ' factores');
  parts['term-hint'].innerHTML = 'Para ' + (power ? '<span class="math">' + xPower(power) + '</span>' : 'el término independiente')
    + ', ' + task + '.';
  parts.progress.textContent = accumulated + ' / ' + noun(choices.length, 'producto', 'productos');
  const label = current ? 'Multiplica las piezas resaltadas' : complete ? 'Ya están todos los productos' : accumulated ? 'Producto incorporado' : 'Pulsa «Iniciar» o avanza paso a paso';
  const scaleNote = options.monic ? '' : ' El factor aₙ multiplica el resultado.';
  if (current) {
    const grouped = current.map((index, order) => rootSpan(index, '(−' + rootId(index) + ')', 'joined',
      ';--order:' + order + ';--offset:' + ((order - (current.length - 1) / 2) * 14) + 'px'));
    if (power) grouped.push(xPower(power));
    parts['active-product'].innerHTML = label + ' <span aria-hidden="true">→</span> <span class="active-expression">'
      + (grouped.join(' · ') || '1') + '</span>';
  } else {
    parts['active-product'].textContent = label + (complete ? '.' + scaleNote : '.');
  }
  const shelf = parts.products;
  shelf.innerHTML = choices.slice(0, accumulated).map((choice, index) => productChip(choice, !selecting && index === accumulated - 1)).join('');
  shelf.scrollTop = shelf.scrollHeight;
  parts['step-status'].textContent = label + '. ' + parts.progress.textContent + '.';
  renderSymbolic(choices);
  parts.play.textContent = playing ? 'Ⅱ Pausar' : complete ? '▶ Volver a ver' : accumulated || selecting ? '▶ Continuar' : '▶ Iniciar';
  parts.previous.disabled = !selecting && accumulated === 0;
  parts.next.disabled = complete;
}

function renderExample() {
  const values = roots();
  const n = options.degree;
  const power = options.power;
  const chosen = choicesFor(power);
  const count = weight(power);
  const a = principal();
  const prefix = a === unit ? '' : decimal(a) + ' ';
  const factors = values.map(value => '<span>(x ' + (value < 0n ? '+ ' + decimal(-value) : '− ' + decimal(value)) + ')</span>').join(' ');
  const expanded = [];
  for (let exponent = n; exponent >= 0; exponent--) {
    const value = coefficient(exponent);
    if (!value) continue;
    const magnitude = value < 0n ? -value : value;
    const suppressOne = exponent > 0 && magnitude === unit ** BigInt(n - exponent + 1);
    const term = (suppressOne ? '' : decimal(magnitude, 3 * (n - exponent + 1))) + (exponent ? xPower(exponent) : '');
    expanded.push('<span class="numeric-term">' + (value < 0n ? '−' : expanded.length ? '+' : '') + ' ' + term + '</span>');
  }
  parts.polynomial.innerHTML = 'P(x) = ' + prefix + factors + '<span class="expanded">= ' + expanded.join(' ') + '</span>';
  const terms = chosen.map(choice => '<span class="numeric-term">'
    + (choice.map(index => factorValue(values[index])).join(' · ') || '1') + '</span>');
  const signedScale = a * parity(count);
  const sum = terms.join(' + ');
  let numeric = sum;
  if (signedScale !== unit) {
    const multiplier = signedScale === -unit ? '−' : factorValue(signedScale) + ' · ';
    numeric = multiplier + (terms.length > 1 || signedScale === -unit ? parentheses(sum) : sum);
  }
  const result = decimal(coefficient(power), 3 * (count + 1));
  parts['numeric-label'].innerHTML = caption(power) === 'Principal' ? 'Coeficiente principal' : 'Cálculo de <span class="math">' + coefficientName(power) + '</span>';
  parts.numeric.innerHTML = coefficientName(power) + ' = ' + (count ? numeric + ' = ' : '') + result;
  const leadingValue = decimal(a);
  const secondValue = decimal(coefficient(n - 1), 6);
  const constant = decimal(coefficient(0), 3 * (n + 1));
  parts.sum.innerHTML = values.map(factorValue).join(' + ') + ' = ' + decimal(values.reduce((acc, value) => acc + value, 0n))
    + '<br>−' + coefficientName(n - 1) + ' / ' + coefficientName(n) + ' = −(' + secondValue
    + ') / (' + leadingValue + ')';
  parts.product.innerHTML = values.map(factorValue).join(' · ') + ' = '
    + decimal(productOf(combinations(n, n)[0]), 3 * n) + '<br>(−1)<sup>' + n + '</sup> '
    + coefficientName(0) + ' / ' + coefficientName(n) + ' = (−1)<sup>' + n + '</sup> · ('
    + constant + ') / (' + leadingValue + ')';
}

function renderFields() {
  parts['leading-option'].hidden = options.monic;
  parts.leading.value = decimal(options.leading).replace('−', '-');
  parts.roots.innerHTML = roots().map((value, index) => '<label class="root-color" style="' + inkStyle(index)
    + '"><span class="math" aria-hidden="true">' + rootId(index) + '</span><input aria-label="Raíz ' + (index + 1)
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
  playing = false;
  clearTimeout(timer);
}

function clearSteps() {
  pause();
  accumulated = 0;
  selecting = false;
}

function advance() {
  const total = choicesFor(options.power).length;
  if (accumulated === total) return;
  if (selecting) accumulated++;
  selecting = !selecting;
  if (accumulated === total) pause();
  renderStep();
}

function schedule() {
  if (playing) {
    const delay = (selecting ? 1030 : 490) * Number(parts.rate.value);
    timer = setTimeout(() => {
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
    renderStep();
    return;
  }
  if (accumulated === choicesFor(options.power).length) clearSteps();
  playing = true;
  if (!selecting) advance();
  else renderStep();
  schedule();
});
parts.rate.addEventListener('change', () => {
  clearTimeout(timer);
  schedule();
});
parts.next.addEventListener('click', () => { pause(); advance(); });
parts.previous.addEventListener('click', () => {
  pause();
  if (!selecting) accumulated--;
  selecting = !selecting;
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

changeStructure(options.power);
