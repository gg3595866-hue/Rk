import { useState, useEffect, useRef } from "react";
import { Layout } from "@/components/Layout";
import { StatusBadge } from "@/components/StatusBadge";
import { generateProbabilityCurve } from "@/lib/birthday";
import { hashString } from "@/lib/webcrypto";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import { Play, Square, Search } from "lucide-react";
import { HashDisplay } from "@/components/HashDisplay";

export function BirthdayBound() {
  const [prefixBits, setPrefixBits] = useState(12);
  const [isRunning, setIsRunning] = useState(false);
  
  // Search state
  const [attempts, setAttempts] = useState(0);
  const [rate, setRate] = useState(0);
  const [result, setResult] = useState<{
    input1: string; input2: string; hash1: string; hash2: string; attempts: number; timeMs: number;
  } | null>(null);

  const stopFlag = useRef(false);
  const chartData = generateProbabilityCurve(256); // Shows curve for SHA-256

  const startSearch = async () => {
    setIsRunning(true);
    setResult(null);
    setAttempts(0);
    stopFlag.current = false;
    
    const prefixHexChars = Math.ceil(prefixBits / 4);
    const prefixMask = prefixBits % 4 !== 0 
      ? (16 - Math.pow(2, 4 - (prefixBits % 4))) // Mask for partial hex chars
      : 15;
      
    const seen = new Map<string, string>();
    const startTime = performance.now();
    let localAttempts = 0;
    
    const batchSize = 1000;
    let lastTime = startTime;
    let lastAttempts = 0;

    const runBatch = async () => {
      if (stopFlag.current) return;
      
      for (let i = 0; i < batchSize; i++) {
        localAttempts++;
        const input = `search_${localAttempts}_${Math.random().toString(36).substring(7)}`;
        const hashRes = await hashString("SHA-256", input);
        
        // Extract exact prefix
        let prefix = hashRes.hex.substring(0, prefixHexChars);
        if (prefixBits % 4 !== 0) {
          const lastChar = parseInt(prefix[prefix.length - 1], 16);
          const masked = lastChar & prefixMask;
          prefix = prefix.substring(0, prefix.length - 1) + masked.toString(16);
        }

        if (seen.has(prefix)) {
          const origInput = seen.get(prefix)!;
          const origHashRes = await hashString("SHA-256", origInput);
          
          setResult({
            input1: origInput,
            input2: input,
            hash1: origHashRes.hex,
            hash2: hashRes.hex,
            attempts: localAttempts,
            timeMs: performance.now() - startTime
          });
          setIsRunning(false);
          return;
        }
        seen.set(prefix, input);
      }
      
      setAttempts(localAttempts);
      const now = performance.now();
      if (now - lastTime > 500) {
        setRate(Math.floor(((localAttempts - lastAttempts) / (now - lastTime)) * 1000));
        lastTime = now;
        lastAttempts = localAttempts;
      }
      
      setTimeout(runBatch, 0); // Yield to UI
    };
    
    runBatch();
  };

  const stopSearch = () => {
    stopFlag.current = true;
    setIsRunning(false);
  };

  return (
    <Layout>
      <div className="space-y-8 pb-12 max-w-5xl">
        <header className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-bold tracking-tight">Birthday Bound Collision</h1>
            <StatusBadge level="theoretical" />
          </div>
          <p className="text-muted-foreground leading-relaxed">
            By the Birthday Paradox, finding a collision in an N-bit hash requires testing roughly 2^(N/2) inputs. For SHA-256, a collision is expected after ~2^128 operations, significantly lower than the 2^256 preimage resistance.
          </p>
        </header>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-lg p-6 space-y-6">
            <div className="flex items-center gap-2 border-b border-border/50 pb-2">
              <Search className="text-primary" size={18} />
              <h2 className="font-semibold text-lg">Prefix Collision Finder</h2>
            </div>
            
            <p className="text-sm text-muted-foreground">
              Search for a partial collision matching the first N bits. WebCrypto hashes ~50k/sec in-browser. Finding collisions beyond 20 bits will take visible time.
            </p>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between mb-2">
                  <span>Target Prefix Length</span>
                  <span className="text-primary">{prefixBits} bits</span>
                </label>
                <input 
                  type="range" 
                  min="4" max="24" step="1"
                  value={prefixBits}
                  onChange={(e) => setPrefixBits(parseInt(e.target.value))}
                  disabled={isRunning}
                  className="w-full accent-primary"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                  <span>Trivial (4)</span>
                  <span>Hard (24)</span>
                </div>
              </div>

              <div className="bg-panel rounded border border-border p-4 font-mono text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Search Space:</span>
                  <span>2^{prefixBits}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Expected Attempts:</span>
                  <span className="text-primary">~{Math.floor(Math.pow(2, prefixBits / 2))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Current Attempts:</span>
                  <span>{attempts.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Hash Rate:</span>
                  <span>{rate.toLocaleString()} H/s</span>
                </div>
              </div>

              <div className="pt-2">
                {!isRunning ? (
                  <button 
                    onClick={startSearch}
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 py-2.5 rounded-md font-bold text-sm tracking-wide uppercase flex items-center justify-center gap-2 transition-colors"
                  >
                    <Play size={16} fill="currentColor" /> Start Search
                  </button>
                ) : (
                  <button 
                    onClick={stopSearch}
                    className="w-full bg-destructive text-destructive-foreground hover:bg-destructive/90 py-2.5 rounded-md font-bold text-sm tracking-wide uppercase flex items-center justify-center gap-2 transition-colors"
                  >
                    <Square size={16} fill="currentColor" /> Stop Search
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-6 flex flex-col">
            <h2 className="font-semibold text-lg border-b border-border/50 pb-2 mb-6">Probability Curve (SHA-256)</h2>
            <div className="flex-1 min-h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis 
                    dataKey="nLabel" 
                    stroke="hsl(var(--muted-foreground))" 
                    fontSize={12}
                    tickMargin={10}
                  />
                  <YAxis 
                    stroke="hsl(var(--muted-foreground))" 
                    fontSize={12}
                    tickFormatter={(val) => `${val}%`}
                  />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'hsl(var(--panel))', borderColor: 'hsl(var(--border))', borderRadius: '4px', fontSize: '12px', fontFamily: 'monospace' }}
                    labelStyle={{ color: 'hsl(var(--muted-foreground))', marginBottom: '4px' }}
                  />
                  <ReferenceLine y={50} stroke="hsl(var(--destructive))" strokeDasharray="3 3" label={{ position: 'top', value: '50% Bound', fill: 'hsl(var(--destructive))', fontSize: 10 }} />
                  <ReferenceLine x="2^128.0" stroke="hsl(var(--primary))" strokeDasharray="3 3" label={{ position: 'insideRight', value: '2^128', fill: 'hsl(var(--primary))', fontSize: 10 }} />
                  <Line 
                    type="monotone" 
                    dataKey="probability" 
                    stroke="hsl(var(--primary))" 
                    strokeWidth={2}
                    dot={false}
                    name="P(Collision)"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {result && (
          <div className="bg-success/10 border border-success/30 rounded-lg p-6 space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <h3 className="text-success font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
              Collision Found!
            </h3>
            
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Input 1</div>
                <div className="bg-panel border border-border p-2 rounded font-mono text-sm text-foreground overflow-x-auto whitespace-nowrap">
                  {result.input1}
                </div>
                <HashDisplay variant="SHA-256" hash={result.hash1} highlightBits={prefixBits} />
              </div>
              
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Input 2</div>
                <div className="bg-panel border border-border p-2 rounded font-mono text-sm text-foreground overflow-x-auto whitespace-nowrap">
                  {result.input2}
                </div>
                <HashDisplay variant="SHA-256" hash={result.hash2} highlightBits={prefixBits} />
              </div>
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