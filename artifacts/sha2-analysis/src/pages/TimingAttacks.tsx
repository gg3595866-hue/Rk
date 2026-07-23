import { useState } from "react";
import { Layout } from "@/components/Layout";
import { StatusBadge } from "@/components/StatusBadge";
import { timingBenchmark } from "@/lib/webcrypto";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Clock, Play } from "lucide-react";

export function TimingAttacks() {
  const [isRunning, setIsRunning] = useState(false);
  const [benchmarkData, setBenchmarkData] = useState<any[]>([]);

  const runBenchmark = async () => {
    setIsRunning(true);
    const sizes = [1, 50, 60, 64, 100, 115, 120, 128, 200, 256, 512, 1024];
    const results = [];
    
    for (const size of sizes) {
      // Run multiple iterations to smooth out JS timing jitter
      const time256 = await timingBenchmark("SHA-256", size, 2000);
      const time512 = await timingBenchmark("SHA-512", size, 2000);
      
      results.push({
        size,
        "SHA-256": time256 * 1000, // convert to microseconds
        "SHA-512": time512 * 1000
      });
      // Yield to UI
      await new Promise(r => setTimeout(r, 10));
    }
    
    setBenchmarkData(results);
    setIsRunning(false);
  };

  return (
    <Layout>
      <div className="space-y-8 pb-12 max-w-5xl">
        <header className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-bold tracking-tight">Timing Channels</h1>
            <StatusBadge level="practical" />
          </div>
          <p className="text-muted-foreground leading-relaxed">
            While hash functions themselves are usually constant-time, how their outputs are handled often isn't. Furthermore, the time it takes to hash data scales linearly with the block count, creating stepped timing signatures based on input length.
          </p>
        </header>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-card border border-border rounded-lg p-6 space-y-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 border-b border-border/50 pb-2 mb-4">
                <Clock className="text-primary" size={18} />
                <h2 className="font-semibold text-lg">Compression Steps</h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                SHA-2 hashes data in chunks (64 bytes for SHA-256). Hashing 55 bytes takes 1 block. Hashing 56 bytes takes 2 blocks (due to the 9-byte padding overhead). This creates noticeable jumps in processing time at block boundaries.
              </p>
            </div>
            
            <button 
              onClick={runBenchmark}
              disabled={isRunning}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 py-2.5 rounded-md font-bold text-sm tracking-wide uppercase flex items-center justify-center gap-2 transition-colors disabled:opacity-50 mt-4"
            >
              {isRunning ? "Benchmarking..." : "Run Micro-Benchmark"}
              {!isRunning && <Play size={16} fill="currentColor" />}
            </button>
          </div>

          <div className="lg:col-span-2 bg-card border border-border rounded-lg p-6 min-h-[300px] flex flex-col">
            <h3 className="font-semibold mb-4 text-sm uppercase tracking-wider text-muted-foreground">Execution Time vs Input Size (μs)</h3>
            
            {benchmarkData.length > 0 ? (
              <div className="flex-1 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={benchmarkData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis 
                      dataKey="size" 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={12}
                      tickFormatter={(v) => `${v}B`}
                    />
                    <YAxis 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={12}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'hsl(var(--panel))', borderColor: 'hsl(var(--border))', borderRadius: '4px', fontSize: '12px', fontFamily: 'monospace' }}
                    />
                    <Line type="stepAfter" dataKey="SHA-256" stroke="hsl(var(--sha256))" strokeWidth={2} dot={true} />
                    <Line type="stepAfter" dataKey="SHA-512" stroke="hsl(var(--sha512))" strokeWidth={2} dot={true} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center border border-dashed border-border rounded font-mono text-muted-foreground text-sm">
                Awaiting Execution
              </div>
            )}
          </div>
        </div>

        <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-6 mt-8">
          <h3 className="text-destructive font-semibold text-lg mb-2">The HMAC Verification Vulnerability</h3>
          <p className="text-sm text-muted-foreground mb-4">
            The most common timing vulnerability with SHA-2 is in MAC (Message Authentication Code) verification. If a server verifies an HMAC using a standard string equality check (<code>===</code>), the comparison exits early on the first mismatched byte. An attacker can use the timing difference to brute-force the correct HMAC one byte at a time.
          </p>
          <div className="bg-panel border border-border p-4 rounded font-mono text-xs space-y-2">
            <div className="text-red-400">
              // VULNERABLE: Leaks timing information
              <br/>
              function verify(a, b) {'{'} return a === b; {'}'}
            </div>
            <div className="text-success mt-4">
              // SECURE: Constant-time comparison
              <br/>
              function verifySafe(a, b) {'{'} return crypto.subtle.timingSafeEqual(a, b); {'}'}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}