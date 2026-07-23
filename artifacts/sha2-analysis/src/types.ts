export type HashVariant = 'SHA-256' | 'SHA-512';
export type AttackModule = 'length-extension' | 'birthday' | 'preimage' | 'merkle-damgard' | 'timing' | 'quantum';
export type SeverityLevel = 'theoretical' | 'partial' | 'practical';

export interface HashResult {
  hex: string;
  bytes: Uint8Array;
  timeMs: number;
}

export interface CollisionResult {
  input1: string;
  input2: string;
  hash1: string;
  hash2: string;
  prefixBits: number;
  attempts: number;
  timeMs: number;
}
