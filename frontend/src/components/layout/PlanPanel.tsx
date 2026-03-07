import { useMemo, useState } from "react";
import { Pencil, Save, X } from "lucide-react";
import { ScrollArea } from "../ui/scroll-area";
import { PlanSectionCard, TracesToBadges } from "../plan/PlanSectionCard";
import { EmptyState } from "../common/EmptyState";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import {
  mapBackendStatus,
  type EditableStageData,
  type Project,
  type StageId,
} from "../../types/project";

interface PlanPanelProps {
  project: Project | undefined;
  currentStage: StageId | null;
  onSaveStage?: (stage: StageId, data: EditableStageData) => Promise<unknown>;
  isSaving?: boolean;
  activeStageAction?: StageId | null;
}

export function PlanPanel({
  project,
  currentStage,
  onSaveStage,
  isSaving,
  activeStageAction,
}: PlanPanelProps) {
  const [editingStage, setEditingStage] = useState<StageId | null>(null);
  const [editorValue, setEditorValue] = useState("");
  const [editorError, setEditorError] = useState<string | null>(null);

  const editorSubtitle = useMemo(() => {
    if (!editingStage) return null;
    return "Edit the structured JSON below. Saving will re-review this stage and cascade downstream updates if needed.";
  }, [editingStage]);

  const startEditing = (stage: StageId) => {
    if (!project) return;
    setEditorError(null);
    setEditingStage(stage);
    setEditorValue(JSON.stringify(getEditableStagePayload(project, stage), null, 2));
  };

  const cancelEditing = () => {
    setEditingStage(null);
    setEditorValue("");
    setEditorError(null);
  };

  const saveEditing = async () => {
    if (!editingStage || !onSaveStage) return;
    try {
      setEditorError(null);
      const parsed = JSON.parse(editorValue) as EditableStageData;
      await onSaveStage(editingStage, parsed);
      cancelEditing();
    } catch (error) {
      setEditorError(
        error instanceof Error ? error.message : "Failed to save stage changes.",
      );
    }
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
      </header>

      <ScrollArea className="min-h-0 flex-1 px-4 py-4" viewportClassName="min-h-0">
        <div className="flex flex-col gap-3">
          {/* Vision */}
          <PlanSectionCard
            title="Vision"
            status={project ? mapBackendStatus(project.vision.status) : "pending"}
            reviewIssues={project?.vision.reviewIssues}
            isActive={currentStage === "vision"}
            subtitle={
              editingStage === "vision"
                ? editorSubtitle
                : `Goals: ${project?.vision.goals.length ?? 0}`
            }
            actions={
              <StageActions
                stage="vision"
                editingStage={editingStage}
                isSaving={isSaving}
                activeStageAction={activeStageAction}
                onEdit={startEditing}
                onCancel={cancelEditing}
                onSave={saveEditing}
              />
            }
          >
            {editingStage === "vision" ? (
              <EditorContent
                editorValue={editorValue}
                editorError={editorError}
                onChange={setEditorValue}
              />
            ) : project && project.vision.goals.length > 0 ? (
              <VisionContent project={project} />
            ) : (
              <EmptyState
                title="No vision yet"
                description="Describe your idea in the chat to get started."
              />
            )}
          </PlanSectionCard>

          {/* Requirements */}
          <PlanSectionCard
            title="Requirements"
            status={project ? mapBackendStatus(project.requirements.status) : "pending"}
            reviewIssues={project?.requirements.reviewIssues}
            isActive={currentStage === "requirements"}
            subtitle={
              editingStage === "requirements"
                ? editorSubtitle
                : `Items: ${(project?.requirements.functional.length ?? 0) + (project?.requirements.nonFunctional.length ?? 0)}`
            }
            actions={
              <StageActions
                stage="requirements"
                editingStage={editingStage}
                isSaving={isSaving}
                activeStageAction={activeStageAction}
                onEdit={startEditing}
                onCancel={cancelEditing}
                onSave={saveEditing}
              />
            }
          >
            {editingStage === "requirements" ? (
              <EditorContent
                editorValue={editorValue}
                editorError={editorError}
                onChange={setEditorValue}
              />
            ) : project && (project.requirements.functional.length > 0 || project.requirements.nonFunctional.length > 0) ? (
              <RequirementsContent project={project} />
            ) : (
              <EmptyState
                title="No requirements yet"
                description="Approve the vision, then generate requirements."
              />
            )}
          </PlanSectionCard>

          {/* Architecture */}
          <PlanSectionCard
            title="Architecture"
            status={project ? mapBackendStatus(project.architecture.status) : "pending"}
            reviewIssues={project?.architecture.reviewIssues}
            isActive={currentStage === "architecture"}
            subtitle={
              editingStage === "architecture"
                ? editorSubtitle
                : `Components: ${project?.architecture.components.length ?? 0}`
            }
            actions={
              <StageActions
                stage="architecture"
                editingStage={editingStage}
                isSaving={isSaving}
                activeStageAction={activeStageAction}
                onEdit={startEditing}
                onCancel={cancelEditing}
                onSave={saveEditing}
              />
            }
          >
            {editingStage === "architecture" ? (
              <EditorContent
                editorValue={editorValue}
                editorError={editorError}
                onChange={setEditorValue}
              />
            ) : project && project.architecture.components.length > 0 ? (
              <ArchitectureContent project={project} />
            ) : (
              <EmptyState
                title="No architecture yet"
                description="Approve requirements, then generate the architecture."
              />
            )}
          </PlanSectionCard>

          {/* Backlog */}
          <PlanSectionCard
            title="Backlog"
            status={project ? mapBackendStatus(project.backlog.status) : "pending"}
            reviewIssues={project?.backlog.reviewIssues}
            isActive={currentStage === "backlog"}
            subtitle={
              editingStage === "backlog"
                ? editorSubtitle
                : `Tasks: ${project?.backlog.items.length ?? 0}`
            }
            actions={
              <StageActions
                stage="backlog"
                editingStage={editingStage}
                isSaving={isSaving}
                activeStageAction={activeStageAction}
                onEdit={startEditing}
                onCancel={cancelEditing}
                onSave={saveEditing}
              />
            }
          >
            {editingStage === "backlog" ? (
              <EditorContent
                editorValue={editorValue}
                editorError={editorError}
                onChange={setEditorValue}
              />
            ) : project && project.backlog.items.length > 0 ? (
              <BacklogContent project={project} />
            ) : (
              <EmptyState
                title="No backlog yet"
                description="Approve architecture, then generate the backlog."
              />
            )}
          </PlanSectionCard>

          {/* Tests */}
          <PlanSectionCard
            title="Tests"
            status={project ? mapBackendStatus(project.tests.status) : "pending"}
            reviewIssues={project?.tests.reviewIssues}
            isActive={currentStage === "tests"}
            subtitle={
              editingStage === "tests"
                ? editorSubtitle
                : `Tests: ${project?.tests.definitions.length ?? 0}`
            }
            actions={
              <StageActions
                stage="tests"
                editingStage={editingStage}
                isSaving={isSaving}
                activeStageAction={activeStageAction}
                onEdit={startEditing}
                onCancel={cancelEditing}
                onSave={saveEditing}
              />
            }
          >
            {editingStage === "tests" ? (
              <EditorContent
                editorValue={editorValue}
                editorError={editorError}
                onChange={setEditorValue}
              />
            ) : project && project.tests.definitions.length > 0 ? (
              <TestsContent project={project} />
            ) : (
              <EmptyState
                title="No tests yet"
                description="Approve the backlog, then generate test definitions."
              />
            )}
          </PlanSectionCard>

          {/* Implement */}
          {project?.implement.prompt && (
            <PlanSectionCard
              title="Implementation Prompt"
              status={mapBackendStatus(project.implement.status)}
              subtitle="Generated from all approved stages"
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
  stage,
  editingStage,
  isSaving,
  activeStageAction,
  onEdit,
  onCancel,
  onSave,
}: {
  stage: StageId;
  editingStage: StageId | null;
  isSaving?: boolean;
  activeStageAction?: StageId | null;
  onEdit: (stage: StageId) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const isEditing = editingStage === stage;
  const isActiveAction = activeStageAction === stage;

  if (isEditing) {
    return (
      <>
        <Button
          size="sm"
          variant="subtle"
          className="h-7 gap-1 text-[11px]"
          disabled={isSaving}
          onClick={onSave}
        >
          <Save className="h-3 w-3" />
          Save
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 gap-1 text-[11px]"
          disabled={isSaving}
          onClick={onCancel}
        >
          <X className="h-3 w-3" />
          Cancel
        </Button>
      </>
    );
  }

  return (
    <Button
      size="sm"
      variant="ghost"
      className="h-7 gap-1 text-[11px]"
      disabled={isSaving}
      onClick={() => onEdit(stage)}
    >
      <Pencil className="h-3 w-3" />
      {isActiveAction ? "Working..." : "Edit"}
    </Button>
  );
}

function EditorContent({
  editorValue,
  editorError,
  onChange,
}: {
  editorValue: string;
  editorError: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Textarea
        value={editorValue}
        onChange={(event) => onChange(event.target.value)}
        rows={16}
        className="min-h-[280px] font-mono text-[11px] leading-5"
      />
      {editorError && (
        <div className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-700">
          {editorError}
        </div>
      )}
    </div>
  );
}

function getEditableStagePayload(project: Project, stage: StageId): EditableStageData {
  switch (stage) {
    case "vision":
      return {
        problemStatement: project.vision.problemStatement,
        targetUsers: project.vision.targetUsers,
        valueProposition: project.vision.valueProposition,
        successMetrics: project.vision.successMetrics,
        goals: project.vision.goals,
      };
    case "requirements":
      return {
        functional: project.requirements.functional,
        nonFunctional: project.requirements.nonFunctional,
      };
    case "architecture":
      return {
        components: project.architecture.components,
        dataModel: project.architecture.dataModel,
        diagram: project.architecture.diagram,
      };
    case "backlog":
      return {
        items: project.backlog.items,
      };
    case "tests":
      return {
        definitions: project.tests.definitions,
      };
  }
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
