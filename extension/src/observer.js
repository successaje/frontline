// Frontline observer (isolated world, document_start). On pinned sites it reports every piece of
// code the page runs (the document, external and inline scripts, stylesheets, lazily loaded
// chunks) with its SHA-256, so the service worker can compare them with the approved release.
// Page scripts cannot reach this world.
(async () => {
  if (window.top !== window) return;
  let hello;
  try {
    hello = await chrome.runtime.sendMessage({ type: 'hello', url: location.href });
  } catch {
    return;
  }
  if (!hello || !hello.pinned) return;

  const enc = new TextEncoder();
  const hex = (buf) => '0x' + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const sha = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));
  const reported = new Set();
  const CODE = /\.(m?js|css)(\?|#|$)/i;

  async function hashUrl(url) {
    // force-cache: reuse the bytes the page itself just loaded where the cache allows it
    const r = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return sha(await r.arrayBuffer());
  }

  async function collect() {
    const out = [];
    const add = async (kind, url) => {
      let abs;
      try {
        abs = new URL(url, location.href).href;
      } catch {
        return;
      }
      const key = `${kind}:${abs}`;
      if (reported.has(key)) return;
      reported.add(key);
      if (new URL(abs).origin !== location.origin) {
        out.push({ kind, url: abs, crossOrigin: true }); // the service worker fetches these
        return;
      }
      try {
        out.push({ kind, url: abs, sha256: await hashUrl(abs) });
      } catch (e) {
        out.push({ kind, url: abs, error: e.message });
      }
    };
    const jobs = [];
    if (!reported.has('document')) {
      reported.add('document');
      jobs.push(
        hashUrl(location.href).then(
          (h) => out.push({ kind: 'document', url: location.href, sha256: h }),
          (e) => out.push({ kind: 'document', url: location.href, error: e.message }),
        ),
      );
    }
    for (const s of document.querySelectorAll('script')) {
      const type = (s.getAttribute('type') || '').trim().toLowerCase();
      const executable = !type || type === 'module' || /javascript|ecmascript/.test(type);
      if (s.src) {
        if (executable) jobs.push(add('script', s.src));
      } else if (s.textContent.length && executable) {
        const h = await sha(enc.encode(s.textContent));
        if (!reported.has('inline:' + h)) {
          reported.add('inline:' + h);
          out.push({ kind: 'inline-script', sha256: h });
        }
      }
    }
    for (const l of document.querySelectorAll('link[href]')) {
      const rel = (l.getAttribute('rel') || '').toLowerCase();
      if (/\bstylesheet\b/.test(rel)) jobs.push(add('style', l.href));
      else if (/\bmodulepreload\b/.test(rel) || (/\bpreload\b/.test(rel) && /^(script|style)$/i.test(l.getAttribute('as') || '')))
        jobs.push(add(/style/i.test(l.getAttribute('as') || '') ? 'style' : 'script', l.href));
    }
    for (const e of performance.getEntriesByType('resource')) {
      if (e.initiatorType === 'script' || ((e.initiatorType === 'link' || e.initiatorType === 'other') && CODE.test(e.name)))
        jobs.push(add(/\.css(\?|#|$)/i.test(e.name) ? 'style' : 'script', e.name));
    }
    await Promise.all(jobs);
    return out;
  }

  let verdictShown = false;
  async function report(final) {
    const resources = await collect();
    if (!resources.length && !final) return;
    const v = await chrome.runtime.sendMessage({ type: 'observed', url: location.href, resources, final });
    if (v && v.state === 'verified' && final && !verdictShown) {
      verdictShown = true;
      badge(v);
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg && msg.type === 'rescan') {
      collect().then((resources) => reply({ resources }));
      return true;
    }
    return false;
  });

  // new code after load: injected <script> tags and lazily imported chunks
  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => report(false), 150);
  };
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) if (n.nodeName === 'SCRIPT' || n.nodeName === 'LINK') return later();
  }).observe(document.documentElement || document, { childList: true, subtree: true });
  try {
    new PerformanceObserver((list) => {
      if (list.getEntries().some((e) => e.initiatorType === 'script' || CODE.test(e.name))) later();
    }).observe({ type: 'resource', buffered: false });
  } catch {}

  const onReady = () => report(false);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady, { once: true });
  else onReady();
  const onLoad = () => setTimeout(() => report(true), 50);
  if (document.readyState === 'complete') onLoad();
  else window.addEventListener('load', onLoad, { once: true });

  function badge(v) {
    const host = document.createElement('frontline-badge');
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      :host{all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647}
      div{font:500 12px/1.35 system-ui,-apple-system,sans-serif;color:#0b3d1e;background:#e6f6ec;border:1px solid #9fd5b2;
        border-radius:10px;padding:8px 11px;box-shadow:0 4px 18px rgba(0,0,0,.12);transition:opacity .4s}
      b{font-weight:650} span{color:#2f6b45}
    </style><div><b>✓ Frontline</b> verified release v${Number(v.version)} <span>· ${String(v.name).replace(/[<>&"]/g, '')}</span></div>`;
    document.documentElement.appendChild(host);
    setTimeout(() => (root.querySelector('div').style.opacity = '0'), 3500);
    setTimeout(() => host.remove(), 4200);
  }
})();
