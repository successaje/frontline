export class ChainError extends Error {
  code: string;
  detail?: unknown;
  constructor(code: string, message: string, detail?: unknown);
}
export interface PinnedBlock {
  number: number;
  hash: `0x${string}`;
  timestamp: number;
}
export class AgreementRpc {
  constructor(opts: {
    nodes: readonly { url: string; operator: string }[];
    minOperators?: number;
    timeoutMs?: number;
    pinLag?: number;
    fetch?: typeof fetch;
  });
  readonly operators: string[];
  pin(): Promise<PinnedBlock>;
  call(to: string, data: string, pinned: PinnedBlock): Promise<`0x${string}`>;
  storageAt(address: string, slot: string, pinned: PinnedBlock): Promise<`0x${string}`>;
  codeAt(address: string, pinned: PinnedBlock): Promise<`0x${string}`>;
}
