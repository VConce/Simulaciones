(() => {
  const settings = document.currentScript.dataset;
  const websiteId = '6ad88f36-d1fa-47d0-a3e5-2936b1387806';
  const host = location.hostname;
  const excludedCookie = 'vconce_sin_estadisticas=1';
  const usageEvent = 'Primera interacción';
  const excludedArea = '[data-no-estadisticas], footer, nav, .vconce-suggestions';
  const controls = 'button, [role="button"], input[type="button"], input[type="submit"]';
  const fields = 'input:not([type="file"]):not([type="password"]):not([type="hidden"]), select, textarea';
  const publicHosts = [
    'simulaciones.vconce.com', 'distribuciones.vconce.com', 'elecciones.vconce.com',
    'euleredo.vconce.com', 'gausselectric.vconce.com', 'patologic-functions.vconce.com'
  ];
  if (!websiteId || !publicHosts.includes(host) || !settings.title) return;

  function excluded() {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || document.cookie.split(/;\s*/).includes(excludedCookie)) return true;
    try {
      return localStorage.getItem('umami.disabled') === '1';
    } catch {
      return false;
    }
  }
  if (excluded()) return;

  const payload = { website: websiteId, hostname: host, url: settings.path || location.pathname, title: settings.title };
  const tracker = document.createElement('script');
  tracker.src = 'https://cloud.umami.is/script.js';
  tracker.referrerPolicy = 'no-referrer';
  tracker.dataset.websiteId = websiteId;
  tracker.dataset.autoTrack = 'false';
  tracker.dataset.doNotTrack = 'true';

  const listeners = new AbortController();
  const listen = { capture: true, passive: true, signal: listeners.signal };
  let used = false;
  let opening;
  function sendUse() {
    opening?.then(() => {
      if (!excluded()) return window.umami.track({ ...payload, name: usageEvent });
    }).catch(() => {});
  }

  function recordUse(event) {
    if (!event.isTrusted || excluded() || !(event.target instanceof Element)) return;
    if (event.target.closest(excludedArea)) return;
    const selector = event.type === 'click' ? controls : event.type === 'change' ? fields : settings.scene;
    if (!selector || !event.target.closest(selector) || event.target.closest(':disabled, [aria-disabled="true"]')) return;
    used = true;
    listeners.abort();
    sendUse();
  }

  document.addEventListener('click', recordUse, listen);
  document.addEventListener('change', recordUse, listen);
  if (settings.scene) {
    document.addEventListener('pointerdown', recordUse, listen);
    document.addEventListener('wheel', recordUse, listen);
  }

  tracker.addEventListener('load', () => {
    if (excluded() || !window.umami?.track) return;
    opening = Promise.resolve(window.umami.track(payload));
    opening.catch(() => {});
    if (used) sendUse();
  }, { once: true });
  tracker.addEventListener('error', () => listeners.abort(), { once: true });
  document.head.append(tracker);
})();
