// Network constants. Addresses are pinned in the client, never learned from a server, a site or a
// message (TAP-10 §2.2, §21): a client gets new values only by updating.

export const XLAYER_MAINNET = Object.freeze({
  key: 'xlayer',
  chainId: 196,
  area: 2,
  name: 'X Layer',
  tapeFactory: '0x1f09daefa827f02cbb40967cc91b259763760761',
  opener: '0x536add8f30f03b69f6fbf29d425a816a0dc50106',
  siteRegistry: '0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6',
  siteRegistryImpls: Object.freeze(['0xa85c4143d1d4a77f54b8e4ecc9e6d1418afea45f']),
  domainBinding: '0x68809fd2fb343aa57d0aeb7f33defe477c9666f9',
  // Set when FrontlineFactory is deployed on X Layer mainnet (see contracts/script/Deploy.s.sol).
  frontlineFactory: null,
  // Two independent operators: OKX (two hostnames, one operator) and dRPC. TapeKit measured
  // thirdweb's X Layer endpoint as forwarding to OKX, so it does not count as a third.
  nodes: Object.freeze([
    { url: 'https://rpc.xlayer.tech', operator: 'okx' },
    { url: 'https://xlayerrpc.okx.com', operator: 'okx' },
    { url: 'https://xlayer.drpc.org', operator: 'drpc' },
  ]),
  minOperators: 2,
  gateway: 'tapekit.org',
  explorer: 'https://www.oklink.com/xlayer',
});

/** A local anvil fork of X Layer mainnet: same TapeOut addresses, one operator, clearly labelled. */
export function localFork({ rpc = 'http://127.0.0.1:8545', frontlineFactory }) {
  return Object.freeze({
    ...XLAYER_MAINNET,
    key: 'xlayer-fork',
    name: 'X Layer (local fork)',
    frontlineFactory: frontlineFactory ? frontlineFactory.toLowerCase() : null,
    nodes: Object.freeze([{ url: rpc, operator: 'local' }]),
    minOperators: 1,
    pinLag: 0,
    dev: true,
  });
}

/** Parse an X Layer on-chain name: `<#ID>.2.<processor number>[.tape]`. */
export function parseName(input, net = XLAYER_MAINNET) {
  const s = String(input).trim().toLowerCase().replace(/^(web\+)?tape:\/\//, '').replace(/\/.*$/, '');
  const m = /^([1-9][0-9]*)\.([1-9][0-9]*)\.(0|[1-9][0-9]*)(\.tape)?$/.exec(s);
  if (!m) return null;
  if (Number(m[2]) !== net.area) return null;
  const id = BigInt(m[1]);
  const cpuIndex = Number(m[3]);
  if (id < 1n || id > 10n ** 18n || cpuIndex > 1e9) return null;
  return { id, cpuIndex, canonical: `${m[1]}.${m[2]}.${m[3]}.tape` };
}

/** Service Worker gateway URL for a name (TAP-10 §3.3), e.g. https://1-2-455.tapekit.org/ */
export function gatewayUrl(canonical, net = XLAYER_MAINNET) {
  const [id, area, cpu] = canonical.replace(/\.tape$/, '').split('.');
  return `https://${id}-${area}-${cpu}.${net.gateway}/`;
}
