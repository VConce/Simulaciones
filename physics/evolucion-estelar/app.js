import { evolution, maxMass, minMass, observe, positionAt, shell } from "./model.js";
import { createHR, drawParallax } from "./chart.js";

const by = id => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hr = createHR(by("hr-chart"), by("hr-info"));
let mass = 1;
let phases = evolution(mass);
let comparison = null;
let position = 1;
let interior = false;
let activeLayer = "";
let lastStage;
let lastArt;
let running = false;
let frame;
let frameTime;

const format = (n, digits = 3) => new Intl.NumberFormat("en-US", { maximumSignificantDigits: digits, useGrouping: false }).format(n);
const power = k => String(k).replace(/[\d-]/g, c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] || "⁻");
function quantity(n, units) {
  if (n === null) return "—";
  if (Math.abs(n) < .001 || Math.abs(n) >= 1e5) {
    const exponent = Math.floor(Math.log10(Math.abs(n)));
    return format(n / 10 ** exponent) + " × 10" + power(exponent) + " " + units;
  }
  return format(n, Math.abs(n) >= 1000 ? 4 : 3) + " " + units;
}
function years(n) {
  if (n >= 1e12) return quantity(n, "años");
  if (n >= 1e9) return format(n / 1e9) + " mil millones de años";
  if (n >= 1e6) return format(n / 1e6) + " millones de años";
  return format(n) + " años";
}
function writeMath(element, tex, fallback = element.textContent) {
  element.textContent = fallback;
  if (window.katex) window.katex.render(tex, element, { throwOnError: false });
  else element.dataset.pendingTex = tex;
}
function initMath() {
  for (const e of document.querySelectorAll("[data-tex]")) writeMath(e, e.dataset.tex);
  for (const e of document.querySelectorAll("[data-pending-tex]")) writeMath(e, e.dataset.pendingTex);
}
window.addEventListener("load", initMath, { once: true });

