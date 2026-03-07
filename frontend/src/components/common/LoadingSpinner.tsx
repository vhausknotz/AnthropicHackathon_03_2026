interface LoadingSpinnerProps {
  label?: string;
  compact?: boolean;
}

export function LoadingSpinner({ label, compact }: LoadingSpinnerProps) {
  return (
    <div className={`inline-flex items-center gap-2 text-xs text-muted-foreground ${compact ? "" : "rounded-full border border-indigo-100 bg-indigo-50/70 px-2.5 py-1"}`}>
      <span className="relative inline-flex h-4 w-4 items-center justify-center">
        <span className="absolute inline-flex h-4 w-4 animate-ping rounded-full bg-indigo-300/60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-indigo-600" />
      </span>
      <span className="inline-flex items-center gap-1">
        {label ?? "Working"}
        <span className="inline-flex gap-0.5">
          <span className="h-1 w-1 animate-bounce rounded-full bg-indigo-500 [animation-delay:-0.2s]" />
          <span className="h-1 w-1 animate-bounce rounded-full bg-indigo-500 [animation-delay:-0.1s]" />
          <span className="h-1 w-1 animate-bounce rounded-full bg-indigo-500" />
        </span>
      </span>
    </div>
  );
}

