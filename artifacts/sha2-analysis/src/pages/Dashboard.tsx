import { useState, useEffect } from "react";
import { Layout } from "@/components/Layout";
import { HashDisplay } from "@/components/HashDisplay";
import { StatusBadge } from "@/components/StatusBadge";
import { hashString } from "@/lib/webcrypto";
import { Link } from "wouter";
import { ArrowRight, ShieldAlert, Cpu, Layers, Hash } from "lucide-react";
import { motion } from "framer-motion";

export function Dashboard() {
  const [input, setInput] = useState("admin");
  const [sha256, setSha256] = useState<string>("");
  const [sha512, setSha512] = useState<string>("");
  const [diffBits, setDiffBits] = useState({ sha256: 0, sha512: 0 });

  useEffect(() => {
    async function compute() {
      const res256 = await hashString("SHA-256", input);
      const res512 = await hashString("SHA-512", input);
      setSha256(res256.hex);
      setSha512(res512.hex);
    }
    compute();
  }, [input]);

  const specs = [
    {
      title: "SHA-256",
      color: "text-sha256",
      borderColor: "border-sha256/30",
      bg: "bg-sha256/5",
      details: [
        { label: "Block Size", value: "512 bits" },
        { label: "Word Size", value: "32 bits" },
        { label: "Rounds", value: "64" },
        { label: "Output", value: "256 bits" }
      ]
    },
    {
      title: "SHA-512",
      color: "text-sha512",
      borderColor: "border-sha512/30",
      bg: "bg-sha512/5",
      details: [
        { label: "Block Size", value: "1024 bits" },
        { label: "Word Size", value: "64 bits" },
        { label: "Rounds", value: "80" },
        { label: "Output", value: "512 bits" }
      ]
    }
  ];

  const modules = [
    { path: "/length-extension", name: "Length Extension", level: "practical" as const, desc: "Exploit Merkle-Damgård state to forge MACs" },
    { path: "/birthday", name: "Birthday Bound", level: "theoretical" as const, desc: "Collision probability and prefix matching" },
    { path: "/preimage", name: "Preimage Search", level: "partial" as const, desc: "Reduced-round and reduced-bit brute forcing" },
    { path: "/merkle-damgard", name: "Merkle-Damgård", level: "theoretical" as const, desc: "Padding structure vulnerabilities" },
    { path: "/timing", name: "Timing Channels", level: "practical" as const, desc: "Side-channel leakage in verification" },
    { path: "/quantum", name: "Quantum Threat", level: "theoretical" as const, desc: "Grover's algorithm implications" }
  ];

  return (
    <Layout>
      <div className="space-y-8 pb-12">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">SHA-2 Cryptanalysis Engine</h1>
          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
            A precision analytical environment for evaluating the structural integrity and vulnerability surface of the SHA-2 cryptographic hash family. All computations run locally via WebCrypto and pure JS engines.
          </p>
        </header>

        <div className="grid md:grid-cols-2 gap-6">
          {specs.map((spec) => (
            <div key={spec.title} className={`border rounded-lg p-5 space-y-4 ${spec.borderColor} ${spec.bg}`}>
              <div className="flex items-center gap-2 border-b border-border/50 pb-3">
                <Hash className={spec.color} size={20} />
                <h2 className={`font-mono font-bold text-lg ${spec.color}`}>{spec.title}</h2>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {spec.details.map((d) => (
                  <div key={d.label}>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">{d.label}</div>
                    <div className="font-mono text-sm font-medium">{d.value}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <section className="space-y-4 border border-border bg-card p-6 rounded-lg relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -z-10 translate-x-1/2 -translate-y-1/2" />
          
          <div className="flex items-center gap-2 mb-2">
            <Cpu className="text-primary" size={18} />
            <h3 className="font-semibold text-lg">Live Avalanche Monitor</h3>
          </div>
          
          <div>
            <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5 block">Input Vector</label>
            <input 
              type="text" 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="w-full bg-input border border-border rounded-md px-4 py-2 font-mono focus:outline-none focus:border-primary transition-colors text-sm"
              placeholder="Enter text to hash..."
            />
          </div>
          
          <div className="grid lg:grid-cols-2 gap-6 pt-2">
            <HashDisplay variant="SHA-256" hash={sha256} label="SHA-256 Output" />
            <HashDisplay variant="SHA-512" hash={sha512} label="SHA-512 Output" />
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <ShieldAlert className="text-destructive" size={18} />
            <h3 className="font-semibold text-lg">Vulnerability Surface Map</h3>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {modules.map((mod, i) => (
              <motion.div 
                key={mod.name}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
              >
                <Link href={mod.path} className="block group">
                  <div className="border border-border bg-card hover:bg-accent hover:border-primary/50 transition-all rounded-lg p-5 h-full flex flex-col gap-3">
                    <div className="flex justify-between items-start">
                      <h4 className="font-medium group-hover:text-primary transition-colors">{mod.name}</h4>
                      <StatusBadge level={mod.level} />
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed flex-1">
                      {mod.desc}
                    </p>
                    <div className="flex items-center text-xs font-mono text-primary/70 group-hover:text-primary mt-2 uppercase tracking-widest gap-1">
                      Initialize <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
      </div>
    </Layout>
  );
}