(() => {
  const settings = document.currentScript.dataset;
  const website = '6ad88f36-d1fa-47d0-a3e5-2936b1387806';
  const hostname = location.hostname;
  const allowedHosts = [
    "semaforo-vconce.vconces.chatgpt.site",
    "temporizador-vconce.vconces.chatgpt.site",
    "calendario.vconce.com",
    "agrupamientos.vconce.com",
    "oposiciones.vconce.com",
    "formato-actas-vconce.vconces.chatgpt.site",
    "stickers.vconce.com"
  ];
  if (!allowedHosts.includes(hostname) || !settings.title) return;

  function excluded() {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' ||
        document.cookie.split(/;\s*/).includes('vconce_sin_estadisticas=1')) return true;
    try {
      return localStorage.getItem('umami.disabled') === '1';
    } catch {
      return false;
    }
  }
  if (excluded()) return;

  const page = { website, hostname, url: '/', title: settings.title, tag: 'Herramientas' };

  async function send(name, cache) {
    if (excluded()) return;
    const headers = { 'Content-Type': 'application/json' };
    if (cache) headers['x-umami-cache'] = cache;
    const payload = name ? { ...page, name } : page;
    try {
      const response = await fetch('https://gateway.umami.is/api/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({ type: 'event', payload }),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        keepalive: true
      });
      if (response.ok) return await response.json().catch(() => ({}));
    } catch {
      // Measurement is best effort and must not interfere with the tool.
    }
  }

  const opened = send();
  const listeners = new AbortController();
  const options = { capture: true, passive: true, signal: listeners.signal };
  const actions = {
    click: settings.useClick,
    change: settings.useChange,
    input: settings.useInput,
    pointerdown: settings.usePointer,
    pointermove: settings.useMove,
    submit: settings.useSubmit
  };

  for (const [type, selector] of Object.entries(actions)) {
    if (!selector) continue;
    document.addEventListener(type, event => {
      if (!event.isTrusted || excluded() || !(event.target instanceof Element)) return;
      if (!event.target.closest(selector) ||
          event.target.closest(':disabled, [aria-disabled="true"], [data-no-estadisticas]')) return;
      listeners.abort();
      opened.then(result => {
        if (result) return send('Primera interacción', result.cache);
      });
    }, options);
  }
})();
