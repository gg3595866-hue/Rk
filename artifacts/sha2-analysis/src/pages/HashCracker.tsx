import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Crosshair, Square, Zap, CheckCircle2, AlertCircle, Type } from 'lucide-react';
import { cn } from '@/lib/utils';

const MAX_CHARS = 40;

const WORDLIST = [
  "password","123456","12345678","qwerty","abc123","monkey","1234567","letmein","trustno1",
  "dragon","baseball","iloveyou","master","sunshine","ashley","bailey","passw0rd","shadow",
  "123123","654321","superman","qazwsx","michael","football","hello","charlie","donald",
  "password1","qwerty123","1q2w3e4r","admin","welcome","login","pass","test","guest",
  "secret","letmein","hello123","root","toor","user","default","1234","12345","123456789",
  "password123","abc","abcd","abcde","abcdef","abcdefg","qwerty1","asdf","zxcv",
  "crypto","hash","sha","sha256","sha512","cipher","encrypt","decrypt","secure","key",
  "fox","dog","cat","fish","bird","lion","bear","wolf","frog","duck",
  "red","blue","green","black","white","pink","gold","silver","bronze",
  "sun","moon","star","sky","earth","fire","water","wind","ice","rock",
  "one","two","three","four","five","six","seven","eight","nine","ten",
  "foo","bar","baz","qux","test","dev","prod","api","web","app",
  "pass","word","code","lock","open","door","gate","wall","floor","roof",
  "love","hate","good","evil","true","false","yes","no","null","void",
  "hack","crack","break","smash","crush","bash","dash","rush","push",
  "quantum","matrix","vector","scalar","tensor","binary","octal","hex",
  "alpha","beta","gamma","delta","sigma","omega","lambda","theta","pi","phi",
  "replit","github","google","amazon","apple","linux","windows","ubuntu",
  "sha2","sha1","md5","aes","rsa","ecc","dsa","hmac","pbkdf","bcrypt"
];

function* bruteGen(charset: string, maxLen: number): Generator<string> {
  for (let len = 1; len <= maxLen; len++) {
    const indices = new Array(len).fill(0);
    while (true) {
      yield indices.map((i: number) => charset[i]).join('');
      let pos = len - 1;
      while (pos >= 0 && indices[pos] === charset.length - 1) {
        indices[pos] = 0;
        pos--;
      }
      if (pos < 0) break;
      indices[pos]++;
    }
  }
}

const pullChunk = (gen: Generator<string>, size: number): string[] => {
  const chunk: string[] = [];
  for (let i = 0; i < size; i++) {
    const next = gen.next();
    if (next.done) break;
    chunk.push(next.value);
  }
  return chunk;
};

const HEX_LOOKUP = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
const encoder = new TextEncoder();

async function fastHash(text: string, variant: 'SHA-256' | 'SHA-512'): Promise<string> {
  const buf = await crypto.subtle.digest(variant, encoder.encode(text));
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += HEX_LOOKUP[bytes[i]];
  return hex;
}

interface CrackStats {
  stageId: number;
  stageName: string;
  currentGuess: string;
  attempts: number;
  elapsedMs: number;
}

interface CrackResult {
  plaintext: string;
  stageName: string;
  stageDesc: string;
  attempts: number;
  elapsedMs: number;
}

type PanelStatus = 'idle' | 'running' | 'cracked' | 'failed';

interface PanelState {
  input: string;
  liveHash: string;
  status: PanelStatus;
  stats: CrackStats | null;
  result: CrackResult | null;
}

