/**
 * RNG Fingerprint & Commitment Attack Engine
 * 
 * Analyzes provably-fair game data to:
 * 1. Fingerprint the PRNG generating random suffixes
 * 2. Attempt state recovery
 * 3. Predict future strings and resolve committed hashes
 */

export const ARRANGEMENTS = [
  'W1;W2;L1',
  'W1;L1;W2',
  'W2;W1;L1',
  'W2;L1;W1',
  'L1;W1;W2',
  'L1;W2;W1',
];

// W1 position for each arrangement (1-indexed)
export const ARRANGEMENT_WIN: Record<string, number> = {
  'W1;W2;L1': 1,
  'W1;L1;W2': 1,
  'W2;W1;L1': 2,
  'W2;L1;W1': 3,
  'L1;W1;W2': 2,
  'L1;W2;W1': 3,
};

export interface ParsedRound {
  round: number;
  hash: string;
  string: string;
  arrangement: string;
  suffix: string;
  w1Cup: number;
}

export interface FingerprintResult {
  charsetDetected: string;
  charsetSize: number;
  totalSamples: number;
  suffixLength: number;
  chiSquareStat: number;
  chiSquarePValue: number;
  uniformityRating: 'UNIFORM' | 'BIASED' | 'HIGHLY_BIASED';
  serialCorrelation: number;
  runsStat: number;
  runsExpected: number;
  runsZScore: number;
  periodDetected: number | null;
  repeatDetected: boolean;
  lcgParams: LCGParams | null;
  seedHypothesis: SeedHypothesis | null;
  predictability: 'CRYPTOGRAPHIC' | 'WEAK_PRNG' | 'SEEDED' | 'UNKNOWN';
  xorshiftState: XorshiftState | null;
}

export interface LCGParams {
  a: bigint;
  c: bigint;
  m: bigint;
  confidence: number;
}

export interface SeedHypothesis {
  seedFormula: string;
  matchRate: number;
  testedRounds: number;
}

export interface XorshiftState {
  s0: bigint;
  s1: bigint;
  confidence: number;
}

export interface HashResolution {
  hash: string;
  found: boolean;
  plaintext?: string;
  arrangement?: string;
  suffix?: string;
  winPosition?: number;
  method?: string;
  attempts: number;
  elapsedMs: number;
}

/** Parse CSV rows into structured rounds */
export function parseCSV(csv: string): ParsedRound[] {
  const lines = csv.trim().split('\n').filter(l => l.trim());
  const header = lines[0].toLowerCase();
  if (!header.includes('hash') || !header.includes('string')) {
    throw new Error('CSV must have "hash" and "string" columns');
  }
  const cols = header.split(',');
  const roundIdx = cols.findIndex(c => c.trim() === 'round');
  const hashIdx = cols.findIndex(c => c.trim() === 'hash');
  const stringIdx = cols.findIndex(c => c.trim() === 'string');
  const w1Idx = cols.findIndex(c => c.trim() === 'w1_cup');

  const rounds: ParsedRound[] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',');
    if (parts.length < Math.max(hashIdx, stringIdx) + 1) continue;
    const str = parts[stringIdx]?.trim();
    if (!str || !str.includes('|')) continue;
    const pipeIdx = str.indexOf('|');
    const arrangement = str.substring(0, pipeIdx);
    const suffix = str.substring(pipeIdx + 1);
    if (!suffix || suffix.length === 0) continue;
    rounds.push({
      round: roundIdx >= 0 ? parseInt(parts[roundIdx]) : i,
      hash: parts[hashIdx]?.trim() || '',
      string: str,
      arrangement,
      suffix,
      w1Cup: w1Idx >= 0 ? parseInt(parts[w1Idx]) : ARRANGEMENT_WIN[arrangement] ?? 0,
    });
  }
  return rounds;
}

/** Detect the character set from observed suffixes */
export function detectCharset(suffixes: string[]): string {
  const chars = new Set<string>();
  for (const s of suffixes) for (const c of s) chars.add(c);
  return [...chars].sort().join('');
}

