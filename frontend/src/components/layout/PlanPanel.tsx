import { useMemo, useState, type ReactNode } from "react";
import { Copy, FileJson, MessageSquare, Save } from "lucide-react";
import { ScrollArea } from "../ui/scroll-area";
import { PlanSectionCard, TracesToBadges } from "../plan/PlanSectionCard";
import { EmptyState } from "../common/EmptyState";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { mapBackendStatus, type EditableStageData, type ChatOperation, type Project, type ReviewIssue, type StageId } from "../../types/project";

interface PlanPanelProps {
  project: Project | undefined;
  currentStage: StageId | null;
  lastChatOperation?: (ChatOperation & { at: string }) | null;
  isSaving?: boolean;
  onFixIssue: (stage: StageId, issue: ReviewIssue) => void;
  onSaveStage: (stage: StageId, data: EditableStageData) => Promise<unknown>;
}

export function PlanPanel({
  project,
  currentStage,
  lastChatOperation,
  isSaving,
  onFixIssue,
  onSaveStage,
}: PlanPanelProps) {
  const [editingStage, setEditingStage] = useState<StageId | null>(null);
  const [editorValue, setEditorValue] = useState("");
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
    setEditorValue(JSON.stringify(editableStageData[stage], null, 2));
  };

  const saveManualEdit = async () => {
    if (!editingStage) return;
    let parsed: EditableStageData;
    try {
      parsed = JSON.parse(editorValue) as EditableStageData;
    } catch (error) {
      setEditorError((error as Error).message);
      return;
    }

    try {
      setEditorError(null);
      await onSaveStage(editingStage, parsed);
      setEditingStage(null);
    } catch (error) {
      setEditorError(`Save failed: ${(error as Error).message}`);
    }
  };

  const copyStage = async (stage: StageId) => {
    if (!editableStageData) return;
    await navigator.clipboard.writeText(JSON.stringify(editableStageData[stage], null, 2));
  };

  return (
    <div className="flex min-h-0 h-full flex-1 flex-col border-l border-border bg-slate-50/80">
      <header className="flex items-center justify-between border-b border-border px-5 py-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Project plan
          </p>
          <p className="text-sm text-slate-900">
            {project?.name || "Live SDLC artifacts"}
          </p>
        </div>
        <div className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
          <MessageSquare className="h-3 w-3" />
          Refine in chat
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
                onManualEdit={() => beginManualEdit("vision")}
              />
            }
            onFixIssue={(issue) => onFixIssue("vision", issue)}
          >
            <StageBody
              isEditing={editingStage === "vision"}
              editorValue={editorValue}
              editorError={editorError}
              isSaving={isSaving}
              onEditorChange={setEditorValue}
              onCancel={() => setEditingStage(null)}
              onSave={() => void saveManualEdit()}
            >
              {project && project.vision.goals.length > 0 ? (
                <VisionContent project={project} />
              ) : (
                <EmptyState
                  title="No vision yet"
                  description="Describe your idea in the chat to get started."
                />
              )}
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
                onManualEdit={() => beginManualEdit("requirements")}
              />
            }
            onFixIssue={(issue) => onFixIssue("requirements", issue)}
          >
            <StageBody
              isEditing={editingStage === "requirements"}
              editorValue={editorValue}
              editorError={editorError}
              isSaving={isSaving}
              onEditorChange={setEditorValue}
              onCancel={() => setEditingStage(null)}
              onSave={() => void saveManualEdit()}
            >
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
            </StageBody>
          </PlanSectionCard>

          <PlanSectionCard
            title="Architecture"
            status={project ? mapBackendStatus(project.architecture.status) : "pending"}
            reviewIssues={project?.architecture.reviewIssues}
            isActive={currentStage === "architecture"}
            subtitle={
              operationHint("architecture") ??
              `Components: ${project?.architecture.components.length ?? 0}`
            }
            actions={
              <StageActions
                onCopy={() => void copyStage("architecture")}
                onManualEdit={() => beginManualEdit("architecture")}
              />
            }
            onFixIssue={(issue) => onFixIssue("architecture", issue)}
          >
            <StageBody
              isEditing={editingStage === "architecture"}
              editorValue={editorValue}
              editorError={editorError}
              isSaving={isSaving}
              onEditorChange={setEditorValue}
              onCancel={() => setEditingStage(null)}
              onSave={() => void saveManualEdit()}
            >
              {project && project.architecture.components.length > 0 ? (
                <ArchitectureContent project={project} />
              ) : (
                <EmptyState
                  title="No architecture yet"
                  description="Approve requirements, then generate the architecture."
                />
              )}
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
                onManualEdit={() => beginManualEdit("backlog")}
              />
            }
            onFixIssue={(issue) => onFixIssue("backlog", issue)}
          >
            <StageBody
              isEditing={editingStage === "backlog"}
              editorValue={editorValue}
              editorError={editorError}
              isSaving={isSaving}
              onEditorChange={setEditorValue}
              onCancel={() => setEditingStage(null)}
              onSave={() => void saveManualEdit()}
            >
              {project && project.backlog.items.length > 0 ? (
                <BacklogContent project={project} />
              ) : (
                <EmptyState
                  title="No backlog yet"
                  description="Approve architecture, then generate the backlog."
                />
              )}
            </StageBody>
          </PlanSectionCard>

          <PlanSectionCard
            title="Tests"
            status={project ? mapBackendStatus(project.tests.status) : "pending"}
            reviewIssues={project?.tests.reviewIssues}
            isActive={currentStage === "tests"}
            subtitle={
              operationHint("tests") ?? `Tests: ${project?.tests.definitions.length ?? 0}`
            }
            actions={
              <StageActions
                onCopy={() => void copyStage("tests")}
                onManualEdit={() => beginManualEdit("tests")}
              />
            }
            onFixIssue={(issue) => onFixIssue("tests", issue)}
          >
            <StageBody
              isEditing={editingStage === "tests"}
              editorValue={editorValue}
              editorError={editorError}
              isSaving={isSaving}
              onEditorChange={setEditorValue}
              onCancel={() => setEditingStage(null)}
              onSave={() => void saveManualEdit()}
            >
              {project && project.tests.definitions.length > 0 ? (
                <TestsContent project={project} />
              ) : (
                <EmptyState
                  title="No tests yet"
                  description="Approve the backlog, then generate test definitions."
                />
              )}
            </StageBody>
          </PlanSectionCard>

          {project?.implement.prompt && (
            <PlanSectionCard
              title="Implementation Prompt"
              status={mapBackendStatus(project.implement.status)}
              subtitle="Generated from all approved stages"
              actions={
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() => void navigator.clipboard.writeText(project.implement.prompt)}
                  title="Copy implementation prompt"
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              }
            >
              <div className="whitespace-pre-wrap rounded bg-slate-100 p-2 font-mono text-[10px] leading-relaxed">
                {project.implement.prompt}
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
  onManualEdit,
}: {
  onCopy: () => void;
  onManualEdit: () => void;
}) {
  return (
    <>
      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onCopy} title="Copy JSON">
        <Copy className="h-3.5 w-3.5" />
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="h-7 gap-1 px-2 text-[11px]"
        onClick={onManualEdit}
      >
        <FileJson className="h-3.5 w-3.5" />
        Manual edit
      </Button>
    </>
  );
}

