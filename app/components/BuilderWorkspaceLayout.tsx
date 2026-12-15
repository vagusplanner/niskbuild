"use client";

import { useRef, useState, useEffect, useCallback, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import InspectPicker, { type InspectTarget } from '@/app/components/InspectPicker';
import ProjectLimitBadge from '@/app/components/ProjectLimitBadge';
import BuilderActionsMenu from '@/app/components/BuilderActionsMenu';
import BuilderInspectorPanel, { type InspectorTab } from '@/app/components/BuilderInspectorPanel';
import BuilderProjectSettingsDrawer, {
  type ProjectSettingsTab,
} from '@/app/components/BuilderProjectSettingsDrawer';
import VisualEditorToolbar from '@/app/components/VisualEditorToolbar';
import GooglePlacesImport, {
  type GooglePlacesImportHandle,
} from '@/app/components/GooglePlacesImport';
import BuilderHeaderMenu from '@/app/components/BuilderHeaderMenu';
import { ChatPanelDragHandle, PromptHeightDragHandle } from '@/app/components/BuilderResizeHandles';
import PromptBar from '@/app/components/PromptBar';
import GenerationActivityPanel from '@/app/components/GenerationActivityPanel';
import PromptSuggestionRow from '@/app/components/PromptSuggestionRow';
import BuilderTurnHistory from '@/app/components/BuilderTurnHistory';
import PreviewDeviceSwitcher, {
  type PreviewDevice,
} from '@/app/components/PreviewDeviceSwitcher';
import PreviewBrowserChrome from '@/app/components/PreviewBrowserChrome';
import { usePreviewHistory } from '@/app/components/usePreviewHistory';
import PreviewConsolePanel from '@/app/components/PreviewConsolePanel';
import { usePreviewConsole } from '@/app/components/usePreviewConsole';
import FullAppLivePreview from '@/app/components/FullAppLivePreview';
import BuilderPreviewPageNav from '@/app/components/BuilderPreviewPageNav';
import BuilderFullAppPageNav from '@/app/components/BuilderFullAppPageNav';
import { BUILDER_PREVIEW_SANDBOX } from '@/lib/preview-html';
import { listFullAppRoutePages, type FullAppRoutePage } from '@/lib/full-app-pages';
import { Terminal } from 'lucide-react';
import {
  creditsBarPercent,
  formatCreditsRatio,
  formatCreditsRemainingLabel,
} from '@/lib/credits-display';
import { PROMPT_SUGGESTIONS, PROMPT_SUGGESTION_COUNT } from '@/lib/prompt-suggestions';
import type { BuilderTurn } from '@/lib/builder-turns';
import type {
  GooglePlacesBusiness,
  GooglePlacesProjectContext,
} from '@/lib/google-places-types';
import type { ComponentBlueprint } from '@/lib/blueprint-schema';
import type { ProjectFile } from '@/lib/project-files';
import type { SelectedVisualElement, StyleChanges } from '@/lib/visual-editor-types';
import {
  CHAT_WIDTH_MAX,
  CHAT_WIDTH_MIN,
  PROMPT_HEIGHT_MAX,
  PROMPT_HEIGHT_MIN,
  getBuilderChatWidthPx,
  getBuilderPromptHeightPx,
  setBuilderChatWidthPx,
  setBuilderPromptHeightPx,
} from '@/lib/builder-layout-prefs';
import type { GenerationModelId } from '@/lib/generation-models';

type MobileTab = 'chat' | 'preview' | 'inspector';

type RecentProject = {
  id: string;
  title: string;
  created_at: string;
};

export type BuilderWorkspaceLayoutProps = {
  userId?: string;
  subscriptionTier: string;
  subscriptionStatus: string;
  /** Platform-owner product bypass — unlocks Pro-gated models in the picker */
  platformOwnerBypass?: boolean;
  cloudCreditsRemaining: number;
  cloudCreditsAllowance: number;
  recentProjects: RecentProject[];
  onNewProject: () => void;
  onLoadRecentProject: (project: RecentProject) => void;
  onOpenAllProjects: () => void;
  projectLimit: number;
  savedProjectsCount: number;
  canAct: boolean;
  canPwa: boolean;
  canVisualEdit: boolean;
  canVisualEditFull: boolean;
  canUseLocalOllama: boolean;
  prompt: string;
  onPromptChange: (v: string) => void;
  onGenerate: () => void;
  promptAutosaveEnabled?: boolean;
  onPromptAutosaveChange?: (enabled: boolean) => void;
  isGenerating: boolean;
  statusMessage: string;
  activityLog?: string[];
  streamingCode?: string;
  streamingNarration?: string;
  streamingSteps?: Array<{ id: string; label: string; source: string }>;
  /** Durable conversation history for this project */
  builderTurns?: BuilderTurn[];
  onReuseBuilderTurnPrompt?: (prompt: string) => void;
  planMode: boolean;
  onPlanModeChange: (v: boolean) => void;
  outputMode?: 'simple' | 'full-app';
  onOutputModeChange?: (mode: 'simple' | 'full-app') => void;
  /** BYO Supabase env for Full App preview DataClient */
  fullAppBackendEnv?: { supabaseUrl: string; supabaseAnonKey: string } | null;
  onFullAppBackendChange?: (config: import('@/lib/full-app-backend').FullAppBackendConfig | null) => void;
  previewHtml: string;
  placeholderPreview: string;
  previewFrameClass: string;
  previewDevice?: PreviewDevice;
  onPreviewDeviceChange?: (device: PreviewDevice) => void;
  canShareSocial?: boolean;
  onOpenSocialPublisher?: () => void;
  visualEditMode: boolean;
  visualMobilePreview: boolean;
  selectedVisualElement: SelectedVisualElement | null;
  stylePanel: StyleChanges;
  visualEditApplying: boolean;
  visualEditHistoryLength: number;
  hasAiOriginal: boolean;
  inspectMode: boolean;
  inspectTarget: InspectTarget | null;
  onToggleVisualEdit: () => void;
  onToggleMobilePreview: () => void;
  onVisualUndo: () => void;
  onVisualReset: () => void;
  onStyleChange: (key: keyof StyleChanges, value: string | number) => void;
  onToggleInspect: () => void;
  onClearInspectTarget: () => void;
  onTargetedEdit: (prompt: string) => void;
  onSave: () => void;
  onExportZip: () => void;
  onMobileExport: () => void;
  onDeployLive: () => void;
  isExporting: boolean;
  mobileExporting: boolean;
  onRestoreZip: (file: File) => Promise<void>;
  isDraggingZip: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  mobileTab: MobileTab;
  onMobileTabChange: (tab: MobileTab) => void;
  inspectorOpen: boolean;
  onInspectorOpenChange: (open: boolean) => void;
  inspectorTab: InspectorTab;
  onInspectorTabChange: (tab: InspectorTab) => void;
  projectSettingsOpen: boolean;
  onProjectSettingsOpenChange: (open: boolean) => void;
  projectSettingsTab: ProjectSettingsTab;
  onProjectSettingsTabChange: (tab: ProjectSettingsTab) => void;
  projectFiles: ProjectFile[];
  activeFile: string;
  onSelectFile: (path: string) => void;
  codeEditor: ReactNode;
  blueprintData: ComponentBlueprint | null;
  useLocalOllama: boolean;
  onUseLocalOllamaChange: (enabled: boolean) => void;
  onOllamaUpgrade: () => void;
  generationModelId: GenerationModelId;
  onGenerationModelChange: (id: GenerationModelId) => void;
  isSandboxAtLimit: boolean;
  canImportGooglePlaces: boolean;
  canUseCompetitorIntel: boolean;
  canUseSocialProof: boolean;
  importedBusinessName: string | null;
  onGooglePlacesImport: (
    business: GooglePlacesBusiness,
    context: GooglePlacesProjectContext
  ) => void;
  onBuildFromFigmaScreenshot: (combinedPrompt: string) => void;
  seoSettings: import('@/lib/seo-types').ProjectSeoSettings;
  onSeoChange: (settings: import('@/lib/seo-types').ProjectSeoSettings) => void;
  activeProjectId: string | null;
  onSaveSeo: () => Promise<void>;
  onGenerateSeo: () => Promise<void>;
  seoSaving: boolean;
  seoGenerating: boolean;
  seoMessage?: string;
  generatedCode: string;
  onIntegrationAdded: (code: string, message: string, creditsRemaining?: number) => void;
  onIntegrationStatus?: (message: string) => void;
  onOpenHistory?: () => void;
  versionHistoryOpen?: boolean;
  promptSuggestions?: string[];
  editingPageLabel?: string;
  onAddPage?: (name: string) => void;
  onRenamePage?: (path: string, newName: string) => void;
  onDeletePage?: (path: string) => void;
  canAddPage?: boolean;
  /** Full App: add src/pages/* + wire into router. */
  onAddFullAppPage?: (name: string) => void;
  onRunExportAudit?: () => void;
};

function ProjectPageTabs({
  projectFiles,
  activeFile,
  onSelectFile,
}: {
  projectFiles: ProjectFile[];
  activeFile: string;
  onSelectFile: (path: string) => void;
}) {
  // Simple mode only — HTML pages. (Full App uses BuilderFullAppPageNav.)
  const pages = projectFiles.filter((f) => /\.html?$/i.test(f.path));
  if (pages.length <= 1) return null;

  return (
    <div className="flex items-center gap-1 min-w-0 overflow-x-auto max-w-[min(50vw,420px)] scrollbar-thin">
      {pages.map((file) => {
        const label =
          file.path.replace(/^pages\//, '').replace(/\.html?$/i, '') || file.path;
        const display =
          label === 'index' ? 'Home' : label.replace(/[-_]/g, ' ');
        const active = file.path === activeFile;
        return (
          <button
            key={file.path}
            type="button"
            onClick={() => onSelectFile(file.path)}
            className={`shrink-0 px-2.5 py-1 text-[10px] font-medium rounded-md border transition-colors truncate max-w-[120px] ${
              active
                ? 'border-[var(--copper-primary)] bg-[var(--copper-primary)]/15 text-[var(--copper-melt)]'
                : 'border-transparent text-nisk-muted hover:text-[var(--foreground)] hover:bg-[var(--surface)]'
            }`}
            title={file.path}
          >
            {display}
          </button>
        );
      })}
    </div>
  );
}

function CanvasHeader({
  canAct,
  isExporting,
  mobileExporting,
  canPwa,
  canVisualEdit,
  visualEditMode,
  inspectMode,
  cloudCreditsRemaining,
  onSave,
  onExportZip,
  onMobileExport,
  onDeployLive,
  onToggleVisualEdit,
  onToggleInspect,
  onRestoreZip,
  onOpenInspector,
  inspectorOpen,
  inspectorTab,
  onFocusPreview,
  onOpenCodeView,
  onToggleFullscreen,
  showViewToggle = false,
  onOpenHistory,
  versionHistoryOpen,
  previewDevice = 'desktop',
  onPreviewDeviceChange,
  previewNav,
  previewConsole,
  canShareSocial = false,
  onOpenSocialPublisher,
  onRunExportAudit,
  onOpenProjectSettings,
  projectFiles = [],
  activeFile = '',
  onSelectFile,
  isFullAppMode = false,
}: {
  canAct: boolean;
  isExporting: boolean;
  mobileExporting: boolean;
  canPwa: boolean;
  canVisualEdit: boolean;
  visualEditMode: boolean;
  inspectMode: boolean;
  cloudCreditsRemaining: number;
  onSave: () => void;
  onExportZip: () => void;
  onMobileExport: () => void;
  onDeployLive: () => void;
  onToggleVisualEdit: () => void;
  onToggleInspect: () => void;
  onRestoreZip: (file: File) => Promise<void>;
  onOpenInspector: () => void;
  inspectorOpen: boolean;
  inspectorTab?: InspectorTab;
  onFocusPreview?: () => void;
  onOpenCodeView?: () => void;
  onToggleFullscreen?: () => void;
  showViewToggle?: boolean;
  onOpenHistory?: () => void;
  versionHistoryOpen?: boolean;
  previewDevice?: PreviewDevice;
  onPreviewDeviceChange?: (device: PreviewDevice) => void;
  previewNav?: {
    canGoBack: boolean;
    canGoForward: boolean;
    onBack: () => void;
    onForward: () => void;
    onReload: () => void;
  };
  previewConsole?: {
    open: boolean;
    onToggle: () => void;
    errorCount: number;
  };
  canShareSocial?: boolean;
  onOpenSocialPublisher?: () => void;
  onRunExportAudit?: () => void;
  onOpenProjectSettings?: () => void;
  projectFiles?: ProjectFile[];
  activeFile?: string;
  onSelectFile?: (path: string) => void;
  isFullAppMode?: boolean;
}) {
  const codeViewActive = inspectorOpen && inspectorTab === 'code';
  const routeCount = isFullAppMode ? listFullAppRoutePages(projectFiles).length : 0;

  return (
    <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-nisk builder-canvas-header">
      <div className="flex items-center gap-2 min-w-0">
        {showViewToggle && onFocusPreview && onOpenCodeView && (
          <div className="flex gap-0.5 p-0.5 rounded-lg bg-[var(--surface)] border border-nisk">
            <button
              type="button"
              onClick={onFocusPreview}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                !codeViewActive
                  ? 'bg-[var(--card-bg)] text-[var(--copper-melt)]'
                  : 'text-nisk-muted hover:text-[var(--foreground)]'
              }`}
            >
              Preview
            </button>
            <button
              type="button"
              onClick={onOpenCodeView}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                codeViewActive
                  ? 'bg-[var(--card-bg)] text-[var(--copper-melt)]'
                  : 'text-nisk-muted hover:text-[var(--foreground)]'
              }`}
            >
              Code
            </button>
          </div>
        )}
        {previewNav && (
          <PreviewBrowserChrome
            canGoBack={previewNav.canGoBack}
            canGoForward={previewNav.canGoForward}
            onBack={previewNav.onBack}
            onForward={previewNav.onForward}
            onReload={previewNav.onReload}
          />
        )}
        {previewConsole && (
          <button
            type="button"
            onClick={previewConsole.onToggle}
            className={`relative shrink-0 p-1.5 rounded-lg border transition-colors ${
              previewConsole.open
                ? 'bg-[var(--surface-elevated)] border-[var(--border)] text-[var(--copper-melt)]'
                : 'bg-[var(--code-bg)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]'
            }`}
            title={previewConsole.open ? 'Hide console' : 'Show console'}
            aria-label={previewConsole.open ? 'Hide preview console' : 'Show preview console'}
            aria-pressed={previewConsole.open}
          >
            <Terminal className="w-4 h-4" strokeWidth={1.75} aria-hidden />
            {previewConsole.errorCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-white text-[9px] font-bold leading-[14px] text-center">
                {previewConsole.errorCount > 99 ? '99+' : previewConsole.errorCount}
              </span>
            )}
          </button>
        )}
        {onPreviewDeviceChange && (
          <div className="hidden sm:block">
            <PreviewDeviceSwitcher device={previewDevice} onChange={onPreviewDeviceChange} />
          </div>
        )}
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--copper-primary)] status-dot-active shrink-0 hidden sm:block" />
        <span className="text-xs font-medium text-nisk-muted hidden lg:inline">
          {isFullAppMode ? 'Full App preview' : 'Live preview'}
        </span>
        {isFullAppMode && routeCount > 0 && (
          <span className="text-[10px] text-nisk-muted hidden md:inline tabular-nums">
            {routeCount} route{routeCount === 1 ? '' : 's'}
          </span>
        )}
        {!isFullAppMode && onSelectFile && (
          <ProjectPageTabs
            projectFiles={projectFiles}
            activeFile={activeFile}
            onSelectFile={onSelectFile}
          />
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {onOpenProjectSettings && (
          <button
            type="button"
            onClick={onOpenProjectSettings}
            className="btn-secondary px-2.5 py-1.5 text-xs rounded-lg inline-flex items-center gap-1"
            title={
              isFullAppMode
                ? 'Project settings — AI, credits (SEO/integrations limited in Full App)'
                : 'Project settings — SEO, integrations, blueprint, AI'
            }
          >
            <span aria-hidden>⚙️</span>
            <span className="hidden sm:inline">Settings</span>
          </button>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={!canAct}
          className="btn-primary px-2.5 py-1.5 text-xs rounded-lg disabled:opacity-50"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onDeployLive}
          disabled={!canAct}
          className="btn-secondary px-2.5 py-1.5 text-xs rounded-lg hidden sm:inline-flex disabled:opacity-50"
          title="Deploy live preview"
        >
          Deploy
        </button>
        <span className="text-[10px] text-nisk-muted tabular-nums hidden md:inline">
          {cloudCreditsRemaining} cr
        </span>
        <BuilderActionsMenu
          canAct={canAct}
          isExporting={isExporting}
          mobileExporting={mobileExporting}
          canPwa={canPwa}
          canVisualEdit={canVisualEdit}
          visualEditMode={visualEditMode}
          inspectMode={inspectMode}
          onSave={onSave}
          onExportZip={onExportZip}
          onMobileExport={onMobileExport}
          onDeployLive={onDeployLive}
          onToggleVisualEdit={onToggleVisualEdit}
          onToggleInspect={onToggleInspect}
          onRestoreZip={onRestoreZip}
          onOpenInspector={onOpenInspector}
          inspectorOpen={inspectorOpen}
          onToggleFullscreen={onToggleFullscreen}
          onOpenHistory={onOpenHistory}
          versionHistoryOpen={versionHistoryOpen}
          previewDevice={previewDevice}
          onPreviewDeviceChange={onPreviewDeviceChange}
          canShareSocial={canShareSocial}
          onOpenSocialPublisher={onOpenSocialPublisher}
          onRunExportAudit={onRunExportAudit}
        />
      </div>
    </div>
  );
}

function PreviewIframe({
  previewHtml,
  placeholderPreview,
  previewFrameClass,
  reloadKey = 0,
}: {
  previewHtml: string;
  placeholderPreview: string;
  previewFrameClass: string;
  reloadKey?: number;
}) {
  const doc = previewHtml || placeholderPreview;
  return (
    <iframe
      key={`${reloadKey}-${doc.length}-${doc.slice(0, 48)}`}
      srcDoc={doc}
      title="Live Preview"
      className={`${previewFrameClass} border-0 bg-white`}
      sandbox={BUILDER_PREVIEW_SANDBOX}
      referrerPolicy="no-referrer"
    />
  );
}

function ShareThisBuildFab({
  visible,
  onOpen,
}: {
  visible: boolean;
  onOpen?: () => void;
}) {
  if (!visible || !onOpen) return null;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="hidden md:block absolute bottom-4 right-4 z-[12] px-4 py-2.5 rounded-full bg-gradient-to-r from-[var(--copper-primary)] to-[var(--copper-melt)] text-white text-xs font-semibold shadow-lg hover:opacity-90 transition-opacity"
      aria-label="Share this build to social media"
    >
      Share This Build
    </button>
  );
}