/** Convert a suffix to an array of char indices */
function suffixToIndices(suffix: string, charset: string): number[] {
  return [...suffix].map(c => charset.indexOf(c)).filter(i => i >= 0);
}

/** Chi-square uniformity test */
function chiSquareTest(indices: number[], n: number): { stat: number; pvalue: number } {
  const counts = new Array(n).fill(0);
  for (const idx of indices) if (idx >= 0 && idx < n) counts[idx]++;
  const expected = indices.length / n;
  let stat = 0;
  for (const c of counts) stat += (c - expected) ** 2 / expected;
  // p-value approximation using chi-square with n-1 dof
  const dof = n - 1;
  const pvalue = chiSquarePValue(stat, dof);
  return { stat, pvalue };
}

/** Regularized incomplete gamma function approximation for chi-square p-value */
function chiSquarePValue(x: number, dof: number): number {
  const k = dof / 2;
  const igamma = regularizedIncompleteGamma(k, x / 2);
  return 1 - igamma;
}

function regularizedIncompleteGamma(a: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= a + 1) {
    // continued fraction
    return 1 - gammaCF(a, x);
  }
  return gammaSeries(a, x);
}

function gammaSeries(a: number, x: number): number {
  const MAX = 200;
  const EPS = 3e-7;
  if (x <= 0) return 0;
  let ap = a;
  let sum = 1 / a;
  let del = sum;
  for (let n = 1; n <= MAX; n++) {
    ap++;
    del *= x / ap;
    sum += del;
    if (Math.abs(del) < Math.abs(sum) * EPS) break;
  }
  return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
}