function CrackerPanel({ variant }: { variant: 'SHA-256' | 'SHA-512' }) {
  const isCyan = variant === 'SHA-256';
  const accentClass = isCyan ? 'text-cyan-400' : 'text-violet-400';
  const borderAccent = isCyan ? 'border-cyan-500/40' : 'border-violet-500/40';
  const bgAccent = isCyan ? 'bg-cyan-500/5' : 'bg-violet-500/5';
  const badgeBg = isCyan ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30' : 'bg-violet-500/10 text-violet-400 border-violet-500/30';
  const btnClass = isCyan
    ? 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border-cyan-500/30 hover:border-cyan-500/60'
    : 'bg-violet-500/10 hover:bg-violet-500/20 text-violet-400 border-violet-500/30 hover:border-violet-500/60';

  const [state, setState] = useState<PanelState>({
    input: '',
    liveHash: '',
    status: 'idle',
    stats: null,
    result: null,
  });

  const cancelRef = useRef(false);
  const hashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live hash as user types (debounced 120ms)
  useEffect(() => {
    if (hashTimerRef.current) clearTimeout(hashTimerRef.current);
    if (!state.input) {
      setState(s => ({ ...s, liveHash: '' }));
      return;
    }
    hashTimerRef.current = setTimeout(async () => {
      const h = await fastHash(state.input, variant);
      setState(s => ({ ...s, liveHash: h }));
    }, 120);
    return () => { if (hashTimerRef.current) clearTimeout(hashTimerRef.current); };
  }, [state.input, variant]);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.slice(0, MAX_CHARS);
    setState(s => ({ ...s, input: val, result: null, status: 'idle', stats: null }));
  };

  const stopCracking = () => {
    cancelRef.current = true;
  };

  const runCracker = useCallback(async () => {
    if (!state.liveHash || state.status === 'running') return;
    cancelRef.current = false;

    setState(s => ({ ...s, status: 'running', result: null, stats: null }));

    const target = state.liveHash;
    const startTime = performance.now();

    const crackerStages = [
      {
        id: 1, name: 'DICTIONARY', chunkSize: 50,
        desc: 'Preimage weakness: predictable input space',
        getGen: function* () { for (const w of WORDLIST) yield w; }
      },
      {
        id: 2, name: 'BRUTE a–z', chunkSize: 100,
        desc: 'Brute force: exhaustive lowercase search',
        getGen: function* () { yield* bruteGen('abcdefghijklmnopqrstuvwxyz', 5); }
      },
      {
        id: 3, name: 'BRUTE a–z0–9', chunkSize: 100,
        desc: 'Reduced entropy: limited charset × length',
        getGen: function* () { yield* bruteGen('abcdefghijklmnopqrstuvwxyz0123456789', 4); }
      },
      {
        id: 4, name: 'BRUTE EXT', chunkSize: 200,
        desc: 'Exhaustive space: constrained search domain',
        getGen: function* () { yield* bruteGen('abcdefghijklmnopqrstuvwxyz0123456789!@#$%', 3); }
      },
    ];

    let totalAttempts = 0;

    for (const stage of crackerStages) {
      if (cancelRef.current) break;
      const gen = stage.getGen();

      while (true) {
        if (cancelRef.current) break;
        const chunk = pullChunk(gen, stage.chunkSize);
        if (chunk.length === 0) break;

        for (const candidate of chunk) {
          if (cancelRef.current) break;
          totalAttempts++;
          const h = await fastHash(candidate, variant);
          const elapsed = performance.now() - startTime;

          setState(s => ({
            ...s,
            stats: {
              stageId: stage.id,
              stageName: stage.name,
              currentGuess: candidate,
              attempts: totalAttempts,
              elapsedMs: elapsed,
            }
          }));

          if (h === target) {
            setState(s => ({
              ...s,
              status: 'cracked',
              stats: null,
              result: {
                plaintext: candidate,
                stageName: stage.name,
                stageDesc: stage.desc,
                attempts: totalAttempts,
                elapsedMs: elapsed,
              }
            }));
            return;
          }
        }

        await new Promise(r => setTimeout(r, 0));
      }

      if (cancelRef.current) break;
    }

    if (!cancelRef.current) {
      setState(s => ({ ...s, status: 'failed', stats: null }));
    } else {
      setState(s => ({ ...s, status: 'idle', stats: null }));
    }
  }, [state.liveHash, state.status, variant]);

  const charCount = state.input.length;
  const isNearLimit = charCount >= MAX_CHARS - 5;
  const canCrack = state.liveHash.length > 0 && state.status !== 'running';

  return (
    <div className={cn('rounded-lg border flex flex-col gap-0 overflow-hidden', borderAccent, bgAccent)}>
      {/* Header */}
      <div className={cn('flex items-center gap-2 px-4 py-3 border-b', borderAccent)}>
        <span className={cn('font-mono text-xs font-bold tracking-widest border rounded px-2 py-0.5', badgeBg)}>
          {variant}
        </span>
        <span className="text-xs text-muted-foreground ml-auto">
          Enter text to hash and crack
        </span>
      </div>

      <div className="p-4 flex flex-col gap-4">
        {/* Input */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Type size={11} />
              PLAINTEXT INPUT
            </label>
            <span className={cn('text-xs font-mono font-bold', isNearLimit ? 'text-amber-400' : 'text-muted-foreground')}>
              {charCount} / {MAX_CHARS}
            </span>
          </div>
          <div className="relative">
            <input
              type="text"
              maxLength={MAX_CHARS}
              value={state.input}
              onChange={handleInput}
              disabled={state.status === 'running'}
              placeholder="Type your text here..."
              data-testid={`input-plaintext-${variant}`}
              className={cn(
                'w-full bg-background border rounded px-3 py-2.5 font-mono text-sm',
                'placeholder:text-muted-foreground/40 outline-none transition-colors',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                isCyan ? 'border-cyan-500/30 focus:border-cyan-500/70 text-cyan-100' : 'border-violet-500/30 focus:border-violet-500/70 text-violet-100'
              )}
            />
            {/* Character bar */}
            <div className="absolute bottom-0 left-0 right-0 h-0.5 rounded-b overflow-hidden">
              <div
                className={cn('h-full transition-all duration-200', isNearLimit ? 'bg-amber-400' : isCyan ? 'bg-cyan-500' : 'bg-violet-500')}
                style={{ width: `${(charCount / MAX_CHARS) * 100}%` }}
              />
            </div>
          </div>
        </div>

        {/* Live Hash Display */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-muted-foreground">LIVE HASH OUTPUT</label>
          <div className={cn('rounded border px-3 py-2.5 min-h-[52px] font-mono text-xs break-all leading-relaxed transition-all',
            state.liveHash ? 'border-border bg-background/60' : 'border-border/30 bg-background/20'
          )}>
            {state.liveHash ? (
              <span className={cn('opacity-90', isCyan ? 'text-cyan-300' : 'text-violet-300')}>
                {state.liveHash}
              </span>
            ) : (
              <span className="text-muted-foreground/30 italic text-[11px]">
                Hash will appear as you type...
              </span>
            )}
          </div>
          {state.liveHash && (
            <div className="flex gap-3 text-[10px] text-muted-foreground">
              <span>{variant === 'SHA-256' ? '256' : '512'} bits</span>
              <span>{variant === 'SHA-256' ? '64' : '128'} hex chars</span>
              <span>{charCount} input bytes</span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2">
          <button
            onClick={runCracker}
            disabled={!canCrack}
            data-testid={`btn-crack-${variant}`}
            className={cn(
              'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded border font-mono text-sm font-bold tracking-wider transition-all',
              'disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer',
              btnClass
            )}
          >
            <Zap size={14} />
            {state.status === 'running' ? 'CRACKING...' : 'RUN CRACKER'}
          </button>
          {state.status === 'running' && (
            <button
              onClick={stopCracking}
              data-testid={`btn-stop-${variant}`}
              className="px-3 py-2.5 rounded border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer"
            >
              <Square size={14} />
            </button>
          )}
        </div>

        {/* Live Stats */}
        {state.status === 'running' && state.stats && (
          <div className="rounded border border-amber-500/20 bg-amber-500/5 p-3 flex flex-col gap-2">
            {/* Stage bar */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-amber-400 font-mono font-bold tracking-widest">
                {state.stats.stageName}
              </span>
              <div className="flex-1 h-1 bg-background rounded-full overflow-hidden">
                <div
                  className={cn('h-full transition-all',
                    state.stats.stageId === 1 ? 'bg-cyan-400' :
                    state.stats.stageId === 2 ? 'bg-amber-400' :
                    state.stats.stageId === 3 ? 'bg-violet-400' : 'bg-red-400'
                  )}
                  style={{ width: `${(state.stats.stageId / 4) * 100}%` }}
                />
              </div>
              <span className="text-[10px] text-muted-foreground">{state.stats.stageId}/4</span>
            </div>
            {/* Current guess */}
            <div className="flex items-center gap-2 bg-background rounded px-2 py-1.5">
              <span className="text-muted-foreground text-xs">&gt;</span>
              <span className={cn('font-mono text-sm font-bold truncate flex-1', isCyan ? 'text-cyan-400' : 'text-violet-400')}>
                {state.stats.currentGuess || '...'}
              </span>
            </div>
            {/* Metrics */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[9px] text-muted-foreground">ATTEMPTS</div>
                <div className="font-mono text-xs font-bold">{state.stats.attempts.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[9px] text-muted-foreground">SPEED</div>
                <div className="font-mono text-xs font-bold text-amber-400">
                  {Math.floor(state.stats.attempts / Math.max(0.001, state.stats.elapsedMs / 1000)).toLocaleString()} H/s
                </div>
              </div>
              <div>
                <div className="text-[9px] text-muted-foreground">ELAPSED</div>
                <div className="font-mono text-xs font-bold">{(state.stats.elapsedMs / 1000).toFixed(2)}s</div>
              </div>
            </div>
          </div>
        )}

        {/* Cracked Result */}
        {state.status === 'cracked' && state.result && (
          <div className="rounded border border-emerald-500/40 bg-emerald-500/5 p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-400" />
              <span className="text-emerald-400 font-mono text-xs font-bold tracking-widest">PLAINTEXT RECOVERED</span>
            </div>
            <div className="bg-background rounded px-4 py-3 text-center">
              <span className="font-mono text-2xl font-bold text-emerald-300 tracking-wider">
                {state.result.plaintext}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-background/60 rounded px-2 py-1.5">
                <div className="text-[9px] text-muted-foreground mb-0.5">STAGE</div>
                <div className="font-mono font-bold text-emerald-400">{state.result.stageName}</div>
              </div>
              <div className="bg-background/60 rounded px-2 py-1.5">
                <div className="text-[9px] text-muted-foreground mb-0.5">TIME</div>
                <div className="font-mono font-bold">{(state.result.elapsedMs / 1000).toFixed(3)}s</div>
              </div>
              <div className="bg-background/60 rounded px-2 py-1.5 col-span-2">
                <div className="text-[9px] text-muted-foreground mb-0.5">ATTEMPTS</div>
                <div className="font-mono font-bold">{state.result.attempts.toLocaleString()}</div>
              </div>
            </div>
            <div className="text-[10px] text-muted-foreground bg-background/40 rounded px-2 py-1.5">
              <span className="text-amber-400 font-bold">Exploit: </span>{state.result.stageDesc}
            </div>
          </div>
        )}

        {/* Failed */}
        {state.status === 'failed' && (
          <div className="rounded border border-red-500/30 bg-red-500/5 p-3 flex items-start gap-2">
            <AlertCircle size={14} className="text-red-400 mt-0.5 shrink-0" />
            <div className="text-xs">
              <div className="text-red-400 font-bold font-mono">NOT IN SEARCH SPACE</div>
              <div className="text-muted-foreground mt-1">
                Input exceeds dictionary and brute-force search limits. Try a shorter or simpler text (common words, 1–5 chars, alphanumeric).
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function HashCracker() {
  return (
    <div className="flex flex-col gap-6 p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <Crosshair size={22} className="text-cyan-400" />
          <h1 className="font-mono text-2xl font-bold tracking-widest">HASH CRACKER</h1>
        </div>
        <p className="text-sm text-muted-foreground max-w-2xl">
          Type any text — it is hashed live via WebCrypto. Hit Run Cracker to launch the combined
          attack engine: dictionary, brute force a–z, alphanumeric, and extended charset stages run
          in sequence until the plaintext is recovered or the search space is exhausted.
        </p>
        <div className="flex items-center gap-4 mt-1 text-[11px] text-muted-foreground font-mono">
          <span>MAX INPUT: {MAX_CHARS} CHARS</span>
          <span className="text-border">|</span>
          <span>4 ATTACK STAGES</span>
          <span className="text-border">|</span>
          <span>ALL COMPUTATION IN-BROWSER</span>
        </div>
      </div>

      {/* Two panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <CrackerPanel variant="SHA-256" />
        <CrackerPanel variant="SHA-512" />
      </div>

      {/* How it works */}
      <div className="rounded border border-border/40 bg-background/40 p-4">
        <div className="text-xs font-mono text-muted-foreground font-bold tracking-widest mb-3">HOW THE ENGINE WORKS</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { stage: '01', name: 'DICTIONARY', color: 'text-cyan-400', desc: '200+ common passwords, words, and crypto terms' },
            { stage: '02', name: 'BRUTE a–z', color: 'text-amber-400', desc: 'All lowercase strings up to 5 characters' },
            { stage: '03', name: 'BRUTE ALNUM', color: 'text-violet-400', desc: 'Letters + digits up to 4 characters' },
            { stage: '04', name: 'BRUTE EXT', color: 'text-red-400', desc: 'Extended charset with symbols up to 3 chars' },
          ].map(s => (
            <div key={s.stage} className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-mono text-muted-foreground">{s.stage}</span>
                <span className={cn('text-[10px] font-mono font-bold', s.color)}>{s.name}</span>
              </div>
              <p className="text-[10px] text-muted-foreground">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
