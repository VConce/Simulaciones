'use strict';

(() => {
  const zero = [0n, 0n];
  const one = [1n, 0n];
  const add = ([a, b], [c, d]) => [a + c, b + d];
  const subtract = ([a, b], [c, d]) => [a - c, b - d];
  const multiply = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
  const negate = ([a, b]) => [-a, -b];
  const exactZero = ([a, b]) => a === 0n && b === 0n;
  const degree = polynomial => polynomial.length === 1 && exactZero(polynomial[0]) ? -1 : polynomial.length - 1;

  function trim(polynomial) {
    while (polynomial.length > 1 && exactZero(polynomial.at(-1))) polynomial.pop();
    return polynomial;
  }

  function integerGcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a < 0n ? -a : a;
  }

  function content(polynomial) {
    let gcd = 0n;
    for (const [real, imaginary] of polynomial) {
      gcd = integerGcd(integerGcd(gcd, real), imaginary);
      if (gcd === 1n) break;
    }
    return gcd;
  }

  const divideContent = (polynomial, divisor) => divisor > 1n
    ? polynomial.map(([real, imaginary]) => [real / divisor, imaginary / divisor]) : polynomial;
  const primitive = polynomial => divideContent(polynomial, content(polynomial));

  function derivative(polynomial) {
    return polynomial.length === 1 ? [zero]
      : polynomial.slice(1).map(([re, im], index) => [re * BigInt(index + 1), im * BigInt(index + 1)]);
  }

  // Pseudo-division stays in Z[i]. Quotients and remainders can be scaled by
  // a nonzero constant because only their roots and common factors matter.
  function pseudoDivide(dividend, divisor, keepQuotient = false) {
    const divisorDegree = degree(divisor);
    if (divisorDegree === 0) return keepQuotient ? primitive(dividend) : [zero];
    const leading = divisor.at(-1);
    let remainder = dividend.slice();
    let quotient = Array(Math.max(1, dividend.length - divisorDegree)).fill(zero);
    while (degree(remainder) >= divisorDegree) {
      const shift = degree(remainder) - divisorDegree;
      const coefficient = remainder.at(-1);
      remainder = remainder.map(value => multiply(leading, value));
      for (let index = 0; index <= divisorDegree; index++) {
        remainder[index + shift] = subtract(remainder[index + shift], multiply(coefficient, divisor[index]));
      }
      trim(remainder);
      if (keepQuotient) {
        quotient = quotient.map(value => multiply(leading, value));
        quotient[shift] = add(quotient[shift], coefficient);
        const common = content([...remainder, ...quotient]);
        remainder = divideContent(remainder, common);
        quotient = divideContent(quotient, common);
      } else {
        remainder = primitive(remainder);
      }
    }
    return keepQuotient ? primitive(trim(quotient)) : remainder;
  }

  function polynomialGcd(first, second) {
    while (degree(second) > 0) [first, second] = [second, pseudoDivide(first, second)];
    return degree(second) === 0 ? [one] : primitive(first);
  }

  function squareFreeFactors(polynomial) {
    let repeated = polynomialGcd(polynomial, derivative(polynomial));
    let distinct = pseudoDivide(polynomial, repeated, true);
    const factors = [];
    for (let multiplicity = 1; degree(distinct) > 0; multiplicity++) {
      const shared = polynomialGcd(distinct, repeated);
      const factor = pseudoDivide(distinct, shared, true);
      if (degree(factor) > 0) factors.push({ factor, multiplicity });
      distinct = shared;
      repeated = pseudoDivide(repeated, shared, true);
    }
    return factors;
  }

  function realPartFactor(polynomial) {
    const real = trim(polynomial.map(([re]) => [re, 0n]));
    const imaginary = trim(polynomial.map(([, im]) => [im, 0n]));
    return polynomialGcd(real, imaginary);
  }

  // The square-free real factor is also used to count real roots by Sturm's
  // theorem, including when a conjugate pair is numerically close to the axis.
  function countRealRoots(polynomial) {
    const chain = [polynomial, derivative(polynomial)];
    while (degree(chain.at(-1)) > 0) {
      const divisor = chain.at(-1);
      const positiveLead = divisor.at(-1)[0] < 0n ? divisor.map(negate) : divisor;
      const remainder = pseudoDivide(chain.at(-2), positiveLead).map(negate);
      if (degree(remainder) < 0) break;
      chain.push(remainder);
    }
    const changes = direction => {
      const signs = chain.map(term => (term.at(-1)[0] < 0n ? -1 : 1) * (term.length % 2 === 0 ? direction : 1));
      return signs.slice(1).filter((sign, index) => sign !== signs[index]).length;
    };
    return changes(-1) - changes(1);
  }

  const magnitude = ([real, imaginary]) => Math.hypot(real, imaginary);
  const finite = value => value.every(Number.isFinite);
  const times = ([real, imaginary], scale) => [real * scale, imaginary * scale];
  const divide = ([a, b], [c, d]) => {
    const square = c * c + d * d;
    return [(a * c + b * d) / square, (b * c - a * d) / square];
  };

  function floatingCoefficients(exact) {
    let maximum = 0n;
    for (const coefficient of exact) {
      for (const value of coefficient) {
        if (value > maximum) maximum = value;
        if (-value > maximum) maximum = -value;
      }
    }
    const shift = Math.max(0, maximum.toString().length - 220);
    const divisor = 10n ** BigInt(shift);
    const largest = Number(maximum / divisor);
    return exact.map(coefficient => coefficient.map(value => Number(value / divisor) / largest));
  }

  function evaluate(polynomial, at, absolute = magnitude(at)) {
    let value = polynomial.at(-1);
    let derivativeValue = [0, 0];
    let scale = magnitude(value);
    for (let index = polynomial.length - 2; index >= 0; index--) {
      derivativeValue = add(multiply(at, derivativeValue), value);
      value = add(multiply(at, value), polynomial[index]);
      scale = scale * absolute + magnitude(polynomial[index]);
    }
    return { value, derivativeValue, scale };
  }

  function initialGuesses(polynomial, attempt) {
    const hull = [];
    const slope = (from, to) => (to[1] - from[1]) / (to[0] - from[0]);
    for (const [index, coefficient] of polynomial.entries()) {
      const absolute = magnitude(coefficient);
      if (!absolute) continue;
      const point = [index, Math.log(absolute)];
      while (hull.length > 1 && slope(hull.at(-2), hull.at(-1)) <= slope(hull.at(-1), point)) hull.pop();
      hull.push(point);
    }
    return hull.slice(1).flatMap((point, index) => {
      const previous = hull[index];
      const count = point[0] - previous[0];
      const radius = Math.exp(-slope(previous, point)) * (attempt % 2 ? 1.08 : 1);
      return Array.from({ length: count }, (_, position) => {
        const angle = 2 * Math.PI * ((position + 0.37) / count + index * 0.123 + attempt * 0.179);
        return [radius * Math.cos(angle), radius * Math.sin(angle)];
      });
    });
  }

  function solutionError(polynomial, roots) {
    let error = 0;
    for (const root of roots) {
      const { value, scale } = evaluate(polynomial, root);
      error = Math.max(error, magnitude(value) / (scale || 1));
    }
    // Check the entire set as well as each residual, since a duplicated root
    // can otherwise hide a missing root in simultaneous iteration.
    let monic = [[1, 0]];
    for (const root of roots) {
      const next = Array(monic.length + 1).fill([0, 0]);
      for (const [power, coefficient] of monic.entries()) {
        next[power] = subtract(next[power], multiply(coefficient, root));
        next[power + 1] = add(next[power + 1], coefficient);
      }
      monic = next;
    }
    const leading = polynomial.at(-1);
    const coefficientError = polynomial.reduce((largest, coefficient, index) =>
      Math.max(largest, magnitude(subtract(coefficient, multiply(leading, monic[index])))), 0);
    return Math.max(error, coefficientError);
  }

  function approximateRoots(exact) {
    const hasZero = exactZero(exact[0]);
    const polynomial = floatingCoefficients(hasZero ? exact.slice(1) : exact);
    const n = polynomial.length - 1;
    if (n < 2) {
      const roots = n === 0 ? [] : [divide(negate(polynomial[0]), polynomial[1])];
      if (hasZero) roots.push([0, 0]);
      return { roots, error: 0 };
    }

    // Ehrlich–Aberth iteration with seeds from the upper Newton polygon.
    // Bini and Robol, https://doi.org/10.1016/j.cam.2013.04.037
    let best;
    for (let attempt = 0; attempt < 5; attempt++) {
      let roots = initialGuesses(polynomial, attempt);
      for (let iteration = 0; iteration < 150; iteration++) {
        let converged = true;
        roots = roots.map((root, index) => {
          const absolute = magnitude(root);
          const { value, derivativeValue } = evaluate(polynomial, root, absolute);
          const newton = divide(value, derivativeValue);
          let interaction = [0, 0];
          for (let other = 0; other < roots.length; other++) {
            if (other !== index) interaction = add(interaction, divide([1, 0], subtract(root, roots[other])));
          }
          let move = divide(newton, subtract([1, 0], multiply(newton, interaction)));
          if (!finite(move)) move = times(multiply(root, [0.015, 0.03]), index % 2 ? -1 : 1);
          const distance = magnitude(move);
          const limit = 2 * Math.max(absolute, 1e-16);
          if (distance > limit) move = times(move, limit / distance);
          if (distance > 4e-14 * Math.max(absolute, 1e-16)) converged = false;
          return subtract(root, move);
        });
        if (converged) break;
      }
      const error = solutionError(polynomial, roots);
      if (!best || error < best.error) best = { roots, error };
      if (error <= 5e-12) break;
    }
    if (hasZero) best.roots.push([0, 0]);
    return best;
  }

  function solve(coefficients) {
    const polynomial = trim(coefficients.slice());
    const actualDegree = degree(polynomial);
    const roots = [];
    if (actualDegree <= 0) return { degree: actualDegree, roots, accurate: true };
    let accurate = true;
    for (const { factor, multiplicity } of squareFreeFactors(polynomial)) {
      const common = realPartFactor(factor);
      const real = degree(common) > 0 ? approximateRoots(common) : { roots: [], error: 0 };
      const remaining = pseudoDivide(factor, common, true);
      const other = degree(remaining) > 0 ? approximateRoots(remaining) : { roots: [], error: 0 };
      const realCount = degree(common) > 0 ? countRealRoots(common) : 0;
      const axisDistance = ([re, im]) => Math.abs(im) / Math.max(1, Math.abs(re));
      real.roots.sort((first, second) => axisDistance(first) - axisDistance(second));
      for (const [index, value] of real.roots.entries()) {
        const onAxis = index < realCount;
        if (onAxis && axisDistance(value) > 1e-7) accurate = false;
        roots.push({ re: value[0], im: onAxis ? 0 : value[1], real: onAxis, multiplicity });
      }
      for (const [re, im] of other.roots) {
        if (!im) accurate = false;
        roots.push({ re, im, real: false, multiplicity });
      }
      if (!(real.error < 1e-8 && other.error < 1e-8)) accurate = false;
    }
    roots.sort((a, b) => a.re - b.re || a.im - b.im);
    return { degree: actualDegree, roots, accurate: accurate && roots.reduce((count, root) => count + root.multiplicity, 0) === actualDegree };
  }

  if (typeof module !== 'undefined') module.exports = { solve };
  else window.polynomialZeros = { solve };
})();
