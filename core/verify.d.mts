import type { AgreementRpc, PinnedBlock } from './rpc.mjs';
import type { Network } from './config.mjs';
import type { Manifest } from './release-core.mjs';
import type { PolicyReport } from './policy.mjs';

export const RELEASE_DIR: 'frontline/releases/';
export type StepId = 'pin' | 'circuit' | 'gate' | 'store' | 'release' | 'policy' | 'manifest';
export const RESOLVE_STEPS: readonly { id: StepId; label: string }[];

export interface ResolvedRelease {
  name: string;
  chainId: number;
  network: string;
  dev: boolean;
  block: PinnedBlock;
  operators: string[];
  cpu: `0x${string}`;
  cpuIndex: number;
  circuitId: string;
  container: `0x${string}`;
  gate: `0x${string}`;
  release: { index: number; version: number; manifestSha256: `0x${string}`; uploadRoot: `0x${string}`; approvedAt: number; proposalId: number };
  signers: `0x${string}`[];
  delay: number;
  policy: {
    cpu: `0x${string}`;
    id: string;
    nIn: number;
    nOut: number;
    nState: number;
    gateCount: number;
    checked: boolean;
    summary: string[];
    analysis: Pick<PolicyReport, 'properties' | 'cases' | 'vectors' | 'gates'> | null;
  };
  manifest: Manifest;
}
export function resolveRelease(
  rpc: AgreementRpc,
  net: Network,
  name: string,
  opts?: { onStep?: (id: StepId, detail: Record<string, unknown>) => void },
): Promise<ResolvedRelease>;

export interface Observed {
  kind: 'document' | 'script' | 'style' | 'worker' | 'inline-script';
  url?: string;
  sha256?: string;
  error?: string;
}
export function manifestKey(manifest: Manifest, url: string): string | null;
export function compareResources(
  manifest: Manifest,
  observed: Observed[],
): { ok: boolean; checked: number; violations: (Observed & { reason: string; want?: string })[] };
