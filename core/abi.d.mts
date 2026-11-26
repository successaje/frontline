export const SEL: Readonly<Record<string, `0x${string}`>>;
export const IMPL_SLOT: `0x${string}`;
export function toHex(bytes: Uint8Array): `0x${string}`;
export function fromHex(hex: string): Uint8Array;
export function encodeCall(selector: string, types?: string[], values?: unknown[]): `0x${string}`;
export function decode(types: string[], hex: string): any[];
export function sameAddr(a: unknown, b: unknown): boolean;
export function sha256Hex(bytes: BufferSource): Promise<`0x${string}`>;
