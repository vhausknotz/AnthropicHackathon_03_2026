interface LoadingSpinnerProps {
  label?: string;
  compact?: boolean;
}

export function LoadingSpinner({ label, compact }: LoadingSpinnerProps) {
  return (
    <div className={`inline-flex items-center gap-2 text-xs text-muted-foreground ${compact ? "" : "rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1"}`}>
      <span className="relative inline-flex h-4 w-4 items-center justify-center">
        <span className="absolute inline-flex h-4 w-4 animate-ping rounded-full bg-primary/40" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
      </span>
      <span className="inline-flex items-center gap-1">
        {label ?? "Working"}
        <span className="inline-flex gap-0.5">
          <span className="h-1 w-1 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
          <span className="h-1 w-1 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
          <span className="h-1 w-1 animate-bounce rounded-full bg-primary" />
        </span>
      </span>
    </div>
  );
}

