import { useState, useMemo } from "react";
import { Layout } from "@/components/Layout";
import { StatusBadge } from "@/components/StatusBadge";
import { getPaddingBytes } from "@/lib/length-extension";
import { Fingerprint } from "lucide-react";
import { cn } from "@/lib/utils";

export function MerkleDamgard() {
  const [message, setMessage] = useState("crypto");

  const { msgBytes, padding, totalLen } = useMemo(() => {
    const encoder = new TextEncoder();
    const msg = encoder.encode(message);
    const pad = getPaddingBytes(msg.length);
    return {
      msgBytes: msg,
      padding: pad,
      totalLen: msg.length + pad.length
    };
  }, [message]);

  const blockCount = totalLen / 64;

  const renderHexGrid = () => {
    const combined = new Uint8Array(totalLen);
    combined.set(msgBytes, 0);
    combined.set(padding, msgBytes.length);

    const cells = [];
    for (let i = 0; i < totalLen; i++) {
      const isMsg = i < msgBytes.length;
      const isPadByte = i === msgBytes.length;
      const isLength = i >= totalLen - 8;
      const isZero = !isMsg && !isPadByte && !isLength;

      const hex = combined[i].toString(16).padStart(2, '0');

      let colorClass = "";
      let tooltip = "";
      if (isMsg) {
        colorClass = "text-foreground bg-accent hover:bg-accent/80 border-accent/50";
        tooltip = `Message Byte: ${String.fromCharCode(combined[i])}`;
      } else if (isPadByte) {
        colorClass = "text-primary font-bold bg-primary/10 border-primary/30";
        tooltip = "0x80 (1 followed by zeros)";
      } else if (isLength) {
        colorClass = "text-sha512 font-bold bg-sha512/10 border-sha512/30";
        tooltip = "64-bit Length Field";
      } else {
        colorClass = "text-muted-foreground bg-panel border-border";
        tooltip = "Padding Zeros";
      }

      cells.push(
        <div 
          key={i} 
          className={cn("w-8 h-8 flex items-center justify-center font-mono text-xs border rounded-sm transition-colors cursor-help group relative", colorClass)}
        >
          {hex}
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black/90 text-white text-[10px] py-1 px-2 rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-10 transition-opacity">
            {tooltip}
          </div>
        </div>
      );
    }
    return cells;
  };

  return (
    <Layout>
      <div className="space-y-8 pb-12 max-w-5xl">
        <header className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-bold tracking-tight">Merkle-Damgård Padding</h1>
            <StatusBadge level="theoretical" />
          </div>
          <p className="text-muted-foreground leading-relaxed">
            Before hashing, a message is padded to a multiple of the block size (512 bits / 64 bytes for SHA-256). The padding always consists of a '1' bit, followed by zeros, followed by a 64-bit representation of the original message length.
          </p>
        </header>

        <div className="bg-card border border-border rounded-lg p-6 space-y-6">
          <div className="flex items-center gap-2 border-b border-border/50 pb-2 mb-4">
            <Fingerprint className="text-primary" size={18} />
            <h2 className="font-semibold text-lg">Padding Visualizer (SHA-256)</h2>
          </div>
          
          <div className="space-y-4">
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground block mb-1">Input Message</label>
              <input 
                type="text" 
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full bg-input border border-border rounded-md px-3 py-2 font-mono text-sm"
                placeholder="Type something..."
              />
            </div>
            
            <div className="flex gap-4 text-xs font-mono">
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-accent border border-accent/50 inline-block" /> Message</div>
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-primary/20 border border-primary/50 inline-block" /> 0x80 Pad</div>
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-panel border border-border inline-block" /> Zeros</div>
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-sha512/20 border border-sha512/50 inline-block" /> 64-bit Length</div>
            </div>

            <div className="space-y-2 mt-4">
              <div className="flex justify-between text-xs text-muted-foreground uppercase tracking-wider mb-2">
                <span>{blockCount} {blockCount === 1 ? 'Block' : 'Blocks'}</span>
                <span>{totalLen} Bytes ({totalLen * 8} bits)</span>
              </div>
              <div className="flex flex-wrap gap-1 bg-black/20 p-4 rounded-lg border border-border/50">
                {renderHexGrid()}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg p-6">
          <h3 className="font-semibold text-lg mb-4">Structural Implications</h3>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">
            Because the length is appended at the very end of the final block, the final compression function call essentially mixes the message length into the internal state right before emitting the final hash. This prevents trivial collisions between messages of different lengths, but it is exactly what enables the <span className="text-primary font-mono">Length Extension Attack</span>.
          </p>
          <div className="p-4 bg-primary/5 border border-primary/20 rounded-md font-mono text-xs text-primary/80">
            Internal State (H) = CompressionFn(H_prev, Block)
          </div>
        </div>
      </div>
    </Layout>
  );
}