function StageBody({
  isEditing,
  editorValue,
  editorError,
  isSaving,
  onEditorChange,
  onCancel,
  onSave,
  children,
}: {
  isEditing: boolean;
  editorValue: string;
  editorError: string | null;
  isSaving?: boolean;
  onEditorChange: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3">
      {children}
      {isEditing ? (
        <div className="space-y-2 rounded-2xl border border-indigo-200 bg-white p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
            Guarded manual edit
          </div>
          <div className="text-[11px] text-slate-500">
            Update the JSON directly. Validation happens before save, then the stage is re-reviewed and downstream stages are cascaded.
          </div>
          <Textarea
            value={editorValue}
            onChange={(event) => onEditorChange(event.target.value)}
            rows={16}
            className="font-mono text-[11px]"
          />
          {editorError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700">
              Invalid JSON: {editorError}
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] text-slate-500">
              Save will validate the JSON before the backend re-reviews this stage.
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
              <Button size="sm" onClick={onSave} disabled={isSaving}>
                <Save className="mr-1 h-3.5 w-3.5" />
                {isSaving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage-specific sub-components
// ---------------------------------------------------------------------------

function VisionContent({ project }: { project: Project }) {
  const v = project.vision;
  return (
    <div className="space-y-2">
      {v.problemStatement && (
        <div>
          <span className="font-semibold text-slate-900">Problem: </span>
          {v.problemStatement}
        </div>
      )}
      {v.targetUsers.length > 0 && (
        <div>
          <span className="font-semibold text-slate-900">Users: </span>
          {v.targetUsers.join(", ")}
        </div>
      )}
      {v.valueProposition && (
        <div>
          <span className="font-semibold text-slate-900">Value: </span>
          {v.valueProposition}
        </div>
      )}
      {v.goals.length > 0 && (
        <div className="mt-1 space-y-1">
          <span className="font-semibold text-slate-900">Goals:</span>
          {v.goals.map((g) => (
            <div key={g.id} className="flex gap-2 pl-2">
              <Badge variant="outline" className="shrink-0 text-[10px] px-1 py-0">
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
          <span className="font-semibold text-slate-900">Functional</span>
          {r.functional.map((fr) => (
            <div key={fr.id} className="flex flex-col gap-0.5 border-l-2 border-slate-200 pl-2 py-1">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="shrink-0 text-[10px] px-1 py-0">
                  {fr.id}
                </Badge>
                <span className="font-medium text-slate-900">{fr.title}</span>
                <Badge className="text-[10px] px-1 py-0">{fr.priority}</Badge>
              </div>
              <span className="text-slate-600">{fr.description}</span>
              <TracesToBadges ids={fr.tracesTo} />
            </div>
          ))}
        </div>
      )}
      {r.nonFunctional.length > 0 && (
        <div className="space-y-1">
          <span className="font-semibold text-slate-900">Non-Functional</span>
          {r.nonFunctional.map((nfr) => (
            <div key={nfr.id} className="flex flex-col gap-0.5 border-l-2 border-slate-200 pl-2 py-1">
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="shrink-0 text-[10px] px-1 py-0">
                  {nfr.id}
                </Badge>
                <span className="font-medium text-slate-900">{nfr.title}</span>
                <Badge className="text-[10px] px-1 py-0">{nfr.priority}</Badge>
              </div>
              <span className="text-slate-600">{nfr.description}</span>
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
    <div className="space-y-2">
      {a.components.map((comp) => (
        <div key={comp.id} className="border-l-2 border-slate-200 pl-2 py-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="shrink-0 text-[10px] px-1 py-0">
              {comp.id}
            </Badge>
            <span className="font-medium text-slate-900">{comp.name}</span>
          </div>
          {comp.techStack && (
            <div className="text-slate-500">Tech: {comp.techStack}</div>
          )}
          <div className="text-slate-600">{comp.description}</div>
          <TracesToBadges ids={comp.tracesTo} />
        </div>
      ))}
      {a.diagram && (
        <div className="mt-2 rounded bg-slate-100 p-2">
          <span className="font-semibold text-slate-900 text-[10px] uppercase">Diagram</span>
          <pre className="mt-1 whitespace-pre-wrap font-mono text-[10px]">{a.diagram}</pre>
        </div>
      )}
    </div>
  );
}

function BacklogContent({ project }: { project: Project }) {
  return (
    <div className="space-y-2">
      {project.backlog.items.map((item) => (
        <div key={item.id} className="border-l-2 border-slate-200 pl-2 py-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="shrink-0 text-[10px] px-1 py-0">
              {item.id}
            </Badge>
            <span className="font-medium text-slate-900">{item.title}</span>
            <span className="text-slate-400">{item.storyPoints} SP</span>
          </div>
          <div className="text-slate-600">{item.description}</div>
          {item.acceptanceCriteria.length > 0 && (
            <ul className="list-disc pl-4 text-slate-500">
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
        <div key={td.id} className="border-l-2 border-slate-200 pl-2 py-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="shrink-0 text-[10px] px-1 py-0">
              {td.id}
            </Badge>
            <span className="font-medium text-slate-900">{td.title}</span>
            <Badge className="text-[10px] px-1 py-0">{td.type}</Badge>
          </div>
          <div className="text-slate-600 italic">{td.scenario}</div>
          <TracesToBadges ids={td.tracesTo} />
        </div>
      ))}
    </div>
  );
}
