import { FileText, MessageSquare, Paperclip, Plus } from "lucide-react";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { cn } from "../../lib/utils";
import { formatProjectStage, type ProjectSummary } from "../../types/project";

interface ProjectSidebarProps {
  projects: ProjectSummary[];
  activeProjectId: string | null;
  isLoading?: boolean;
  isCreatingProject?: boolean;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
}

function formatRelativeTimestamp(value: string): string {
  const then = new Date(value).getTime();
  const diffMs = Date.now() - then;
  const diffMinutes = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function ProjectSidebar({
  projects,
  activeProjectId,
  isLoading,
  isCreatingProject,
  onSelectProject,
  onCreateProject,
}: ProjectSidebarProps) {
  return (
    <aside className="flex min-h-0 w-72 shrink-0 flex-col border-r border-border bg-slate-950 text-slate-100">
      <div className="border-b border-white/10 px-4 py-4">
        <Button
          className="w-full justify-start gap-2 bg-white text-slate-950 hover:bg-slate-100"
          onClick={onCreateProject}
          disabled={isCreatingProject}
        >
          <Plus className="h-4 w-4" />
          {isCreatingProject ? "Creating..." : "New project"}
        </Button>
      </div>

      <div className="px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          Projects
        </p>
      </div>

      <ScrollArea className="min-h-0 flex-1 px-2 pb-3" viewportClassName="min-h-0">
        <div className="flex flex-col gap-1.5">
          {isLoading && projects.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-4 text-sm text-slate-300">
              Loading projects...
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-white/5 px-3 py-4 text-sm text-slate-300">
              Create your first project to start planning with AI.
            </div>
          ) : (
            projects.map((project) => {
              const isActive = project.id === activeProjectId;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onSelectProject(project.id)}
                  className={cn(
                    "rounded-xl border px-3 py-3 text-left transition-colors",
                    isActive
                      ? "border-indigo-400 bg-indigo-500/15"
                      : "border-transparent bg-white/5 hover:bg-white/10",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-white">
                        {project.name || "Untitled Project"}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                        <FileText className="h-3 w-3" />
                        <span>{formatProjectStage(project.currentStage)}</span>
                        <span>{formatRelativeTimestamp(project.updatedAt)}</span>
                      </div>
                    </div>
                    {project.attachmentCount > 0 && (
                      <div className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-slate-200">
                        <Paperclip className="h-3 w-3" />
                        {project.attachmentCount}
                      </div>
                    )}
                  </div>

                  {project.lastMessagePreview && (
                    <div className="mt-2 flex items-start gap-2 text-xs text-slate-300">
                      <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span className="max-h-10 overflow-hidden">{project.lastMessagePreview}</span>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </ScrollArea>
    </aside>
  );
}
