import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useProject } from "../../hooks/useProject";
import { ProgressRail } from "./ProgressRail";
import { ChatPanel } from "../chat/ChatPanel";
import { PlanPanel } from "./PlanPanel";
import { Button } from "../ui/button";
import { ThemeToggle } from "../theme/ThemeToggle";

const PANEL_WIDTH_KEY = "sdlc_right_panel_width";
const PANEL_COLLAPSED_KEY = "sdlc_right_panel_collapsed";
const MIN_PANEL_WIDTH = 300;
const MAX_PANEL_WIDTH = 620;

export function AppShell() {
  const {
    project,
    projectId,
    stages,
    currentStage,
    messages,
    attachments,
    sendMessage,
    answerGuidedQuestion,
    uploadFiles,
    removeAttachment,
    generateStage,
    approveStage,
    generateImplement,
    goHome,
    isLoading,
    isSending,
    isGenerating,
    isUploading,
    isSavingStage,
    activityLabel,
    activeStageAction,
    lastChatOperation,
    activeOperation,
    activePromptMessageId,
    composerValue,
    editingMessage,
    selectedProjectStageLabel,
    setComposerValue,
    cancelEditingMessage,
    startEditingMessage,
    sendFix,
    stopActiveOperation,
    saveStageData,
    exportStage,
  } = useProject();
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(() => {
    const raw = localStorage.getItem(PANEL_WIDTH_KEY);
    const n = raw ? Number(raw) : 380;
    if (Number.isFinite(n)) return Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, n));
    return 380;
  });
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(() => {
    return localStorage.getItem(PANEL_COLLAPSED_KEY) === "true";
  });
  const [resizing, setResizing] = useState(false);
  const resizeStartX = useRef(0);
  const resizeStartWidth = useRef(rightPanelWidth);

  useEffect(() => {
    localStorage.setItem(PANEL_WIDTH_KEY, String(rightPanelWidth));
  }, [rightPanelWidth]);

  useEffect(() => {
    localStorage.setItem(PANEL_COLLAPSED_KEY, rightCollapsed ? "true" : "false");
  }, [rightCollapsed]);

  useEffect(() => {
    if (!resizing) return;
    const onMove = (event: MouseEvent) => {
      const delta = resizeStartX.current - event.clientX;
      const next = Math.max(
        MIN_PANEL_WIDTH,
        Math.min(MAX_PANEL_WIDTH, resizeStartWidth.current + delta),
      );
      setRightPanelWidth(next);
    };
    const onUp = () => setResizing(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [resizing]);

  const panelWidthStyle = useMemo(
    () => ({ width: rightCollapsed ? 0 : rightPanelWidth }),
    [rightCollapsed, rightPanelWidth],
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <main className="relative flex min-h-0 flex-1 flex-row overflow-hidden">
        <aside className="flex min-h-0 w-56 shrink-0 flex-col border-r border-border bg-background/90 px-4 py-6 backdrop-blur">
          <div className="mb-5 flex items-start gap-2">
            <Button
              size="icon"
              variant="outline"
              className="h-8 w-8 shrink-0"
              onClick={goHome}
              title="Back to projects"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Project
              </div>
              <div className="truncate text-sm font-medium text-foreground">
                {project?.name || "New Project"}
              </div>
            </div>
            <ThemeToggle />
          </div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Workflow
          </div>
          <div className="mb-3 text-sm font-medium text-foreground">{selectedProjectStageLabel}</div>
          <div className="mb-6 rounded-2xl border border-primary/20 bg-primary/10 px-3 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              Active state
            </div>
            <div className="mt-1 text-sm font-medium text-foreground">{activityLabel}</div>
          </div>
          <ProgressRail
            stages={stages}
            currentStage={currentStage}
            isGenerating={isGenerating}
            activeStageAction={activeStageAction}
            activityLabel={activityLabel}
            activeOperation={activeOperation}
            hasProject={!!projectId}
            onGenerate={generateStage}
            onApprove={approveStage}
            onImplement={generateImplement}
          />
        </aside>

        <section className="flex min-h-0 min-w-0 flex-[1.6] flex-col border-r border-border bg-background">
          <ChatPanel
            projectName={project?.name ?? "New Project"}
            messages={messages}
            attachments={attachments}
            isLoading={isLoading}
            isSending={isSending}
            isProcessing={isGenerating}
            isUploading={isUploading}
            activityLabel={activityLabel}
            activeOperation={activeOperation}
            activePromptMessageId={activePromptMessageId}
            composerValue={composerValue}
            editingMessage={editingMessage}
            onComposerChange={setComposerValue}
            onCancelEdit={cancelEditingMessage}
            onEditMessage={startEditingMessage}
            onCopyMessage={(message) => void navigator.clipboard.writeText(message.content)}
            onAnswerQuestion={answerGuidedQuestion}
            onStopOperation={stopActiveOperation}
            onSendMessage={sendMessage}
            onUploadFiles={uploadFiles}
            onRemoveAttachment={removeAttachment}
            placeholder={
              !projectId || project?.currentStage === "idea"
                ? "Describe your product idea, goals, or upload files to get started..."
                : undefined
            }
          />
        </section>

        {!rightCollapsed && (
          <button
            type="button"
            aria-label="Resize plan panel"
            className={`w-1 shrink-0 cursor-col-resize bg-transparent hover:bg-primary/20 ${resizing ? "bg-primary/30" : ""}`}
            onMouseDown={(event) => {
              resizeStartX.current = event.clientX;
              resizeStartWidth.current = rightPanelWidth;
              setResizing(true);
            }}
          />
        )}

        <section
          className="relative flex min-h-0 shrink-0 flex-col border-l border-border bg-background transition-[width] duration-150"
          style={panelWidthStyle}
        >
          <div className="absolute right-2 top-2 z-20">
            <Button
              size="icon"
              variant="outline"
              className="h-7 w-7 bg-background/90"
              onClick={() => setRightCollapsed((prev) => !prev)}
              title={rightCollapsed ? "Expand plan panel" : "Collapse plan panel"}
            >
              {rightCollapsed ? (
                <PanelRightOpen className="h-3.5 w-3.5" />
              ) : (
                <PanelRightClose className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
          {!rightCollapsed && (
            <PlanPanel
              project={project}
              currentStage={currentStage}
              lastChatOperation={lastChatOperation}
              isSaving={isSavingStage}
              onFixIssue={sendFix}
              onSaveStage={saveStageData}
              onExportStage={exportStage}
            />
          )}
        </section>

        {rightCollapsed && (
          <div className="absolute right-2 top-2 z-20">
            <Button
              size="icon"
              variant="outline"
              className="h-7 w-7 bg-background/90"
              onClick={() => setRightCollapsed(false)}
              title="Expand plan panel"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
