export const MAX_LEVEL = 8;
export const IONIZATION_EV = 13.5984346;
const PLANCK_EV_S = 4.135667696e-15;
const C_NM_S = 299792458e9;
const series = ["", "Lyman", "Balmer", "Paschen", "Brackett", "Pfund", "Humphreys"];
const greek = ["α", "β", "γ", "δ", "ε", "ζ", "η"];

export function energy(level) {
  return -IONIZATION_EV / level ** 2;
}

export function transition(initial, final) {
  const lower = Math.min(initial, final);
  const upper = Math.max(initial, final);
  const ev = Math.abs(energy(initial) - energy(final));
  const hz = ev / PLANCK_EV_S;
  const nm = C_NM_S / hz;
  return {
    initial, final, lower, upper, ev, hz, nm,
    family: series[lower],
    label: lower === 2 ? "H" + greek[upper - lower - 1] : "",
    band: nm < 380 ? "Ultravioleta" : nm <= 780 ? "Visible" : "Infrarrojo",
  };
}

export const hydrogen = Array.from({ length: MAX_LEVEL - 1 }, (_, index) => {
  const lower = index + 1;
  return Array.from({ length: MAX_LEVEL - lower }, (_, step) => transition(lower + 1 + step, lower));
}).flat();

export function waveColor(nm) {
  const stops = [
    [380, [111, 71, 207]], [410, [128, 84, 252]], [440, [65, 110, 255]],
    [470, [47, 171, 255]], [490, [16, 209, 229]], [515, [70, 216, 111]],
    [550, [139, 218, 74]], [580, [246, 216, 58]], [610, [255, 139, 52]],
    [650, [244, 79, 91]], [700, [210, 57, 78]], [780, [150, 43, 61]],
  ];
  if (nm < 380) return [166, 116, 238];
  if (nm > 780) return [223, 111, 98];
  const i = Math.max(1, stops.findIndex(([value]) => value >= nm));
  const [lo, a] = stops[i - 1];
  const [hi, b] = stops[i];
  const t = (nm - lo) / (hi - lo);
  return a.map((color, channel) => Math.round(color + (b[channel] - color) * t));
}

export function colorAt(nm, alpha = 1) {
  return `rgba(${waveColor(nm).join(",")},${alpha})`;
}
