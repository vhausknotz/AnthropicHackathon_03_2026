import { ArrowRight, FolderOpen, Plus, Sparkles } from "lucide-react";
import { useProject } from "../../hooks/useProject";
import { Button } from "../ui/button";
import { formatProjectStage } from "../../types/project";
import { ThemeToggle } from "../theme/ThemeToggle";

function formatRelativeTimestamp(value: string): string {
  const diffMs = Date.now() - new Date(value).getTime();
  const minutes = Math.max(1, Math.floor(diffMs / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function HomePage() {
  const {
    projectSummaries,
    isProjectListLoading,
    isCreatingProject,
    createNewProject,
    selectProject,
  } = useProject();
  const hasSingleProject = projectSummaries.length === 1;

  return (
    <div className="flex h-dvh flex-col bg-[radial-gradient(circle_at_top,_rgba(168,85,247,0.18),_transparent_35%),linear-gradient(to_bottom,_hsl(var(--background)),_hsl(var(--muted)))] px-6 py-8 text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col">
        <div className="flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-background/80 px-3 py-1 text-xs font-medium text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              Cherry planning workspace
            </div>
            <h1 className="mt-6 text-5xl font-semibold tracking-tight text-foreground">
              Meet Cherry.
            </h1>
            <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
              Start a new product plan or jump back into an existing project. Cherry keeps your conversation, artifacts, and uploaded context aligned as the plan evolves.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Button onClick={createNewProject} disabled={isCreatingProject} className="h-11 px-5 text-sm">
              <Plus className="mr-2 h-4 w-4" />
              {isCreatingProject ? "Creating..." : "New project"}
            </Button>
          </div>
        </div>

        <div
          className={`mt-10 ${hasSingleProject ? "flex flex-1 items-center justify-center" : "grid flex-1 gap-4 md:grid-cols-2 xl:grid-cols-3"}`}
        >
          {isProjectListLoading && projectSummaries.length === 0 ? (
            <div className="rounded-3xl border border-border bg-background/80 p-6 text-sm text-muted-foreground shadow-sm">
              Loading projects...
            </div>
          ) : null}

          {!isProjectListLoading && projectSummaries.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-background/70 p-8 text-center shadow-sm md:col-span-2 xl:col-span-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <FolderOpen className="h-6 w-6" />
              </div>
              <div className="mt-4 text-lg font-medium text-foreground">No projects yet</div>
              <div className="mt-2 text-sm text-muted-foreground">
                Create your first project and describe what you want to build.
              </div>
            </div>
          ) : null}

          {projectSummaries.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => selectProject(project.id)}
              className={`group rounded-3xl border border-border bg-background/85 p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${hasSingleProject ? "w-full max-w-3xl p-8" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-medium text-foreground">
                    {project.name || "Untitled Project"}
                  </div>
                  <div className="mt-1 text-xs font-medium uppercase tracking-wide text-primary">
                    {formatProjectStage(project.currentStage)}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-foreground" />
              </div>
              {hasSingleProject ? (
                <div className="mt-4 text-sm font-medium text-primary">
                  Continue your only active plan
                </div>
              ) : null}
              <div className="mt-5 line-clamp-3 text-sm text-muted-foreground">
                {project.lastMessagePreview || "No chat messages yet."}
              </div>
              <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
                <span>{formatRelativeTimestamp(project.updatedAt)}</span>
                <span>{project.attachmentCount} attachment{project.attachmentCount === 1 ? "" : "s"}</span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