function optButton(text, handler) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.addEventListener("click", handler);
  return b;
}
function setArt(current) {
  let art = current.art;
  if (current.name === "Secuencia principal") art = mass >= 2.8 ? "blue" : mass < .5 ? "red" : "main";
  if (current.name === "Enana blanca" || current.name === "Enana blanca de helio" || current.art === "white" && current.name === "Enfriamiento") art = "dwarf";
  if (art === "shells" && !interior) art = "red";
  if (interior && art === "red" && ["heCore", "heShell", "fe"].some(k => current.layers.includes(k))) art = current.layers.includes("fe") ? "shells" : "giant-inside";
  if (interior && ["main", "blue", "red"].includes(art) && current.layers.includes("hCore")) art = "main-inside";
  if (interior && art === "main" && current.layers.includes("heBurn")) art = "giant-inside";
  if (art === lastArt) return;
  lastArt = art;
  const src = window.offlineStellarArt?.[art] ?? "./art/" + art + ".webp";
  by("stellar-scene").style.setProperty("--scene", 'url("' + src + '")');
  by("stellar-scene").dataset.art = art;
  by("stellar-scene").setAttribute("aria-label", "Ilustración esquemática de " + current.name.toLowerCase());
}
function renderLayers(current) {
  const box = by("layer-buttons");
  by("layers").hidden = !interior;
  if (!interior) return;
  if (!current.layers.includes(activeLayer)) activeLayer = current.layers[0];
  if (box.dataset.keys !== current.layers.join(" ")) {
    box.dataset.keys = current.layers.join(" ");
    box.replaceChildren(...current.layers.map((key, index) => {
      const button = optButton((index + 1) + " " + shell[key][0], () => {
        activeLayer = key;
        renderLayers(current);
      });
      button.dataset.key = key;
      return button;
    }));
  }
  for (const button of box.children) button.setAttribute("aria-pressed", String(button.dataset.key === activeLayer));
  by("layer-info").textContent = shell[activeLayer][1];
}
function render() {
  const current = positionAt(phases, position);
  const phase = phases[current.index];
  setArt(current);
  if (phase !== lastStage) {
    lastStage = phase;
    by("stage-title").textContent = current.name;
    by("stage-description").textContent = current.description;
    for (const [j, b] of [...by("stages").children].entries()) {
      if (j === current.index) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
    }
    renderLayers(current);
  }
  by("temp").textContent = quantity(current.temperature, "K");
  by("lum").textContent = quantity(current.luminosity, "L☉");
  by("radius").textContent = quantity(current.radius, "R☉");
  by("age").textContent = years(current.age);
  by("time").value = position;
  by("time").setAttribute("aria-valuetext", current.name + " · " + years(current.age));
  by("previous").disabled = position === 0;
  by("next").disabled = position >= phases.length - 1;
  hr.update({ phases, comparison, current, radii: by("radii").checked, examples: by("examples").checked });
}
function stop() {
  running = false;
  cancelAnimationFrame(frame);
  by("play").textContent = "Reproducir";
}
function seek(value) {
  stop();
  position = clamp(value, 0, phases.length - 1);
  render();
}
function animation(timestamp) {
  if (!running) return;
  frameTime ??= timestamp;
  const delta = Math.min(140, timestamp - frameTime);
  if (delta < 35) { frame = requestAnimationFrame(animation); return; }
  frameTime = timestamp;
  position = Math.min(phases.length - 1, position + delta / 1650);
  render();
  if (position === phases.length - 1) stop(); else frame = requestAnimationFrame(animation);
}
function setMass(value) {
  if (!Number.isFinite(value)) return;
  stop();
  mass = Math.round(clamp(value, minMass, maxMass) * 100) / 100;
  phases = evolution(mass);
  position = Math.min(position, phases.length - 1);
  by("mass-number").value = mass;
  by("mass").value = Math.round(1000 * Math.log(mass / minMass) / Math.log(maxMass / minMass));
  by("mass").setAttribute("aria-valuetext", mass + " masas solares");
  by("mass-output").textContent = mass + " M☉";
  const available = [...by("preset").options].find(o => o.value !== "" && Number(o.value) === mass);
  by("preset").value = available?.value ?? "";
  by("time").max = phases.length - 1;
  by("stages").replaceChildren(...phases.map((p, index) => optButton(p.name, () => seek(index))));
  const finalStage = phases[mass < .075 ? 1 : phases.findIndex(p => ["Enana blanca", "Enana blanca de helio", "Estrella de neutrones", "Agujero negro"].includes(p.name))];
  const lifespan = phases.find(p => p.name === "Agotamiento de hidrógeno" || p.name === "Gigante roja" || p.name === "Supergigante");
  by("outcome").textContent = (lifespan ? "Secuencia principal ≈ " + years(lifespan.age - phases[1].age) + " · " : "") + "Final del modelo · " + finalStage.name;
  render();
}

by("mass").addEventListener("input", e => setMass(minMass * (maxMass / minMass) ** (e.target.valueAsNumber / 1000)));
by("mass-number").addEventListener("change", e => setMass(e.target.valueAsNumber || mass));
by("preset").addEventListener("change", e => {
  if (e.target.value) { position = 1; setMass(Number(e.target.value)); } else by("mass-number").focus();
});
by("compare").addEventListener("change", e => { comparison = e.target.value ? evolution(Number(e.target.value)) : null; render(); });
by("time").addEventListener("input", e => seek(e.target.valueAsNumber));
by("previous").addEventListener("click", () => seek(Math.ceil(position) - 1));
by("next").addEventListener("click", () => seek(Math.floor(position) + 1));
by("play").addEventListener("click", () => {
  if (running) { stop(); return; }
  if (position >= phases.length - 1) position = 0;
  by("play").textContent = "Pausar";
  running = true; frameTime = null; frame = requestAnimationFrame(animation);
});
by("inside").addEventListener("click", () => {
  interior = !interior;
  by("inside").setAttribute("aria-pressed", String(interior));
  by("inside").textContent = interior ? "Ver exterior" : "Ver interior";
  const current = positionAt(phases, position);
  setArt(current); renderLayers(current);
});
for (const id of ["radii", "examples"]) by(id).addEventListener("change", render);
by("zoom-in").addEventListener("click", () => hr.zoom(.77));
by("zoom-out").addEventListener("click", () => hr.zoom(1.3));
by("zoom-reset").addEventListener("click", hr.reset);

