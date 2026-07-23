import { useState, useRef } from "react";
import { Layout } from "@/components/Layout";
import { StatusBadge } from "@/components/StatusBadge";
import { hashString } from "@/lib/webcrypto";
import { HashDisplay } from "@/components/HashDisplay";
import { Shield, Play, Square, Activity } from "lucide-react";

export function PreimageResistance() {
  const [targetMessage, setTargetMessage] = useState("secret_password");
  const [targetHash, setTargetHash] = useState("");
  const [matchBits, setMatchBits] = useState(12);
  
  const [isRunning, setIsRunning] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [rate, setRate] = useState(0);
  const [result, setResult] = useState<{
    preimage: string;
    hash: string;
    timeMs: number;
    attempts: number;
  } | null>(null);

  const stopFlag = useRef(false);

  // Auto-update target hash
  useState(() => {
    hashString("SHA-256", targetMessage).then(r => setTargetHash(r.hex));
  });

  const handleTargetUpdate = async (val: string) => {
    setTargetMessage(val);
    const r = await hashString("SHA-256", val);
    setTargetHash(r.hex);
    setResult(null);
  };

  const startSearch = async () => {
    setIsRunning(true);
    setResult(null);
    setAttempts(0);
    stopFlag.current = false;
    
    const prefixHexChars = Math.ceil(matchBits / 4);
    const prefixMask = matchBits % 4 !== 0 
      ? (16 - Math.pow(2, 4 - (matchBits % 4))) 
      : 15;
      
    let targetPrefix = targetHash.substring(0, prefixHexChars);
    if (matchBits % 4 !== 0) {
      const lastChar = parseInt(targetPrefix[targetPrefix.length - 1], 16);
      const masked = lastChar & prefixMask;
      targetPrefix = targetPrefix.substring(0, targetPrefix.length - 1) + masked.toString(16);
    }

    const startTime = performance.now();
    let localAttempts = 0;
    const batchSize = 1000;
    let lastTime = startTime;
    let lastAttempts = 0;

    const runBatch = async () => {
      if (stopFlag.current) return;
      
      for (let i = 0; i < batchSize; i++) {
        localAttempts++;
        const candidate = `pre_${localAttempts}_${Math.random().toString(36).substring(2, 8)}`;
        const hashRes = await hashString("SHA-256", candidate);
        
        let candidatePrefix = hashRes.hex.substring(0, prefixHexChars);
        if (matchBits % 4 !== 0) {
          const lastChar = parseInt(candidatePrefix[candidatePrefix.length - 1], 16);
          const masked = lastChar & prefixMask;
          candidatePrefix = candidatePrefix.substring(0, candidatePrefix.length - 1) + masked.toString(16);
        }

        if (candidatePrefix === targetPrefix) {
          setResult({
            preimage: candidate,
            hash: hashRes.hex,
            attempts: localAttempts,
            timeMs: performance.now() - startTime
          });
          setIsRunning(false);
          return;
        }
      }
      
      setAttempts(localAttempts);
      const now = performance.now();
      if (now - lastTime > 500) {
        setRate(Math.floor(((localAttempts - lastAttempts) / (now - lastTime)) * 1000));
        lastTime = now;
        lastAttempts = localAttempts;
      }
      
      setTimeout(runBatch, 0);
    };
    
    runBatch();
  };

  const stopSearch = () => {
    stopFlag.current = true;
    setIsRunning(false);
  };

  return (
    <Layout>
      <div className="space-y-8 pb-12 max-w-4xl">
        <header className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-bold tracking-tight">Preimage Resistance Limits</h1>
            <StatusBadge level="partial" />
          </div>
          <p className="text-muted-foreground leading-relaxed">
            Finding a preimage (an input that produces a specific hash) for SHA-256 requires 2^256 operations classically. This module demonstrates the exponential scaling of difficulty by searching for reduced-bit preimages.
          </p>
        </header>

        <div className="bg-card border border-border rounded-lg p-6 space-y-6">
          <div className="flex items-center gap-2 border-b border-border/50 pb-2 mb-4">
            <Shield className="text-sha256" size={18} />
            <h2 className="font-semibold text-lg">Target Vector</h2>
          </div>
          
          <div className="space-y-4">
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground block mb-1">Target String</label>
              <input 
                type="text" 
                value={targetMessage}
                onChange={(e) => handleTargetUpdate(e.target.value)}
                className="w-full bg-input border border-border rounded-md px-3 py-2 font-mono text-sm"
              />
            </div>
            
            <HashDisplay variant="SHA-256" hash={targetHash} highlightBits={matchBits} label="Target Hash" />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-lg p-6 space-y-6">
            <h3 className="font-semibold border-b border-border/50 pb-2">Search Parameters</h3>
            
            <div className="space-y-6">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between mb-2">
                  <span>Match Prefix Length</span>
                  <span className="text-primary">{matchBits} bits</span>
                </label>
                <input 
                  type="range" 
                  min="4" max="24" step="1"
                  value={matchBits}
                  onChange={(e) => setMatchBits(parseInt(e.target.value))}
                  disabled={isRunning}
                  className="w-full accent-primary"
                />
              </div>

              <div className="bg-panel rounded border border-border p-4 font-mono text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Expected Ops:</span>
                  <span className="text-primary">2^{matchBits} ({Math.pow(2, matchBits).toLocaleString()})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Attempts:</span>
                  <span>{attempts.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-success">
                  <span>Current Rate:</span>
                  <span>{rate.toLocaleString()} H/s</span>
                </div>
              </div>

              <div className="pt-2">
                {!isRunning ? (
                  <button 
                    onClick={startSearch}
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 py-2.5 rounded-md font-bold text-sm tracking-wide uppercase flex items-center justify-center gap-2 transition-colors"
                  >
                    <Play size={16} fill="currentColor" /> Brute Force
                  </button>
                ) : (
                  <button 
                    onClick={stopSearch}
                    className="w-full bg-destructive text-destructive-foreground hover:bg-destructive/90 py-2.5 rounded-md font-bold text-sm tracking-wide uppercase flex items-center justify-center gap-2 transition-colors"
                  >
                    <Square size={16} fill="currentColor" /> Abort
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-border/50 pb-2">
              <Activity className="text-muted-foreground" size={18} />
              <h3 className="font-semibold">Theoretical Scaling</h3>
            </div>
            
            <p className="text-sm text-muted-foreground mb-4">
              At your current browser speed of ~{Math.max(rate, 50000).toLocaleString()} H/s, here is how long it would take to find a preimage.
            </p>

            <div className="space-y-3 font-mono text-xs">
              {[16, 32, 48, 64, 256].map(bits => {
                const ops = Math.pow(2, bits);
                const seconds = ops / Math.max(rate, 50000);
                
                let timeStr = "";
                if (seconds < 60) timeStr = `${seconds.toFixed(2)} sec`;
                else if (seconds < 3600) timeStr = `${(seconds/60).toFixed(2)} min`;
                else if (seconds < 86400) timeStr = `${(seconds/3600).toFixed(2)} hrs`;
                else if (seconds < 31536000) timeStr = `${(seconds/86400).toFixed(2)} days`;
                else timeStr = `> ${(seconds/31536000).toExponential(2)} years`;

                return (
                  <div key={bits} className="flex justify-between items-center p-2 rounded hover:bg-muted/50 border border-transparent hover:border-border">
                    <span className={bits === 256 ? "text-sha256 font-bold" : "text-muted-foreground"}>
                      {bits}-bit
                    </span>
                    <span className="text-right">{timeStr}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {result && (
          <div className="bg-success/10 border border-success/30 rounded-lg p-6 space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <h3 className="text-success font-semibold">Preimage Found</h3>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Discovered Input</div>
                <div className="bg-panel border border-border p-3 rounded font-mono text-sm text-foreground break-all">
                  {result.preimage}
                </div>
              </div>
              
              <HashDisplay variant="SHA-256" hash={result.hash} highlightBits={matchBits} label="Resulting Hash" />
            </div>
            
            <div className="flex gap-6 mt-4 text-sm font-mono text-muted-foreground border-t border-border/50 pt-4">
              <div>Attempts: <span className="text-foreground">{result.attempts.toLocaleString()}</span></div>
              <div>Time: <span className="text-foreground">{(result.timeMs / 1000).toFixed(2)}s</span></div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}