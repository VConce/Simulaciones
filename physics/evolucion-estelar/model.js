export const solar = { temperature: 5772, luminosity: 3.828e26, radius: 6.957e8 };
export const parsec = 3.08567758149e16;
const wien = 2.897771955e-3;
export const minMass = 0.05;
export const maxMass = 40;
const log = Math.log10;
const snap = (name, art, age, description, layers, temperature = null, luminosity = null) =>
  ({ name, art, age, description, layers, temperature, luminosity, radius: temperature === null ? null : stellarRadius(temperature, luminosity) });

export function stellarRadius(temperature, luminosity) {
  return Math.sqrt(luminosity) * (solar.temperature / temperature) ** 2;
}

export function observe(parallax, brightness, wavelength) {
  if ([parallax, brightness, wavelength].some(value => !Number.isFinite(value) || value <= 0)) return null;
  const distance = 1 / parallax;
  const temperature = wien / (wavelength * 1e-9);
  const luminosity = 4 * Math.PI * brightness * (distance * parsec) ** 2 / solar.luminosity;
  return { distance, temperature, luminosity, radius: stellarRadius(temperature, luminosity) };
}

// Anchor values for an illustrative, near-solar-composition main sequence.
// The luminosity and lifetime trends flatten at high mass.
const reference = [
  [.075, 2350, .00022, 8e12], [.1, 2680, .00085, 3e12], [.2, 3150, .0057, 6e11],
  [.35, 3480, .017, 1.6e11], [.5, 3790, .052, 6e10], [1, 5772, 1, 1e10],
  [2, 8650, 17, 1.2e9], [3, 11000, 67, 3.5e8], [5, 15700, 650, 1e8],
  [8, 21700, 3500, 3.8e7], [12, 26700, 13000, 1.8e7], [20, 33000, 64000, 9e6],
  [30, 38500, 155000, 6e6], [40, 42400, 270000, 4.5e6],
];

export const mainSequence = reference.map(([, temperature, luminosity]) => ({ temperature, luminosity }));

export function interpolateLog(a, b, fraction) {
  return 10 ** (log(a) + (log(b) - log(a)) * fraction);
}

function mainPoint(mass) {
  const upper = reference.findIndex(row => row[0] >= mass);
  if (upper <= 0) return reference[0].slice(1);
  const a = reference[upper - 1], b = reference[upper];
  const part = (log(mass) - log(a[0])) / (log(b[0]) - log(a[0]));
  return a.slice(1).map((value, i) => interpolateLog(value, b[i + 1], part));
}

export const shell = {
  cloud: ["Gas y polvo", "La gravedad concentra gas, principalmente hidrógeno y helio. Todavía no hay fusión estable de hidrógeno."],
  proto: ["Núcleo en contracción", "La energía gravitatoria calienta el gas, hasta que pueden darse las condiciones de temperatura y densidad para la fusión."],
  hCore: ["Fusión de H en el núcleo", "El combustible del núcleo es hidrógeno. Su fusión produce helio y aporta energía para sostener la presión interior."],
  hCloud: ["Envoltura rica en H", "Esta región más fría transporta energía hacia la superficie. La fusión sostenida tiene lugar más adentro."],
  heCore: ["Núcleo de He", "El hidrógeno central se ha agotado. El núcleo de helio se contrae y se calienta."],
  hShell: ["Capa de fusión de H", "El hidrógeno que rodea el núcleo alcanza la temperatura de fusión. Se deposita más helio en el interior."],
  heBurn: ["Fusión de He en el núcleo", "El proceso triple alfa forma carbono. La captura de otro núcleo de helio puede producir oxígeno."],
  coCore: ["Núcleo de C y O", "Cuando se agota el helio central queda un núcleo rico en carbono y oxígeno. En una estrella solar, el núcleo no alcanza la temperatura para fusionar carbono de forma sostenida."],
  heShell: ["Capa de fusión de He", "Es la capa activa más interna en una gigante de doble capa, por debajo de la capa de hidrógeno."],
  fe: ["Núcleo del grupo del Fe", "Fusionar estos núcleos no proporciona energía neta. El núcleo pierde estabilidad y colapsa."],
  si: ["Fusión de silicio", "En condiciones extremas, las reacciones reorganizan los núcleos y producen elementos del grupo del hierro."],
  o: ["Fusión de oxígeno", "Las reacciones del oxígeno dejan principalmente núcleos como silicio y azufre."],
  ne: ["Procesamiento de neón", "Fotones energéticos desintegran parte del neón. Las partículas liberadas participan en reacciones que producen oxígeno y magnesio."],
  c: ["Fusión de carbono", "La fusión del carbono produce sobre todo núcleos como neón, sodio y magnesio."],
  ejecta: ["Capas expulsadas", "El gas exterior se dispersa y aporta material para futuras estrellas. En un colapso, una onda de choque y la energía transferida por neutrinos pueden expulsar las capas."],
  wd: ["Materia degenerada", "Los electrones sostienen el remanente contra la gravedad. Brilla a costa de su energía térmica remanente y se enfría."],
  ns: ["Materia nuclear densa", "En el colapso, protones y electrones pueden producir neutrones y neutrinos. El remanente queda sostenido por materia nuclear densa si su masa es suficientemente baja."],
  bh: ["Horizonte de sucesos", "Si el colapso prosigue, se forma un horizonte del que no escapa la luz. No se asigna al agujero negro una fotosfera estelar."],
};