function CreditsBar({
  remaining,
  allowance,
  tier,
}: {
  remaining: number;
  allowance: number;
  tier: string;
}) {
  const pct = creditsBarPercent(remaining, allowance);
  const label = formatCreditsRatio(remaining, allowance);

  return (
    <div className="shrink-0 px-4 py-3 border-t border-nisk bg-nisk-card/50">
      <div className="flex justify-between items-center mb-1.5">
        <span className="text-[10px] text-nisk-muted uppercase tracking-wider">Cloud credits</span>
        <span className="text-xs font-medium text-[var(--accent-cyan)]">
          {allowance > 0 || remaining > 0 ? label : 'Sandbox'}
        </span>
      </div>
      {allowance > 0 || remaining > 0 ? (
        <div className="w-full bg-nisk rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-gradient-brand h-1.5 rounded-full transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <p className="text-[10px] text-nisk-muted">
          Local preview · <Link href="/pricing" className="text-[var(--primary)] hover:underline">Upgrade for cloud AI</Link>
        </p>
      )}
      <p className="text-[10px] text-nisk-muted mt-1.5 capitalize">{tier.replace('_', ' ')} plan</p>
    </div>
  );
}

function RecentProjectsList({
  projects,
  onLoad,
  onOpenAll,
  compact = false,
}: {
  projects: RecentProject[];
  onLoad: (project: RecentProject) => void;
  onOpenAll: () => void;
  compact?: boolean;
}) {
  if (projects.length === 0) return null;

  return (
    <div className={compact ? '' : 'shrink-0 px-4 py-3 border-t border-nisk max-h-40 overflow-y-auto'}>
      {!compact && (
        <div className="flex items-center justify-between mb-2">
          <p className="text-[10px] uppercase tracking-wider text-nisk-muted">Recent projects</p>
          <button
            type="button"
            onClick={onOpenAll}
            className="text-[10px] text-[var(--accent-cyan)] hover:underline"
          >
            View all
          </button>
        </div>
      )}
      <ul className="space-y-1">
        {projects.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onLoad(p)}
              className="w-full text-left px-2.5 py-2 rounded-lg bg-nisk-surface border border-nisk hover:border-[var(--primary)]/40 transition-colors"
            >
              <p className="text-xs text-white truncate">{p.title}</p>
              <p className="text-[10px] text-nisk-muted">{new Date(p.created_at).toLocaleDateString()}</p>
            </button>
          </li>
        ))}
      </ul>
      {compact ? (
        <button
          type="button"
          onClick={onOpenAll}
          className="w-full text-center text-[10px] text-[var(--accent-cyan)] hover:underline mt-2"
        >
          View all projects
        </button>
      ) : (
        <Link
          href="/dashboard"
          className="block text-center text-[10px] text-nisk-muted hover:text-[var(--accent-cyan)] mt-2"
        >
          Open dashboard →
        </Link>
      )}
    </div>
  );
}

