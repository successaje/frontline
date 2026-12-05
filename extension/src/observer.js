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

  // One collection at a time. collect() marks resources as reported before their hashes are done,
  // so a rescan running alongside a report would skip them and answer with a partial list; queued,
  // a rescan only runs once every earlier report has been delivered and checked.
  let queue = Promise.resolve();
  const serial = (job) => (queue = queue.then(job, job));

  let verdictShown = false;
  const report = (final) =>
    serial(async () => {
      const resources = await collect();
      if (!resources.length && !final) return;
      const v = await chrome.runtime.sendMessage({ type: 'observed', url: location.href, resources, final });
      if (v && v.state === 'verified' && final && !verdictShown) {
        verdictShown = true;
        badge(v);
      }
    });

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg && msg.type === 'rescan') {
      serial(() => collect().then((resources) => reply({ resources })));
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
      div{display:flex;align-items:center;gap:8px;font:500 12.5px/1.3 Geist,ui-sans-serif,system-ui,-apple-system,sans-serif;
        color:oklch(0.35 0.1 152);background:oklch(0.97 0.035 152);border:1px solid oklch(0.84 0.09 152);border-radius:12px;
        padding:8px 12px 8px 8px;box-shadow:0 1px 2px rgb(0 0 0/.06),0 10px 28px -10px rgb(0 0 0/.25);
        animation:in .45s cubic-bezier(.16,1,.3,1) both;transition:opacity .4s,transform .4s}
      @media (prefers-color-scheme:dark){div{color:oklch(0.85 0.12 152);background:oklch(0.24 0.05 152);border-color:oklch(0.42 0.09 152)}}
      i{display:flex;width:22px;height:22px;border-radius:7px;background:oklch(0.55 0.14 152);color:#fff;align-items:center;justify-content:center}
      svg{width:13px;height:13px}
      b{font-weight:650} span{opacity:.75;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px}
      @keyframes in{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
      @media (prefers-reduced-motion:reduce){div{animation:none}}
    </style><div role="status"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></i><b>Frontline</b> verified release v${Number(v.version)} <span>${String(v.name).replace(/[<>&"]/g, '')}</span></div>`;
    document.documentElement.appendChild(host);
    setTimeout(() => { const d = root.querySelector('div'); d.style.opacity = '0'; d.style.transform = 'translateY(6px)'; }, 3800);
    setTimeout(() => host.remove(), 4400);
  }
})();
