import { cn } from "@/lib/utils";

interface HashDisplayProps {
  hash: string;
  variant: "SHA-256" | "SHA-512";
  highlightBits?: number;
  className?: string;
  label?: string;
}

export function HashDisplay({ hash, variant, highlightBits = 0, className, label }: HashDisplayProps) {
  // A hex char represents 4 bits.
  const highlightChars = Math.ceil(highlightBits / 4);
  
  const highlighted = hash.substring(0, highlightChars);
  const rest = hash.substring(highlightChars);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{label}</span>}
      <div className="font-mono text-xs sm:text-sm bg-panel border border-border p-3 rounded break-all leading-relaxed shadow-inner overflow-hidden">
        {highlightChars > 0 ? (
          <>
            <span className={cn(
              "font-bold bg-muted/50 rounded-sm py-0.5", 
              variant === "SHA-256" ? "text-sha256" : "text-sha512"
            )}>
              {highlighted}
            </span>
            <span className="text-muted-foreground opacity-60 transition-opacity hover:opacity-100">{rest}</span>
          </>
        ) : (
          <span className={variant === "SHA-256" ? "text-sha256" : "text-sha512"}>{hash}</span>
        )}
      </div>
    </div>
  );
}
