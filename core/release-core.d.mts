export const CHUNK_MAX: 24000;
export const MAX_CHUNKS: 350;
export const RELEASE_DIR: 'frontline/releases/';
export type Hex = `0x${string}`;
export interface ManifestEntry {
  sha256: Hex;
  size: number;
  type: string;
}
export interface Manifest {
  frontline: 1;
  name: string;
  version: number;
  origins: string[];
  entry: string;
  spaFallback: boolean;
  files: Record<string, ManifestEntry>;
  inlineScripts: Hex[];
  build?: Record<string, unknown>;
}
export interface ReleaseFile {
  path: string;
  contentType: string;
  data: Uint8Array;
  sha256: Hex;
}
export interface UploadChunk {
  path: string;
  contentType: string;
  fileSha256: Hex;
  fileSize: number;
  chunkIndex: number;
  chunkCount: number;
  data: Uint8Array;
  leaf: Hex;
  proof: Hex[];
}
export function contentTypeOf(path: string): string;
export function sha256Hex(bytes: BufferSource): Promise<Hex>;
export function inlineScripts(html: string): string[];
export function canonicalJson(value: unknown): string;
export function normalizePath(p: string): string;
export function buildReleaseFromFiles(
  files: { path: string; data: Uint8Array }[],
  opts: { name: string; version: number; origins?: string[]; spaFallback?: boolean; build?: Record<string, unknown> },
): Promise<{ manifest: Manifest; manifestBytes: Uint8Array; manifestSha256: Hex; files: ReleaseFile[] }>;
export function uploadLeaf(c: Omit<UploadChunk, 'leaf' | 'proof'>): Hex;
export function buildUploadPlan(files: ReleaseFile[]): { root: Hex; chunks: UploadChunk[] };
export function verifyProof(leaf: Hex, proof: Hex[], root: Hex): boolean;
