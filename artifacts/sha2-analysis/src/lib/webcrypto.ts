import { HashResult } from '../types';

export async function hashString(variant: 'SHA-256' | 'SHA-512', input: string): Promise<HashResult> {
  const start = performance.now();
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const buffer = await crypto.subtle.digest(variant, data);
  const timeMs = performance.now() - start;
  
  const bytes = new Uint8Array(buffer);
  const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  
  return { hex, bytes, timeMs };
}

export async function hashBytes(variant: 'SHA-256' | 'SHA-512', data: Uint8Array): Promise<HashResult> {
  const start = performance.now();
  const buffer = await crypto.subtle.digest(variant, data);
  const timeMs = performance.now() - start;
  
  const bytes = new Uint8Array(buffer);
  const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  
  return { hex, bytes, timeMs };
}

export async function timingBenchmark(variant: 'SHA-256' | 'SHA-512', sizeBytes: number, iterations: number = 10): Promise<number> {
  const data = new Uint8Array(sizeBytes);
  crypto.getRandomValues(data.slice(0, Math.min(sizeBytes, 65536))); // Fill with some random data just in case
  
  const start = performance.now();
  for (let i = 0; i < iterations; i++) {
    await crypto.subtle.digest(variant, data);
  }
  const end = performance.now();
  
  return (end - start) / iterations;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}