function ChatPanelContent({
  userId,
  savedProjectsCount,
  projectLimit,
  isSandboxAtLimit,
  onNewProject,
  recentProjects,
  onLoadRecentProject,
  onOpenAllProjects,
  cloudCreditsRemaining,
  cloudCreditsAllowance,
  subscriptionTier,
  subscriptionStatus,
  platformOwnerBypass = false,
  prompt,
  onPromptChange,
  onGenerate,
  promptAutosaveEnabled,
  onPromptAutosaveChange,
  isGenerating,
  statusMessage,
  activityLog = [],
  streamingCode,
  streamingNarration,
  streamingSteps = [],
  builderTurns = [],
  onReuseBuilderTurnPrompt,
    planMode,
    onPlanModeChange,
    outputMode = 'simple',
    onOutputModeChange,
    promptSuggestions = [],
  editingPageLabel,
  promptHeightPx,
  onPromptHeightChange,
  canImportGooglePlaces,
  canUseCompetitorIntel,
  canUseSocialProof,
  importedBusinessName,
  onGooglePlacesImport,
  onBuildFromFigmaScreenshot,
  activeProjectId,
  useLocalOllama,
  onUseLocalOllamaChange,
  onOllamaUpgrade,
  generationModelId,
  onGenerationModelChange,
  onRestoreZip,
  googlePlacesRef,
}: {
  userId?: string;
  savedProjectsCount: number;
  projectLimit: number;
  isSandboxAtLimit: boolean;
  onNewProject: () => void;
  recentProjects: RecentProject[];
  onLoadRecentProject: (project: RecentProject) => void;
  onOpenAllProjects: () => void;
  cloudCreditsRemaining: number;
  cloudCreditsAllowance: number;
  subscriptionTier: string;
  subscriptionStatus: string;
  platformOwnerBypass?: boolean;
  prompt: string;
  onPromptChange: (v: string) => void;
  onGenerate: () => void;
  promptAutosaveEnabled?: boolean;
  onPromptAutosaveChange?: (enabled: boolean) => void;
  isGenerating: boolean;
  statusMessage: string;
  activityLog?: string[];
  streamingCode?: string;
  streamingNarration?: string;
  streamingSteps?: Array<{ id: string; label: string; source: string }>;
  builderTurns?: BuilderTurn[];
  onReuseBuilderTurnPrompt?: (prompt: string) => void;
  planMode: boolean;
  onPlanModeChange: (v: boolean) => void;
  outputMode?: 'simple' | 'full-app';
  onOutputModeChange?: (mode: 'simple' | 'full-app') => void;
  promptSuggestions?: string[];
  editingPageLabel?: string;
  promptHeightPx: number;
  onPromptHeightChange: (px: number) => void;
  canImportGooglePlaces: boolean;
  canUseCompetitorIntel: boolean;
  canUseSocialProof: boolean;
  importedBusinessName: string | null;
  onGooglePlacesImport: (
    business: GooglePlacesBusiness,
    context: GooglePlacesProjectContext
  ) => void;
  onBuildFromFigmaScreenshot: (combinedPrompt: string) => void;
  activeProjectId: string | null;
  useLocalOllama: boolean;
  onUseLocalOllamaChange: (enabled: boolean) => void;
  onOllamaUpgrade: () => void;
  generationModelId: GenerationModelId;
  onGenerationModelChange: (id: GenerationModelId) => void;
  onRestoreZip: (file: File) => Promise<void>;
  googlePlacesRef: RefObject<GooglePlacesImportHandle | null>;
}) {
  return (
    <>
      <div className="shrink-0 px-3 py-2.5 border-b border-nisk">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-[var(--foreground)]">AI Builder</p>
          <BuilderHeaderMenu
            onNewProject={onNewProject}
            onOpenProjects={onOpenAllProjects}
            projectCount={recentProjects.length}
          />
        </div>
        {userId && (
          <div className="mt-1.5">
            <ProjectLimitBadge userId={userId} currentCount={savedProjectsCount} platformOwnerBypass={platformOwnerBypass} />
          </div>
        )}
      </div>

      {isSandboxAtLimit && (
        <p className="shrink-0 px-3 py-1.5 text-[10px] text-[var(--copper-melt)] border-b border-nisk/50">
          Limit {savedProjectsCount}/{projectLimit}.{' '}
          <Link href="/pricing" className="underline">Upgrade</Link>
        </p>
      )}

      <div className="builder-chat-scroll flex-1 min-h-0">
        {importedBusinessName && (
          <div className="mx-3 mt-2 px-3 py-2 rounded-lg border border-[var(--copper-primary)]/30 bg-[var(--copper-primary)]/10">
            <p className="text-[10px] text-[var(--copper-melt)] font-medium">
              📍 {importedBusinessName}
            </p>
          </div>
        )}
        <BuilderTurnHistory
          turns={builderTurns}
          onReusePrompt={onReuseBuilderTurnPrompt ?? onPromptChange}
        />
        <GenerationActivityPanel
          activityLog={activityLog}
          streamingSteps={streamingSteps}
          streamingNarration={streamingNarration}
          streamingLine={
            isGenerating && streamingSteps.length === 0 && !streamingNarration
              ? statusMessage
              : undefined
          }
          streamingCode={streamingCode}
          isGenerating={isGenerating}
          planMode={planMode}
        />
      </div>

      <PromptSuggestionRow
        suggestions={
          (promptSuggestions.length > 0
            ? promptSuggestions
            : PROMPT_SUGGESTIONS
          ).slice(0, PROMPT_SUGGESTION_COUNT)
        }
        onPick={onPromptChange}
      />

      <div className="builder-prompt-dock">
        <PromptHeightDragHandle
          onResize={(delta) => {
            const next = Math.min(
              PROMPT_HEIGHT_MAX,
              Math.max(PROMPT_HEIGHT_MIN, promptHeightPx + delta)
            );
            if (next !== promptHeightPx) {
              setBuilderPromptHeightPx(next);
              onPromptHeightChange(next);
            }
          }}
        />
        <div className="min-h-0 flex-1 flex flex-col overflow-hidden">
        <PromptBar
          variant="cursor"
          externalChrome
          prompt={prompt}
          onChange={onPromptChange}
          onGenerate={onGenerate}
          onBuildFromFigmaScreenshot={onBuildFromFigmaScreenshot}
          onUploadZip={(file) => void onRestoreZip(file)}
          onOpenGooglePlaces={() => googlePlacesRef.current?.open()}
          projectId={activeProjectId}
          isGenerating={isGenerating}
          statusMessage={statusMessage}
          promptRows={Math.max(3, Math.round(promptHeightPx / 28))}
          promptMinHeight={promptHeightPx}
          editingPageLabel={editingPageLabel}
          planMode={planMode}
          onPlanModeChange={onPlanModeChange}
          outputMode={outputMode}
          onOutputModeChange={onOutputModeChange}
          promptAutosaveEnabled={promptAutosaveEnabled}
          onPromptAutosaveChange={onPromptAutosaveChange}
          subscriptionTier={subscriptionTier}
          subscriptionStatus={subscriptionStatus}
          platformOwnerBypass={platformOwnerBypass}
          useLocalOllama={useLocalOllama}
          onUseLocalOllamaChange={onUseLocalOllamaChange}
          onProviderUpgrade={onOllamaUpgrade}
          generationModelId={generationModelId}
          onGenerationModelChange={onGenerationModelChange}
          cloudCreditsRemaining={cloudCreditsRemaining}
          cloudCreditsAllowance={cloudCreditsAllowance}
        />
        </div>
        <div className="px-3 pb-2 flex items-center justify-between text-[10px] text-nisk-muted shrink-0">
          <span className="capitalize">{subscriptionTier.replace('_', ' ')}</span>
          {cloudCreditsAllowance > 0 || cloudCreditsRemaining > 0 ? (
            <Link href="/settings?tab=billing" className="text-[var(--copper-melt)] hover:underline">
              Billing
            </Link>
          ) : (
            <Link href="/pricing" className="text-[var(--copper-melt)] hover:underline">
              Upgrade
            </Link>
          )}
        </div>
      </div>

      <GooglePlacesImport
        ref={googlePlacesRef}
        canImport={canImportGooglePlaces}
        canUseCompetitorIntel={canUseCompetitorIntel}
        canUseSocialProof={canUseSocialProof}
        onImport={onGooglePlacesImport}
      />
    </>
  );
}