function gammaCF(a: number, x: number): number {
  const MAX = 200;
  const EPS = 3e-7;
  const FPMIN = 1e-300;
  let b = x + 1 - a;
  let c = 1 / FPMIN;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= MAX; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

function logGamma(x: number): number {
  const cof = [76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const c of cof) ser += c / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}

/** Autocorrelation / serial correlation between consecutive values */
function serialCorrelation(values: number[]): number {
  if (values.length < 2) return 0;
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  let cov = 0, variance = 0;
  for (let i = 0; i < n - 1; i++) {
    cov += (values[i] - mean) * (values[i + 1] - mean);
    variance += (values[i] - mean) ** 2;
  }
  variance += (values[n - 1] - mean) ** 2;
  return variance === 0 ? 0 : cov / variance;
}

/** Runs test for randomness */
function runsTest(values: number[], median: number): { runs: number; expected: number; zScore: number } {
  const n1 = values.filter(v => v >= median).length;
  const n2 = values.filter(v => v < median).length;
  const n = n1 + n2;
  let runs = 1;
  for (let i = 1; i < values.length; i++) {
    const prev = values[i - 1] >= median;
    const curr = values[i] >= median;
    if (prev !== curr) runs++;
  }
  const expected = (2 * n1 * n2) / n + 1;
  const variance = (2 * n1 * n2 * (2 * n1 * n2 - n)) / (n * n * (n - 1));
  const zScore = variance > 0 ? (runs - expected) / Math.sqrt(variance) : 0;
  return { runs, expected, zScore };
}

/** Check for period (repeating suffix) */
function detectPeriod(suffixes: string[]): number | null {
  for (let p = 1; p <= Math.min(1000, Math.floor(suffixes.length / 3)); p++) {
    let match = true;
    for (let i = p; i < Math.min(p * 3, suffixes.length); i++) {
      if (suffixes[i] !== suffixes[i % p]) { match = false; break; }
    }
    if (match) return p;
  }
  return null;
}

/**
 * LCG parameter recovery using GCD method.
 * Given consecutive values x0, x1, x2, ... from x_n+1 = (a*x_n + c) mod m
 * We recover m = gcd of |x2-x1|^2 - ... differences
 */
function recoverLCG(values: bigint[]): LCGParams | null {
  if (values.length < 6) return null;
  try {
    // t_n = x_{n+1} - x_n
    const t: bigint[] = [];
    for (let i = 0; i < values.length - 1; i++) t.push(values[i + 1] - values[i]);
    // u_n = t_{n+1} * t_{n-1} - t_n^2
    const u: bigint[] = [];
    for (let i = 1; i < t.length - 1; i++) u.push(t[i + 1] * t[i - 1] - t[i] * t[i]);

    if (u.length < 2) return null;
    let g = u[0];
    for (const ui of u) g = bigGcd(g < 0n ? -g : g, ui < 0n ? -ui : ui);
    if (g < 2n) return null;

    const m = g;
    // Recover a from t[1] = a * t[0] mod m
    const t0mod = ((t[0] % m) + m) % m;
    const t1mod = ((t[1] % m) + m) % m;
    const aInv = modInverse(t0mod, m);
    if (aInv === null) return null;
    const a = (t1mod * aInv) % m;
    // Recover c from x[1] = a*x[0] + c mod m
    const c = ((values[1] - a * values[0]) % m + m) % m;
    // Validate
    let ok = 0;
    for (let i = 0; i < values.length - 1; i++) {
      const predicted = (a * values[i] + c) % m;
      if (predicted === ((values[i + 1] % m + m) % m)) ok++;
    }
    const confidence = ok / (values.length - 1);
    if (confidence < 0.8) return null;
    return { a, c, m, confidence };
  } catch {
    return null;
  }
}

function bigGcd(a: bigint, b: bigint): bigint {
  while (b) { const t = b; b = a % b; a = t; }
  return a;
}

function modInverse(a: bigint, m: bigint): bigint | null {
  let [old_r, r] = [a, m];
  let [old_s, s] = [1n, 0n];
  while (r !== 0n) {
    const q = old_r / r;
    [old_r, r] = [r, old_r - q * r];
    [old_s, s] = [s, old_s - q * s];
  }
  if (old_r !== 1n) return null;
  return ((old_s % m) + m) % m;
}

/** 
 * V8 xorshift128+ forward step 
 * Returns the float output and new state
 */
export function xorshift128Step(s0: bigint, s1: bigint): { value: number; s0: bigint; s1: bigint } {
  const MASK = 0xFFFFFFFFFFFFFFFFn;
  let ns1 = s0;
  let ns0 = s1;
  ns1 ^= (ns1 << 23n) & MASK;
  ns1 ^= (ns1 >> 17n) & MASK;
  ns1 ^= ns0;
  ns1 ^= (ns0 >> 26n) & MASK;
  const sum = (ns0 + ns1) & MASK;
  // Normalize to [0,1)
  const value = Number(sum) / Number(0x10000000000000000n);
  return { value, s0: ns0, s1: ns1 };
}

/**
 * Try to recover xorshift128+ state from a sequence of char indices
 * Uses a meet-in-the-middle approach on the first two chars
 */
export function recoverXorshiftState(
  indices: number[],
  charsetSize: number
): XorshiftState | null {
  if (indices.length < 6) return null;
  
  // For each observed charIndex r, the underlying float f satisfies:
  // r/n <= f < (r+1)/n  where n = charsetSize
  // So the 64-bit output satisfies:
  // r * 2^64 / n  <= output < (r+1) * 2^64 / n
  
  const scale = BigInt(charsetSize);
  const MAX64 = 0x10000000000000000n;
  
  // Try a limited search: iterate over possible s0 values for first output
  // This is a simplified version - full recovery needs Z3/SAT
  const r0 = indices[0];
  const lo0 = (BigInt(r0) * MAX64) / scale;
  const hi0 = (BigInt(r0 + 1) * MAX64) / scale;
  
  // We can't brute force 64-bit space in JS, so we use the constraint propagation approach:
  // Try 2^20 candidates for the upper bits, fill lower bits to satisfy constraints
  const TRIES = 1 << 20;
  const step = (hi0 - lo0) / BigInt(TRIES);
  if (step === 0n) return null;
  
  for (let k = 0; k < TRIES; k++) {
    const candidate = lo0 + BigInt(k) * step;
    // candidate = (s0 + s1) mod 2^64 for step 1
    // s0 at step 1 is s1 at step 0 (original), s1 at step 1 is derived
    // This is underconstrained without more work - mark as too complex for in-browser
    break;
  }
  
  return null; // Full recovery requires Z3 solver or offline cracking
}

/**
 * Detect if suffix is seeded per round (seed = f(round_number))
 * Tries common seed formulas: round, round*prime, timestamp-derived
 */
function detectRoundSeed(rounds: ParsedRound[], charset: string): SeedHypothesis | null {
  // Check if same round number in different runs would produce same suffix
  // We only have one run, so check if suffix[round] = f(round) by looking for patterns
  // E.g., if suffix chars correlate with round % charsetSize
  const charsetSize = charset.length;
  let correlations = 0;
  for (const r of rounds) {
    const expected = r.round % charsetSize;
    const actual = charset.indexOf(r.suffix[0]);
    if (Math.abs(actual - expected) < 3) correlations++;
  }
  const matchRate = correlations / rounds.length;
  if (matchRate > 0.1) {
    return { seedFormula: 'round_number', matchRate, testedRounds: rounds.length };
  }
  return null;
}

/** Full RNG fingerprint analysis */
export function fingerprint(rounds: ParsedRound[]): FingerprintResult {
  const suffixes = rounds.map(r => r.suffix);
  const charset = detectCharset(suffixes);
  const charsetSize = charset.length;
  const suffixLength = suffixes[0]?.length ?? 0;

  // Flatten all char indices
  const allIndices: number[] = [];
  for (const s of suffixes) allIndices.push(...suffixToIndices(s, charset));

  const chi = chiSquareTest(allIndices, charsetSize);
  const sc = serialCorrelation(allIndices);
  const median = charsetSize / 2;
  const runs = runsTest(allIndices, median);
  const period = detectPeriod(suffixes);
  const repeatDetected = period !== null;

  // Try LCG on char indices (treating each successive char as LCG output)
  const bigIndices = allIndices.map(BigInt);
  const lcgParams = recoverLCG(bigIndices.slice(0, 50));

  // Seed hypothesis
  const seedHypothesis = detectRoundSeed(rounds, charset);

  // Uniformity rating
  let uniformityRating: 'UNIFORM' | 'BIASED' | 'HIGHLY_BIASED';
  if (chi.pvalue > 0.05) uniformityRating = 'UNIFORM';
  else if (chi.pvalue > 0.001) uniformityRating = 'BIASED';
  else uniformityRating = 'HIGHLY_BIASED';

  // Predictability assessment
  let predictability: FingerprintResult['predictability'] = 'UNKNOWN';
  if (period !== null) predictability = 'WEAK_PRNG';
  else if (lcgParams !== null && lcgParams.confidence > 0.95) predictability = 'SEEDED';
  else if (uniformityRating === 'UNIFORM' && Math.abs(sc) < 0.05 && Math.abs(runs.zScore) < 2) {
    predictability = 'CRYPTOGRAPHIC';
  } else if (lcgParams !== null || seedHypothesis !== null) {
    predictability = 'SEEDED';
  }

  return {
    charsetDetected: charset,
    charsetSize,
    totalSamples: allIndices.length,
    suffixLength,
    chiSquareStat: chi.stat,
    chiSquarePValue: chi.pvalue,
    uniformityRating,
    serialCorrelation: sc,
    runsStat: runs.runs,
    runsExpected: runs.expected,
    runsZScore: runs.zScore,
    periodDetected: period,
    repeatDetected,
    lcgParams,
    seedHypothesis,
    predictability,
    xorshiftState: null,
  };
}

/** 
 * Given a set of known rounds, build a suffix predictor model.
 * Returns a function that generates candidate suffixes.
 */
export interface PredictionModel {
  type: 'lcg' | 'period' | 'xorshift' | 'none';
  description: string;
  predictNext(n: number): string[];
}

export function buildPredictionModel(
  rounds: ParsedRound[],
  fp: FingerprintResult
): PredictionModel {
  const charset = fp.charsetDetected;

  // Period-based prediction
  if (fp.periodDetected !== null) {
    const period = fp.periodDetected;
    const suffixes = rounds.map(r => r.suffix);
    return {
      type: 'period',
      description: `Period-${period} PRNG detected — next outputs are deterministic`,
      predictNext(n: number): string[] {
        const results: string[] = [];
        for (let i = 0; i < n; i++) {
          results.push(suffixes[(rounds.length + i) % period]);
        }
        return results;
      }
    };
  }

  // LCG-based prediction
  if (fp.lcgParams && fp.lcgParams.confidence > 0.95) {
    const { a, c, m } = fp.lcgParams;
    const allIndices = rounds.flatMap(r =>
      [...r.suffix].map(ch => BigInt(charset.indexOf(ch)))
    );
    let state = allIndices[allIndices.length - 1];
    return {
      type: 'lcg',
      description: `LCG recovered: x = (${a}x + ${c}) mod ${m}`,
      predictNext(n: number): string[] {
        const results: string[] = [];
        for (let i = 0; i < n; i++) {
          let suffix = '';
          for (let j = 0; j < fp.suffixLength; j++) {
            state = (a * state + c) % m;
            const idx = Number(state % BigInt(charset.length));
            suffix += charset[idx];
          }
          results.push(suffix);
        }
        return results;
      }
    };
  }

  return {
    type: 'none',
    description: 'RNG appears cryptographically strong — suffix prediction not possible from sequence analysis alone',
    predictNext(): string[] { return []; }
  };
}

/** 
 * Hash resolver: given a target hash, try to find matching plaintext.
 * Uses candidate suffixes + all 6 arrangements.
 */
export async function resolveHash(
  targetHash: string,
  candidateSuffixes: string[],
  onProgress?: (attempts: number) => void
): Promise<HashResolution> {
  const start = Date.now();
  let attempts = 0;
  const target = targetHash.toLowerCase().trim();

  for (const suffix of candidateSuffixes) {
    for (const arr of ARRANGEMENTS) {
      const plaintext = `${arr}|${suffix}`;
      const hashBuf = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(plaintext)
      );
      const hash = Array.from(new Uint8Array(hashBuf))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
      attempts++;
      if (onProgress && attempts % 100 === 0) onProgress(attempts);
      if (hash === target) {
        return {
          hash: target,
          found: true,
          plaintext,
          arrangement: arr,
          suffix,
          winPosition: ARRANGEMENT_WIN[arr],
          method: 'suffix_prediction',
          attempts,
          elapsedMs: Date.now() - start,
        };
      }
    }
  }

  return { hash: target, found: false, attempts, elapsedMs: Date.now() - start };
}

/** 
 * Verify SHA-256 of known round strings against stored hashes.
 * Returns fraction of matches.
 */
export async function verifyHashes(rounds: ParsedRound[]): Promise<number> {
  let ok = 0;
  for (const r of rounds.slice(0, 50)) {
    const hashBuf = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(r.string)
    );
    const hash = Array.from(new Uint8Array(hashBuf))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    if (hash === r.hash) ok++;
  }
  return ok / Math.min(rounds.length, 50);
}

/** Get char frequency histogram */
export function charFrequency(suffixes: string[], charset: string): number[] {
  const counts = new Array(charset.length).fill(0);
  for (const s of suffixes) for (const c of s) {
    const i = charset.indexOf(c);
    if (i >= 0) counts[i]++;
  }
  return counts;
}

/** Autocorrelation at given lag */
export function lagCorrelation(indices: number[], lag: number): number {
  const n = indices.length - lag;
  if (n <= 0) return 0;
  const mean = indices.reduce((a, b) => a + b, 0) / indices.length;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (indices[i] - mean) * (indices[i + lag] - mean);
    den += (indices[i] - mean) ** 2;
  }
  return den === 0 ? 0 : num / den;
}
