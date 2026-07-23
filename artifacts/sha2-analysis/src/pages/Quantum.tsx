import { Layout } from "@/components/Layout";
import { StatusBadge } from "@/components/StatusBadge";
import { Zap, Server, Atom } from "lucide-react";
import { motion } from "framer-motion";

export function Quantum() {
  return (
    <Layout>
      <div className="space-y-8 pb-12 max-w-5xl">
        <header className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-bold tracking-tight">Quantum Threat Model</h1>
            <StatusBadge level="theoretical" />
          </div>
          <p className="text-muted-foreground leading-relaxed">
            Large-scale quantum computers running Grover's algorithm will effectively halve the bit security of symmetric cryptography and hash functions. For SHA-2, this means a 256-bit hash provides 128 bits of post-quantum security.
          </p>
        </header>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-lg p-6 space-y-6">
            <div className="flex items-center gap-2 border-b border-border/50 pb-2 mb-4">
              <Atom className="text-primary" size={18} />
              <h2 className="font-semibold text-lg">Grover's Speedup</h2>
            </div>
            
            <p className="text-sm text-muted-foreground">
              Grover's algorithm searches an unsorted database of N items in <code className="text-primary bg-primary/10 px-1 rounded">O(√N)</code> time, compared to classical <code className="text-primary bg-primary/10 px-1 rounded">O(N)</code>. For preimage attacks, this reduces the exponent by half.
            </p>

            <div className="border border-border rounded-lg overflow-hidden">
              <table className="w-full text-sm font-mono text-left">
                <thead className="bg-panel border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="p-3 font-medium">Attack</th>
                    <th className="p-3 font-medium text-center">Classical</th>
                    <th className="p-3 font-medium text-center text-primary">Quantum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  <tr className="hover:bg-accent/50 transition-colors">
                    <td className="p-3">SHA-256 Preimage</td>
                    <td className="p-3 text-center">2^256</td>
                    <td className="p-3 text-center text-primary font-bold">2^128</td>
                  </tr>
                  <tr className="hover:bg-accent/50 transition-colors">
                    <td className="p-3">SHA-512 Preimage</td>
                    <td className="p-3 text-center">2^512</td>
                    <td className="p-3 text-center text-primary font-bold">2^256</td>
                  </tr>
                  <tr className="hover:bg-accent/50 transition-colors">
                    <td className="p-3 text-muted-foreground text-xs" colSpan={3}>
                      * Collision resistance (Birthday attacks) is generally constrained by memory, reducing Grover's impact. Brassard et al. algorithm yields O(N^(1/3)) but requires massive QRAM.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-6 space-y-6">
            <div className="flex items-center gap-2 border-b border-border/50 pb-2 mb-4">
              <Server className="text-sha512" size={18} />
              <h2 className="font-semibold text-lg">Hardware Requirements</h2>
            </div>
            
            <p className="text-sm text-muted-foreground mb-4">
              To execute Grover's algorithm against SHA-256, an attacker must implement the entire SHA-256 compression function as a quantum circuit (an "Oracle").
            </p>

            <div className="space-y-4 font-mono text-sm">
              <div className="flex justify-between items-end border-b border-border/50 pb-2">
                <span className="text-muted-foreground">Logical Qubits Needed:</span>
                <span className="text-sha512 text-lg font-bold">~2,500</span>
              </div>
              <div className="flex justify-between items-end border-b border-border/50 pb-2">
                <span className="text-muted-foreground">Physical Qubits Needed:</span>
                <span className="text-sha512 text-lg font-bold">~10,000,000+</span>
              </div>
              <div className="flex justify-between items-end border-b border-border/50 pb-2">
                <span className="text-muted-foreground">Toffoli Gates / Oracle:</span>
                <span className="text-sha512 text-lg font-bold">~22,000</span>
              </div>
            </div>
            
            <div className="pt-2">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Current State of Art (IBM Condor)</div>
              <div className="w-full h-2 bg-panel rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: "2%" }}
                  className="h-full bg-sha512"
                />
              </div>
              <div className="text-right text-[10px] mt-1 text-muted-foreground">~1,121 Physical Qubits (2023)</div>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-r from-success/20 to-transparent border border-success/30 rounded-lg p-6">
          <div className="flex items-center gap-3 text-success mb-2">
            <Zap size={20} />
            <h3 className="font-semibold text-lg">Post-Quantum Status: SAFE</h3>
          </div>
          <p className="text-sm text-foreground/80 leading-relaxed">
            Unlike public-key algorithms (RSA, ECC) which are broken completely by Shor's algorithm, symmetric algorithms and hash functions are only weakened by Grover's algorithm. 128 bits of quantum security (provided by SHA-256) is currently considered fully secure against foreseeable quantum computers for decades to come. NIST recommends moving to SHA-384 or SHA-512 only for long-term top-secret classifications.
          </p>
        </div>
      </div>
    </Layout>
  );
}