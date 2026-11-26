export interface Network {
  key: string;
  chainId: number;
  area: number;
  name: string;
  tapeFactory: `0x${string}`;
  opener: `0x${string}`;
  siteRegistry: `0x${string}`;
  siteRegistryImpls: readonly string[];
  domainBinding: `0x${string}`;
  frontlineFactory: string | null;
  nodes: readonly { url: string; operator: string }[];
  minOperators: number;
  pinLag?: number;
  dev?: boolean;
  gateway: string;
  explorer: string;
}
export const XLAYER_MAINNET: Readonly<Network>;
export function localFork(opts: { rpc?: string; frontlineFactory?: string | null }): Readonly<Network>;
export function parseName(input: string, net?: Network): { id: bigint; cpuIndex: number; canonical: string } | null;
export function gatewayUrl(canonical: string, net?: Network): string;
