(function () {
  "use strict";
  const logFact = [0];
  function logFactorial(n) {
    for (let i = logFact.length; i <= n; i++) logFact.push(logFact[i - 1] + Math.log(i));
    return logFact[n];
  }
  function logChoose(n, k) {
    return k < 0 || k > n ? -Infinity : logFactorial(n) - logFactorial(k) - logFactorial(n - k);
  }
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const integer = (n, random) => Math.floor(n * random());
  const varied = (key, label, min, max, step = 1, unit = "") => ({ key, label, min, max, step, unit });
  const preset = (label, params, visual, variable, description, unit = "") => ({ label, params, visual, variable, description, unit });
  const positiveU = random => Math.max(Number.MIN_VALUE, random());
  const geometric = (p, random) => p === 1 ? 1 : 1 + Math.floor(Math.log1p(-random()) / Math.log1p(-p));

  function discrete(lo, mass, mean, variance, sample, infinite = false) {
    const hi = lo + mass.length - 1;
    const cumulative = new Float64Array(mass.length);
    let total = 0;
    for (let i = 0; i < mass.length; i++) cumulative[i] = total += mass[i];
    const factor = infinite ? 1 : total;
    const pmf = k => Number.isInteger(k) && k >= lo && k <= hi ? mass[k - lo] / factor : 0;
    const cdf = x => x < lo ? 0 : x >= hi ? 1 : clamp(cumulative[Math.floor(x) - lo] / factor, 0, 1);
    function quantile(p) {
      let a = lo, b = hi;
      while (a < b) {
        const mid = Math.floor((a + b) / 2);
        if (cdf(mid) < p) a = mid + 1;
        else b = mid;
      }
      return a;
    }
    const near = quantile(.001), far = quantile(.999);
    const pad = Math.max(1, Math.ceil((far - near) * .10));
    const range = [Math.max(lo, near - pad) - .5, Math.min(hi + 1, far + pad) + .5];
    return { discrete: true, lo, hi: infinite ? Infinity : hi, mean, variance, pmf, cdf, quantile, sample, range };
  }

  function tail(lo, massAt, mean, variance) {
    const end = Math.ceil(mean + 18 * Math.sqrt(variance) + 20);
    const mass = [];
    let total = 0;
    for (let k = lo; k <= end || (total < 1 - 1e-12 && k < 24000); k++) {
      const value = massAt(k);
      mass.push(value);
      total += value;
    }
    return mass;
  }

  function diceMass(n, s) {
    let prev = new Float64Array([1]);
    for (let d = 0; d < n; d++) {
      const next = new Float64Array(prev.length + s - 1);
      for (let i = 0; i < prev.length; i++) {
        const share = prev[i] / s;
        for (let j = 0; j < s; j++) next[i + j] += share;
      }
      prev = next;
    }
    return prev;
  }

  function continuous(lo, hi, mean, variance, pdf, cdf, sample, range) {
    return { discrete: false, lo, hi, mean, variance, pdf, cdf, sample, range };
  }

  // Approximation of erf with maximum absolute error below 1.5e−7.
  function erf(x) {
    if (!x) return 0;
    const t = 1 / (1 + .3275911 * Math.abs(x));
    const poly = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t;
    return Math.sign(x) * (1 - poly * Math.exp(-x * x));
  }

  const models = [
    {
      id: "dados", name: "Dados", mark: "dice", law: "Suma de uniformes discretas",
      fields: [{ key: "s", label: "Caras por dado", values: [4, 6, 8, 10, 20] }, varied("n", "Dados por lanzamiento", 1, 100)],
      presets: [
        preset("Dados clásicos", { s: 6, n: 2 }, "dice", "Suma de las caras", "Lanza dados equilibrados a la vez y suma los valores obtenidos."),
        preset("Dados de rol", { s: 20, n: 1 }, "dice", "Suma de las caras", "Prueba un dado de veinte caras y compáralo con la suma de varios."),
        preset("Muchos dados", { s: 6, n: 30 }, "dice", "Suma de las caras", "Observa cómo cambia la forma de la distribución al sumar muchos dados.")
      ],
      build({ n, s, operation = "sum" }) {
        const combine = {
          sum: (a, b) => a + b, subtract: (a, b) => a - b, max: (a, b) => Math.max(a, b),
          multiply: (a, b) => a * b, quotient: (a, b) => Math.floor(a / b), remainder: (a, b) => a % b,
        }[operation];
        const sample = (random, detail) => {
          const outcomes = detail ? [] : null;
          let value = 1 + integer(s, random);
          if (outcomes) outcomes.push(value);
          for (let i = 1; i < n; i++) {
            const face = 1 + integer(s, random);
            value = combine(value, face);
            if (outcomes) outcomes.push(face);
          }
          return { value, outcomes };
        };
        if (operation === "sum") return discrete(n, diceMass(n, s), n * (s + 1) / 2, n * (s * s - 1) / 12, sample);
        if (operation === "max") {
          const mass = Array.from({length:s}, (_,i) => ((i+1)/s)**n - (i/s)**n);
          const mean = mass.reduce((a,p,i) => a+p*(i+1),0);
          const variance = mass.reduce((a,p,i) => a+p*(i+1-mean)**2,0);
          return discrete(1,mass,mean,variance,sample);
        }
        if (operation === "subtract") return discrete(1-(n-1)*s, diceMass(n,s), (2-n)*(s+1)/2, n*(s*s-1)/12,sample);
        let mass = new Map(Array.from({length:s},(_,i)=>[i+1,1/s]));
        for (let die=1;die<n;die++) {
          const next = new Map();
          for (const [value, probability] of mass) for(let face=1;face<=s;face++) {
            const result = combine(value,face);
            next.set(result,(next.get(result)||0)+probability/s);
          }
          mass = next;
        }
        const values = Array.from(mass.keys()).sort((a,b)=>a-b);
        const cums = []; let total=0;
        for(const value of values) cums.push(total+=mass.get(value));
        const mean=values.reduce((sum,v)=>sum+v*mass.get(v),0);
        const variance=values.reduce((sum,v)=>sum+(v-mean)**2*mass.get(v),0);
        const cdf=x=>{const i=bound(values,x,true);return i?clamp(cums[i-1]/total,0,1):0;};
        return {discrete:true,lo:values[0],hi:values.at(-1),mean,variance,pmf:k=>(mass.get(k)||0)/total,cdf,sample,range:[values[0]-.5,values.at(-1)+.5]};
      },
      notation: {
        mass: "P(X=k)=s⁻ⁿ [zᵏ](z+z²+⋯+zˢ)ⁿ",
        note: "[zᵏ] significa «coeficiente de zᵏ». Solo hay masa para n≤k≤ns. Para un dado, P(X=k)=1/s si 1≤k≤s.",
        mean: "n(s+1)/2", variance: "n(s²−1)/12"
      },
      question: "Compara un dado con dos dados. ¿Por qué las sumas del centro aparecen más a menudo?"
    },
    {
      id: "binomial", name: "Binomial", mark: "coin", law: "Éxitos en un número fijo de ensayos",
      fields: [varied("n", "Ensayos por repetición", 1, 100), varied("p", "Probabilidad de éxito (p)", 0, 1, .01)],
      presets: [
        preset("Monedas", { n: 8, p: .5 }, "coin", "Número de caras", "Lanza varias monedas independientes y cuenta las caras. Con un ensayo tienes una Bernoulli."),
        preset("Tiros libres", { n: 10, p: .7 }, "basket", "Número de canastas", "El modelo supone que cada tiro tiene la misma probabilidad de entrar y que los tiros son independientes."),
        preset("Reconocer al azar", { n: 12, p: .25 }, "quiz", "Número de aciertos", "Elige al azar una de cuatro opciones en cada pregunta.")
      ],
      build({ n, p }) {
        const mass = Array.from({ length: n + 1 }, (_, k) => p === 0 || p === 1 ? Number(k === n * p)
          : Math.exp(logChoose(n, k) + k * Math.log(p) + (n - k) * Math.log1p(-p)));
        return discrete(0, mass, n * p, n * p * (1 - p), (random, detail) => {
          let value = 0;
          const outcomes = detail ? [] : null;
          for (let i = 0; i < n; i++) {
            const success = Number(random() < p);
            value += success;
            if (outcomes) outcomes.push(success);
          }
          return { value, outcomes };
        });
      },
      notation: {
        mass: "P(X=k)=C(n,k) pᵏ(1−p)ⁿ⁻ᵏ",
        note: "Para k=0,1,…,n. C(n,k) cuenta las posiciones que pueden ocupar los k éxitos. Si p=0 o p=1, el resultado es fijo.",
        mean: "np", variance: "np(1−p)"
      },
      question: "Sin cambiar p, aumenta n. ¿Cómo cambian el centro y la anchura de la gráfica?"
    },
    {
      id: "hipergeometrica", name: "Hipergeométrica", mark: "urn", law: "Muestreo sin reemplazo",
      fields: [varied("N", "Elementos totales (N)", 2, 100), varied("K", "Objetivos (K)", 0, "N"), varied("n", "Extracciones (n)", 1, "N")],
      presets: [
        preset("Urna · una bola roja", { N: 16, K: 1, n: 4 }, "urn", "Bolas rojas extraídas", "Saca bolas de la urna sin devolvérselas. Al empezar otra repetición, la urna vuelve a estar llena."),
        preset("Baraja · carta VConce", { N: 52, K: 1, n: 5 }, "cards", "Cartas objetivo en la mano", "Una carta de la baraja lleva la V de VConce. Reparte una mano sin reemplazo y busca esa carta."),
        preset("Urna · varias bolas rojas", { N: 24, K: 8, n: 7 }, "urn", "Bolas rojas extraídas", "Cambia cuántas bolas son rojas y compara con la binomial que tendría probabilidad K/N.")
      ],
      build({ N, K, n }) {
        const lo = Math.max(0, n - (N - K)), hi = Math.min(n, K);
        const mass = Array.from({ length: hi - lo + 1 }, (_, i) => {
          const k = i + lo;
          return Math.exp(logChoose(K, k) + logChoose(N - K, n - k) - logChoose(N, n));
        });
        const p = K / N;
        return discrete(lo, mass, n * p, n * p * (1 - p) * (N - n) / (N - 1), (random, detail) => {
          if (!detail) {
            let remaining = K, value = 0;
            for (let i = 0; i < n; i++) {
              if (random() < remaining / (N - i)) { value++; remaining--; }
            }
            return { value };
          }
          const deck = Array.from({ length: N }, (_, i) => i);
          const outcomes = [];
          let value = 0;
          for (let i = 0; i < n; i++) {
            const j = i + integer(N - i, random);
            [deck[i], deck[j]] = [deck[j], deck[i]];
            outcomes.push(deck[i]);
            if (deck[i] < K) value++;
          }
          return { value, outcomes };
        });
      },
      notation: {
        mass: "P(X=k)=C(K,k) C(N−K,n−k) / C(N,n)",
        note: "Elige k objetivos y n−k no objetivos. El rango va de max(0,n−N+K) a min(n,K).",
        mean: "nK/N", variance: "n(K/N)(1−K/N)(N−n)/(N−1)"
      },
      question: "Con una sola carta VConce y 52 cartas, ¿qué tamaño de mano te da una probabilidad de encontrarla del 50 %?"
    },
    {
      id: "geometrica", name: "Geométrica", mark: "target", law: "Ensayos hasta el primer éxito",
      fields: [varied("p", "Probabilidad de éxito (p)", .04, 1, .01)],
      presets: [
        preset("Hasta sacar cara", { p: .5 }, "coin", "Lanzamientos hasta la primera cara", "Lanza la moneda hasta la primera cara. El último ensayo, que acaba en éxito, también cuenta."),
        preset("Hasta sacar un seis", { p: 1 / 6 }, "target", "Lanzamientos hasta el primer seis", "Lanza un dado equilibrado hasta sacar un seis. Al mover p exploras otros ensayos con distinto éxito.")
      ],
      build({ p }) {
        const mean = 1 / p, variance = (1 - p) / (p * p);
        const pmf = k => p * (1 - p) ** (k - 1);
        const model = discrete(1, tail(1, pmf, mean, variance), mean, variance, (random, detail) => {
          const value = geometric(p, random);
          return { value, outcomes: detail ? Array.from({ length: Math.min(value, 20) }, (_, i) => Number(i + 1 === value)) : null };
        }, true);
        model.cdf = x => x < 1 ? 0 : p === 1 ? 1 : -Math.expm1(Math.floor(x) * Math.log1p(-p));
        model.pmf = k => Number.isInteger(k) && k >= 1 ? pmf(k) : 0;
        return model;
      },
      notation: {
        mass: "P(X=k)=(1−p)ᵏ⁻¹p",
        cdf: "F(x)=1−(1−p)^(⌊x⌋)   (x≥1)",
        note: "Para k=1,2,…. Antes del primer éxito se necesitan k−1 fallos. F(x)=0 si x<1.",
        mean: "1/p", variance: "(1−p)/p²"
      },
      question: "Elige p=0.25. ¿Qué probabilidad hay de necesitar más de cuatro ensayos?"
    },
    {
      id: "negbin", name: "Binomial negativa", mark: "streak", law: "Ensayos hasta el éxito número r",
      fields: [varied("r", "Éxitos que buscamos (r)", 1, 20), varied("p", "Probabilidad de éxito (p)", .04, 1, .01)],
      presets: [
        preset("Tres caras", { r: 3, p: .5 }, "coin", "Lanzamientos hasta la última cara", "Sigue lanzando hasta reunir el número de caras indicado."),
        preset("Tiros para clasificar", { r: 5, p: .7 }, "basket", "Tiros hasta la última canasta", "Cuenta cuántos tiros hacen falta para encestar el número de veces elegido.")
      ],
      build({ r, p }) {
        const mean = r / p, variance = r * (1 - p) / (p * p);
        const pmf = k => p === 1 ? Number(k === r)
          : Math.exp(logChoose(k - 1, r - 1) + r * Math.log(p) + (k - r) * Math.log1p(-p));
        const model = discrete(r, tail(r, pmf, mean, variance), mean, variance, (random, detail) => {
          let value = 0;
          const ends = new Set();
          for (let i = 0; i < r; i++) { value += geometric(p, random); ends.add(value); }
          return { value, outcomes: detail ? Array.from({ length: Math.min(value, 20) }, (_, i) => Number(ends.has(i + 1))) : null };
        }, true);
        model.pmf = k => Number.isInteger(k) && k >= r ? pmf(k) : 0;
        return model;
      },
      notation: {
        mass: "P(X=k)=C(k−1,r−1) pʳ(1−p)ᵏ⁻ʳ",
        note: "Para k=r,r+1,…. Se cuentan los ensayos totales. El último debe ser el éxito número r. Si r=1, recuperas la geométrica.",
        mean: "r/p", variance: "r(1−p)/p²"
      },
      question: "Prueba r=1. ¿Coinciden la media y la gráfica con las del experimento geométrico?"
    },
    {
      id: "poisson", name: "Poisson", mark: "events", law: "Recuento en un intervalo",
      fields: [varied("r", "Tasa por minuto (r)", .1, 10, .1), varied("t", "Intervalo (t)", 1, 12, 1, "min")],
      presets: [
        preset("Llegadas de clientes", { r: 1.2, t: 4 }, "timeline", "Clientes que llegan", "Cuenta llegadas independientes durante un intervalo. El modelo usa una tasa media constante."),
        preset("Llamadas a recepción", { r: .8, t: 5 }, "phone", "Llamadas recibidas", "Observa el número de llamadas que entran en recepción en el tiempo elegido."),
        preset("Vehículos en un tramo", { r: 2, t: 3 }, "road", "Vehículos que pasan", "Cuenta los pasos por un punto si el tráfico es poco intenso y aproximadamente independiente.")
      ],
      build({ r, t }) {
        const lambda = r * t;
        const pmf = k => Math.exp(-lambda + k * Math.log(lambda) - logFactorial(k));
        const model = discrete(0, tail(0, pmf, lambda, lambda), lambda, lambda, (random, detail) => {
          let time = 0, value = 0;
          const outcomes = detail ? [] : null;
          while (true) {
            time -= Math.log(positiveU(random)) / r;
            if (time > t) break;
            value++;
            if (outcomes) outcomes.push(time);
          }
          return { value, outcomes };
        }, true);
        model.pmf = k => Number.isInteger(k) && k >= 0 ? pmf(k) : 0;
        return model;
      },
      notation: {
        mass: "P(X=k)=exp(−λ)λᵏ/k!   ·   λ=rt",
        note: "Para k=0,1,2,…. λ es el número medio de sucesos en el intervalo completo.",
        mean: "λ", variance: "λ"
      },
      question: "Duplica el tiempo de observación. ¿Se duplican la media, la varianza y la desviación típica?"
    },
    {
      id: "uniforme", name: "Uniforme", mark: "wheel", law: "Uniforme continua",
      fields: [varied("a", "Extremo inferior (a)", 0, 29, .5), varied("b", "Extremo superior (b)", "a+", 60, .5)],
      presets: [
        preset("Espera del autobús", { a: 0, b: 12 }, "bus", "Minutos de espera", "Si el autobús circula a intervalos regulares y llegas en un momento uniforme, todos los tramos de espera de igual longitud tienen la misma probabilidad.", "min"),
        preset("Ruleta en fracciones de vuelta", { a: 0, b: 1 }, "wheel", "Fracción o posición de giro", "Marca un tramo de la escala. La posición final es uniforme entre los extremos elegidos."),
        preset("Punto sobre una regla", { a: 5, b: 20 }, "ruler", "Posición sobre la regla", "Selecciona un punto al azar en un tramo de una regla graduada.", "cm")
      ],
      build({ a, b }) {
        const w = b - a;
        return continuous(a, b, (a + b) / 2, w * w / 12, x => x >= a && x <= b ? 1 / w : 0,
          x => clamp((x - a) / w, 0, 1), random => ({ value: a + w * random() }), [a - .06 * w, b + .06 * w]);
      },
      notation: {
        mass: "f(x)=1/(b−a)   (a≤x≤b)",
        cdf: "F(x)=(x−a)/(b−a)   (a≤x≤b)",
        note: "Fuera del intervalo f(x)=0. La acumulada es 0 a la izquierda de a y 1 a la derecha de b.",
        mean: "(a+b)/2", variance: "(b−a)²/12"
      },
      question: "¿Tiene la misma probabilidad esperar entre 0 y 2 minutos que entre 4 y 6? Prueba un intervalo de 12 minutos."
    },
    {
      id: "normal", name: "Normal", mark: "normal", law: "Distribución normal o gaussiana",
      fields: [varied("mu", "Media (μ)", -20, 220, .5), varied("sigma", "Desviación típica (σ)", .5, 30, .5)],
      presets: [
        preset("Alturas de un grupo", { mu: 170, sigma: 8 }, "ruler", "Altura", "Este es un modelo aproximado para una población concreta. Cambia la media y la dispersión y compara las muestras.", "cm"),
        preset("Error de un sensor", { mu: 0, sigma: 2 }, "sensor", "Error de medida", "Un instrumento ideal produce errores centrados en cero. Toma una lectura y mide cuánto se aparta del valor real.", "mm"),
        preset("Diámetro de piezas", { mu: 20, sigma: .5 }, "factory", "Diámetro", "Un proceso de fabricación produce medidas que fluctúan alrededor del valor objetivo.", "mm")
      ],
      build({ mu, sigma }) {
        return continuous(-Infinity, Infinity, mu, sigma * sigma,
          x => Math.exp(-.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI)),
          x => .5 * (1 + erf((x - mu) / (sigma * Math.SQRT2))),
          random => ({ value: mu + sigma * Math.sqrt(-2 * Math.log(positiveU(random))) * Math.cos(2 * Math.PI * random()) }),
          [mu - 4 * sigma, mu + 4 * sigma]);
      },
      notation: {
        mass: "f(x)=exp(−(x−μ)²/(2σ²))/(σ√(2π))",
        cdf: "F(x)=Φ((x−μ)/σ)",
        note: "Φ es la acumulada de la normal estándar. La probabilidad de un intervalo es el área bajo la curva.",
        mean: "μ", variance: "σ²"
      },
      question: "¿Qué proporción queda entre μ−σ y μ+σ? Cambia σ y comprueba cómo se ensancha la campana."
    },
    {
      id: "exponencial", name: "Exponencial", mark: "clock", law: "Espera hasta el primer suceso",
      fields: [varied("lambda", "Tasa (λ)", .05, 5, .05), varied("horizon", "Escala del reloj", 1, 60, 1)],
      presets: [
        preset("Espera de una llamada", { lambda: .3, horizon: 15 }, "clock", "Tiempo hasta la llamada", "Mide el tiempo hasta la primera llamada en un proceso con tasa constante.", "min"),
        preset("Llegada de un cliente", { lambda: .6, horizon: 10 }, "bus", "Tiempo hasta la próxima llegada", "Supón que las llegadas siguen un proceso de Poisson y observa el tiempo entre dos llegadas consecutivas.", "min"),
        preset("Vida de un componente", { lambda: .1, horizon: 40 }, "factory", "Tiempo hasta el fallo", "Modelo ideal con tasa de fallo constante. El reloj inicia en cero en cada repetición.", "h")
      ],
      build({ lambda }) {
        const mean = 1 / lambda;
        return continuous(0, Infinity, mean, mean * mean, x => x < 0 ? 0 : lambda * Math.exp(-lambda * x),
          x => x < 0 ? 0 : -Math.expm1(-lambda * x),
          random => ({ value: -Math.log1p(-random()) / lambda }), [0, 6 * mean]);
      },
      notation: {
        mass: "f(x)=λ exp(−λx)   (x≥0)",
        cdf: "F(x)=1−exp(−λx)   (x≥0)",
        note: "Para x<0, la densidad y la acumulada valen 0. λ es una tasa, no un tiempo medio. La escala del reloj solo cambia el dibujo.",
        mean: "1/λ", variance: "1/λ²"
      },
      question: "¿Qué ocurre con el tiempo medio de espera al duplicar la tasa?"
    },
    {
      id: "triangular", name: "Triangular", mark: "triangle", law: "Entre dos extremos con un valor más probable",
      fields: [varied("a", "Extremo inferior (a)", 0, 29, .5), varied("b", "Extremo superior (b)", "a+", 60, .5), varied("c", "Moda (c)", "a", "b", .5)],
      presets: [
        preset("Duración de una tarea", { a: 2, b: 12, c: 5 }, "clock", "Tiempo de trabajo", "Estimamos un mínimo, una duración más probable y un máximo. La densidad cambia linealmente de cada extremo a la moda.", "min"),
        preset("Viaje al instituto", { a: 10, b: 35, c: 18 }, "road", "Tiempo de viaje", "Representa un trayecto que suele durar alrededor de 18 minutos y que, en este modelo, va de 10 a 35.", "min")
      ],
      build({ a, b, c }) {
        const w = b - a, left = c - a, right = b - c, center = left / w;
        const mean = (a + b + c) / 3, variance = (w*w + left*left + right*right) / 36;
        return continuous(a, b, mean, variance, x => {
          if (x < a || x > b) return 0;
          if (x === c) return 2 / w;
          return x < c ? 2 * (x - a) / (w * left) : 2 * (b - x) / (w * right);
        }, x => {
          if (x <= a) return 0;
          if (x >= b) return 1;
          return x < c ? (x - a) ** 2 / (w * left) : 1 - (b - x) ** 2 / (w * right);
        }, random => {
          const u = random();
          return { value: u < center ? a + Math.sqrt(u * w * left) : b - Math.sqrt((1 - u) * w * right) };
        }, [a - .06 * w, b + .06 * w]);
      },
      notation: {
        mass: "f(x)=2(x−a)/((b−a)(c−a))  si a≤x<c;   2(b−x)/((b−a)(b−c))  si c<x≤b",
        cdf: "F(x)=(x−a)²/((b−a)(c−a))  si a<x<c;   1−(b−x)²/((b−a)(b−c))  si c<x<b",
        note: "En la moda, f(c)=2/(b−a) y F(c)=(c−a)/(b−a). Si c coincide con un extremo, desaparece su rama. Fuera del soporte f=0; F pasa de 0 a 1.",
        mean: "(a+b+c)/3", variance: "((b−a)²+(c−a)²+(b−c)²)/36"
      },
      question: "Acerca la moda al mínimo. ¿Se mueve la media exactamente lo mismo que la moda?"
    }
  ];

  function limits(field, params) {
    const value = x => typeof x === "number" ? x : x === "a+" ? params.a + .5 : params[x];
    return [value(field.min), field.key === "n" && params.operation === "multiply" ? 6 : value(field.max)];
  }

  function normalize(model, params) {
    const fixed = { ...params };
    if (model.id === "dados") { fixed.operation ||= "sum"; if (fixed.operation === "multiply") fixed.n = Math.min(fixed.n, 6); }
    for (const field of model.fields) {
      if (field.values) continue;
      const [min, max] = limits(field, fixed);
      fixed[field.key] = clamp(fixed[field.key], min, max);
    }
    return fixed;
  }

  class Sample {
    constructor() { this.reset(); }
    reset() {
      this.n = 0;
      this.mean = 0;
      this.m2 = 0;
      this.items = [];
      this.sorted = [];
      this.seen = 0;
    }
    add(x) {
      this.items.push(x);
      this.n++;
      const delta = x - this.mean;
      this.mean += delta / this.n;
      this.m2 += delta * (x - this.mean);
    }
    variance() { return this.n ? Math.max(0, this.m2 / this.n) : NaN; }
    // Update the sorted result in a batch, only before rendering a new frame.
    sortedValues() {
      if (this.seen === this.n) return this.sorted;
      const extra = this.items.slice(this.seen).sort((a, b) => a - b);
      const merged = new Array(this.n), before = this.sorted;
      let a = 0, b = 0, at = 0;
      while (a < before.length && b < extra.length) merged[at++] = before[a] <= extra[b] ? before[a++] : extra[b++];
      while (a < before.length) merged[at++] = before[a++];
      while (b < extra.length) merged[at++] = extra[b++];
      this.sorted = merged;
      this.seen = this.n;
      return merged;
    }
  }

  function bound(list, x, inclusive = false) {
    let a = 0, b = list.length;
    while (a < b) {
      const m = (a + b) >>> 1;
      if (list[m] < x || (inclusive && list[m] === x)) a = m + 1;
      else b = m;
    }
    return a;
  }
  const api = { models, limits, normalize, Sample, bound, clamp };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.Probabilidad = api;
})();