export function evolution(mass) {
  mass = Math.max(minMass, Math.min(maxMass, mass));
  if (mass < .075) return [
    snap("Protoestrella", "proto", 0, "La nube se contrae y su interior se calienta.", ["proto", "cloud"], 2500, .018),
    snap("Enana marrón", "red", 5e7, "La masa es insuficiente para mantener la fusión de hidrógeno ordinario. Puede fusionar deuterio de forma temporal.", ["proto", "hCloud"], 2350, .00035),
    snap("Enfriamiento", "red", 3e9, "El objeto subestelar se enfría y se debilita a lo largo del tiempo.", ["hCloud"], 1500, .000005),
  ];

  const [temperature, luminosity, life] = mainPoint(mass);
  const birth = Math.min(7e8, 3e7 * mass ** -1.5);
  const large = mass >= 8;
  const phases = [
    snap("Protoestrella", "proto", 0, "El gas de la nube se contrae por gravedad y el núcleo se calienta. La estrella aún no mantiene la fusión del hidrógeno.", ["proto", "cloud"], Math.min(4300, temperature * .76), luminosity * (large ? .42 : 2.4)),
    snap("Secuencia principal", "main", birth, "La fusión del hidrógeno en el núcleo aporta la energía que mantiene el gradiente de presión frente a la gravedad. Es la etapa más larga de la vida activa.", ["hCore", "hCloud"], temperature, luminosity),
  ];
  const turn = birth + life;
  if (mass < .5) {
    phases.push(
      snap("Agotamiento de hidrógeno", "main", turn, mass <= .35
        ? "Una enana roja muy poco masiva mezcla gran parte de su interior por convección. El modelo predice una evolución muy lenta y un aumento de temperatura, sin fase de gigante roja como la del Sol."
        : "En este caso representativo la estrella agota su hidrógeno tras decenas de miles de millones de años. Puede perder su envoltura y dejar un núcleo de helio sin alcanzar una fusión sostenida de ese elemento.", ["heCore", "hCloud"], temperature * 1.32, luminosity * 2.7),
      snap("Enana blanca de helio", "white", turn * 1.08, "Desenlace teórico para este modelo de estrella aislada. El universo todavía es demasiado joven para que estas enanas rojas lo hayan alcanzado.", ["wd"], 19000, .045),
      snap("Enfriamiento", "white", turn * 1.08 + 4e9, "El remanente pierde energía y baja por el diagrama al enfriarse.", ["wd"], 7000, .00083),
    );
    return phases;
  }
  if (large) {
    const giantL = luminosity * 2.8;
    phases.push(
      snap("Supergigante", "red", turn, "Se agota el hidrógeno central. Continúa la fusión de hidrógeno en una capa y puede empezar la del helio en el núcleo. La envoltura puede expandirse y enfriarse.", ["heBurn", "hShell", "hCloud"], mass >= 25 ? 6300 : 4050, giantL),
      snap("Capas de fusión", "shells", turn + life * .13, "En fases posteriores pueden coexistir capas de fusión. Las reacciones más calientes están más cerca del centro. El núcleo queda enriquecido en elementos del grupo del hierro.", ["fe", "si", "o", "ne", "c", "heShell", "hShell", "hCloud"], mass >= 25 ? 5700 : 3700, giantL * 1.28),
      snap("Colapso del núcleo", "shells", turn + life * .14, "El núcleo pierde estabilidad y se hunde en un intervalo del orden de un segundo. Crecen las capturas de electrones, que producen neutrones y neutrinos.", ["fe", "ns"]),
      ...(mass < 25 ? [snap("Supernova", "explosion", turn + life * .14 + 1 / 31557600, "La onda de choque, reactivada con energía de los neutrinos en este ejemplo, expulsa la envoltura. La fotosfera de la explosión cambia rápidamente y queda fuera de esta trayectoria simplificada.", ["ns", "ejecta"])] : []),
      mass < 25
        ? snap("Estrella de neutrones", "neutron", turn + life * .14 + 1, "El núcleo superviviente queda comprimido hasta un radio del orden de 10 km. Su temperatura inicial queda fuera de este diagrama de estrellas.", ["ns"])
        : snap("Agujero negro", "black", turn + life * .14 + 1, "En esta ruta ilustrativa el núcleo supera la masa que puede sostener una estrella de neutrones. Puede formarse con una explosión débil o por colapso directo. La luz de la ilustración procede del gas cercano.", ["bh"]),
    );
    return phases;
  }
  const giantL = Math.max(80, 460 * mass ** 1.1);
  const dwarfL = .007 * (30000 / 17000) ** 4;
  phases.push(
    snap("Gigante roja", "red", turn, "El núcleo de helio se contrae al agotarse el hidrógeno del centro. El hidrógeno sigue fusionándose en una capa y la envoltura se expande.", ["heCore", "hShell", "hCloud"], 3650, giantL),
    snap("Fusión de helio", "main", turn + life * .17, "Cuando el núcleo alcanza la temperatura adecuada, la fusión de helio produce carbono y oxígeno. Todavía puede haber fusión de hidrógeno en una capa.", ["heBurn", "hShell", "hCloud"], Math.max(4850, 4500 + 500 * mass), Math.max(42, luminosity * 2.1)),
    snap("Gigante de doble capa", "red", turn + life * .22, "Al agotarse el helio central quedan capas activas de helio e hidrógeno. La estrella pierde parte de su envoltura.", ["coCore", "heShell", "hShell", "hCloud"], 3250, giantL * 3.5),
    snap("Nebulosa planetaria", "white", turn + life * .225, "La envoltura expulsada se vuelve luminosa al ionizarse por la radiación del núcleo caliente. El punto H–R representa ese núcleo expuesto.", ["wd", "ejecta"], 68000, giantL),
    snap("Enana blanca", "white", turn + life * .226, "Queda el núcleo, de tamaño comparable al de la Tierra. La presión de degeneración de electrones impide que siga contrayéndose.", ["wd"], 30000, dwarfL),
    snap("Enfriamiento", "white", turn + life * .226 + 3e9, "Al perder calor, temperatura y luminosidad disminuyen. El radio cambia mucho menos.", ["wd"], 8000, dwarfL * (8000 / 30000) ** 4),
  );
  return phases;
}

export function positionAt(phases, progress) {
  const index = Math.min(phases.length - 1, Math.floor(progress));
  const current = phases[index], next = phases[index + 1];
  if (!next || next.temperature === null || current.temperature === null) return { ...current, index };
  const fraction = progress - index;
  const temperature = interpolateLog(current.temperature, next.temperature, fraction);
  const luminosity = interpolateLog(current.luminosity, next.luminosity, fraction);
  const age = current.age && next.age ? interpolateLog(current.age, next.age, fraction) : next.age * fraction;
  return { ...current, index, temperature, luminosity, age, radius: stellarRadius(temperature, luminosity) };
}
