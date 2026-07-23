/**
 * Pure JavaScript implementation of SHA-256.
 * Allows injection of internal state (H0-H7) and custom length for Length Extension Attack simulation.
 */

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

const INITIAL_HASH = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
];

function rotr(n: number, x: number) {
  return (x >>> n) | (x << (32 - n));
}

function ch(x: number, y: number, z: number) {
  return (x & y) ^ (~x & z);
}

function maj(x: number, y: number, z: number) {
  return (x & y) ^ (x & z) ^ (y & z);
}

function sigma0(x: number) {
  return rotr(2, x) ^ rotr(13, x) ^ rotr(22, x);
}

function sigma1(x: number) {
  return rotr(6, x) ^ rotr(11, x) ^ rotr(25, x);
}

function gamma0(x: number) {
  return rotr(7, x) ^ rotr(18, x) ^ (x >>> 3);
}

function gamma1(x: number) {
  return rotr(17, x) ^ rotr(19, x) ^ (x >>> 10);
}

export class SHA256 {
  private h: number[];
  private length: number;
  private buffer: Uint8Array;
  private bufferLength: number;

  constructor(initialState?: number[], startLengthBits: number = 0) {
    this.h = initialState ? [...initialState] : [...INITIAL_HASH];
    this.length = startLengthBits;
    this.buffer = new Uint8Array(64);
    this.bufferLength = 0;
  }

  update(data: string | Uint8Array) {
    let bytes: Uint8Array;
    if (typeof data === 'string') {
      bytes = new TextEncoder().encode(data);
    } else {
      bytes = data;
    }

    for (let i = 0; i < bytes.length; i++) {
      this.buffer[this.bufferLength++] = bytes[i];
      if (this.bufferLength === 64) {
        this.processBlock();
        this.bufferLength = 0;
      }
    }
    this.length += bytes.length * 8;
    return this;
  }

  private processBlock() {
    const w = new Uint32Array(64);
    const dv = new DataView(this.buffer.buffer, this.buffer.byteOffset, 64);
    
    for (let i = 0; i < 16; i++) {
      w[i] = dv.getUint32(i * 4, false); // Big endian
    }
    
    for (let i = 16; i < 64; i++) {
      w[i] = (gamma1(w[i - 2]) + w[i - 7] + gamma0(w[i - 15]) + w[i - 16]) | 0;
    }

    let [a, b, c, d, e, f, g, h_v] = this.h;

    for (let i = 0; i < 64; i++) {
      const t1 = (h_v + sigma1(e) + ch(e, f, g) + K[i] + w[i]) | 0;
      const t2 = (sigma0(a) + maj(a, b, c)) | 0;

      h_v = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }

    this.h[0] = (this.h[0] + a) | 0;
    this.h[1] = (this.h[1] + b) | 0;
    this.h[2] = (this.h[2] + c) | 0;
    this.h[3] = (this.h[3] + d) | 0;
    this.h[4] = (this.h[4] + e) | 0;
    this.h[5] = (this.h[5] + f) | 0;
    this.h[6] = (this.h[6] + g) | 0;
    this.h[7] = (this.h[7] + h_v) | 0;
  }

  digest(): Uint8Array {
    const padLength = this.bufferLength;
    const bitLen = this.length;
    
    // Append 0x80
    this.buffer[this.bufferLength++] = 0x80;
    
    if (this.bufferLength > 56) {
      while (this.bufferLength < 64) {
        this.buffer[this.bufferLength++] = 0;
      }
      this.processBlock();
      this.bufferLength = 0;
    }
    
    while (this.bufferLength < 56) {
      this.buffer[this.bufferLength++] = 0;
    }
    
    // Append length in bits (big endian, 64-bit)
    const dv = new DataView(this.buffer.buffer, this.buffer.byteOffset, 64);
    // Since JS numbers are double precision floats, safe up to 2^53 - 1
    const high = Math.floor(bitLen / 0x100000000);
    const low = bitLen >>> 0;
    dv.setUint32(56, high, false);
    dv.setUint32(60, low, false);
    
    this.processBlock();
    
    const result = new Uint8Array(32);
    const resDv = new DataView(result.buffer);
    for (let i = 0; i < 8; i++) {
      resDv.setUint32(i * 4, this.h[i], false);
    }
    
    return result;
  }
}

export function parseHashToState(hexHash: string): number[] {
  const state: number[] = [];
  for (let i = 0; i < 8; i++) {
    state.push(parseInt(hexHash.substring(i * 8, i * 8 + 8), 16) | 0);
  }
  return state;
}