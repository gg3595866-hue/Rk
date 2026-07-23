import { useState, useRef, useCallback } from 'react';
import { Layout } from '@/components/Layout';
import {
  parseCSV, fingerprint, buildPredictionModel, resolveHash, verifyHashes,
  charFrequency, lagCorrelation,
  type ParsedRound, type FingerprintResult, type PredictionModel, type HashResolution,
} from '@/lib/rng-analysis';

// ─── helpers ────────────────────────────────────────────────────────────────

function Badge({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-widest ${color}`}>
      {children}
    </span>
  );
}

function StatRow({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-border last:border-0">
      <span className="text-xs text-muted-foreground font-mono">{label}</span>
      <span className="text-xs font-mono text-foreground text-right">{value}
        {sub && <span className="text-muted-foreground ml-1">({sub})</span>}
      </span>
    </div>
  );
}

function Meter({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="w-full h-1.5 bg-panel rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

const WIN_LABEL: Record<number, string> = { 1: 'CUP 1', 2: 'CUP 2', 3: 'CUP 3' };
const WIN_COLOR: Record<number, string> = {
  1: 'text-cyan-400 border-cyan-400/40 bg-cyan-400/10',
  2: 'text-violet-400 border-violet-400/40 bg-violet-400/10',
  3: 'text-amber-400 border-amber-400/40 bg-amber-400/10',
};

// ─── main page ───────────────────────────────────────────────────────────────

export default function RngAttack() {
  // Training state
  const [csvText, setCsvText] = useState('');
  const [rounds, setRounds] = useState<ParsedRound[]>([]);
  const [fp, setFp] = useState<FingerprintResult | null>(null);
  const [model, setModel] = useState<PredictionModel | null>(null);
  const [verifyRate, setVerifyRate] = useState<number | null>(null);
  const [trainError, setTrainError] = useState('');
  const [training, setTraining] = useState(false);
  const [freqData, setFreqData] = useState<number[]>([]);

  // Attack state
  const [hashInput, setHashInput] = useState('');
  const [results, setResults] = useState<HashResolution[]>([]);
  const [attacking, setAttacking] = useState(false);
  const [attackProgress, setAttackProgress] = useState(0);
  const [attackError, setAttackError] = useState('');

  const stopRef = useRef(false);

  // ── Train ─────────────────────────────────────────────────────────────────

  const handleTrain = useCallback(async () => {
    setTrainError('');
    setFp(null);
    setModel(null);
    setVerifyRate(null);
    setTraining(true);
    try {
      const parsed = parseCSV(csvText);
      if (parsed.length < 10) throw new Error('Need at least 10 rounds to analyse');
      setRounds(parsed);

      const fpResult = fingerprint(parsed);
      setFp(fpResult);

      const freq = charFrequency(parsed.map(r => r.suffix), fpResult.charsetDetected);
      setFreqData(freq);

      const m = buildPredictionModel(parsed, fpResult);
      setModel(m);

      const vr = await verifyHashes(parsed);
      setVerifyRate(vr);
    } catch (e: unknown) {
      setTrainError(e instanceof Error ? e.message : String(e));
    } finally {
      setTraining(false);
    }
  }, [csvText]);

  // ── Attack ────────────────────────────────────────────────────────────────

  const handleAttack = useCallback(async () => {
    if (!model || !fp) return;
    setAttackError('');
    setResults([]);
    setAttacking(true);
    stopRef.current = false;

    const hashes = hashInput
      .split('\n')
      .map(h => h.trim().toLowerCase())
      .filter(h => h.length === 64 && /^[0-9a-f]+$/.test(h));

    if (hashes.length === 0) {
      setAttackError('Paste valid SHA-256 hashes (64 hex chars), one per line');
      setAttacking(false);
      return;
    }

    // Generate candidate suffixes using the model
    // We also include the last N known suffixes in case of period
    const modelSuffixes = model.predictNext(hashes.length + 20);
    const knownSuffixes = rounds.slice(-20).map(r => r.suffix);
    const candidates = [...new Set([...modelSuffixes, ...knownSuffixes])];

    const newResults: HashResolution[] = [];

    for (let i = 0; i < hashes.length; i++) {
      if (stopRef.current) break;
      setAttackProgress(Math.round((i / hashes.length) * 100));

      const res = await resolveHash(hashes[i], candidates, (a) => {
        setAttackProgress(Math.round(((i + a / (candidates.length * 6)) / hashes.length) * 100));
      });
      newResults.push(res);
      setResults([...newResults]);
    }

    setAttackProgress(100);
    setAttacking(false);
  }, [model, fp, hashInput, rounds]);

  const handleStop = () => { stopRef.current = true; };

  // ── Predictability badge ──────────────────────────────────────────────────

  const predBadge = fp ? {
    CRYPTOGRAPHIC: <Badge color="bg-green-900/50 text-green-400 border border-green-400/30">CRYPTOGRAPHIC — UNPREDICTABLE</Badge>,
    WEAK_PRNG: <Badge color="bg-red-900/50 text-red-400 border border-red-400/30">WEAK PRNG — PREDICTABLE</Badge>,
    SEEDED: <Badge color="bg-amber-900/50 text-amber-400 border border-amber-400/30">SEEDED PRNG — PARTIALLY PREDICTABLE</Badge>,
    UNKNOWN: <Badge color="bg-zinc-700 text-zinc-300">UNKNOWN</Badge>,
  }[fp.predictability] : null;

  // ── Lag correlation sparkline ─────────────────────────────────────────────
  const lagData = fp && rounds.length > 0
    ? Array.from({ length: 20 }, (_, i) => {
        const allIdx = rounds.flatMap(r =>
          [...r.suffix].map(c => fp.charsetDetected.indexOf(c))
        );
        return lagCorrelation(allIdx, i + 1);
      })
    : [];

  const maxLagAbs = Math.max(...lagData.map(Math.abs), 0.01);

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <div className="flex items-center gap-3 mb-1">
            <span className="font-mono text-[10px] text-muted-foreground uppercase tracking-widest">MODULE_09</span>
            <div className="h-px flex-1 bg-border" />
          </div>
          <h1 className="text-2xl font-bold font-mono text-foreground">RNG Commitment Attack</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Fingerprint the PRNG behind SHA-256 provably-fair commitments. Recover the internal state, predict future suffixes, and resolve committed hashes to their plaintext.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">

          {/* ── LEFT: TRAIN ─────────────────────────────────────────────── */}
          <div className="space-y-4">
            <div className="bg-panel border border-border rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-sidebar">
                <span className="font-mono text-xs font-bold text-primary uppercase tracking-widest">① Train — Paste Historical Data</span>
                <Badge color="bg-primary/10 text-primary border border-primary/30">CSV</Badge>
              </div>
              <div className="p-4 space-y-3">
                <p className="text-xs text-muted-foreground font-mono">
                  Paste CSV with columns: <span className="text-cyan-400">round, hash, string, w1_cup …</span><br />
                  The <code className="text-violet-400">string</code> column must be <code className="text-amber-400">ARRANGEMENT|SUFFIX</code> format.
                </p>
                <textarea
                  className="w-full h-40 bg-background border border-border rounded p-3 font-mono text-xs text-foreground resize-none focus:outline-none focus:border-primary placeholder:text-muted-foreground/50"
                  placeholder={"round,hash,string,w1_cup,...\n2,daab93ce...,W1;W2;L1|#P3%47p#7Zc`tcg*,1\n3,113992be...,W2;L1;W1|_e!moj3X#TgxCnk),3\n..."}
                  value={csvText}
                  onChange={e => setCsvText(e.target.value)}
                  spellCheck={false}
                />
                <button
                  onClick={handleTrain}
                  disabled={!csvText.trim() || training}
                  className="w-full py-2 rounded font-mono text-xs font-bold uppercase tracking-widest bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {training ? '⟳ ANALYSING...' : '▶ ANALYSE RNG'}
                </button>
                {trainError && (
                  <p className="text-xs text-red-400 font-mono bg-red-900/20 border border-red-400/30 rounded p-2">{trainError}</p>
                )}
              </div>
            </div>

            {/* Fingerprint results */}
            {fp && (
              <div className="bg-panel border border-border rounded-lg overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-sidebar">
                  <span className="font-mono text-xs font-bold text-primary uppercase tracking-widest">RNG Fingerprint</span>
                  {predBadge}
                </div>
                <div className="p-4 space-y-3">
                  <StatRow label="Rounds parsed" value={rounds.length.toLocaleString()} />
                  <StatRow label="Suffix length" value={`${fp.suffixLength} chars`} />
                  <StatRow label="Charset size" value={`${fp.charsetSize} symbols`} />
                  <StatRow label="Total samples" value={fp.totalSamples.toLocaleString()} />
                  {verifyRate !== null && (
                    <StatRow
                      label="Hash verification"
                      value={
                        <span className={verifyRate > 0.95 ? 'text-green-400' : 'text-red-400'}>
                          {(verifyRate * 100).toFixed(0)}% match
                        </span>
                      }
                      sub="first 50 rows"
                    />
                  )}

                  <div className="pt-1 border-t border-border space-y-2">
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono">Statistical Tests</p>
                    <StatRow
                      label="χ² uniformity"
                      value={<span className={fp.uniformityRating === 'UNIFORM' ? 'text-green-400' : 'text-amber-400'}>{fp.uniformityRating}</span>}
                      sub={`p=${fp.chiSquarePValue.toFixed(4)}`}
                    />
                    <StatRow
                      label="Serial correlation"
                      value={Math.abs(fp.serialCorrelation) < 0.05
                        ? <span className="text-green-400">{fp.serialCorrelation.toFixed(4)}</span>
                        : <span className="text-amber-400">{fp.serialCorrelation.toFixed(4)}</span>}
                    />
                    <StatRow
                      label="Runs test Z-score"
                      value={<span className={Math.abs(fp.runsZScore) < 2 ? 'text-green-400' : 'text-red-400'}>
                        {fp.runsZScore.toFixed(3)}
                      </span>}
                      sub={Math.abs(fp.runsZScore) < 2 ? 'PASS' : 'FAIL'}
                    />
                    <StatRow
                      label="Period detected"
                      value={fp.periodDetected !== null
                        ? <span className="text-red-400">YES — period {fp.periodDetected}</span>
                        : <span className="text-green-400">NONE</span>}
                    />
                    <StatRow
                      label="LCG parameters"
                      value={fp.lcgParams
                        ? <span className="text-red-400">RECOVERED (conf {(fp.lcgParams.confidence * 100).toFixed(0)}%)</span>
                        : <span className="text-muted-foreground">not found</span>}
                    />
                  </div>

                  {/* Lag autocorrelation mini-chart */}
                  <div className="pt-2 border-t border-border">
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono mb-2">Autocorrelation (lag 1–20)</p>
                    <div className="flex items-end gap-0.5 h-12">
                      {lagData.map((v, i) => {
                        const heightPct = Math.abs(v) / maxLagAbs;
                        const h = Math.max(2, Math.round(heightPct * 44));
                        const isPos = v >= 0;
                        return (
                          <div key={i} className="flex-1 flex flex-col items-center justify-end" title={`lag=${i + 1} r=${v.toFixed(3)}`}>
                            <div
                              className={`w-full rounded-sm ${isPos ? 'bg-cyan-500/70' : 'bg-red-500/70'}`}
                              style={{ height: `${h}px` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex justify-between text-[9px] text-muted-foreground font-mono mt-1">
                      <span>lag 1</span><span>lag 20</span>
                    </div>
                  </div>

                  {/* Charset frequency */}
                  {freqData.length > 0 && (
                    <div className="pt-2 border-t border-border">
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-mono mb-2">
                        Char frequency — {fp.charsetSize} symbols
                      </p>
                      <div className="flex items-end gap-px h-8">
                        {freqData.map((v, i) => {
                          const maxF = Math.max(...freqData);
                          const h = Math.max(1, Math.round((v / maxF) * 30));
                          const expected = fp.totalSamples / fp.charsetSize;
                          const deviation = Math.abs(v - expected) / expected;
                          const color = deviation < 0.05 ? 'bg-cyan-500/60' : deviation < 0.1 ? 'bg-amber-400/70' : 'bg-red-500/80';
                          return (
                            <div key={i} className="flex-1 flex flex-col items-center justify-end" title={`'${fp.charsetDetected[i]}' n=${v}`}>
                              <div className={`w-full rounded-sm ${color}`} style={{ height: `${h}px` }} />
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex justify-between text-[9px] text-muted-foreground font-mono mt-1">
                        <span>uniform = flat line</span>
                        <span className="text-amber-400">amber = bias detected</span>
                      </div>
                    </div>
                  )}

                  {/* Model summary */}
                  {model && (
                    <div className={`mt-2 rounded p-3 border font-mono text-xs ${
                      model.type === 'none'
                        ? 'bg-zinc-900/50 border-zinc-700 text-zinc-400'
                        : 'bg-red-900/20 border-red-400/30 text-red-300'
                    }`}>
                      <p className="font-bold text-[10px] uppercase tracking-widest mb-1">
                        {model.type === 'none' ? '⚠ Prediction Model' : '⚡ Prediction Model Active'}
                      </p>
                      {model.description}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ── RIGHT: ATTACK ───────────────────────────────────────────── */}
          <div className="space-y-4">
            <div className="bg-panel border border-border rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-sidebar">
                <span className="font-mono text-xs font-bold text-primary uppercase tracking-widest">② Attack — Resolve Committed Hashes</span>
                <Badge color="bg-red-900/50 text-red-400 border border-red-400/30">LIVE</Badge>
              </div>
              <div className="p-4 space-y-3">
                <p className="text-xs text-muted-foreground font-mono">
                  Paste SHA-256 committed hashes to crack — one per line.<br />
                  The engine tries all <span className="text-cyan-400">6 cup arrangements × predicted suffix</span> candidates.
                </p>
                <textarea
                  className="w-full h-32 bg-background border border-border rounded p-3 font-mono text-xs text-foreground resize-none focus:outline-none focus:border-primary placeholder:text-muted-foreground/50"
                  placeholder={"daab93ce6667c7652d58152c4e4a9f6fe5fd92bcc34dd7f7c1c6d87fffdff45e\n113992be53a21ee0eaca895daa9d305d849f59ebbe337b53103397ade8babc2d\n..."}
                  value={hashInput}
                  onChange={e => setHashInput(e.target.value)}
                  spellCheck={false}
                />

                {!fp && (
                  <p className="text-xs text-amber-400 font-mono bg-amber-900/20 border border-amber-400/30 rounded p-2">
                    ⚠ Train the RNG model first using historical CSV data before attacking.
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={handleAttack}
                    disabled={!fp || !model || attacking || !hashInput.trim()}
                    className="flex-1 py-2 rounded font-mono text-xs font-bold uppercase tracking-widest bg-red-600 text-white hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    {attacking ? `⟳ CRACKING… ${attackProgress}%` : '⚡ CRACK HASHES'}
                  </button>
                  {attacking && (
                    <button
                      onClick={handleStop}
                      className="px-4 py-2 rounded font-mono text-xs font-bold uppercase tracking-widest border border-border text-muted-foreground hover:text-foreground transition-colors"
                    >
                      STOP
                    </button>
                  )}
                </div>

                {attacking && (
                  <Meter value={attackProgress} max={100} color="bg-red-500" />
                )}

                {attackError && (
                  <p className="text-xs text-red-400 font-mono bg-red-900/20 border border-red-400/30 rounded p-2">{attackError}</p>
                )}
              </div>
            </div>

            {/* Results */}
            {results.length > 0 && (
              <div className="bg-panel border border-border rounded-lg overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-sidebar">
                  <span className="font-mono text-xs font-bold text-primary uppercase tracking-widest">Results</span>
                  <span className="text-xs font-mono text-muted-foreground">
                    {results.filter(r => r.found).length}/{results.length} cracked
                  </span>
                </div>
                <div className="divide-y divide-border">
                  {results.map((res, i) => (
                    <div key={i} className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-muted-foreground truncate flex-1">
                          {res.hash.substring(0, 16)}…{res.hash.substring(56)}
                        </span>
                        {res.found
                          ? <Badge color="bg-green-900/50 text-green-400 border border-green-400/30">CRACKED</Badge>
                          : <Badge color="bg-zinc-700 text-zinc-400">NOT FOUND</Badge>}
                      </div>

                      {res.found && (
                        <>
                          {/* Win position — big highlight */}
                          <div className={`rounded border px-4 py-3 flex items-center justify-between ${WIN_COLOR[res.winPosition!] ?? 'text-foreground border-border'}`}>
                            <div>
                              <p className="text-[10px] font-mono uppercase tracking-widest opacity-70">Winning Cup</p>
                              <p className="text-2xl font-bold font-mono">{WIN_LABEL[res.winPosition!]}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-[10px] font-mono uppercase tracking-widest opacity-70">Arrangement</p>
                              <p className="text-sm font-mono font-bold">{res.arrangement}</p>
                            </div>
                          </div>

                          <div className="bg-background rounded border border-border p-3 font-mono text-xs space-y-1">
                            <div className="flex items-start gap-2">
                              <span className="text-muted-foreground shrink-0">plaintext</span>
                              <span className="text-green-400 break-all">{res.plaintext}</span>
                            </div>
                            <div className="flex items-start gap-2">
                              <span className="text-muted-foreground shrink-0">suffix</span>
                              <span className="text-cyan-400">{res.suffix}</span>
                            </div>
                            <div className="flex items-start gap-2">
                              <span className="text-muted-foreground shrink-0">attempts</span>
                              <span className="text-foreground">{res.attempts.toLocaleString()} hashes in {res.elapsedMs}ms</span>
                            </div>
                          </div>
                        </>
                      )}

                      {!res.found && (
                        <p className="text-xs text-muted-foreground font-mono">
                          Suffix not in predicted candidates — RNG may use cryptographic randomness or the model needs more training data.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* How it works */}
            {!results.length && !attacking && (
              <div className="bg-panel border border-border rounded-lg p-4 space-y-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">How the attack works</p>
                <div className="space-y-2 text-xs font-mono text-muted-foreground">
                  {[
                    ['①', 'TRAIN', 'Parse historical CSV → extract suffix stream → run χ², runs, autocorrelation, LCG tests to fingerprint the PRNG'],
                    ['②', 'MODEL', 'If a weak PRNG (LCG/period) is detected, recover internal state and extrapolate future suffix outputs'],
                    ['③', 'ATTACK', 'For each target hash: try SHA-256(arrangement + "|" + predicted_suffix) for all 6 cup arrangements until hash matches'],
                    ['④', 'RESULT', 'Reveal full plaintext → arrangement tells you exactly which cup position hides the win'],
                  ].map(([num, title, desc]) => (
                    <div key={title} className="flex gap-3">
                      <span className="text-primary shrink-0">{num}</span>
                      <div>
                        <span className="text-foreground font-bold">{title} — </span>
                        {desc}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 p-3 bg-amber-900/20 border border-amber-400/30 rounded text-xs font-mono text-amber-300">
                  ⚠ If the game uses <span className="font-bold">crypto.getRandomValues()</span> or HMAC-seeded generation, the RNG is cryptographically secure and suffix prediction from sequence analysis alone is not possible — this tool will show "CRYPTOGRAPHIC" in the fingerprint.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
