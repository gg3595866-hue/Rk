import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { Activity, Box, Clock, Fingerprint, Network, Shield, Zap, Crosshair, Dices } from "lucide-react";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const navItems = [
    { href: "/cracker", label: "Hash Cracker", icon: <Crosshair size={18} /> },
    { href: "/rng-attack", label: "RNG Attack", icon: <Dices size={18} /> },
    { href: "/", label: "Dashboard", icon: <Network size={18} /> },
    { href: "/length-extension", label: "Length Extension", icon: <Box size={18} /> },
    { href: "/birthday", label: "Birthday Bound", icon: <Activity size={18} /> },
    { href: "/preimage", label: "Preimage Resistance", icon: <Shield size={18} /> },
    { href: "/merkle-damgard", label: "Merkle-Damgård", icon: <Fingerprint size={18} /> },
    { href: "/timing", label: "Timing Attacks", icon: <Clock size={18} /> },
    { href: "/quantum", label: "Quantum Threat", icon: <Zap size={18} /> },
  ];

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden selection:bg-primary/30 selection:text-primary-foreground">
      {/* Sidebar */}
      <aside className="w-64 border-r border-border bg-sidebar shrink-0 flex flex-col h-full relative z-10">
        <div className="h-14 border-b border-border flex items-center px-6">
          <div className="flex flex-col">
            <span className="font-mono text-xs font-bold text-primary tracking-widest uppercase">SYS.Cryptanalysis</span>
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest">SHA-2 Lab v1.0.0</span>
          </div>
        </div>
        <nav className="flex-1 py-4 flex flex-col gap-1 overflow-y-auto px-3">
          {navItems.map((item) => {
            const active = location === item.href;
            return (
              <Link 
                key={item.href} 
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all group relative",
                  active 
                    ? "bg-primary/10 text-primary shadow-[inset_2px_0_0_0_hsl(var(--primary))]" 
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
              >
                {/* Glow effect for active state behind the icon */}
                {active && (
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 bg-primary/20 blur-sm rounded-full -z-10" />
                )}
                <span className={cn(
                  "transition-colors",
                  active ? "text-primary" : "text-muted-foreground group-hover:text-sidebar-accent-foreground"
                )}>
                  {item.icon}
                </span>
                {item.label}
              </Link>
            )
          })}
        </nav>
        
        {/* Terminal decorative footer */}
        <div className="p-4 border-t border-border mt-auto">
          <div className="bg-panel rounded border border-border p-3 font-mono text-[10px] text-muted-foreground flex flex-col gap-1">
            <div className="flex justify-between"><span>Status:</span> <span className="text-success">ONLINE</span></div>
            <div className="flex justify-between"><span>WebCrypto:</span> <span className="text-success">ACTIVE</span></div>
            <div className="flex justify-between"><span>Workers:</span> <span>IDLE</span></div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 bg-background relative h-full overflow-hidden">
        {/* Subtle grid background */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />
        
        {/* Header/Title bar */}
        <header className="h-14 border-b border-border flex items-center px-6 shrink-0 bg-background/80 backdrop-blur z-10">
          <div className="flex items-center gap-2 text-sm font-mono text-muted-foreground">
            <span className="text-primary">~</span> / {location.replace('/', '') || 'dashboard'}
          </div>
        </header>

        {/* Scrollable content area */}
        <div className="flex-1 overflow-y-auto z-10 relative">
          <div className="p-6 md:p-8 max-w-6xl mx-auto min-h-full">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