const fusionSteps = [
  ["1 · Deuterio", "p+p\\to{}^{2}\\mathrm{H}+e^++\\nu_e", "p + p → ²H + e⁺ + νₑ", "Dos protones acaban formando deuterio. Sale un positrón y un neutrino. Es el paso lento de la cadena."],
  ["2 · Helio-3", "{}^{2}\\mathrm{H}+p\\to{}^{3}\\mathrm{He}+\\gamma", "²H + p → ³He + γ", "El deuterio captura un protón. El helio-3 resultante se forma al emitir un fotón gamma."],
  ["3 · Helio-4", "{}^{3}\\mathrm{He}+{}^{3}\\mathrm{He}\\to{}^{4}\\mathrm{He}+2p", "³He + ³He → ⁴He + 2p", "Dos núcleos de helio-3 producen uno de helio-4 y devuelven dos protones."],
  ["Balance", "4p+2e^-\\to{}^{4}\\mathrm{He}^{2+}+2\\nu_e+\\text{energía}", "4p + 2e⁻ → ⁴He²⁺ + 2νₑ + energía", "Cada uno de los dos primeros pasos sucede dos veces. El balance incluye la aniquilación de los dos positrones con electrones del plasma."],
];
function renderFusion(index) {
  const [, tex, fallback, note] = fusionSteps[index];
  writeMath(by("reaction"), tex, fallback);
  by("reaction-note").textContent = note;
  for (const [j, b] of [...by("fusion-steps").children].entries()) {
    if (j === index) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
  }
}
function energy() {
  const n = by("fusion-count").valueAsNumber;
  const joules = n * 26.7e6 * 1.602176634e-19;
  by("fusion-count-label").textContent = n;
  by("fusion-energy").textContent = n ? quantity(joules, "J") : "0 J";
  by("fusion-mass").textContent = n ? quantity(joules / 299792458 ** 2, "kg") : "0 kg";
}
by("fusion-steps").replaceChildren(...fusionSteps.map((step, i) => optButton(step[0], () => renderFusion(i))));
by("fusion-count").addEventListener("input", energy);

const observationPresets = {
  near: [.1, 3.2e-10, 502],
  giant: [.015, 1.295e-8, 765],
  dwarf: [.38, 1.154e-10, 115],
};
const measurementIds = ["parallax", "flux", "wavelength"];
function updateMeasure() {
  const [p, b, lambda] = measurementIds.map(id => by(id).valueAsNumber);
  const valid = measurementIds.every(id => by(id).validity.valid);
  const result = valid ? observe(p, b, lambda) : null;
  const phase = by("orbit").valueAsNumber;
  by("orbit-label").textContent = format(phase) + " meses";
  if (Number.isFinite(p) && p > 0) drawParallax(by("parallax-chart"), phase, p);
  by("shift").textContent = result ? "Ángulo p · " + format(p) + "″. Separación entre extremos · " + format(2 * p) + "″." : "";
  by("measure-note").textContent = result ? "Distancia ≈ " + format(result.distance * 3.26156) + " años luz. Supone una estrella esférica y un espectro de cuerpo negro." : "Introduce valores positivos dentro del intervalo de cada campo.";
  for (const [id, field, units] of [["distance", "distance", "pc"], ["measured-temp", "temperature", "K"], ["measured-lum", "luminosity", "L☉"], ["measured-radius", "radius", "R☉"]]) {
    by(id).textContent = quantity(result?.[field] ?? null, units);
  }
}
new ResizeObserver(updateMeasure).observe(by("parallax-chart"));
for (const id of measurementIds) by(id).addEventListener("input", () => { by("measure-preset").value = "own"; updateMeasure(); });
by("measure-preset").addEventListener("change", e => {
  const values = observationPresets[e.target.value];
  if (!values) return;
  measurementIds.forEach((id, i) => { by(id).value = values[i]; });
  updateMeasure();
});
by("orbit").addEventListener("input", updateMeasure);
by("epoch-one").addEventListener("click", () => { by("orbit").value = 0; updateMeasure(); });
by("epoch-two").addEventListener("click", () => { by("orbit").value = 6; updateMeasure(); });

const tabs = [...document.querySelectorAll('[role="tab"]')];
function showTab(tab) {
  for (const button of tabs) {
    const active = tab === button;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    by(button.getAttribute("aria-controls")).hidden = !active;
  }
  if (tab.id !== "tab-evolution") stop();
  if (tab.id === "tab-measure") updateMeasure();
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => showTab(tab));
  tab.addEventListener("keydown", e => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (index + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    showTab(tabs[next]); tabs[next].focus();
  });
});
setMass(1);
renderFusion(0);
energy();
updateMeasure();
