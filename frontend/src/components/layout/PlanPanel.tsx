import { useMemo, useState, type ReactNode } from "react";
import { Copy, Download, MessageSquare, Save } from "lucide-react";
import { ScrollArea } from "../ui/scroll-area";
import { PlanSectionCard, TracesToBadges } from "../plan/PlanSectionCard";
import { EmptyState } from "../common/EmptyState";
import { MermaidDiagram } from "../common/MermaidDiagram";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import {
  mapBackendStatus,
  type EditableStageData,
  type ChatOperation,
  type Project,
  type ReviewIssue,
  type StageId,
} from "../../types/project";

interface PlanPanelProps {
  project: Project | undefined;
  currentStage: StageId | null;
  lastChatOperation?: (ChatOperation & { at: string }) | null;
  isSaving?: boolean;
  onFixIssue: (stage: StageId, issue: ReviewIssue) => void;
  onSaveStage: (stage: StageId, data: EditableStageData) => Promise<unknown>;
  onExportStage: (stage: StageId) => Promise<string>;
  onExportImplement: (format: "markdown" | "json") => Promise<string>;
}

export function PlanPanel({
  project,
  currentStage,
  lastChatOperation,
  isSaving,
  onFixIssue,
  onSaveStage,
  onExportStage,
  onExportImplement,
}: PlanPanelProps) {
  const [editingStage, setEditingStage] = useState<StageId | null>(null);
  const [editorValue, setEditorValue] = useState<any>(null);
  const [editorError, setEditorError] = useState<string | null>(null);

  const operationHint = (stage: StageId): string | null => {
    if (!lastChatOperation || lastChatOperation.stage !== stage) return null;
    const time = new Date(lastChatOperation.at).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `Refined via chat at ${time}`;
  };

  const editableStageData = useMemo(() => {
    if (!project) return null;
    return {
      vision: project.vision,
      requirements: project.requirements,
      architecture: project.architecture,
      backlog: project.backlog,
      tests: project.tests,
    } satisfies Record<StageId, EditableStageData>;
  }, [project]);

  const beginManualEdit = (stage: StageId) => {
    if (!editableStageData) return;
    setEditingStage(stage);
    setEditorError(null);
    setEditorValue(JSON.parse(JSON.stringify(editableStageData[stage])));
  };

  const saveManualEdit = async () => {
    if (!editingStage || !editorValue) return;
    try {
      setEditorError(null);
      await onSaveStage(editingStage, editorValue);
      setEditingStage(null);
    } catch (error) {
      setEditorError(`Save failed: ${(error as Error).message}`);
    }
  };

  const copyStage = async (stage: StageId) => {
    if (!editableStageData) return;
    await navigator.clipboard.writeText(JSON.stringify(editableStageData[stage], null, 2));
  };

  const exportStage = async (stage: StageId) => {
    const markdown = await onExportStage(stage);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = (project?.name || "project").replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
    link.href = url;
    link.download = `${safeName}-${stage}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportImplement = async () => {
    const markdown = await onExportImplement("markdown");
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = (project?.name || "project").replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
    link.href = url;
    link.download = `${safeName}-implementation-prompt.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col border-l border-border bg-muted/20">
      <header className="flex items-center justify-between border-b border-border px-5 py-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Project plan
          </p>
          <p className="text-sm text-foreground">{project?.name || "Live SDLC artifacts"}</p>
        </div>
        <div className="flex items-center gap-2">
          {project && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[10px] gap-1 px-2"
              onClick={async () => {
                try {
                  const markdown = await onExportImplement("markdown");
                  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  const safeName = (project.name || "project").replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
                  link.href = url;
                  link.download = `${safeName}-full-plan.md`;
                  link.click();
                  URL.revokeObjectURL(url);
                } catch (error) {
                  console.error(error);
                  alert("Failed to export full plan");
                }
              }}
              title="Download entire plan as Markdown"
            >
              <Download className="h-3 w-3" />
              Full Plan
            </Button>
          )}
          <div className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
            <MessageSquare className="h-3 w-3" />
            Refine in chat
          </div>
        </div>
      </header>

      <ScrollArea className="min-h-0 flex-1 px-4 py-4" viewportClassName="min-h-0">
        <div className="flex flex-col gap-3">
          <PlanSectionCard
            title="Vision"
            status={project ? mapBackendStatus(project.vision.status) : "pending"}
            reviewIssues={project?.vision.reviewIssues}
            isActive={currentStage === "vision"}
            subtitle={operationHint("vision") ?? `Goals: ${project?.vision.goals.length ?? 0}`}
            actions={
              <StageActions
                onCopy={() => void copyStage("vision")}
                onDownload={() => void exportStage("vision")}
              />
            }
            onFixIssue={(issue) => onFixIssue("vision", issue)}
          >
            <StageBody>
              {project && project.vision.goals.length > 0 ? (
                <VisionContent project={project} />
              ) : (
                <EmptyState
                  title="No vision yet"
                  description="Describe your idea in the chat to get started."
                />
              )}
              <InlineEditorHint
                isEditing={editingStage === "vision"}
                value={editorValue}
                stage="vision"
                error={editorError}
                isSaving={isSaving}
                onBeginEdit={() => beginManualEdit("vision")}
                onChange={setEditorValue}
                onCancel={() => setEditingStage(null)}
                onSave={() => void saveManualEdit()}
              />
            </StageBody>
          </PlanSectionCard>

          <PlanSectionCard
            title="Requirements"
            status={project ? mapBackendStatus(project.requirements.status) : "pending"}
            reviewIssues={project?.requirements.reviewIssues}
            isActive={currentStage === "requirements"}
            subtitle={
              operationHint("requirements") ??
              `Items: ${(project?.requirements.functional.length ?? 0) + (project?.requirements.nonFunctional.length ?? 0)}`
            }
            actions={
              <StageActions
                onCopy={() => void copyStage("requirements")}
                onDownload={() => void exportStage("requirements")}
              />
            }
            onFixIssue={(issue) => onFixIssue("requirements", issue)}
          >
            <StageBody>
              {project &&
              (project.requirements.functional.length > 0 ||
                project.requirements.nonFunctional.length > 0) ? (
                <RequirementsContent project={project} />
              ) : (
                <EmptyState
                  title="No requirements yet"
                  description="Approve the vision, then generate requirements."
                />
              )}
              <InlineEditorHint
                isEditing={editingStage === "requirements"}
                value={editorValue}
                stage="requirements"
                error={editorError}
                isSaving={isSaving}
                onBeginEdit={() => beginManualEdit("requirements")}
                onChange={setEditorValue}
                onCancel={() => setEditingStage(null)}
                onSave={() => void saveManualEdit()}
              />
            </StageBody>
          </PlanSectionCard>

          <PlanSectionCard
            title="Architecture"
            status={project ? mapBackendStatus(project.architecture.status) : "pending"}
            reviewIssues={project?.architecture.reviewIssues}
            isActive={currentStage === "architecture"}
            subtitle={operationHint("architecture") ?? `Components: ${project?.architecture.components.length ?? 0}`}
            actions={
              <StageActions
                onCopy={() => void copyStage("architecture")}
                onDownload={() => void exportStage("architecture")}
              />
            }
            onFixIssue={(issue) => onFixIssue("architecture", issue)}
          >
            <StageBody>
              {project && project.architecture.components.length > 0 ? (
                <ArchitectureContent project={project} />
              ) : (
                <EmptyState
                  title="No architecture yet"
                  description="Approve requirements, then generate the architecture."
                />
              )}
              <InlineEditorHint
                isEditing={editingStage === "architecture"}
                value={editorValue}
                stage="architecture"
                error={editorError}
                isSaving={isSaving}
                onBeginEdit={() => beginManualEdit("architecture")}
                onChange={setEditorValue}
                onCancel={() => setEditingStage(null)}
                onSave={() => void saveManualEdit()}
              />
            </StageBody>
          </PlanSectionCard>

          <PlanSectionCard
            title="Backlog"
            status={project ? mapBackendStatus(project.backlog.status) : "pending"}
            reviewIssues={project?.backlog.reviewIssues}
            isActive={currentStage === "backlog"}
            subtitle={operationHint("backlog") ?? `Tasks: ${project?.backlog.items.length ?? 0}`}
            actions={
              <StageActions
                onCopy={() => void copyStage("backlog")}
                onDownload={() => void exportStage("backlog")}
              />
            }
            onFixIssue={(issue) => onFixIssue("backlog", issue)}
          >
            <StageBody>
              {project && project.backlog.items.length > 0 ? (
                <BacklogContent project={project} />
              ) : (
                <EmptyState
                  title="No backlog yet"
                  description="Approve architecture, then generate the backlog."
                />
              )}
              <InlineEditorHint
                isEditing={editingStage === "backlog"}
                value={editorValue}
                stage="backlog"
                error={editorError}
                isSaving={isSaving}
                onBeginEdit={() => beginManualEdit("backlog")}
                onChange={setEditorValue}
                onCancel={() => setEditingStage(null)}
                onSave={() => void saveManualEdit()}
              />
            </StageBody>
          </PlanSectionCard>

          <PlanSectionCard
            title="Tests"
            status={project ? mapBackendStatus(project.tests.status) : "pending"}
            reviewIssues={project?.tests.reviewIssues}
            isActive={currentStage === "tests"}
            subtitle={operationHint("tests") ?? `Tests: ${project?.tests.definitions.length ?? 0}`}
            actions={
              <StageActions
                onCopy={() => void copyStage("tests")}
                onDownload={() => void exportStage("tests")}
              />
            }
            onFixIssue={(issue) => onFixIssue("tests", issue)}
          >
            <StageBody>
              {project && project.tests.definitions.length > 0 ? (
                <TestsContent project={project} />
              ) : (
                <EmptyState
                  title="No tests yet"
                  description="Approve the backlog, then generate test definitions."
                />
              )}
              <InlineEditorHint
                isEditing={editingStage === "tests"}
                value={editorValue}
                stage="tests"
                error={editorError}
                isSaving={isSaving}
                onBeginEdit={() => beginManualEdit("tests")}
                onChange={setEditorValue}
                onCancel={() => setEditingStage(null)}
                onSave={() => void saveManualEdit()}
              />
            </StageBody>
          </PlanSectionCard>

          {project?.implement.prompt && (
            <PlanSectionCard
              title="Implementation Result"
              status={mapBackendStatus(project.implement.status)}
              subtitle="Generated from all approved stages"
              actions={
                <StageActions
                  onCopy={() => void navigator.clipboard.writeText(project.implement.prompt)}
                  onDownload={() => void exportImplement()}
                />
              }
            >
              <div className="space-y-3">
                <div className="grid gap-2 text-sm text-muted-foreground">
                  <div>
                    <span className="font-semibold text-foreground">Run status: </span>
                    {project.implement.runStatus}
                  </div>
                  {project.implement.repoUrl ? (
                    <div>
                      <span className="font-semibold text-foreground">Repository: </span>
                      <a
                        href={project.implement.repoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline underline-offset-4"
                      >
                        {project.implement.repoOwner}/{project.implement.repoName}
                      </a>
                    </div>
                  ) : null}
                  {project.implement.lastCommitSha ? (
                    <div>
                      <span className="font-semibold text-foreground">Latest commit: </span>
                      <code>{project.implement.lastCommitSha}</code>
                    </div>
                  ) : null}
                  {project.implement.defaultBranch ? (
                    <div>
                      <span className="font-semibold text-foreground">Default branch: </span>
                      {project.implement.defaultBranch}
                    </div>
                  ) : null}
                  {project.implement.workspacePath ? (
                    <div>
                      <span className="font-semibold text-foreground">Workspace: </span>
                      <code>{project.implement.workspacePath}</code>
                    </div>
                  ) : null}
                  {project.implement.lastError ? (
                    <div className="rounded border border-red-300/50 bg-red-500/10 px-2 py-1 text-red-700 dark:text-red-200">
                      <span className="font-semibold">Last error: </span>
                      {project.implement.lastError}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Execution log
                  </div>
                  <div className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-[10px] leading-relaxed">
                    {project.implement.logs || "No execution logs yet."}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Implementation prompt
                  </div>
                  <div className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-[10px] leading-relaxed">
                    {project.implement.prompt}
                  </div>
                </div>
              </div>
            </PlanSectionCard>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function StageActions({
  onCopy,
  onDownload,
}: {
  onCopy: () => void;
  onDownload: () => void;
}) {
  return (
    <>
      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onCopy} title="Copy JSON">
        <Copy className="h-3.5 w-3.5" />
      </Button>
      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onDownload} title="Download markdown">
        <Download className="h-3.5 w-3.5" />
      </Button>
    </>
  );
}

function StageBody({ children }: { children: ReactNode }) {
  return <div className="space-y-3">{children}</div>;
}

function RecursiveEditor({ data, onChange }: { data: any; onChange: (val: any) => void }) {
  if (typeof data === "string") {
    return (
      <Textarea
        value={data}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-[40px] text-[11px] font-sans mb-1 bg-background/50"
      />
    );
  }
  if (typeof data === "number") {
    return (
      <input
        type="number"
        value={data}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-7 rounded-sm border border-border bg-background/50 px-2 text-[11px] mb-1"
      />
    );
  }
  if (typeof data === "boolean") {
    return (
      <input
        type="checkbox"
        checked={data}
        onChange={(e) => onChange(e.target.checked)}
        className="mb-1"
      />
    );
  }
  if (Array.isArray(data)) {
    return (
      <div className="pl-2 border-l-2 border-border/50 mb-2 space-y-2 mt-1">
        {data.map((item, idx) => (
          <div key={idx} className="relative group bg-muted/20 p-2 rounded-sm">
            <div className="absolute right-1 top-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
              <Button
                variant="outline"
                size="sm"
                className="h-5 text-[9px] px-2 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                onClick={() => {
                  const copy = [...data];
                  copy.splice(idx, 1);
                  onChange(copy);
                }}
              >
                Remove
              </Button>
            </div>
            <RecursiveEditor
              data={item}
              onChange={(val) => {
                const copy = [...data];
                copy[idx] = val;
                onChange(copy);
              }}
            />
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          className="h-6 text-[10px]"
          onClick={() => {
            const newItem =
              data.length > 0
                ? typeof data[0] === "string"
                  ? ""
                  : JSON.parse(JSON.stringify(data[data.length - 1]))
                : "";
            if (typeof newItem === "object" && newItem !== null) {
              if ("id" in newItem) newItem.id = `NEW-${Math.floor(Math.random() * 1000)}`;
            }
            onChange([...data, newItem]);
          }}
        >
          + Add Item
        </Button>
      </div>
    );
  }
  if (typeof data === "object" && data !== null) {
    return (
      <div className="pl-2 border-l-2 border-border/50 mb-2 space-y-2 mt-1">
        {Object.entries(data).map(([k, v]) => {
          if (k === "id" || k === "status" || k === "reviewIssues" || k === "createdAt" || k === "approvedAt") {
            return null; // Skip readonly/system fields
          }
          return (
            <div key={k} className="flex flex-col">
              <span className="text-[10px] uppercase font-semibold text-muted-foreground mb-1">
                {k.replace(/([A-Z])/g, " $1").trim()}
              </span>
              <RecursiveEditor
                data={v}
                onChange={(val) => {
                  onChange({ ...data, [k]: val });
                }}
              />
            </div>
          );
        })}
      </div>
    );
  }
  return null;
}

function InlineEditorHint({
  stage,
  isEditing,
  value,
  error,
  isSaving,
  onBeginEdit,
  onChange,
  onCancel,
  onSave,
}: {
  stage: StageId;
  isEditing: boolean;
  value: any;
  error: string | null;
  isSaving?: boolean;
  onBeginEdit: () => void;
  onChange: (value: any) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  if (!isEditing) {
    return (
      <div className="mt-4 flex justify-end">
        <Button size="sm" variant="outline" onClick={onBeginEdit} className="h-7 text-[11px]">
          Edit {stage} manually
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-background px-4 py-4 mt-4 shadow-sm">
      <div>
        <div className="text-[12px] font-semibold tracking-wide text-foreground">
          Editing {stage}
        </div>
        <div className="text-[11px] text-muted-foreground">
          Make manual changes to the plan below. Cherry will re-review after you save.
        </div>
      </div>
      
      <div className="max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
        {value && <RecursiveEditor data={value} onChange={onChange} />}
      </div>

      {error ? (
        <div className="rounded-md border border-red-300/50 bg-red-500/10 px-3 py-2 text-[11px] text-red-700 dark:text-red-200">
          Error: {error}
        </div>
      ) : null}
      
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
        <Button size="sm" variant="ghost" onClick={onCancel} className="h-8">
          Cancel
        </Button>
        <Button size="sm" onClick={onSave} disabled={isSaving} className="h-8">
          {isSaving ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </div>
  );
}

function VisionContent({ project }: { project: Project }) {
  const v = project.vision;
  return (
    <div className="space-y-2">
      {v.problemStatement && (
        <div>
          <span className="font-semibold text-foreground">Problem: </span>
          {v.problemStatement}
        </div>
      )}
      {v.targetUsers.length > 0 && (
        <div>
          <span className="font-semibold text-foreground">Users: </span>
          {v.targetUsers.join(", ")}
        </div>
      )}
      {v.valueProposition && (
        <div>
          <span className="font-semibold text-foreground">Value: </span>
          {v.valueProposition}
        </div>
      )}
      {v.goals.length > 0 && (
        <div className="mt-1 space-y-1">
          <span className="font-semibold text-foreground">Goals:</span>
          {v.goals.map((g) => (
            <div key={g.id} className="flex gap-2 pl-2">
              <Badge variant="outline" className="shrink-0 px-1 py-0 text-[10px]">
                {g.id}
              </Badge>
              <span>{g.description}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RequirementsContent({ project }: { project: Project }) {
  const r = project.requirements;
  return (
    <div className="space-y-3">
      {r.functional.length > 0 && (
        <div className="space-y-1">
          <span className="font-semibold text-foreground">Functional</span>
          {r.functional.map((fr) => (
            <div key={fr.id} className="flex flex-col gap-0.5 border-l-2 border-border pl-2 py-1">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="shrink-0 px-1 py-0 text-[10px]">
                  {fr.id}
                </Badge>
                <span className="font-medium text-foreground">{fr.title}</span>
                <Badge className="px-1 py-0 text-[10px]">{fr.priority}</Badge>
              </div>
              <span className="text-muted-foreground">{fr.description}</span>
              <TracesToBadges ids={fr.tracesTo} />
            </div>
          ))}
        </div>
      )}
      {r.nonFunctional.length > 0 && (
        <div className="space-y-1">
          <span className="font-semibold text-foreground">Non-Functional</span>
          {r.nonFunctional.map((nfr) => (
            <div key={nfr.id} className="flex flex-col gap-0.5 border-l-2 border-border pl-2 py-1">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="shrink-0 px-1 py-0 text-[10px]">
                  {nfr.id}
                </Badge>
                <span className="font-medium text-foreground">{nfr.title}</span>
                <Badge className="px-1 py-0 text-[10px]">{nfr.priority}</Badge>
              </div>
              <span className="text-muted-foreground">{nfr.description}</span>
              <TracesToBadges ids={nfr.tracesTo} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ArchitectureContent({ project }: { project: Project }) {
  const a = project.architecture;
  return (
    <div className="space-y-3">
      {a.components.map((comp) => (
        <div key={comp.id} className="space-y-0.5 border-l-2 border-border pl-2 py-1">
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="shrink-0 px-1 py-0 text-[10px]">
              {comp.id}
            </Badge>
            <span className="font-medium text-foreground">{comp.name}</span>
          </div>
          {comp.techStack && <div className="text-muted-foreground">Tech: {comp.techStack}</div>}
          <div className="text-muted-foreground">{comp.description}</div>
          <TracesToBadges ids={comp.tracesTo} />
        </div>
      ))}
      {a.diagram && (
        <div className="space-y-2">
          <span className="text-[10px] font-semibold uppercase text-muted-foreground">Diagram</span>
          <MermaidDiagram chart={a.diagram} />
        </div>
      )}
    </div>
  );
}

function BacklogContent({ project }: { project: Project }) {
  return (
    <div className="space-y-2">
      {project.backlog.items.map((item) => (
        <div key={item.id} className="space-y-0.5 border-l-2 border-border pl-2 py-1">
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="shrink-0 px-1 py-0 text-[10px]">
              {item.id}
            </Badge>
            <span className="font-medium text-foreground">{item.title}</span>
            <span className="text-muted-foreground">{item.storyPoints} SP</span>
          </div>
          <div className="text-muted-foreground">{item.description}</div>
          {item.acceptanceCriteria.length > 0 && (
            <ul className="list-disc pl-4 text-muted-foreground">
              {item.acceptanceCriteria.map((ac, i) => (
                <li key={i}>{ac}</li>
              ))}
            </ul>
          )}
          <TracesToBadges ids={item.tracesTo} />
        </div>
      ))}
    </div>
  );
}

function TestsContent({ project }: { project: Project }) {
  return (
    <div className="space-y-2">
      {project.tests.definitions.map((td) => (
        <div key={td.id} className="space-y-0.5 border-l-2 border-border pl-2 py-1">
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="shrink-0 px-1 py-0 text-[10px]">
              {td.id}
            </Badge>
            <span className="font-medium text-foreground">{td.title}</span>
            <Badge className="px-1 py-0 text-[10px]">{td.type}</Badge>
          </div>
          <div className="italic text-muted-foreground">{td.scenario}</div>
          <TracesToBadges ids={td.tracesTo} />
        </div>
      ))}
    </div>
  );
}
