import * as React from "react";
import { cn } from "../../lib/utils";

export interface ScrollAreaProps
  extends React.HTMLAttributes<HTMLDivElement> {
  viewportClassName?: string;
  viewportRef?: React.Ref<HTMLDivElement>;
  onViewportScroll?: React.UIEventHandler<HTMLDivElement>;
}

export function ScrollArea({
  className,
  viewportClassName,
  viewportRef,
  onViewportScroll,
  children,
  ...props
}: ScrollAreaProps) {
  return (
    <div
      className={cn("relative min-h-0 overflow-hidden", className)}
      {...props}
    >
      <div
        ref={viewportRef}
        onScroll={onViewportScroll}
        className={cn(
          "h-full w-full overflow-y-auto pr-2 [scrollbar-width:thin]",
          "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300",
          "[&::-webkit-scrollbar-track]:bg-transparent",
          viewportClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

