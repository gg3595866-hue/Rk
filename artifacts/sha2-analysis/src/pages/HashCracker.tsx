import React, { useState, useEffect, useRef } from 'react';
import { Crosshair, Shield, Target, Zap, Lock, CheckCircle2, Clock, Activity, Hash, Square } from 'lucide-react';
import { hashString } from '@/lib/webcrypto';
import { cn } from '@/lib/utils';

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

const SHA256_CHALLENGES = [
  { id: 1, plaintext: "hello", variant: "SHA-256" as const },
  { id: 2, plaintext: "sha256", variant: "SHA-256" as const },
  { id: 3, plaintext: "crypto", variant: "SHA-256" as const },
  { id: 4, plaintext: "abc", variant: "SHA-256" as const },
  { id: 5, plaintext: "pass", variant: "SHA-256" as const },
];

const SHA512_CHALLENGES = [
  { id: 6, plaintext: "secret", variant: "SHA-512" as const },
  { id: 7, plaintext: "hash", variant: "SHA-512" as const },
  { id: 8, plaintext: "test", variant: "SHA-512" as const },
  { id: 9, plaintext: "key", variant: "SHA-512" as const },
  { id: 10, plaintext: "fox", variant: "SHA-512" as const },
];

function* bruteGen(charset: string, maxLen: number): Generator<string> {
  for (let len = 1; len <= maxLen; len++) {
    const indices = new Array(len).fill(0);
    while (true) {
      yield indices.map(i => charset[i]).join('');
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
  const chunk = [];
  for (let i = 0; i < size; i++) {
    const next = gen.next();
    if (next.done) break;
    chunk.push(next.value);
  }
  return chunk;
};

const stages = [
  {
    id: 1,
    name: 'DICTIONARY',
    desc: 'Preimage weakness: predictable input space',
    chunkSize: 50,
    getGen: function* () { for (const w of WORDLIST) yield w; }
  },
  {
    id: 2,
    name: 'BRUTE a-z',
    desc: 'Brute force feasibility: short output prefix constraint',
    chunkSize: 100,
    getGen: function* () { yield* bruteGen("abcdefghijklmnopqrstuvwxyz", 5); }
  },
  {
    id: 3,
    name: 'BRUTE ALNUM',
    desc: 'Reduced entropy: limited charset × length',
    chunkSize: 100,
    getGen: function* () { yield* bruteGen("abcdefghijklmnopqrstuvwxyz0123456789", 4); }
  },
  {
    id: 4,
    name: 'BRUTE EXT',
    desc: 'Exhaustive space: constrained search domain',
    chunkSize: 200,
    getGen: function* () { yield* bruteGen("abcdefghijklmnopqrstuvwxyz0123456789!@#$%", 3); }
  }
];

const encoder = new TextEncoder();
const byteToHex = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

async function fastBatchHash(variant: 'SHA-256' | 'SHA-512', words: string[]) {
  return Promise.all(words.map(async w => {
    const buf = await crypto.subtle.digest(variant, encoder.encode(w));
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += byteToHex[bytes[i]];
    return s;
  }));
}

const sleep = () => new Promise(r => setTimeout(r, 0));

type ChallengeState = {
  id: number;
  variant: 'SHA-256' | 'SHA-512';
  targetPlaintext: string;
  hash: string;
  status: 'LOCKED' | 'RUNNING' | 'CRACKED';
  result?: {
    plaintext: string;
    stage: string;
    attempts: number;
    timeMs: number;
    exploit: string;
  };
};

export default function HashCracker() {
  const [challenges, setChallenges] = useState<ChallengeState[]>([]);
  const [activeChallengeId, setActiveChallengeId] = useState<number | null>(null);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  
  const [liveStats, setLiveStats] = useState<{
    stageId: number;
    stageName: string;
    currentGuess: string;
    attempts: number;
    elapsedMs: number;
  } | null>(null);
  
  const cancelRef = useRef<boolean>(false);
  const challengesRef = useRef(challenges);
  
  const [globalStats, setGlobalStats] = useState({
    totalAttempts: 0,
    crackedCount: 0,
    totalTimeMs: 0
  });

  useEffect(() => {
    challengesRef.current = challenges;
  }, [challenges]);

  useEffect(() => {
    let mounted = true;
    async function init() {
      const loaded: ChallengeState[] = [];
      
      for (const t of SHA256_CHALLENGES) {
        const res = await hashString(t.variant, t.plaintext);
        loaded.push({ id: t.id, variant: t.variant, targetPlaintext: t.plaintext, hash: res.hex, status: 'LOCKED' });
      }
      for (const t of SHA512_CHALLENGES) {
        const res = await hashString(t.variant, t.plaintext);
        loaded.push({ id: t.id, variant: t.variant, targetPlaintext: t.plaintext, hash: res.hex, status: 'LOCKED' });
      }
      
      if (mounted) setChallenges(loaded);
    }
    init();
    return () => { mounted = false; };
  }, []);

  const runCrack = async (challengeToRun: ChallengeState) => {
    if (activeChallengeId) return;
    cancelRef.current = false;
    setActiveChallengeId(challengeToRun.id);
    
    setChallenges(prev => prev.map(c => c.id === challengeToRun.id ? { ...c, status: 'RUNNING' } : c));
    
    let totalAttempts = 0;
    const startTime = performance.now();
    let cracked = false;
    let lastUiUpdate = 0;
    
    for (const stage of stages) {
      if (cancelRef.current) break;
      
      const gen = stage.getGen();
      
      while (true) {
        if (cancelRef.current) break;
        
        const chunk = pullChunk(gen, stage.chunkSize);
        if (chunk.length === 0) break;
        
        const hashes = await fastBatchHash(challengeToRun.variant, chunk);
        
        let foundIndex = -1;
        for (let i = 0; i < hashes.length; i++) {
          if (hashes[i] === challengeToRun.hash) {
            foundIndex = i;
            break;
          }
        }
        
        totalAttempts += chunk.length;
        const now = performance.now();
        
        if (now - lastUiUpdate > 50 || foundIndex !== -1) {
          setLiveStats({
            stageId: stage.id,
            stageName: stage.name,
            currentGuess: chunk[chunk.length - 1],
            attempts: totalAttempts,
            elapsedMs: now - startTime
          });
          lastUiUpdate = now;
        }
        
        if (foundIndex !== -1) {
          const elapsed = performance.now() - startTime;
          const plaintext = chunk[foundIndex];
          const attemptsToFind = totalAttempts - chunk.length + foundIndex + 1;
          
          setChallenges(prev => prev.map(c => 
            c.id === challengeToRun.id ? {
              ...c,
              status: 'CRACKED',
              result: { plaintext, stage: stage.name, attempts: attemptsToFind, timeMs: elapsed, exploit: stage.desc }
            } : c
          ));
          
          setGlobalStats(prev => ({
            totalAttempts: prev.totalAttempts + attemptsToFind,
            crackedCount: prev.crackedCount + 1,
            totalTimeMs: prev.totalTimeMs + elapsed
          }));
          
          cracked = true;
          break;
        }
        
        await sleep();
      }
      if (cracked) break;
    }
    
    if (!cracked && !cancelRef.current) {
      setChallenges(prev => prev.map(c => c.id === challengeToRun.id ? { ...c, status: 'LOCKED' } : c));
    } else if (cancelRef.current) {
      setChallenges(prev => prev.map(c => (c.id === challengeToRun.id && c.status === 'RUNNING') ? { ...c, status: 'LOCKED' } : c));
    }
    
    setActiveChallengeId(null);
    setLiveStats(null);
  };

  const runAll = async (variant: 'SHA-256' | 'SHA-512') => {
    if (activeChallengeId || isBatchRunning) return;
    cancelRef.current = false;
    setIsBatchRunning(true);
    
    const toRun = challengesRef.current.filter(c => c.variant === variant && c.status !== 'CRACKED');
    for (const c of toRun) {
      if (cancelRef.current) break;
      await runCrack(c);
    }
    
    setIsBatchRunning(false);
  };

  const stopCracking = () => {
    cancelRef.current = true;
  };

  const isCracking = !!activeChallengeId || isBatchRunning;

  const renderCard = (c: ChallengeState) => {
    const isRunning = c.status === 'RUNNING';
    const isCracked = c.status === 'CRACKED';
    const themeClass = c.variant === 'SHA-256' ? 'text-sha256' : 'text-sha512';
    const borderClass = c.variant === 'SHA-256' ? 'border-sha256/20' : 'border-sha512/20';
    
    return (
      <div 
        key={c.id} 
        className={cn(
          "relative rounded-lg border bg-card overflow-hidden transition-all duration-300",
          isRunning ? "border-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.2)]" : "border-border",
          isCracked ? "border-success shadow-[0_0_15px_rgba(16,185,129,0.15)]" : ""
        )}
      >
        <div className="p-4">
          <div className="flex justify-between items-start mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-muted-foreground">#{c.id}</span>
              <span className={cn("text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-background border", borderClass, themeClass)}>
                {c.variant}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isRunning && <span className="text-xs font-bold text-amber-500 animate-pulse flex items-center gap-1"><Activity size={12}/> RUNNING</span>}
              {isCracked && <span className="text-xs font-bold text-success flex items-center gap-1"><CheckCircle2 size={12}/> CRACKED</span>}
              {!isRunning && !isCracked && <span className="text-xs font-bold text-muted-foreground flex items-center gap-1"><Lock size={12}/> LOCKED</span>}
            </div>
          </div>
          
          <div className="font-mono text-xs text-muted-foreground bg-background p-2 rounded border border-border/50 break-all mb-4">
            {c.hash.substring(0, 32)}<span className="opacity-50">...</span>
          </div>
          
          {isCracked && c.result ? (
            <div className="mt-4 pt-4 border-t border-border/50 space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">PLAINTEXT:</span>
                <span className="text-lg font-mono font-bold text-success">{c.result.plaintext}</span>
              </div>
              
              <div className="font-mono text-[10px] break-all bg-success/10 text-success p-2 rounded border border-success/30">
                {c.hash}
              </div>
              
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="text-[10px] font-mono px-2 py-1 rounded bg-success/10 text-success border border-success/20">
                  {c.result.stage}
                </span>
                <span className="text-[10px] font-mono px-2 py-1 rounded bg-background border border-border text-muted-foreground">
                  <Clock size={10} className="inline mr-1 mb-0.5" />
                  {(c.result.timeMs / 1000).toFixed(2)}s
                </span>
                <span className="text-[10px] font-mono px-2 py-1 rounded bg-background border border-border text-muted-foreground">
                  <Hash size={10} className="inline mr-1 mb-0.5" />
                  {c.result.attempts.toLocaleString()} tries
                </span>
              </div>
              <div className="text-[10px] text-muted-foreground/80 flex items-start gap-1.5 mt-2">
                <Zap size={12} className="text-success shrink-0 mt-0.5" />
                <span>{c.result.exploit}</span>
              </div>
            </div>
          ) : (
            <button
              onClick={() => runCrack(c)}
              disabled={isCracking}
              className="w-full py-2 bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs rounded transition-colors disabled:opacity-30 disabled:hover:bg-primary/10 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <Crosshair size={14} /> CRACK IT
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="pb-32">
      <div className="mb-8">
        <h1 className="text-3xl font-bold font-mono tracking-tight flex items-center gap-3 text-foreground mb-2">
          <Target className="text-primary size-8" />
          HASH CRACKER
        </h1>
        <p className="text-muted-foreground max-w-2xl text-sm">
          Combined attack engine — dictionary, brute force, and entropy analysis fused to recover plaintext.
          Pushing SHA-2 to its practical limit by exploiting predictable input spaces.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-mono font-bold text-sha256 flex items-center gap-2">
              <Shield size={18} /> SHA-256 CHALLENGES
            </h2>
            <button 
              onClick={() => runAll('SHA-256')}
              disabled={isCracking}
              className="text-xs font-bold px-3 py-1.5 bg-sha256/10 text-sha256 rounded border border-sha256/20 hover:bg-sha256/20 transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              RUN ALL SHA-256
            </button>
          </div>
          <div className="flex flex-col gap-4">
            {challenges.filter(c => c.variant === 'SHA-256').map(renderCard)}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-mono font-bold text-sha512 flex items-center gap-2">
              <Shield size={18} /> SHA-512 CHALLENGES
            </h2>
            <button 
              onClick={() => runAll('SHA-512')}
              disabled={isCracking}
              className="text-xs font-bold px-3 py-1.5 bg-sha512/10 text-sha512 rounded border border-sha512/20 hover:bg-sha512/20 transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              RUN ALL SHA-512
            </button>
          </div>
          <div className="flex flex-col gap-4">
            {challenges.filter(c => c.variant === 'SHA-512').map(renderCard)}
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-64 right-0 border-t border-border bg-background/90 backdrop-blur-md z-40 p-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex gap-8">
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground font-mono">TOTAL ATTEMPTS</span>
              <span className="text-sm font-bold font-mono text-primary">{globalStats.totalAttempts.toLocaleString()}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground font-mono">SUCCESS RATE</span>
              <span className="text-sm font-bold font-mono text-success">
                {challenges.length ? Math.round((globalStats.crackedCount / challenges.length) * 100) : 0}%
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground font-mono">AVG TIME</span>
              <span className="text-sm font-bold font-mono">
                {globalStats.crackedCount ? (globalStats.totalTimeMs / globalStats.crackedCount / 1000).toFixed(2) : '0.00'}s
              </span>
            </div>
          </div>
          
          {liveStats && (
            <div className="flex-1 max-w-xl mx-8 bg-panel border border-border rounded p-3 flex flex-col gap-2 relative overflow-hidden">
              <div className="flex justify-between items-center text-[10px] font-mono relative z-10">
                <span className="text-amber-500 font-bold animate-pulse flex items-center gap-1">
                  <Activity size={10} /> SCANNING...
                </span>
                <span className="text-muted-foreground font-bold border border-border px-1.5 py-0.5 rounded bg-background/50">
                  STAGE {liveStats.stageId}/4: {liveStats.stageName}
                </span>
              </div>
              
              <div className="flex items-center gap-4 text-xs font-mono relative z-10">
                <div className="flex-1 bg-background border border-border rounded px-2 py-1.5 flex items-center overflow-hidden">
                  <span className="text-muted-foreground mr-2 shrink-0">&gt;</span>
                  <span className="text-primary font-bold text-sm tracking-wider truncate">
                    {liveStats.currentGuess}
                  </span>
                </div>
                
                <div className="flex gap-4 shrink-0">
                  <div className="flex flex-col items-end">
                    <span className="text-[9px] text-muted-foreground">ATTEMPTS</span>
                    <span className="font-bold">{liveStats.attempts.toLocaleString()}</span>
                  </div>
                  <div className="flex flex-col items-end w-20">
                    <span className="text-[9px] text-muted-foreground">SPEED</span>
                    <span className="font-bold text-amber-500">{Math.floor(liveStats.attempts / Math.max(0.001, liveStats.elapsedMs / 1000)).toLocaleString()} H/s</span>
                  </div>
                  <div className="flex flex-col items-end w-12">
                    <span className="text-[9px] text-muted-foreground">ELAPSED</span>
                    <span className="font-bold">{(liveStats.elapsedMs / 1000).toFixed(1)}s</span>
                  </div>
                </div>
              </div>
              
              <div className="w-full h-1 bg-background rounded-full overflow-hidden mt-1 relative z-10">
                 <div 
                   className={cn("h-full transition-all duration-300", 
                     liveStats.stageId === 1 ? "bg-primary" : 
                     liveStats.stageId === 2 ? "bg-amber-500" :
                     liveStats.stageId === 3 ? "bg-secondary" : "bg-destructive"
                   )} 
                   style={{ width: `${(liveStats.stageId / 4) * 100}%` }} 
                 />
              </div>
            </div>
          )}

          <div className="shrink-0">
             <button 
               onClick={stopCracking} 
               disabled={!isCracking}
               className="p-2 bg-destructive/10 text-destructive hover:bg-destructive/20 rounded border border-destructive/20 disabled:opacity-30 transition-colors disabled:cursor-not-allowed cursor-pointer"
             >
               <Square size={16} />
             </button>
          </div>
        </div>
      </div>
    </div>
  );
}
