// Frontline wallet guard (page world, document_start).
//
// On pinned sites (and only there: they are the sites listed under externally_connectable, so only
// they get `chrome.runtime`), every signing request is held until the Frontline service worker
// says this exact document matches the release its circuit approved. The answer comes straight
// from the extension through Chrome, so page scripts cannot forge it.
//
// A page world script cannot be a perfect fence: code that runs before this one, or that reaches
// wallet internals, can go around it. The service worker therefore also closes any tab whose code
// does not match. Wallets can do this check natively, with no such gap; that is the integration
// Frontline proposes to OKX Wallet.
(() => {
  const EXT = '__EXTENSION_ID__';
  const rt = globalThis.chrome && globalThis.chrome.runtime;
  if (!rt || typeof rt.sendMessage !== 'function') return; // not a pinned site
  const send = rt.sendMessage.bind(rt);

  const SENSITIVE = new Set([
    'eth_sendTransaction',
    'eth_signTransaction',
    'eth_sendRawTransaction',
    'eth_sign',
    'personal_sign',
    'eth_signTypedData',
    'eth_signTypedData_v1',
    'eth_signTypedData_v3',
    'eth_signTypedData_v4',
    'wallet_sendCalls',
    'wallet_grantPermissions',
    'wallet_signIntent',
  ]);

  const ask = (method) =>
    new Promise((resolve) => {
      try {
        send(EXT, { type: 'gate', method }, (r) => {
          void (globalThis.chrome.runtime && globalThis.chrome.runtime.lastError);
          resolve(r || { allow: false, reason: 'Frontline could not verify this page.' });
        });
      } catch (e) {
        resolve({ allow: false, reason: `Frontline could not verify this page (${e.message}).` });
      }
    });

  const blocked = (v) => {
    const err = new Error(`Frontline blocked this request: ${v.reason || 'this page does not match its approved release.'}`);
    err.code = 4001;
    err.data = { frontline: v.state || 'blocked' };
    return err;
  };

  async function guarded(method, forward) {
    if (SENSITIVE.has(method)) {
      const v = await ask(method);
      if (!v.allow) throw blocked(v);
    }
    return forward();
  }

  const origDefineProperty = Object.defineProperty;
  const wrapped = new WeakMap();
  const isWrapped = new WeakSet();

  function wrap(p) {
    if (!p || (typeof p !== 'object' && typeof p !== 'function')) return p;
    if (isWrapped.has(p)) return p;
    if (wrapped.has(p)) return wrapped.get(p);
    const request = (args) => guarded(args && args.method, () => p.request(args));
    const sendAsync = (payload, cb) => {
      const one = (pl) => guarded(pl && pl.method, () => new Promise((res, rej) => p.sendAsync(pl, (e, r) => (e ? rej(e) : res(r)))));
      const work = Array.isArray(payload) ? Promise.all(payload.map(one)) : one(payload);
      work.then((r) => cb(null, r), (e) => cb(e, null));
    };
    const legacySend = (a, b) => {
      if (typeof a === 'string') return request({ method: a, params: b });
      if (typeof b === 'function') return sendAsync(a, b);
      if (a && SENSITIVE.has(a.method)) throw blocked({ reason: 'synchronous signing is not supported' });
      return p.send(a);
    };
    const frozenRequest = (() => {
      const d = Object.getOwnPropertyDescriptor(p, 'request');
      return Object.isFrozen(p) || (d && !d.configurable && !d.writable);
    })();
    if (frozenRequest) {
      // a Proxy may not change a frozen property; shadow it through the prototype chain instead
      const w = Object.create(p);
      origDefineProperty(w, 'request', { value: request });
      if (typeof p.sendAsync === 'function') origDefineProperty(w, 'sendAsync', { value: sendAsync });
      if (typeof p.send === 'function') origDefineProperty(w, 'send', { value: legacySend });
      wrapped.set(p, w);
      isWrapped.add(w);
      return w;
    }
    const proxy = new Proxy(p, {
      get(t, k) {
        if (k === 'request' && typeof t.request === 'function') return request;
        if (k === 'sendAsync' && typeof t.sendAsync === 'function') return sendAsync;
        if (k === 'send' && typeof t.send === 'function') return legacySend;
        if (k === 'providers' && Array.isArray(t.providers)) return t.providers.map(wrap);
        const v = Reflect.get(t, k, t);
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
    wrapped.set(p, proxy);
    isWrapped.add(proxy);
    return proxy;
  }

  // window.ethereum / window.okxwallet, whether they are injected before or after this script
  const KEYS = ['ethereum', 'okxwallet'];
  const slots = new Map();
  for (const key of KEYS) {
    const desc = Object.getOwnPropertyDescriptor(window, key);
    if (desc && !desc.configurable) {
      if ('value' in desc && desc.writable === false) continue; // cannot intercept; the tab-level block still applies
    }
    let current = desc ? wrap('value' in desc ? desc.value : desc.get && desc.get.call(window)) : undefined;
    slots.set(key, (v) => (current = wrap(v)));
    try {
      Object.defineProperty(window, key, {
        configurable: true,
        enumerable: true,
        get: () => current,
        set: (v) => {
          current = wrap(v);
        },
      });
    } catch {
      /* leave as is */
    }
  }

  // wallets that install themselves with Object.defineProperty(window, 'ethereum', ...)
  const patchedDefine = function defineProperty(target, key, descriptor) {
    if (target === window && slots.has(key) && descriptor) {
      const set = slots.get(key);
      if ('value' in descriptor) set(descriptor.value);
      else if (typeof descriptor.get === 'function') set(descriptor.get.call(window));
      return target;
    }
    return origDefineProperty(target, key, descriptor);
  };
  origDefineProperty(Object, 'defineProperty', { value: patchedDefine, configurable: true, writable: true });

  // EIP-6963: re-announce every provider wrapped
  const ours = new WeakSet();
  window.addEventListener(
    'eip6963:announceProvider',
    (e) => {
      if (ours.has(e)) return;
      const d = e.detail;
      if (!d || !d.provider) return;
      e.stopImmediatePropagation();
      const ev = new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info: d.info, provider: wrap(d.provider) }) });
      ours.add(ev);
      window.dispatchEvent(ev);
    },
    true,
  );
})();
