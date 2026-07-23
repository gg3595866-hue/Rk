import { SHA256, parseHashToState } from './sha256-pure';

export function getPaddingBytes(messageLengthBytes: number): Uint8Array {
  const bitLen = messageLengthBytes * 8;
  const padLength = (56 - ((messageLengthBytes + 1) % 64) + 64) % 64;
  
  const buffer = new Uint8Array(1 + padLength + 8);
  buffer[0] = 0x80; // 1 bit followed by zeros
  
  const dv = new DataView(buffer.buffer);
  
  const high = Math.floor(bitLen / 0x100000000);
  const low = bitLen >>> 0;
  dv.setUint32(buffer.length - 8, high, false);
  dv.setUint32(buffer.length - 4, low, false);
  
  return buffer;
}

export interface ExtensionResult {
  originalHash: string;
  forgedHash: string;
  padding: Uint8Array;
}

export function performLengthExtension(
  originalHashHex: string,
  secretLength: number,
  originalMessageLength: number,
  extension: string
): ExtensionResult {
  const totalOriginalBytes = secretLength + originalMessageLength;
  const padding = getPaddingBytes(totalOriginalBytes);
  const originalBitLength = (totalOriginalBytes + padding.length) * 8;
  
  const state = parseHashToState(originalHashHex);
  
  const sha256 = new SHA256(state, originalBitLength);
  sha256.update(extension);
  
  const forgedBytes = sha256.digest();
  const forgedHash = Array.from(forgedBytes).map(b => b.toString(16).padStart(2, '0')).join('');
  
  return {
    originalHash: originalHashHex,
    forgedHash,
    padding
  };
}