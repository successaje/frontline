export const MAX_SIGNERS: 16;
export interface PolicySpec {
  signers: number;
  threshold: number;
  unanimousSkipsDelay?: boolean;
}
export interface CompiledPolicy {
  spec: Required<PolicySpec>;
  netlist: Uint8Array;
  nIn: number;
  nOut: number;
  gates: number;
}
export interface PolicyCase {
  approvingSets: number;
  minimal: number[];
  minSigners: number | null;
}
export interface PolicyReport {
  signers: number;
  nIn: number;
  gates: number;
  vectors: number;
  table: Uint8Array;
  cases: { delayElapsed: PolicyCase; beforeDelay: PolicyCase; vetoedAfterDelay: PolicyCase; vetoedBeforeDelay: PolicyCase };
  properties: { vetoAlwaysBlocks: boolean; noApprovalNoRelease: boolean; moreApprovalsNeverHurt: boolean; waitingNeverHurts: boolean };
}
export function normalizeSpec(spec: PolicySpec): Required<PolicySpec>;
export function compilePolicy(spec: PolicySpec): CompiledPolicy;
export function specPredicate(spec: PolicySpec): (bits: number[]) => 0 | 1;
export function analyze(c: { netlist: Uint8Array | string; nIn: number; nOut: number }, evalFn?: (bits: number[]) => number): PolicyReport;
export function describe(report: PolicyReport): string[];
export function equivalent(
  c: { netlist: Uint8Array | string; nIn: number; nOut: number },
  spec: PolicySpec,
): { ok: boolean; reason?: string; vectors?: number; counterexample?: number[]; got?: number; want?: number };