export default function BuilderWorkspaceLayout(props: BuilderWorkspaceLayoutProps) {
  const {
    userId,
    subscriptionTier,
    subscriptionStatus,
    platformOwnerBypass = false,
    cloudCreditsRemaining,
    cloudCreditsAllowance,
    recentProjects,
    onNewProject,
    onLoadRecentProject,
    onOpenAllProjects,
    projectLimit,
    savedProjectsCount,
    canAct,
    canPwa,
    canVisualEdit,
    canVisualEditFull,
    canUseLocalOllama: canUseLocal,
    prompt,
    onPromptChange,
    onGenerate,
    promptAutosaveEnabled,
    onPromptAutosaveChange,
    isGenerating,
    statusMessage,
    activityLog = [],
    streamingCode,
    streamingNarration,
    streamingSteps = [],
    builderTurns = [],
    onReuseBuilderTurnPrompt,
    planMode,
    onPlanModeChange,
    outputMode = 'simple',
    onOutputModeChange,
    fullAppBackendEnv = null,
    onFullAppBackendChange,
    previewHtml,
    placeholderPreview,
    previewFrameClass,
    previewDevice = 'desktop',
    onPreviewDeviceChange,
    canShareSocial = false,
    onOpenSocialPublisher,
    onRunExportAudit,
    visualEditMode,
    visualMobilePreview,
    selectedVisualElement,
    stylePanel,
    visualEditApplying,
    visualEditHistoryLength,
    hasAiOriginal,
    inspectMode,
    inspectTarget,
    onToggleVisualEdit,
    onToggleMobilePreview,
    onVisualUndo,
    onVisualReset,
    onStyleChange,
    onToggleInspect,
    onClearInspectTarget,
    onTargetedEdit,
    onSave,
    onExportZip,
    onMobileExport,
    onDeployLive,
    isExporting,
    mobileExporting,
    isDraggingZip,
    onDragOver,
    onDragLeave,
    onDrop,
    mobileTab,
    onMobileTabChange,
    inspectorOpen,
    onInspectorOpenChange,
    inspectorTab,
    onInspectorTabChange,
    projectSettingsOpen,
    onProjectSettingsOpenChange,
    projectSettingsTab,
    onProjectSettingsTabChange,
    projectFiles,
    activeFile,
    onSelectFile,
    codeEditor,
    blueprintData,
    useLocalOllama,
    onUseLocalOllamaChange,
    onOllamaUpgrade,
    generationModelId,
    onGenerationModelChange,
    isSandboxAtLimit,
    canImportGooglePlaces,
    canUseCompetitorIntel,
    canUseSocialProof,
    importedBusinessName,
    onGooglePlacesImport,
    onBuildFromFigmaScreenshot,
    seoSettings,
    onSeoChange,
    activeProjectId,
    onSaveSeo,
    onGenerateSeo,
    seoSaving,
    seoGenerating,
    seoMessage,
    generatedCode,
    onIntegrationAdded,
    onIntegrationStatus,
    onOpenHistory,
    versionHistoryOpen,
    promptSuggestions = [],
    editingPageLabel,
    onAddPage,
    onRenamePage,
    onDeletePage,
    canAddPage = true,
    onAddFullAppPage,
  } = props;

  const showStylesTab = visualEditMode && !!selectedVisualElement && outputMode !== 'full-app';
  const isFullAppMode = outputMode === 'full-app';
  /** Visual edit / inspect are HTML-DOM tools — not applicable to React Full App yet. */
  const visualEditEnabled = canVisualEdit && !isFullAppMode;
  const visualEditFullEnabled = canVisualEditFull && !isFullAppMode;

  const {
    displayHtml: previewDisplayHtml,
    reloadKey: htmlPreviewReloadKey,
    canGoBack: htmlCanGoBack,
    canGoForward: htmlCanGoForward,
    goBack: htmlGoBack,
    goForward: htmlGoForward,
    reload: htmlReload,
  } = usePreviewHistory(isFullAppMode ? '' : previewHtml, isGenerating);

  const [fullAppReloadKey, setFullAppReloadKey] = useState(0);
  const [fullAppNav, setFullAppNav] = useState({
    canGoBack: false,
    canGoForward: false,
    goBack: () => {},
    goForward: () => {},
    goToPath: (_path: string) => {},
  });
  /** Imperative preview navigation — nonce forces re-send for same path. */
  const [fullAppNavigateRequest, setFullAppNavigateRequest] = useState<{
    path: string;
    nonce: number;
  } | null>(null);

  const handleFullAppNavChange = useCallback(
    (nav: {
      canGoBack: boolean;
      canGoForward: boolean;
      goBack: () => void;
      goForward: () => void;
      goToPath: (path: string) => void;
    }) => {
      setFullAppNav(nav);
    },
    []
  );

  const handleFullAppRouteSelect = useCallback(
    (page: FullAppRoutePage) => {
      onSelectFile(page.filePath);
      setFullAppNavigateRequest((prev) => ({
        path: page.routePath,
        nonce: (prev?.nonce ?? 0) + 1,
      }));
    },
    [onSelectFile]
  );

  const previewReloadKey = isFullAppMode ? fullAppReloadKey : htmlPreviewReloadKey;

  const previewNav = isFullAppMode
    ? {
        canGoBack: fullAppNav.canGoBack,
        canGoForward: fullAppNav.canGoForward,
        onBack: fullAppNav.goBack,
        onForward: fullAppNav.goForward,
        onReload: () => setFullAppReloadKey((k) => k + 1),
      }
    : {
        canGoBack: htmlCanGoBack,
        canGoForward: htmlCanGoForward,
        onBack: htmlGoBack,
        onForward: htmlGoForward,
        onReload: htmlReload,
      };

  const [consoleOpen, setConsoleOpen] = useState(false);
  const {
    entries: consoleEntries,
    clear: clearConsole,
    errorCount: consoleErrorCount,
  } = usePreviewConsole(previewReloadKey, isGenerating);

  const previewConsoleControls = {
    open: consoleOpen,
    onToggle: () => setConsoleOpen((v) => !v),
    errorCount: consoleErrorCount,
  };

  // Mobile + desktop layouts both exist in the DOM (md:hidden / hidden md:flex).
  // Only mount one live preview iframe — otherwise both postMessage console events → duplicates.
  const [isMdUp, setIsMdUp] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsMdUp(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const openProjectSettings = (tab?: ProjectSettingsTab) => {
    onProjectSettingsTabChange(tab ?? (isFullAppMode ? 'backend' : 'seo'));
    onProjectSettingsOpenChange(true);
  };

  const previewFullscreenRef = useRef<HTMLDivElement>(null);
  const mobilePreviewFullscreenRef = useRef<HTMLDivElement>(null);
  const googlePlacesRef = useRef<GooglePlacesImportHandle>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [chatWidthPxState, setChatWidthPxState] = useState(340);
  const [promptHeightPx, setPromptHeightPx] = useState(140);

  useEffect(() => {
    setChatWidthPxState(getBuilderChatWidthPx());
    setPromptHeightPx(getBuilderPromptHeightPx());
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty('--builder-chat-width', `${chatWidthPxState}px`);
  }, [chatWidthPxState]);

  const handleChatWidthResize = (delta: number) => {
    setChatWidthPxState((current) => {
      const next = Math.min(CHAT_WIDTH_MAX, Math.max(CHAT_WIDTH_MIN, current + delta));
      setBuilderChatWidthPx(next);
      return next;
    });
  };

  const handleFocusPreview = () => {
    onInspectorOpenChange(false);
  };

  const handleOpenCodeView = () => {
    onInspectorOpenChange(true);
    onInspectorTabChange('code');
  };

  const chatPanel = (
    <ChatPanelContent
      userId={userId}
      savedProjectsCount={savedProjectsCount}
      projectLimit={projectLimit}
      isSandboxAtLimit={isSandboxAtLimit}
      onNewProject={onNewProject}
      recentProjects={recentProjects}
      onLoadRecentProject={onLoadRecentProject}
      onOpenAllProjects={onOpenAllProjects}
      cloudCreditsRemaining={cloudCreditsRemaining}
      cloudCreditsAllowance={cloudCreditsAllowance}
      subscriptionTier={subscriptionTier}
      subscriptionStatus={subscriptionStatus}
      platformOwnerBypass={platformOwnerBypass}
      prompt={prompt}
      onPromptChange={onPromptChange}
      onGenerate={onGenerate}
      promptAutosaveEnabled={promptAutosaveEnabled}
      onPromptAutosaveChange={onPromptAutosaveChange}
      isGenerating={isGenerating}
      statusMessage={statusMessage}
      activityLog={activityLog}
      streamingCode={streamingCode}
      streamingNarration={streamingNarration}
      streamingSteps={streamingSteps}
      builderTurns={builderTurns}
      onReuseBuilderTurnPrompt={onReuseBuilderTurnPrompt}
      planMode={planMode}
      onPlanModeChange={onPlanModeChange}
      outputMode={outputMode}
      onOutputModeChange={onOutputModeChange}
      promptSuggestions={promptSuggestions}
      editingPageLabel={editingPageLabel}
      promptHeightPx={promptHeightPx}
      onPromptHeightChange={setPromptHeightPx}
      canImportGooglePlaces={canImportGooglePlaces}
      canUseCompetitorIntel={canUseCompetitorIntel}
      canUseSocialProof={canUseSocialProof}
      importedBusinessName={importedBusinessName}
      onGooglePlacesImport={onGooglePlacesImport}
      onBuildFromFigmaScreenshot={onBuildFromFigmaScreenshot}
      activeProjectId={activeProjectId}
      useLocalOllama={useLocalOllama}
      onUseLocalOllamaChange={onUseLocalOllamaChange}
      onOllamaUpgrade={onOllamaUpgrade}
      generationModelId={generationModelId}
      onGenerationModelChange={onGenerationModelChange}
      onRestoreZip={props.onRestoreZip}
      googlePlacesRef={googlePlacesRef}
    />
  );

  // Fresh element trees for mobile vs desktop — never reuse one React element in two
  // CSS-toggled parents (that previously stacked both UIs when .builder-workspace
  // forced display:flex over Tailwind `hidden`).
  const mobileChatPanel = (
    <ChatPanelContent
      userId={userId}
      savedProjectsCount={savedProjectsCount}
      projectLimit={projectLimit}
      isSandboxAtLimit={isSandboxAtLimit}
      onNewProject={onNewProject}
      recentProjects={recentProjects}
      onLoadRecentProject={onLoadRecentProject}
      onOpenAllProjects={onOpenAllProjects}
      cloudCreditsRemaining={cloudCreditsRemaining}
      cloudCreditsAllowance={cloudCreditsAllowance}
      subscriptionTier={subscriptionTier}
      subscriptionStatus={subscriptionStatus}
      platformOwnerBypass={platformOwnerBypass}
      prompt={prompt}
      onPromptChange={onPromptChange}
      onGenerate={onGenerate}
      promptAutosaveEnabled={promptAutosaveEnabled}
      onPromptAutosaveChange={onPromptAutosaveChange}
      isGenerating={isGenerating}
      statusMessage={statusMessage}
      activityLog={activityLog}
      streamingCode={streamingCode}
      streamingNarration={streamingNarration}
      streamingSteps={streamingSteps}
      builderTurns={builderTurns}
      onReuseBuilderTurnPrompt={onReuseBuilderTurnPrompt}
      planMode={planMode}
      onPlanModeChange={onPlanModeChange}
      outputMode={outputMode}
      onOutputModeChange={onOutputModeChange}
      promptSuggestions={promptSuggestions}
      editingPageLabel={editingPageLabel}
      promptHeightPx={Math.min(promptHeightPx, 120)}
      onPromptHeightChange={setPromptHeightPx}
      canImportGooglePlaces={canImportGooglePlaces}
      canUseCompetitorIntel={canUseCompetitorIntel}
      canUseSocialProof={canUseSocialProof}
      importedBusinessName={importedBusinessName}
      onGooglePlacesImport={onGooglePlacesImport}
      onBuildFromFigmaScreenshot={onBuildFromFigmaScreenshot}
      activeProjectId={activeProjectId}
      useLocalOllama={useLocalOllama}
      onUseLocalOllamaChange={onUseLocalOllamaChange}
      onOllamaUpgrade={onOllamaUpgrade}
      generationModelId={generationModelId}
      onGenerationModelChange={onGenerationModelChange}
      onRestoreZip={props.onRestoreZip}
      googlePlacesRef={googlePlacesRef}
    />
  );

  const visualToolbar = (
    <VisualEditorToolbar
      editMode={visualEditMode}
      onToggleEditMode={onToggleVisualEdit}
      canUseEditor={visualEditEnabled}
      mobilePreview={visualMobilePreview}
      onToggleMobilePreview={onToggleMobilePreview}
      showMobileToggle={visualEditFullEnabled}
      showUndoReset={visualEditFullEnabled}
      onUndo={onVisualUndo}
      onReset={onVisualReset}
      canUndo={visualEditHistoryLength > 0}
      canReset={hasAiOriginal}
      selectedLabel={selectedVisualElement?.breadcrumb.join(' > ')}
      hideEditToggle
    />
  );

  const togglePreviewFullscreen = () => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const el = isMobile ? mobilePreviewFullscreenRef.current : previewFullscreenRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  useEffect(() => {
    const isTyping = (el: EventTarget | null) => {
      if (!el || !(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canAct) onSave();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        onInspectorOpenChange(!inspectorOpen);
      }
      if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        togglePreviewFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canAct, inspectorOpen, onInspectorOpenChange, onSave]);

  const inspector = (
    <BuilderInspectorPanel
      open={inspectorOpen}
      tab={inspectorTab}
      onTabChange={onInspectorTabChange}
      onClose={() => onInspectorOpenChange(false)}
      projectFiles={projectFiles}
      activeFile={activeFile}
      onSelectFile={onSelectFile}
      codeEditor={codeEditor}
      showStylesTab={showStylesTab}
      selectedVisualElement={selectedVisualElement}
      stylePanel={stylePanel}
      onStyleChange={onStyleChange}
      visualMobilePreview={visualMobilePreview}
      showMobileStyleControls={visualEditFullEnabled}
      visualEditApplying={visualEditApplying}
    />
  );

  const projectSettingsDrawer = (
    <BuilderProjectSettingsDrawer
      open={projectSettingsOpen}
      tab={projectSettingsTab}
      onTabChange={onProjectSettingsTabChange}
      onClose={() => onProjectSettingsOpenChange(false)}
      blueprintData={blueprintData}
      subscriptionTier={subscriptionTier}
      subscriptionStatus={subscriptionStatus}
      useLocalOllama={useLocalOllama}
      onUseLocalOllamaChange={onUseLocalOllamaChange}
      onOllamaUpgrade={onOllamaUpgrade}
      userId={userId}
      canUseLocalOllama={canUseLocal}
      seoSettings={seoSettings}
      onSeoChange={onSeoChange}
      activeProjectId={activeProjectId}
      onSaveSeo={onSaveSeo}
      onGenerateSeo={onGenerateSeo}
      seoSaving={seoSaving}
      seoGenerating={seoGenerating}
      seoMessage={seoMessage}
      generatedCode={generatedCode}
      onIntegrationAdded={onIntegrationAdded}
      onIntegrationStatus={onIntegrationStatus}
      outputMode={outputMode}
      onFullAppBackendChange={onFullAppBackendChange}
    />
  );

  return (
    <div
      className={`flex-1 min-h-0 flex flex-col relative ${isDraggingZip ? 'ring-2 ring-[var(--accent-cyan)] ring-inset' : ''}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <InspectPicker
        active={inspectMode}
        onToggle={onToggleInspect}
        target={inspectTarget}
        onClearTarget={onClearInspectTarget}
        onSubmit={onTargetedEdit}
        isGenerating={isGenerating}
        hideToggle
      />
      {isDraggingZip && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-sm pointer-events-none">
          <p className="text-[var(--accent-cyan)] font-medium">Drop NiskBuild ZIP to restore project</p>
        </div>
      )}

      {/* Mobile: tabbed workspace */}
      <div className="flex-1 min-h-0 flex flex-col md:hidden">
        <div className="shrink-0 flex border-b border-nisk bg-nisk-card">
          {(['chat', 'preview', 'inspector'] as MobileTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => onMobileTabChange(tab)}
              className={`flex-1 py-2.5 text-xs font-medium capitalize transition-colors ${
                mobileTab === tab
                  ? 'text-[var(--primary)] border-b-2 border-[var(--primary)] bg-[var(--primary)]/5'
                  : 'text-nisk-muted'
              }`}
            >
              {tab === 'chat' ? '💬 Chat' : tab === 'preview' ? '👁️ Preview' : '◧ Inspector'}
            </button>
          ))}
        </div>

        {mobileTab === 'chat' && (
          <aside className="builder-chat-panel theme-parchment w-full flex-1 min-h-0 border-r-0 flex flex-col">
            {mobileChatPanel}
          </aside>
        )}

        {mobileTab === 'preview' && (
          <main className="builder-preview-panel theme-parchment flex-1 min-h-0">
            <CanvasHeader
              canAct={canAct}
              isExporting={isExporting}
              mobileExporting={mobileExporting}
              canPwa={canPwa}
              canVisualEdit={visualEditEnabled}
              visualEditMode={visualEditMode}
              inspectMode={inspectMode}
              cloudCreditsRemaining={cloudCreditsRemaining}
              onSave={onSave}
              onExportZip={onExportZip}
              onMobileExport={onMobileExport}
              onDeployLive={onDeployLive}
              onToggleVisualEdit={onToggleVisualEdit}
              onToggleInspect={onToggleInspect}
              onRestoreZip={props.onRestoreZip}
              onOpenInspector={() => {
                onInspectorTabChange('code');
                onMobileTabChange('inspector');
              }}
              inspectorOpen={false}
              showViewToggle
              onFocusPreview={() => onMobileTabChange('preview')}
              onOpenCodeView={() => {
                onInspectorTabChange('code');
                onMobileTabChange('inspector');
              }}
              onToggleFullscreen={togglePreviewFullscreen}
              onOpenHistory={onOpenHistory}
              versionHistoryOpen={versionHistoryOpen}
              previewDevice={previewDevice}
              onPreviewDeviceChange={onPreviewDeviceChange}
              previewNav={previewNav}
              previewConsole={previewConsoleControls}
              canShareSocial={canShareSocial}
              onOpenSocialPublisher={onOpenSocialPublisher}
              onRunExportAudit={onRunExportAudit}
              onOpenProjectSettings={() => openProjectSettings()}
              projectFiles={projectFiles}
              activeFile={activeFile}
              onSelectFile={onSelectFile}
              isFullAppMode={isFullAppMode}
            />
            {!isFullAppMode && (
              <BuilderPreviewPageNav
                projectFiles={projectFiles}
                activeFile={activeFile}
                onSelectPage={onSelectFile}
                onAddPage={onAddPage}
                onRenamePage={onRenamePage}
                onDeletePage={onDeletePage}
                canAddPage={canAddPage}
              />
            )}
            {isFullAppMode && (
              <BuilderFullAppPageNav
                projectFiles={projectFiles}
                activeFile={activeFile}
                onSelectPage={handleFullAppRouteSelect}
                onAddPage={onAddFullAppPage}
                canAddPage={Boolean(onAddFullAppPage)}
              />
            )}
            {!isFullAppMode && visualToolbar}
            <div
              ref={mobilePreviewFullscreenRef}
              className={`flex-1 min-h-0 relative builder-preview-canvas ${
                previewDevice !== 'desktop' || visualMobilePreview ? 'bg-[var(--iron-surface)]' : ''
              }`}
            >
              {!isMdUp &&
                (isFullAppMode ? (
                  <FullAppLivePreview
                    projectFiles={projectFiles}
                    isGenerating={isGenerating}
                    previewFrameClass={previewFrameClass}
                    reloadKey={previewReloadKey}
                    navigateRequest={fullAppNavigateRequest}
                    backendEnv={fullAppBackendEnv}
                    onNavChange={handleFullAppNavChange}
                  />
                ) : (
                  <PreviewIframe
                    previewHtml={previewDisplayHtml}
                    placeholderPreview={placeholderPreview}
                    previewFrameClass={previewFrameClass}
                    reloadKey={previewReloadKey}
                  />
                ))}
              <ShareThisBuildFab
                visible={canShareSocial}
                onOpen={onOpenSocialPublisher}
              />
            </div>
            {!isMdUp && (
              <PreviewConsolePanel
                entries={consoleEntries}
                onClear={clearConsole}
                open={consoleOpen}
              />
            )}
          </main>
        )}

        {mobileTab === 'inspector' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <BuilderInspectorPanel
              open
              tab={inspectorTab}
              onTabChange={onInspectorTabChange}
              onClose={() => onMobileTabChange('preview')}
              projectFiles={projectFiles}
              activeFile={activeFile}
              onSelectFile={onSelectFile}
              codeEditor={codeEditor}
              showStylesTab={showStylesTab}
              selectedVisualElement={selectedVisualElement}
              stylePanel={stylePanel}
              onStyleChange={onStyleChange}
              visualMobilePreview={visualMobilePreview}
              showMobileStyleControls={visualEditFullEnabled}
              visualEditApplying={visualEditApplying}
            />
          </div>
        )}
      </div>

      {/* Desktop: three-panel workspace */}
      <div className="hidden md:flex builder-workspace flex-1 min-h-0">
        <aside
          className={`builder-chat-panel theme-parchment flex flex-col min-h-0 relative transition-[width,min-width] duration-200 ease-out ${
            sidebarCollapsed ? 'builder-chat-panel--collapsed' : ''
          }`}
        >
          {!sidebarCollapsed && <ChatPanelDragHandle onResize={handleChatWidthResize} />}
          <button
            type="button"
            className="absolute -right-3 top-14 z-20 w-6 h-6 rounded-full border border-nisk bg-[var(--card-bg)] text-[10px] text-nisk-muted hover:text-[var(--copper-melt)] hover:border-[var(--copper-primary)]/50 flex items-center justify-center shadow-md"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? '›' : '‹'}
          </button>
          {sidebarCollapsed ? (
            <div className="flex flex-col items-center py-4 gap-4 flex-1">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="p-2 rounded-lg text-lg hover:bg-[var(--surface-elevated)]"
                title="Expand AI panel"
              >
                💬
              </button>
            </div>
          ) : (
            chatPanel
          )}
        </aside>

        <main className="builder-preview-panel theme-parchment">
          <CanvasHeader
            canAct={canAct}
            isExporting={isExporting}
            mobileExporting={mobileExporting}
            canPwa={canPwa}
            canVisualEdit={visualEditEnabled}
            visualEditMode={visualEditMode}
            inspectMode={inspectMode}
            cloudCreditsRemaining={cloudCreditsRemaining}
            onSave={onSave}
            onExportZip={onExportZip}
            onMobileExport={onMobileExport}
            onDeployLive={onDeployLive}
            onToggleVisualEdit={onToggleVisualEdit}
            onToggleInspect={onToggleInspect}
            onRestoreZip={props.onRestoreZip}
            onOpenInspector={() => onInspectorOpenChange(!inspectorOpen)}
            inspectorOpen={inspectorOpen}
            inspectorTab={inspectorTab}
            showViewToggle
            onFocusPreview={handleFocusPreview}
            onOpenCodeView={handleOpenCodeView}
            onToggleFullscreen={togglePreviewFullscreen}
            onOpenHistory={onOpenHistory}
            versionHistoryOpen={versionHistoryOpen}
            previewDevice={previewDevice}
            onPreviewDeviceChange={onPreviewDeviceChange}
            previewNav={previewNav}
            previewConsole={previewConsoleControls}
            canShareSocial={canShareSocial}
            onOpenSocialPublisher={onOpenSocialPublisher}
            onRunExportAudit={onRunExportAudit}
            onOpenProjectSettings={() => openProjectSettings()}
            projectFiles={projectFiles}
            activeFile={activeFile}
            onSelectFile={onSelectFile}
            isFullAppMode={isFullAppMode}
          />
          {!isFullAppMode && (
            <BuilderPreviewPageNav
              projectFiles={projectFiles}
              activeFile={activeFile}
              onSelectPage={onSelectFile}
              onAddPage={onAddPage}
              onRenamePage={onRenamePage}
              onDeletePage={onDeletePage}
              canAddPage={canAddPage}
            />
          )}
          {isFullAppMode && (
            <BuilderFullAppPageNav
              projectFiles={projectFiles}
              activeFile={activeFile}
              onSelectPage={handleFullAppRouteSelect}
              onAddPage={onAddFullAppPage}
              canAddPage={Boolean(onAddFullAppPage)}
            />
          )}
          {!isFullAppMode && visualToolbar}
          <div
            ref={previewFullscreenRef}
            className={`flex-1 min-h-0 relative builder-preview-canvas ${
              previewDevice !== 'desktop' || visualMobilePreview ? 'bg-[var(--iron-surface)]' : ''
            }`}
          >
            <div
              className={`builder-inspector-backdrop hidden md:block ${inspectorOpen ? 'is-open' : ''}`}
              onClick={() => onInspectorOpenChange(false)}
              aria-hidden
            />
            <div className="absolute inset-0 z-[1]">
              {isMdUp &&
                (isFullAppMode ? (
                  <FullAppLivePreview
                    projectFiles={projectFiles}
                    isGenerating={isGenerating}
                    previewFrameClass={previewFrameClass}
                    reloadKey={previewReloadKey}
                    navigateRequest={fullAppNavigateRequest}
                    backendEnv={fullAppBackendEnv}
                    onNavChange={handleFullAppNavChange}
                  />
                ) : (
                  <PreviewIframe
                    previewHtml={previewDisplayHtml}
                    placeholderPreview={placeholderPreview}
                    previewFrameClass={previewFrameClass}
                    reloadKey={previewReloadKey}
                  />
                ))}
              <ShareThisBuildFab
                visible={canShareSocial}
                onOpen={onOpenSocialPublisher}
              />
            </div>
            <button
              type="button"
              className={`builder-inspector-toggle hidden md:block ${inspectorOpen ? 'is-open' : ''}`}
              onClick={() => onInspectorOpenChange(!inspectorOpen)}
              aria-label={inspectorOpen ? 'Hide inspector' : 'Show inspector'}
            >
              {inspectorOpen ? 'Hide' : 'Code'}
            </button>
            {inspectorOpen && (
              <div className="builder-inspector-overlay hidden md:flex">
                {inspector}
              </div>
            )}
          </div>
          {isMdUp && (
            <PreviewConsolePanel
              entries={consoleEntries}
              onClear={clearConsole}
              open={consoleOpen}
            />
          )}
        </main>
      </div>

      {projectSettingsDrawer}
    </div>
  );
}
