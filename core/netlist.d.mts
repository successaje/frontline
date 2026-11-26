export const OP_NAND: 0;
export const OP_LATCH: 1;
export const OP_REF: 2;
export type NetRecord =
  | { op: 'NAND'; a: number; b: number }
  | { op: 'LATCH'; d: number }
  | { op: 'REF'; cpu: string; id: bigint; nIns: number; nOuts: number; ins: number[] };
export function encodeNands(gates: [number, number][]): Uint8Array;
export function decode(bytes: Uint8Array | string): NetRecord[];
export function checkNandOnly(records: NetRecord[], nIn: number, nOut: number): { ok: boolean; reason?: string; signals?: number };
export function evaluate(records: NetRecord[], nIn: number, nOut: number, inputs: number[]): number[];
export function pack(bits: number[]): Uint8Array;
export function unpack(bytes: Uint8Array | string, n: number): number[];
export function hexToBytes(hex: string): Uint8Array;
export function bytesToHex(b: Uint8Array): `0x${string}`;
