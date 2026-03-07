import { useEffect, useId, useState } from "react";
import mermaid from "mermaid";

let initialized = false;

function ensureMermaidInitialized() {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "default",
  });
  initialized = true;
}

export function MermaidDiagram({ chart }: { chart: string }) {
  const id = useId();
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    ensureMermaidInitialized();

    async function render() {
      try {
        const { svg: renderedSvg } = await mermaid.render(`mermaid-${id}`, chart);
        if (!cancelled) {
          setSvg(renderedSvg);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSvg("");
          setError((err as Error).message);
        }
      }
    }

    void render();

    return () => {
      cancelled = true;
    };
  }, [chart, id]);

  if (error) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-100/60 p-3 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
        Diagram could not be rendered. Showing source instead.
        <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px]">{chart}</pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="rounded-xl border border-border bg-muted/60 px-3 py-4 text-xs text-muted-foreground">
        Rendering diagram...
      </div>
    );
  }

  return (
    <div
      className="overflow-x-auto rounded-xl border border-border bg-background p-3 [&_svg]:h-auto [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
