import { ArrowRight, FolderOpen, Plus, Sparkles } from "lucide-react";
import { useProject } from "../../hooks/useProject";
import { Button } from "../ui/button";
import { formatProjectStage } from "../../types/project";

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

  return (
    <div className="flex h-dvh flex-col bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.12),_transparent_35%),linear-gradient(to_bottom,_#f8fafc,_#eef2ff)] px-6 py-8 text-slate-900">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col">
        <div className="flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1 text-xs font-medium text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              AI planning workspace
            </div>
            <h1 className="mt-6 text-5xl font-semibold tracking-tight text-slate-950">
              Hello, builder.
            </h1>
            <p className="mt-3 max-w-2xl text-lg text-slate-600">
              Start a new product plan or jump back into an existing project. Everything stays on the backend, including chat history and uploaded context.
            </p>
          </div>
          <Button onClick={createNewProject} disabled={isCreatingProject} className="h-11 px-5 text-sm">
            <Plus className="mr-2 h-4 w-4" />
            {isCreatingProject ? "Creating..." : "New project"}
          </Button>
        </div>

        <div className="mt-10 grid flex-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {isProjectListLoading && projectSummaries.length === 0 ? (
            <div className="rounded-3xl border border-white/70 bg-white/80 p-6 text-sm text-slate-500 shadow-sm">
              Loading projects...
            </div>
          ) : null}

          {!isProjectListLoading && projectSummaries.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white/70 p-8 text-center shadow-sm md:col-span-2 xl:col-span-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <FolderOpen className="h-6 w-6" />
              </div>
              <div className="mt-4 text-lg font-medium text-slate-900">No projects yet</div>
              <div className="mt-2 text-sm text-slate-500">
                Create your first project and describe what you want to build.
              </div>
            </div>
          ) : null}

          {projectSummaries.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => selectProject(project.id)}
              className="group rounded-3xl border border-white/70 bg-white/85 p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-medium text-slate-950">
                    {project.name || "Untitled Project"}
                  </div>
                  <div className="mt-1 text-xs font-medium uppercase tracking-wide text-indigo-700">
                    {formatProjectStage(project.currentStage)}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-slate-700" />
              </div>
              <div className="mt-5 line-clamp-3 text-sm text-slate-600">
                {project.lastMessagePreview || "No chat messages yet."}
              </div>
              <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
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
