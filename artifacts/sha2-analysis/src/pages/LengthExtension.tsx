import { useState, useEffect } from "react";
import { Layout } from "@/components/Layout";
import { HashDisplay } from "@/components/HashDisplay";
import { StatusBadge } from "@/components/StatusBadge";
import { hashString } from "@/lib/webcrypto";
import { performLengthExtension } from "@/lib/length-extension";
import { AlertCircle, ArrowDown, Play, FileTerminal } from "lucide-react";

export function LengthExtension() {
  const [secretLength, setSecretLength] = useState<number>(16);
  const [message, setMessage] = useState<string>("data=public");
  const [extension, setExtension] = useState<string>("&admin=true");
  
  // Simulation states
  const [originalHash, setOriginalHash] = useState<string>("");
  const [forgedHash, setForgedHash] = useState<string>("");
  const [paddingHex, setPaddingHex] = useState<string>("");
  const [isForging, setIsForging] = useState(false);

  useEffect(() => {
    async function init() {
      // Create a mock original hash (in reality, we wouldn't know the secret, just the hash)
      // We simulate knowing the hash by computing it with a random secret of length secretLength
      const mockSecret = "A".repeat(secretLength);
      const res = await hashString("SHA-256", mockSecret + message);
      setOriginalHash(res.hex);
      setForgedHash("");
      setPaddingHex("");
    }
    init();
  }, [message, secretLength]);

  const handleForge = () => {
    setIsForging(true);
    
    // Slight delay for visual effect
    setTimeout(() => {
      const result = performLengthExtension(originalHash, secretLength, message.length, extension);
      setForgedHash(result.forgedHash);
      setPaddingHex(Array.from(result.padding).map(b => b.toString(16).padStart(2, '0')).join(' '));
      setIsForging(false);
    }, 600);
  };

  return (
    <Layout>
      <div className="space-y-8 max-w-4xl pb-12">
        <header className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-bold tracking-tight text-sha256">Length Extension Attack</h1>
            <StatusBadge level="practical" />
          </div>
          <p className="text-muted-foreground leading-relaxed">
            SHA-256 uses the Merkle-Damgård construction. Because the output of the hash is the exact internal state of the compression function, an attacker who knows <code>H(secret || message)</code> and the length of <code>secret</code> can compute <code>H(secret || message || padding || extension)</code> without knowing the secret.
          </p>
        </header>

        <div className="bg-card border border-border rounded-lg p-6 space-y-6">
          <div className="flex items-center gap-2 border-b border-border/50 pb-2 mb-4 text-primary">
            <FileTerminal size={18} />
            <h2 className="font-semibold text-lg text-foreground">Attack Parameters</h2>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <label className="text-xs uppercase tracking-wider text-muted-foreground block">Known Original Message</label>
              <input 
                type="text" 
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full bg-input border border-border rounded-md px-3 py-2 font-mono text-sm"
              />
            </div>
            
            <div className="space-y-3">
              <label className="text-xs uppercase tracking-wider text-muted-foreground block">Guessed Secret Length (bytes)</label>
              <input 
                type="number" 
                min="1" max="64"
                value={secretLength}
                onChange={(e) => setSecretLength(Number(e.target.value))}
                className="w-full bg-input border border-border rounded-md px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="space-y-3">
            <label className="text-xs uppercase tracking-wider text-muted-foreground block">Target Extension Payload</label>
            <input 
              type="text" 
              value={extension}
              onChange={(e) => setExtension(e.target.value)}
              className="w-full bg-input border border-destructive/50 text-destructive rounded-md px-3 py-2 font-mono text-sm focus:border-destructive outline-none"
            />
          </div>

          <div className="pt-2">
            <HashDisplay variant="SHA-256" hash={originalHash} label="Original Valid Hash: H(secret || message)" />
          </div>

          <div className="flex justify-center py-4">
            <button 
              onClick={handleForge}
              disabled={isForging || !originalHash}
              className="bg-primary text-primary-foreground hover:bg-primary/90 px-6 py-2 rounded-md font-bold text-sm tracking-wide uppercase flex items-center gap-2 disabled:opacity-50 transition-colors"
            >
              {isForging ? "Computing State..." : "Execute Forgery"}
              {!isForging && <Play size={16} fill="currentColor" />}
            </button>
          </div>
        </div>

        {forgedHash && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex justify-center text-muted-foreground">
              <ArrowDown />
            </div>

            <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-6 space-y-6">
              <div className="flex items-center gap-3 text-destructive border-b border-destructive/20 pb-3">
                <AlertCircle size={20} />
                <h3 className="font-semibold text-lg">Forgery Successful</h3>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Reconstructed Padding Hex</div>
                  <div className="font-mono text-xs bg-panel border border-border p-3 rounded text-muted-foreground break-all">
                    {paddingHex}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    The attacker reconstructs the exact padding the original hash computation used.
                  </p>
                </div>
                
                <HashDisplay 
                  variant="SHA-256" 
                  hash={forgedHash} 
                  label="Forged Hash: H(secret || message || padding || extension)" 
                  className="[&_span]:text-destructive"
                />

                <div className="bg-black/40 p-4 rounded-md border border-border mt-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Internal State Injection</div>
                  <p className="text-sm text-muted-foreground">
                    The pure-JS SHA-256 engine was initialized with the state variables <code className="text-primary font-mono text-xs">H0...H7</code> extracted directly from the Original Valid Hash. It then processed only the Extension Payload, successfully forging a valid hash without ever seeing the secret.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}