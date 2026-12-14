"use client";

import { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { pickAutoModel, getAutoModelEnabled } from '@/lib/auto-model';
import { useRouter, useSearchParams } from 'next/navigation';
import { hasCompletedOnboarding, markOnboardingComplete } from '@/lib/auth';
import { getSafeSession } from '@/lib/supabaseSession';
import { readCloudGenerateStream } from '@/lib/cloud-generate-stream';
import { cleanGeneratedCode, isExportableCode } from '@/lib/cleanGeneratedCode';
import { preparePreviewHtml } from '@/lib/preview-html';
import { injectSeoIntoHtml } from '@/lib/seo-inject';
import { buildProjectFiles, filesToMap, type ProjectFile } from '@/lib/project-files';
import {
  buildProjectFilesPayload,
  resolveProjectFiles,
} from '@/lib/project-files-json';
import {
  addProjectPage,
  buildPageScopedPrompt,
  extractUserPromptFromScoped,
  getPreviewHtmlForPage,
  inferProjectContext,
  isHtmlPage,
  mergeGeneratedIntoFiles,
  pageDisplayLabel,
  slugifyPageFilename,
  listHtmlPages,
  renameProjectPage,
  deleteProjectPage,
} from '@/lib/project-pages';
import { buildContextualSuggestions } from '@/lib/project-suggestions';
import { derivePromptNarrationFallback, formatNarrationContext } from '@/lib/narration-shared';
import { detectAddPageIntent } from '@/lib/page-add-intent';
import { reportBuildPerformance } from '@/lib/build-performance';
import {
  countProgressMarkers,
  resolveLiveProgress,
  stripProgressMarkers,
  type LiveProgressSource,
  type ProgressStep,
} from '@/lib/generation-progress';
import { isFullAppAuditPrompt } from '@/lib/builder-audit-shared';
import {
  DEFAULT_BUILDER_OUTPUT_MODE,
  type BuilderOutputMode,
} from '@/lib/builder-output-mode';
import {
  fullAppFilesToProjectFiles,
  fullAppPreviewPlaceholder,
  fullAppPrimaryCode,
  isFullAppProjectFiles,
  parseFullAppBundle,
} from '@/lib/full-app-bundle';
import { addFullAppRoutePage, reactPageDisplayLabel } from '@/lib/full-app-pages';
import { injectPreviewPageNavScript } from '@/lib/preview-page-nav-inject';
import type { NiskBuildPromptEntry } from '@/lib/niskbuild-config';
import { parseNiskBuildConfig } from '@/lib/niskbuild-config';
import Layout from '@/app/components/Layout';
import WelcomeAssistant from '@/app/components/WelcomeAssistant';
import HelpAssistant from '@/app/components/HelpAssistant';
import DemographicOnboarding from '@/app/components/DemographicOnboarding';
import AgeGateModal from '@/app/components/AgeGateModal';
import type { DemographicTier } from '@/lib/demographic-tiers';
import InspectPicker, { injectInspectScript, type InspectTarget } from '@/app/components/InspectPicker';
import SubscriptionGuard from '@/app/components/SubscriptionGuard';
import BuilderSidebar from '@/app/components/BuilderSidebar';
import BuilderProjectsDrawer from '@/app/components/BuilderProjectsDrawer';
import BuilderWorkspaceLayout from '@/app/components/BuilderWorkspaceLayout';
import SocialPublisherPanel from '@/app/components/SocialPublisherPanel';
import { type PreviewDevice, previewFrameClassForDevice } from '@/app/components/PreviewDeviceSwitcher';
import VersionHistoryPanel from '@/app/components/VersionHistoryPanel';
import { type InspectorTab } from '@/app/components/BuilderInspectorPanel';
import { type ProjectSettingsTab } from '@/app/components/BuilderProjectSettingsDrawer';
import type { FullAppBackendConfig } from '@/lib/full-app-backend';
import {
  loadFullAppBackendLocal,
  migrateFullAppBackendLocal,
  previewEnvFromConfig,
} from '@/lib/full-app-backend';
import PlanPanel from '@/app/components/PlanPanel';
import MobileExportModal from '@/app/components/MobileExportModal';
import { DEFAULT_SEO_SETTINGS, type ProjectSeoSettings } from '@/lib/seo-types';
import {
  canExportNative,
  canExportPwa,
  canImportGooglePlaces,
  canUseCompetitorIntel,
  canUseSocialProofAggregator,
  canUseLocalOllama,
  canUseSeoSchema,
  canUseVisualEditor,
  canUseVisualEditorFull,
  getCloudCreditsForTier,
  isSandboxTier,
  LOCAL_OLLAMA_PRO_BANNER,
} from '@/lib/tier-config';
import {
  DEFAULT_GENERATION_MODEL_ID,
  getGenerationModel,
  type GenerationModelId,
} from '@/lib/generation-models';
import {
  clearPromptDraft,
  isPromptAutosaveEnabled,
  loadPromptDraft,
  savePromptDraft,
  setPromptAutosaveEnabled,
} from '@/lib/prompt-draft';
import {
  clearWorkspaceSnapshot,
  deriveProjectTitle,
  getActiveProjectIdLocal,
  loadWorkspaceSnapshot,
  saveWorkspaceSnapshot,
  setActiveProjectIdLocal,
} from '@/lib/builder-workspace-persist';
import {
  createBuilderTurn,
  fetchBuilderTurns,
  makeLocalTurn,
  type BuilderTurn,
  type BuilderTurnInput,
} from '@/lib/builder-turns';
import { safeLocalStorageGet, safeLocalStorageRemove } from '@/lib/safe-storage';
import type { ComponentBlueprint } from '@/lib/blueprint-schema';
import {
  downloadBlob,
  handleExportError,
  requestNativeExport,
  requestPwaExport,
  type MobileExportPayload,
} from '@/lib/mobile-export-client';
import { getProjectLimit } from '@/lib/project-limits';
import {
  BUILDER_EXPORT_EVENT,
  BUILDER_NEW_PROJECT_EVENT,
} from '@/lib/command-palette-events';
import { slugifyProjectName } from '@/lib/version-limits';
import {
  estimateTokens,
  recordCloudGeneration,
  recordLocalGeneration,
  recordLocalWork,
} from '@/lib/roi-tracker';
import {
  broadcastToPreviewIframes,
  injectVisualEditorScript,
} from '@/lib/visual-editor-inject';
import type { SelectedVisualElement, StyleChanges } from '@/lib/visual-editor-types';
import {
  buildGooglePlacesPrompt,
  buildGooglePlacesUserPrompt,
} from '@/lib/google-places-prompt';
import type {
  GooglePlacesBusiness,
  GooglePlacesProjectContext,
} from '@/lib/google-places-types';
import { getGameTemplate } from '@/lib/game-templates';
import JSZip from 'jszip';

type ProjectSort = 'newest' | 'oldest' | 'name';

const CodeEditor = dynamic(() => import('@/app/components/CodeEditor'), {
  ssr: false,
  loading: () => (
    <div className="h-full flex items-center justify-center text-nisk-muted text-sm">
      Loading editor...
    </div>
  ),
});

const EDITOR_PLACEHOLDER = `// Your generated code will appear here...
// Describe your app below and press Generate`;

const PLACEHOLDER_PREVIEW = `<div style="display:flex;align-items:center;justify-content:center;height:100%;background:linear-gradient(160deg,#1e1a16 0%,#1a1612 100%);color:#8a7d6e;font-family:system-ui,sans-serif;font-size:14px;text-align:center;padding:2rem;"><div style="max-width:320px;padding:2rem;background:#241f1a;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,0.35);border:1px solid rgba(184,115,51,0.2);"><div style="font-size:36px;margin-bottom:12px">✨</div><p style="margin:0 0 8px;font-weight:600;color:#e8dcc8;">Your preview appears here</p><p style="margin:0;font-size:13px;">Describe your app in the chat and hit <strong style="color:#d49a5c">Generate</strong></p></div></div>`;

/** Faster first preview paint during cloud code streaming */
const PREVIEW_STREAM_DEBOUNCE_MS = 150;
const PREVIEW_MIN_CODE_CHARS = 40;

interface SavedProject {
  id: string;
  title: string;
  prompt: string;
  generated_code: string;
  /** Full multi-page file map; null/undefined = legacy single-file project */
  files_json?: unknown;
  created_at: string;
  project_context?: GooglePlacesProjectContext | null;
}

function BuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [prompt, setPrompt] = useState('');
  const [promptAutosaveEnabled, setPromptAutosaveEnabledState] = useState(true);
  const [generatedCode, setGeneratedCode] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [activeFile, setActiveFile] = useState('index.html');
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>(buildProjectFiles(''));
  const [promptHistory, setPromptHistory] = useState<NiskBuildPromptEntry[]>([]);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showDemographic, setShowDemographic] = useState(false);
  const [showAgeGate, setShowAgeGate] = useState(false);
  const [activeEditorTab, setActiveEditorTab] = useState<'chat' | 'preview' | 'inspector'>('preview');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('code');
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [projectSettingsTab, setProjectSettingsTab] = useState<ProjectSettingsTab>('seo');
  const [blueprintData, setBlueprintData] = useState<ComponentBlueprint | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [activityLog, setActivityLog] = useState<string[]>([]);
  const [builderTurns, setBuilderTurns] = useState<BuilderTurn[]>([]);
  const pendingBuilderTurnsRef = useRef<BuilderTurnInput[]>([]);
  const [streamingCode, setStreamingCode] = useState('');
  const [streamingNarration, setStreamingNarration] = useState('');
  const [streamingSteps, setStreamingSteps] = useState<ProgressStep[]>([]);
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>([]);
  const [teamOrgs, setTeamOrgs] = useState<Array<{ id: string; name: string; role: string }>>([]);
  const [isExporting, setIsExporting] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const [projectSort, setProjectSort] = useState<ProjectSort>('newest');
  const [inspectMode, setInspectMode] = useState(false);
  const [inspectTarget, setInspectTarget] = useState<InspectTarget | null>(null);
  const [isDraggingZip, setIsDraggingZip] = useState(false);
  const [planMode, setPlanMode] = useState(false);
  const [architecturePlan, setArchitecturePlan] = useState<string | null>(null);
  const [subscriptionTier, setSubscriptionTier] = useState('free');
  const [subscriptionStatus, setSubscriptionStatus] = useState('inactive');
  const [platformOwnerBypass, setPlatformOwnerBypass] = useState(false);
  const [useLocalOllama, setUseLocalOllama] = useState(false);
  const [generationModelId, setGenerationModelId] = useState<GenerationModelId>(
    DEFAULT_GENERATION_MODEL_ID
  );
  const [outputMode, setOutputMode] = useState<BuilderOutputMode>(DEFAULT_BUILDER_OUTPUT_MODE);
  const [fullAppBackend, setFullAppBackend] = useState<FullAppBackendConfig | null>(null);
  const fullAppBackendEnv = useMemo(
    () => previewEnvFromConfig(fullAppBackend),
    [fullAppBackend]
  );
  const [showProOllamaBanner, setShowProOllamaBanner] = useState(false);
  const [projectLimit, setProjectLimit] = useState(1);
  const [showMobileExport, setShowMobileExport] = useState(false);
  const [mobileExporting, setMobileExporting] = useState<'pwa' | 'native' | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  useEffect(() => {
    setFullAppBackend(loadFullAppBackendLocal(activeProjectId));
  }, [activeProjectId]);

  const [currentVersionNumber, setCurrentVersionNumber] = useState(0);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [seoSettings, setSeoSettings] = useState<ProjectSeoSettings>(DEFAULT_SEO_SETTINGS);
  const [seoSaving, setSeoSaving] = useState(false);
  const [seoGenerating, setSeoGenerating] = useState(false);
  const [seoMessage, setSeoMessage] = useState('');
  const [visualEditMode, setVisualEditMode] = useState(false);
  const [visualMobilePreview, setVisualMobilePreview] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop');
  const [socialPublisherOpen, setSocialPublisherOpen] = useState(false);
  const [purchasedTemplates, setPurchasedTemplates] = useState<unknown[]>([]);
  const [selectedVisualElement, setSelectedVisualElement] = useState<SelectedVisualElement | null>(null);
  const [stylePanel, setStylePanel] = useState<StyleChanges>({});
  const [visualEditApplying, setVisualEditApplying] = useState(false);
  const [visualEditHistory, setVisualEditHistory] = useState<string[]>([]);
  const [cloudCreditsRemaining, setCloudCreditsRemaining] = useState(0);
  const [projectContext, setProjectContext] = useState<GooglePlacesProjectContext | null>(null);
  const previewDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visualEditDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aiOriginalCodeRef = useRef<string | null>(null);
  const lastCodeLenRef = useRef(0);

  const showToast = useCallback((message: string, options?: { error?: boolean; durationMs?: number }) => {
    const text =
      message.startsWith('✅') || message.startsWith('❌') || message.startsWith('⚠️')
        ? message
        : options?.error
          ? `❌ ${message}`
          : message;
    setStatusMessage(text);
    window.setTimeout(() => setStatusMessage(''), options?.durationMs ?? 8000);
  }, []);

  useEffect(() => {
    if (!statusMessage.trim()) return;
    setActivityLog((prev) => {
      if (prev[prev.length - 1] === statusMessage) return prev;
      return [...prev.slice(-48), statusMessage];
    });
  }, [statusMessage]);

  useEffect(() => {
    const checkAuth = async () => {
      const session = await getSafeSession();
      if (!session?.user) {
        setAuthChecking(false);
        return;
      }
      setUser(session.user);
      setAuthChecking(false);
      loadProjects();
      fetch('/api/builder', { method: 'POST', credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.tier) {
            setSubscriptionTier(data.tier);
            setProjectLimit(data.projectLimit ?? getProjectLimit(data.tier));
            setCloudCreditsRemaining(data.cloudCreditsRemaining ?? 0);
            if (typeof data.platformOwnerBypass === 'boolean') {
              setPlatformOwnerBypass(data.platformOwnerBypass);
            }
            const savedLocal = localStorage.getItem('niskbuild_use_local_ollama') === 'true';
            const sandbox = data.platformOwnerBypass !== true && isSandboxTier(data.tier);
            setUseLocalOllama(
              sandbox || (savedLocal && canUseLocalOllama(data.tier))
            );
            if (savedLocal && !canUseLocalOllama(data.tier) && !sandbox) {
              localStorage.removeItem('niskbuild_use_local_ollama');
            }
          }
        })
        .catch(() => {});

      fetch('/api/subscription/status', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
        if (data?.tier) {
          setSubscriptionTier(data.tier);
          setSubscriptionStatus(data.status ?? 'inactive');
          setProjectLimit(
            data.platformOwnerBypass === true
              ? 9999
              : (data.projectLimit ?? getProjectLimit(data.tier))
          );
          if (typeof data.platformOwnerBypass === 'boolean') {
            setPlatformOwnerBypass(data.platformOwnerBypass);
          }
          if (typeof data.credits === 'number') {
            setCloudCreditsRemaining(data.credits);
          }
          if (Array.isArray(data.purchasedTemplates)) {
            setPurchasedTemplates(data.purchasedTemplates);
          }
        }
        })
        .catch(() => {});

      const privacyRes = await fetch('/api/settings/privacy').catch(() => null);
      const privacy = privacyRes?.ok ? await privacyRes.json() : null;

      if (privacy && privacy.ageMinimumAttested === false) {
        setShowAgeGate(true);
        return;
      }

      const fromLogin = searchParams.get('welcome') === '1';
      const needsOnboarding = fromLogin || !hasCompletedOnboarding(session.user.id);

      if (needsOnboarding && privacy?.demographicTier === 'unspecified') {
        setShowDemographic(true);
      } else if (needsOnboarding) {
        setShowWelcome(true);
      }
    };
    checkAuth();
  }, [router, searchParams]);

  useEffect(() => {
    setPromptAutosaveEnabledState(isPromptAutosaveEnabled());

    // Template one-shot first (marketplace / try-it), then restore draft only if still empty.
    const savedPrompt = safeLocalStorageGet('niskbuild_template_prompt');
    if (savedPrompt) {
      setPrompt(savedPrompt);
      safeLocalStorageRemove('niskbuild_template_prompt');
      return;
    }
    if (!isPromptAutosaveEnabled()) return;
    const draft = loadPromptDraft(null);
    if (draft) setPrompt(extractUserPromptFromScoped(draft));
  }, []);

  // When switching into a saved project with an empty prompt, restore that project's draft.
  useEffect(() => {
    if (!activeProjectId) return;
    if (prompt.trim()) return;
    if (!isPromptAutosaveEnabled()) return;
    const draft = loadPromptDraft(activeProjectId);
    if (draft) setPrompt(extractUserPromptFromScoped(draft));
    // Only react to project id changes — not every prompt keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProjectId]);

  // Debounced draft write while autosave is enabled.
  useEffect(() => {
    if (!promptAutosaveEnabled) return;
    const t = window.setTimeout(() => {
      savePromptDraft(activeProjectId, prompt);
    }, 400);
    return () => window.clearTimeout(t);
  }, [prompt, activeProjectId, promptAutosaveEnabled]);

  const handlePromptAutosaveChange = useCallback((enabled: boolean) => {
    setPromptAutosaveEnabled(enabled);
    setPromptAutosaveEnabledState(enabled);
    if (!enabled) {
      clearPromptDraft(activeProjectId);
      clearPromptDraft(null);
    }
  }, [activeProjectId]);

  useEffect(() => {
    if (!isExportableCode(generatedCode)) return;
    const t = window.setTimeout(() => {
      saveWorkspaceSnapshot({
        generatedCode,
        prompt,
        activeFile,
        projectFiles,
        projectId: activeProjectId,
        updatedAt: new Date().toISOString(),
        outputMode,
      });
    }, 500);
    return () => window.clearTimeout(t);
  }, [generatedCode, prompt, activeFile, projectFiles, activeProjectId, outputMode]);

  useEffect(() => {
    const onExport = () => void handleExportZip();
    const onNewProject = () => handleNewProject();
    window.addEventListener(BUILDER_EXPORT_EVENT, onExport);
    window.addEventListener(BUILDER_NEW_PROJECT_EVENT, onNewProject);
    return () => {
      window.removeEventListener(BUILDER_EXPORT_EVENT, onExport);
      window.removeEventListener(BUILDER_NEW_PROJECT_EVENT, onNewProject);
    };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const gameId = searchParams.get('game');
    if (!gameId || !user) return;

    const meta = getGameTemplate(gameId);
    if (!meta) return;

    let cancelled = false;

    (async () => {
      setStatusMessage(`🎮 Loading ${meta.name} template...`);
      try {
        const res = await fetch('/api/generate/game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ template: gameId }),
        });
        const data = await res.json();
        if (cancelled) return;

        if (!res.ok) {
          setPrompt(meta.prompt);
          if (res.status === 403 && data.upgrade) {
            setStatusMessage('Agency plan required for game templates');
          } else {
            setStatusMessage(data.error || 'Could not load game template');
          }
          setTimeout(() => setStatusMessage(''), 8000);
          return;
        }

        if (data.code) {
          setPrompt(meta.prompt);
          setGeneratedCode(data.code);
          setPreviewHtml(wrapPreviewHtml(cleanGeneratedCode(data.code)));
          setProjectFiles(buildProjectFiles(data.code));
          setStatusMessage(`🎮 ${meta.name} ready — customize or export`);
          setTimeout(() => setStatusMessage(''), 6000);
          setActiveEditorTab('preview');
        }
      } catch {
        if (!cancelled) {
          setPrompt(meta.prompt);
          setStatusMessage('Network error loading template — hit Generate');
          setTimeout(() => setStatusMessage(''), 6000);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, user]);

  const loadProjects = async () => {
    const res = await fetch('/api/projects');
    if (!res.ok) return;
    const data = await res.json();
    const projects: SavedProject[] = data.projects || [];
    setSavedProjects(projects);
    setTeamOrgs(Array.isArray(data.orgs) ? data.orgs : []);

    // Prefer explicit "open this project" (command palette), then last active project.
    const pendingId =
      safeLocalStorageGet('niskbuild_load_project_id') || getActiveProjectIdLocal();
    if (pendingId) {
      const match = projects.find((p) => p.id === pendingId);
      safeLocalStorageRemove('niskbuild_load_project_id');
      if (match) {
        loadProject(match);
        return;
      }
      // Stale id — fall through to local snapshot if any
      if (getActiveProjectIdLocal() === pendingId) {
        setActiveProjectIdLocal(null);
      }
    }

    // No cloud project to resume — restore in-browser workspace so navigation never
    // silently drops a successful generation.
    if (!isExportableCode(generatedCode)) {
      const snap = loadWorkspaceSnapshot();
      if (snap && isExportableCode(snap.generatedCode)) {
        restoreWorkspaceSnapshot(snap);
      }
    }
  };

  const syncFilesFromCode = (
    rawCode: string,
    fileMap?: Record<string, string>,
    opts?: { preserveActive?: boolean; activePage?: string }
  ) => {
    const files = buildProjectFiles(rawCode, fileMap);
    setProjectFiles(files);
    if (!opts?.preserveActive) {
      setActiveFile(opts?.activePage || files[0]?.path || 'index.html');
    }
    return files;
  };

  const fetchBlueprint = async (effectivePrompt: string) => {
    try {
      const res = await fetch('/api/builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ prompt: effectivePrompt }),
      });
      const data = await res.json();
      if (data?.blueprint) {
        setBlueprintData(data.blueprint);
      }
    } catch {
      // Blueprint is optional enrichment — don't block the editor
    }
  };

  const wrapPreviewHtml = (cleaned: string) => {
    const pagePaths = listHtmlPages(projectFiles).map((f) => f.path);
    let html =
      pagePaths.length > 1 ? injectPreviewPageNavScript(cleaned, pagePaths) : cleaned;
    if (visualEditMode) html = injectVisualEditorScript(html);
    else if (inspectMode) html = injectInspectScript(html);
    // Preview-only scaffolding (CDN playground, base, guards, console) — never for export/deploy.
    return preparePreviewHtml(html);
  };

  const applyGeneratedCode = (
    rawCode: string,
    status: string,
    entry?: NiskBuildPromptEntry,
    overrides?: { activePage?: string; files?: ProjectFile[]; outputMode?: BuilderOutputMode }
  ) => {
    const mode = overrides?.outputMode ?? outputMode;
    const targetPage = overrides?.activePage ?? activeFile;
    const filesSnapshot = overrides?.files ?? projectFiles;
    const hasExistingProject = isExportableCode(generatedCode);
    const code = stripProgressMarkers(rawCode);

    if (mode === 'full-app') {
      const parsed = parseFullAppBundle(code);
      if (parsed.fileCount === 0) {
        setGeneratedCode(code);
        setPreviewHtml(
          fullAppPreviewPlaceholder({
            error: 'Model did not return a valid multi-file Full App bundle. Try Generate again.',
          })
        );
        setStatusMessage('❌ Full App parse failed — no files found');
        return;
      }
      const files = fullAppFilesToProjectFiles(parsed.files);
      const primary = fullAppPrimaryCode(parsed.files);
      setProjectFiles(files);
      setActiveFile(
        files.find((f) => f.path === 'src/App.jsx' || f.path === 'src/App.tsx')?.path ||
          files.find((f) => f.path === 'package.json')?.path ||
          files[0]?.path ||
          'package.json'
      );
      lastCodeLenRef.current = primary.length;
      setGeneratedCode(primary);
      setPreviewHtml(fullAppPreviewPlaceholder({ fileCount: files.length }));
      if (!aiOriginalCodeRef.current) {
        aiOriginalCodeRef.current = primary;
      }
      setStatusMessage(status);
      setActiveEditorTab('preview');
      if (entry) {
        setPromptHistory((prev) => [...prev, { ...entry, target: 'full-app' }]);
        fetchBlueprint(entry.prompt);
      }
      return;
    }

    if (hasExistingProject && isHtmlPage(targetPage)) {
      const merged = mergeGeneratedIntoFiles(filesSnapshot, targetPage, code);
      setProjectFiles(merged);
      if (targetPage === 'index.html') {
        lastCodeLenRef.current = code.length;
        setGeneratedCode(code);
      }
      const preview = getPreviewHtmlForPage(targetPage, merged, generatedCode);
      setPreviewHtml(wrapPreviewHtml(preview));
    } else {
      const cleaned = cleanGeneratedCode(code);
      syncFilesFromCode(code, undefined, { activePage: targetPage });
      lastCodeLenRef.current = code.length;
      setGeneratedCode(code);
      setPreviewHtml(wrapPreviewHtml(cleaned));
    }

    if (!aiOriginalCodeRef.current && isExportableCode(code)) {
      aiOriginalCodeRef.current = code;
    }
    setStatusMessage(status);
    setActiveEditorTab('preview');
    if (entry) {
      setPromptHistory((prev) => [...prev, { ...entry, target: targetPage }]);
      fetchBlueprint(entry.prompt);
    }
  };

  const saveProjectVersionSilent = async (
    code: string,
    promptUsed: string,
    creditsUsed: number,
    filesSnapshot?: ProjectFile[],
    activePageSnapshot?: string,
    projectIdOverride?: string | null
  ) => {
    const projectId = projectIdOverride ?? activeProjectId;
    if (!projectId) return;
    try {
      const files = filesSnapshot ?? projectFiles;
      const page = activePageSnapshot ?? activeFile;
      // Keep index.html in the map in sync with the code being versioned.
      const synced = files.map((f) =>
        f.path === 'index.html' ? { ...f, content: code } : f
      );
      const res = await fetch(`/api/projects/${projectId}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          generated_code: code,
          files_json: buildProjectFilesPayload(synced, page),
          blueprint_json: blueprintData,
          prompt_used: promptUsed,
          credits_used: creditsUsed,
        }),
      });
      const data = await res.json();
      if (res.ok && data.version?.version_number) {
        setCurrentVersionNumber(data.version.version_number);
        setActiveProjectIdLocal(projectId);
      }
    } catch {
      // background save — never interrupt the user
    }
  };

  /** Persist a conversation turn (optimistic UI + DB when project exists). */
  const recordBuilderTurn = useCallback(
    async (
      input: BuilderTurnInput,
      projectIdOverride?: string | null
    ): Promise<string | null> => {
      const pid = projectIdOverride ?? activeProjectId;
      const optimistic = makeLocalTurn(pid, input);
      setBuilderTurns((prev) => [...prev, optimistic]);

      if (!pid) {
        pendingBuilderTurnsRef.current.push({ ...input, tempId: optimistic.id });
        return null;
      }

      const saved = await createBuilderTurn(pid, input);
      if (saved) {
        setBuilderTurns((prev) =>
          prev.map((t) => (t.id === optimistic.id ? saved : t))
        );
        return saved.id;
      }
      return optimistic.id;
    },
    [activeProjectId]
  );

  const flushPendingBuilderTurns = useCallback(async (projectId: string) => {
    const pending = [...pendingBuilderTurnsRef.current];
    pendingBuilderTurnsRef.current = [];
    for (const input of pending) {
      const saved = await createBuilderTurn(projectId, input);
      if (saved && input.tempId) {
        setBuilderTurns((prev) =>
          prev.map((t) => (t.id === input.tempId ? saved : t))
        );
      } else if (saved) {
        setBuilderTurns((prev) => [...prev, saved]);
      }
    }
  }, []);

  /** After a successful generation: local snapshot always, DB project create/version so nav never loses work. */
  const persistGenerationAfterSuccess = async (
    code: string,
    promptUsed: string,
    creditsUsed: number,
    filesSnapshot: ProjectFile[],
    activePageSnapshot: string
  ): Promise<string | null> => {
    const synced = filesSnapshot.map((f) =>
      f.path === 'index.html' ? { ...f, content: code } : f
    );
    saveWorkspaceSnapshot({
      generatedCode: code,
      prompt: promptUsed,
      activeFile: activePageSnapshot,
      projectFiles: synced,
      projectId: activeProjectId,
      updatedAt: new Date().toISOString(),
    });

    if (activeProjectId) {
      await saveProjectVersionSilent(
        code,
        promptUsed,
        creditsUsed,
        synced,
        activePageSnapshot,
        activeProjectId
      );
      return activeProjectId;
    }

    // First successful build for this session — auto-create a cloud project (no modal).
    try {
      const title = deriveProjectTitle(promptUsed);
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title,
          prompt: promptUsed,
          generated_code: code,
          files_json: buildProjectFilesPayload(synced, activePageSnapshot),
          project_context: projectContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage(
          res.status === 403
            ? `⚠️ Built successfully — cloud save blocked (${data.error || 'project limit'}). Work is kept in this browser until you free a slot or upgrade.`
            : `⚠️ Built successfully — cloud save failed. Work is kept in this browser.`
        );
        return null;
      }
      const newId = data.project?.id as string | undefined;
      if (newId) {
        setActiveProjectId(newId);
        setActiveProjectIdLocal(newId);
        migrateFullAppBackendLocal(null, newId);
        setFullAppBackend(loadFullAppBackendLocal(newId));
        saveWorkspaceSnapshot({
          generatedCode: code,
          prompt: promptUsed,
          activeFile: activePageSnapshot,
          projectFiles: synced,
          projectId: newId,
          updatedAt: new Date().toISOString(),
        });
        await saveProjectVersionSilent(
          code,
          promptUsed,
          creditsUsed,
          synced,
          activePageSnapshot,
          newId
        );
        await flushPendingBuilderTurns(newId);
        void loadProjects();
        setStatusMessage(`✅ Generated & saved as “${title}”`);
        return newId;
      }
    } catch {
      setStatusMessage(
        '⚠️ Built successfully — cloud save failed. Work is kept in this browser.'
      );
    }
    return null;
  };

  const restoreWorkspaceSnapshot = (snap: NonNullable<ReturnType<typeof loadWorkspaceSnapshot>>) => {
    setPrompt((prev) =>
      prev.trim() ? prev : extractUserPromptFromScoped(snap.prompt || '')
    );
    const filesForPreview =
      snap.projectFiles.length > 0
        ? snap.projectFiles
        : buildProjectFiles(snap.generatedCode);
    if (snap.projectFiles.length > 0) {
      setProjectFiles(snap.projectFiles);
      setActiveFile(snap.activeFile || 'index.html');
    } else {
      syncFilesFromCode(snap.generatedCode, undefined, {
        activePage: snap.activeFile || 'index.html',
      });
    }
    const restoredMode: BuilderOutputMode =
      snap.outputMode === 'full-app' || isFullAppProjectFiles(filesForPreview)
        ? 'full-app'
        : snap.outputMode === 'simple'
          ? 'simple'
          : DEFAULT_BUILDER_OUTPUT_MODE;
    setOutputMode(restoredMode);
    lastCodeLenRef.current = snap.generatedCode.length;
    setGeneratedCode(snap.generatedCode);
    if (restoredMode === 'full-app') {
      setPreviewHtml(
        fullAppPreviewPlaceholder({ fileCount: filesForPreview.length })
      );
    } else {
      const preview = getPreviewHtmlForPage(
        snap.activeFile || 'index.html',
        filesForPreview,
        snap.generatedCode
      );
      const pagePaths = listHtmlPages(filesForPreview).map((f) => f.path);
      const withNav =
        pagePaths.length > 1
          ? injectPreviewPageNavScript(preview, pagePaths)
          : preview;
      setPreviewHtml(preparePreviewHtml(withNav));
    }
    if (isExportableCode(snap.generatedCode) || isFullAppProjectFiles(filesForPreview)) {
      aiOriginalCodeRef.current = snap.generatedCode;
    }
    if (snap.projectId) setActiveProjectId(snap.projectId);
    setStatusMessage('📂 Restored your last build from this browser');
    setTimeout(() => setStatusMessage(''), 5000);
  };

  const fetchProjectVersionNumber = async (projectId: string) => {
    try {
      const res = await fetch(`/api/projects/${projectId}/versions`, { credentials: 'include' });
      const data = await res.json();
      if (res.ok) setCurrentVersionNumber(data.latest_version ?? 0);
    } catch {
      setCurrentVersionNumber(0);
    }
  };

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'niskbuild-inspect') {
        setInspectTarget({
          tag: e.data.tag || '',
          id: e.data.id || '',
          classes: e.data.classes || '',
          text: e.data.text || '',
        });
      }
      if (e.data?.type === 'niskbuild-visual-select' && visualEditMode) {
        setSelectedVisualElement({
          selector: e.data.selector || '',
          tagName: e.data.tagName || '',
          breadcrumb: Array.isArray(e.data.breadcrumb) ? e.data.breadcrumb : [],
          styles: e.data.styles || {},
        });
        setStylePanel(e.data.styles || {});
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [visualEditMode]);

  useEffect(() => {
    if (!previewHtml || previewHtml === PLACEHOLDER_PREVIEW) return;
    const base = cleanGeneratedCode(generatedCode);
    setPreviewHtml(wrapPreviewHtml(base));
    if (visualEditMode) {
      const timer = setTimeout(() => {
        broadcastToPreviewIframes({ type: 'nisk-visual-toggle', enabled: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [inspectMode, visualEditMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    broadcastToPreviewIframes({ type: 'nisk-visual-toggle', enabled: visualEditMode });
    if (!visualEditMode) {
      setSelectedVisualElement(null);
      broadcastToPreviewIframes({ type: 'nisk-visual-clear-selection' });
    }
  }, [visualEditMode]);

  const activeFileContent = projectFiles.find((f) => f.path === activeFile)?.content ?? generatedCode;

  const syncPreviewFromHtml = (content: string) => {
    setGeneratedCode(content);
    const cleaned = cleanGeneratedCode(content);
    setPreviewHtml(wrapPreviewHtml(cleaned));

    if (user?.id) {
      const delta = Math.abs(content.length - lastCodeLenRef.current);
      lastCodeLenRef.current = content.length;
      if (delta >= 20) {
        recordLocalWork(user.id, estimateTokens(content.slice(-Math.min(delta, 2000))));
      }
    }
  };

  const updateActiveFileContent = (content: string) => {
    setProjectFiles((prev) =>
      prev.map((f) => (f.path === activeFile ? { ...f, content } : f))
    );

    if (activeFile === 'index.html') {
      if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
      previewDebounceRef.current = setTimeout(() => syncPreviewFromHtml(content), 350);
    } else if (isHtmlPage(activeFile)) {
      if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
      previewDebounceRef.current = setTimeout(() => {
        const cleaned = cleanGeneratedCode(content);
        setPreviewHtml(wrapPreviewHtml(cleaned));
      }, 350);
    }
  };

  const handleSelectFile = (path: string) => {
    setActiveFile(path);
    if (isHtmlPage(path) && isExportableCode(generatedCode)) {
      const html = getPreviewHtmlForPage(path, projectFiles, generatedCode);
      setPreviewHtml(wrapPreviewHtml(html));
    }
  };

  const handleAddPage = (name: string) => {
    if (!name?.trim()) return;

    const path = slugifyPageFilename(name);
    if (projectFiles.some((f) => f.path === path)) {
      setStatusMessage('❌ That page already exists');
      setTimeout(() => setStatusMessage(''), 4000);
      return;
    }

    const indexHtml =
      projectFiles.find((f) => f.path === 'index.html')?.content?.trim() || generatedCode;
    const added = addProjectPage(projectFiles, indexHtml, name);

    setProjectFiles(added.files);
    handleSelectFile(added.path);
    setStatusMessage(`📄 Added ${pageDisplayLabel(added.path)} — prompt to fill it in for your app`);
    setTimeout(() => setStatusMessage(''), 6000);
  };

  const handleAddFullAppPage = (name: string) => {
    if (!name?.trim()) return;
    const added = addFullAppRoutePage(projectFiles, name);
    if (!added) {
      setStatusMessage(
        '❌ Could not add route — need src/routes.jsx (or App.jsx with <Routes>) and a unique page name'
      );
      setTimeout(() => setStatusMessage(''), 6000);
      return;
    }
    setProjectFiles(added.files);
    setActiveFile(added.filePath);
    setStatusMessage(
      `📄 Added ${added.label} (${added.routePath}) — prompt to flesh out ${reactPageDisplayLabel(added.filePath)}`
    );
    setTimeout(() => setStatusMessage(''), 6000);
  };

  const handleRenamePage = (path: string, newName: string) => {
    const result = renameProjectPage(projectFiles, path, newName);
    if (!result) {
      setStatusMessage('❌ Could not rename page');
      setTimeout(() => setStatusMessage(''), 4000);
      return;
    }
    setProjectFiles(result.files);
    if (activeFile === path) {
      handleSelectFile(result.newPath);
    }
    setStatusMessage(`✏️ Renamed to ${pageDisplayLabel(result.newPath)}`);
    setTimeout(() => setStatusMessage(''), 5000);
  };

  const handleDeletePage = (path: string) => {
    const next = deleteProjectPage(projectFiles, path);
    if (!next) return;
    setProjectFiles(next);
    if (activeFile === path) {
      handleSelectFile('index.html');
    }
    setStatusMessage(`🗑️ Deleted ${pageDisplayLabel(path)}`);
    setTimeout(() => setStatusMessage(''), 5000);
  };

  const savedProjectTitle = useMemo(
    () =>
      activeProjectId
        ? savedProjects.find((p) => p.id === activeProjectId)?.title
        : undefined,
    [activeProjectId, savedProjects]
  );

  const pageContext = useMemo(
    () =>
      inferProjectContext({
        files: projectFiles,
        activePage: activeFile,
        generatedCode,
        businessName: projectContext?.business?.name ?? null,
        businessType: projectContext?.business?.businessType ?? null,
        savedProjectTitle,
        currentPrompt: prompt,
        lastPrompt: promptHistory[promptHistory.length - 1]?.prompt,
        promptHistory: promptHistory.map((h) => h.prompt),
      }),
    [
      projectFiles,
      activeFile,
      generatedCode,
      projectContext,
      promptHistory,
      savedProjectTitle,
      prompt,
    ]
  );

  const promptSuggestions = useMemo(
    () =>
      buildContextualSuggestions(
        {
          ...pageContext,
          currentPrompt: prompt,
          savedProjectTitle,
          businessType: projectContext?.business?.businessType,
          promptHistory: promptHistory.map((h) => h.prompt),
        },
        6
      ),
    [pageContext, prompt, savedProjectTitle, projectContext, promptHistory]
  );

  const applyAuditReport = (
    report: string,
    summary?: { fail?: number; warn?: number }
  ) => {
    const lines = report.split('\n').filter(Boolean);
    setActivityLog((prev) => [...prev.slice(-12), ...lines]);
    setStatusMessage(
      `📋 Export audit — ${summary?.fail ?? 0} blocking · ${summary?.warn ?? 0} warning(s)`
    );
    setTimeout(() => setStatusMessage(''), 15000);
  };

  const runExportAudit = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setStatusMessage('📋 Running full export audit…');
    try {
      const res = await fetch('/api/projects/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          files: filesToMap(projectFiles),
          generatedCode,
          activeFile,
          seo: seoSettings,
          subscriptionTier,
          subscriptionStatus,
          projectId: activeProjectId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage(`❌ ${data.error || 'Audit failed'}`);
        return;
      }
      applyAuditReport(data.report, data.audit?.summary);
    } catch {
      setStatusMessage('❌ Audit request failed — try again');
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    return () => {
      if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
      if (visualEditDebounceRef.current) clearTimeout(visualEditDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'niskbuild-preview-nav' && typeof e.data.path === 'string') {
        const path = e.data.path as string;
        if (projectFiles.some((f) => f.path === path)) {
          handleSelectFile(path);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [projectFiles, generatedCode, visualEditMode, inspectMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedVisualElement) {
      setInspectorOpen(true);
      setInspectorTab('styles');
    }
  }, [selectedVisualElement?.selector]);

  useEffect(() => {
    if (visualEditDebounceRef.current) clearTimeout(visualEditDebounceRef.current);
  }, [selectedVisualElement?.selector]);

  const persistVisualEdit = async (styles: StyleChanges, element: SelectedVisualElement) => {
    if (!isExportableCode(generatedCode)) return;

    setVisualEditApplying(true);
    setVisualEditHistory((prev) => [...prev, generatedCode]);

    try {
      const res = await fetch('/api/visual-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          currentCode: generatedCode,
          selector: element.selector,
          breadcrumb: element.breadcrumb,
          styles,
          isMobile: visualMobilePreview && canUseVisualEditorFull(subscriptionTier, subscriptionStatus),
          sessionId: user?.id || 'builder',
          projectId: activeProjectId,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setVisualEditHistory((prev) => prev.slice(0, -1));
        if (res.status === 403 || res.status === 402) {
          handleExportError(data.error || 'Visual edit requires Pro plan and credits', data.upgrade);
        } else {
          showToast(data.error || 'Visual edit failed', { error: true });
        }
        return;
      }

      if (data.code) {
        applyGeneratedCode(data.code, `🎨 Visual edit — ${data.creditsUsed ?? 0.3} credits used`);
        if (typeof data.creditsRemaining === 'number') {
          setCloudCreditsRemaining(data.creditsRemaining);
        }
        const editPrompt = `Visual edit: ${selectedVisualElement?.selector || 'element'}`;
        void saveProjectVersionSilent(
          data.code,
          editPrompt,
          Number(data.creditsUsed) || 0.3
        );
        void recordBuilderTurn({
          prompt: editPrompt,
          outcome: 'edited',
          outcome_detail: 'Visual editor style change applied',
          model_id: 'visual-edit',
          model_label: 'Visual edit',
          credits_used: Number(data.creditsUsed) || 0.3,
        });
      }
    } catch {
      setVisualEditHistory((prev) => prev.slice(0, -1));
      showToast('Visual edit failed — network error', { error: true });
    } finally {
      setVisualEditApplying(false);
    }
  };

  const handleVisualStyleChange = (key: keyof StyleChanges, value: string | number) => {
    if (!selectedVisualElement) return;

    const newStyles = { ...stylePanel, [key]: value };
    setStylePanel(newStyles);

    broadcastToPreviewIframes({
      type: 'nisk-visual-apply',
      selector: selectedVisualElement.selector,
      styles: { [key]: value },
    });

    if (visualEditDebounceRef.current) clearTimeout(visualEditDebounceRef.current);
    visualEditDebounceRef.current = setTimeout(() => {
      persistVisualEdit(newStyles, selectedVisualElement);
    }, 600);
  };

  const handleVisualUndo = () => {
    if (visualEditHistory.length === 0) return;
    const previous = visualEditHistory[visualEditHistory.length - 1];
    setVisualEditHistory((prev) => prev.slice(0, -1));
    applyGeneratedCode(previous, '↩️ Reverted last visual edit');
    setSelectedVisualElement(null);
    broadcastToPreviewIframes({ type: 'nisk-visual-clear-selection' });
  };

  const handleVisualReset = () => {
    if (!aiOriginalCodeRef.current) return;
    setVisualEditHistory([]);
    applyGeneratedCode(aiOriginalCodeRef.current, '🔄 Reset to AI original');
    setSelectedVisualElement(null);
    broadcastToPreviewIframes({ type: 'nisk-visual-clear-selection' });
  };

  const toggleVisualEditMode = () => {
    if (!canUseVisualEditor(subscriptionTier, subscriptionStatus)) {
      handleExportError('Visual editing requires Free or an active paid plan.', true);
      return;
    }
    if (!isExportableCode(generatedCode)) {
      showToast('Generate an app first before using visual edit mode.', { error: true });
      return;
    }
    setVisualEditMode((prev) => {
      const next = !prev;
      if (next) {
        setInspectMode(false);
        setInspectTarget(null);
        if (!aiOriginalCodeRef.current) {
          aiOriginalCodeRef.current = generatedCode;
        }
      }
      return next;
    });
  };

  const restoreFromZip = async (file: File) => {
    const zip = await JSZip.loadAsync(file);
    const configEntry =
      zip.file('generated-app/niskbuild.config.json') ||
      zip.file('niskbuild.config.json');

    if (!configEntry) {
      showToast('No niskbuild.config.json found — this ZIP may not be a NiskBuild export.', { error: true });
      return;
    }

    const config = parseNiskBuildConfig(JSON.parse(await configEntry.async('string')));
    if (!config) {
      showToast('Invalid niskbuild.config.json', { error: true });
      return;
    }

    const mainCode = config.files['index.html'] || Object.values(config.files)[0] || '';
    const lastHist = config.promptHistory[config.promptHistory.length - 1]?.prompt || '';
    setPrompt(extractUserPromptFromScoped(lastHist));
    setPromptHistory(
      config.promptHistory.map((e) => ({
        ...e,
        prompt: extractUserPromptFromScoped(e.prompt),
      }))
    );
    syncFilesFromCode(mainCode, config.files);
    if (user?.id) {
      recordLocalWork(user.id, estimateTokens(mainCode));
    }
    applyGeneratedCode(mainCode, '📂 Project restored from local ZIP sync');
    setActiveFile(config.activeFile || 'index.html');
  };

  const handleAgeGateComplete = () => {
    setShowAgeGate(false);
    const fromLogin = searchParams.get('welcome') === '1';
    const needsOnboarding = fromLogin || (user ? !hasCompletedOnboarding(user.id) : false);
    // After age attestation, continue optional demographic / welcome onboarding.
    void (async () => {
      const privacyRes = await fetch('/api/settings/privacy').catch(() => null);
      const privacy = privacyRes?.ok ? await privacyRes.json() : null;
      if (needsOnboarding && privacy?.demographicTier === 'unspecified') {
        setShowDemographic(true);
      } else if (needsOnboarding) {
        setShowWelcome(true);
      }
    })();
  };

  const handleDemographicComplete = (_tier: DemographicTier) => {
    setShowDemographic(false);
    const fromLogin = searchParams.get('welcome') === '1';
    if (user && (fromLogin || !hasCompletedOnboarding(user.id))) {
      setShowWelcome(true);
    }
  };

  const handleWelcomeComplete = () => {
    if (user) markOnboardingComplete(user.id);
    setShowWelcome(false);
    router.replace('/builder');
  };

  const handlePlan = async (promptOverride?: string) => {
    const effectivePrompt = (promptOverride ?? prompt).trim();
    if (!effectivePrompt) return;

    setIsGenerating(true);
    setArchitecturePlan(null);
    setStatusMessage('📋 Generating architecture plan (0 credits)...');

    try {
      const res = await fetch('/api/builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planOnly: true, prompt: effectivePrompt }),
      });
      const data = await res.json();

      if (data.success && data.plan) {
        setArchitecturePlan(data.plan);
        setStatusMessage('✅ Plan ready — review roadmap, then Build from plan');
      } else {
        setStatusMessage(`❌ ${data.error || 'Plan generation failed'}`);
      }
    } catch {
      setStatusMessage('❌ Network error generating plan');
    } finally {
      setIsGenerating(false);
      setTimeout(() => setStatusMessage(''), 8000);
    }
  };

  const handleGenerate = async (promptOverride?: string) => {
    const basePrompt = (promptOverride ?? prompt).trim();
    if (!basePrompt) return;

    // Clear local draft once a real generation starts (success path continues below).
    clearPromptDraft(activeProjectId);
    clearPromptDraft(null);

    if (isFullAppAuditPrompt(basePrompt)) {
      await runExportAudit();
      return;
    }

    // Auto mode: choose the model from the prompt, plan and remaining credits.
    let effectiveModelId = generationModelId;
    if (getAutoModelEnabled() && !useLocalOllama) {
      const pick = pickAutoModel(basePrompt, {
        fullApp: outputMode === 'full-app',
        tier: subscriptionTier,
        bypass: platformOwnerBypass,
        creditsRemaining: cloudCreditsRemaining,
      });
      effectiveModelId = pick.id;
      setActivityLog((prev) => [...prev.slice(-48), pick.reason]);
    }

    const placesContext = buildGooglePlacesPrompt(projectContext?.business);
    // User-visible / persisted prompt only — never the AI multi-page wrapper.
    const userFacingPrompt = extractUserPromptFromScoped(
      placesContext ? `${basePrompt}\n\n${placesContext}` : basePrompt
    );
    // If the textarea still holds a leaked scoped blob (legacy drafts/turns), scrub it now.
    if (userFacingPrompt !== prompt.trim()) {
      setPrompt(userFacingPrompt);
    }

    let filesForGen = projectFiles;
    let activeForGen = activeFile;

    const isFullAppGen = outputMode === 'full-app';

    const pageIntent = !isFullAppGen ? detectAddPageIntent(basePrompt) : null;
    const hasExportableIndex = projectFiles.some(
      (f) => f.path === 'index.html' && isExportableCode(f.content || '')
    );
    if (pageIntent && (isExportableCode(generatedCode) || hasExportableIndex)) {
      const indexHtml =
        projectFiles.find((f) => f.path === 'index.html')?.content?.trim() || generatedCode;
      const added = addProjectPage(projectFiles, indexHtml, pageIntent.pageName);
      filesForGen = added.files;
      activeForGen = added.path;
      if (added.created) {
        setProjectFiles(added.files);
        setActiveFile(added.path);
        setStatusMessage(
          `📄 Created ${pageDisplayLabel(added.path)} — generating content from your prompt…`
        );
      } else if (activeFile !== added.path) {
        setActiveFile(added.path);
      }
    }

    const ctx = inferProjectContext({
      files: filesForGen,
      activePage: activeForGen,
      generatedCode,
      businessName: projectContext?.business?.name ?? null,
      businessType: projectContext?.business?.businessType ?? null,
      savedProjectTitle,
      currentPrompt: userFacingPrompt,
      lastPrompt: promptHistory[promptHistory.length - 1]?.prompt,
      promptHistory: promptHistory.map((h) => h.prompt),
    });
    const indexHtmlForContext =
      filesForGen.find((f) => f.path === 'index.html')?.content?.trim() ||
      (isExportableCode(generatedCode) ? generatedCode : '');
    const activeHtmlForContext =
      filesForGen.find((f) => f.path === activeForGen)?.content?.trim() ||
      (activeForGen === 'index.html' && isExportableCode(generatedCode) ? generatedCode : '');
    // AI-only HTML page wrapper — never used for Full App mode.
    const effectivePrompt = isFullAppGen
      ? userFacingPrompt
      : buildPageScopedPrompt(userFacingPrompt, ctx, {
          indexHtml: indexHtmlForContext,
          activeHtml: activeHtmlForContext,
        });
    const historyEntry: NiskBuildPromptEntry = {
      prompt: userFacingPrompt,
      timestamp: new Date().toISOString(),
    };
    const narrationContext = formatNarrationContext({
      pageLabel: isFullAppGen ? 'Full App' : ctx.pageLabel,
      siteKind: isFullAppGen ? 'react-app' : ctx.siteKind,
      businessName: ctx.businessName,
      projectTitle: savedProjectTitle ?? ctx.projectTitle,
      primaryHeading: ctx.primaryHeading,
      activePage: isFullAppGen ? 'full-app' : ctx.activePage,
    });

    if (planMode && !promptOverride?.includes('TARGETED EDIT')) {
      await handlePlan(effectivePrompt);
      return;
    }

    setIsGenerating(true);
    setStreamingCode('');
    setStreamingSteps([]);
    setStreamingNarration(derivePromptNarrationFallback(userFacingPrompt, narrationContext));
    setVisualEditHistory([]);
    setSelectedVisualElement(null);
    aiOriginalCodeRef.current = null;
    setGeneratedCode('// Generating...');
    setPreviewHtml(
      isFullAppGen
        ? fullAppPreviewPlaceholder({ generating: true, fileCount: 0 })
        : '<div style="padding:2rem;text-align:center;color:#94A3B8;background:#0B0F19;height:100%">🔄 Generating your app...</div>'
    );

    const genStartedAt = performance.now();
    let clientTtfcMs: number | null = null;
    let lastProgressSource: LiveProgressSource = 'none';

    const session = await getSafeSession();
    const sandbox = !platformOwnerBypass && isSandboxTier(subscriptionTier);
    const onProductionHost =
      typeof window !== 'undefined' &&
      !['localhost', '127.0.0.1'].includes(window.location.hostname);
    const useLocalPath =
      !isFullAppGen &&
      !onProductionHost &&
      (sandbox || (useLocalOllama && canUseLocalOllama(subscriptionTier)));

    if (isFullAppGen && useLocalOllama && !onProductionHost) {
      setStatusMessage('⚛️ Full App mode uses cloud generation (local Ollama skipped for this run)');
    }

    if (useLocalPath) {
      setStatusMessage('🖥️ Generating via local Ollama...');
      setStreamingNarration(derivePromptNarrationFallback(userFacingPrompt, narrationContext));
      try {
        const localRes = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: effectivePrompt, projectId: activeProjectId }),
          credentials: 'include',
        });
        const localData = await localRes.json();

        if (localRes.ok && localData.success && localData.code) {
          const durationMs = Math.round(performance.now() - genStartedAt);
          const markerCount = countProgressMarkers(localData.code);
          const localProgress = resolveLiveProgress(localData.code);
          reportBuildPerformance({
            source: 'local_ollama',
            ttfcMs: durationMs,
            durationMs,
            success: true,
            codeChars: localData.code.length,
            progressSource: localProgress.source,
            markerCount,
          });
          if (session?.user?.id) {
            recordLocalGeneration(session.user.id, userFacingPrompt, localData.code);
          }
          applyGeneratedCode(
            localData.code,
            '✅ Generated via Local Ollama',
            historyEntry,
            { activePage: activeForGen, files: filesForGen }
          );
          const localMerged = mergeGeneratedIntoFiles(filesForGen, activeForGen, localData.code);
          const localProjectId = await persistGenerationAfterSuccess(
            localData.code,
            userFacingPrompt,
            0,
            localMerged,
            activeForGen
          );
          void recordBuilderTurn(
            {
              prompt: userFacingPrompt,
              outcome: 'built',
              outcome_detail: 'Generated via Local Ollama',
              model_id: 'local-ollama',
              model_label: 'Local Ollama',
              credits_used: 0,
            },
            localProjectId
          );
          return;
        }

        setGeneratedCode(`// Error: ${localData.error || 'Local generation failed'}`);
        setPreviewHtml(
          `<div style="padding:2rem;color:#EF4444;background:#1a0a0a;height:100%;text-align:center"><h3>❌ Local AI Failed</h3><p>${localData.error || 'Unknown error'}</p></div>`
        );
        if (sandbox) {
          setPreviewHtml(
            `<div style="padding:2rem;color:#94A3B8;background:#1a1612;height:100%;text-align:center"><h3>Sandbox — Local AI</h3><p>Run Ollama locally, or <a href="/pricing" style="color:#d49a5c">upgrade to Pro</a> for cloud AI.</p></div>`
          );
        }
        setStatusMessage(`❌ ${localData.error || 'Local generation failed'}`);
        void recordBuilderTurn({
          prompt: userFacingPrompt,
          outcome: 'failed',
          outcome_detail: localData.error || 'Local generation failed',
          model_id: 'local-ollama',
          model_label: 'Local Ollama',
          credits_used: 0,
        });
      } catch {
        setGeneratedCode('// Failed to reach local Ollama.');
        setPreviewHtml(
          sandbox
            ? '<div style="padding:2rem;color:#94A3B8;text-align:center;background:#0B0F19;height:100%"><h3>Sandbox mode</h3><p>Start Ollama on your machine, or upgrade for cloud AI.</p></div>'
            : '<div style="padding:2rem;color:#EF4444;text-align:center">❌ Network error — is Ollama running?</div>'
        );
        setStatusMessage('❌ Network error');
        void recordBuilderTurn({
          prompt: userFacingPrompt,
          outcome: 'failed',
          outcome_detail: 'Network error reaching local Ollama',
          model_id: 'local-ollama',
          model_label: 'Local Ollama',
          credits_used: 0,
        });
      } finally {
        setIsGenerating(false);
        setStreamingNarration('');
        setStreamingSteps([]);
        setTimeout(() => setStatusMessage(''), 8000);
      }
      return;
    }

    setStatusMessage(
      isFullAppGen
        ? sandbox
          ? '⚛️ Generating Full App (React + Vite) with trial cloud credits…'
          : '⚛️ Generating Full App (React + Vite) with cloud AI…'
        : sandbox
          ? '☁️ Generating with your free trial cloud credits...'
          : '☁️ Generating with cloud AI (live)...'
    );

    try {
      const { code, error } = await readCloudGenerateStream(
        effectivePrompt,
        activeProjectId,
        {
          onNarration: (accumulated) => setStreamingNarration(accumulated),
          onStatus: (message) => setStatusMessage(message),
          onCodeChunk: (accumulated) => {
            setStreamingCode(accumulated);
            const progress = resolveLiveProgress(accumulated);
            lastProgressSource = progress.source;
            setStreamingSteps(progress.steps);
            if (
              clientTtfcMs === null &&
              accumulated.length >= PREVIEW_MIN_CODE_CHARS
            ) {
              clientTtfcMs = Math.round(performance.now() - genStartedAt);
            }
            if (isFullAppGen) {
              const partial = parseFullAppBundle(accumulated);
              if (partial.fileCount > 0) {
                setProjectFiles(fullAppFilesToProjectFiles(partial.files));
              }
              setPreviewHtml(
                fullAppPreviewPlaceholder({
                  generating: true,
                  fileCount: partial.fileCount,
                })
              );
              return;
            }
            const displayCode = stripProgressMarkers(accumulated);
            if (!(ctx.isExistingProject && isHtmlPage(activeForGen) && activeForGen !== 'index.html')) {
              setGeneratedCode(displayCode);
            }
            if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
            previewDebounceRef.current = setTimeout(() => {
              const cleaned = cleanGeneratedCode(accumulated);
              if (cleaned.length >= PREVIEW_MIN_CODE_CHARS) {
                setPreviewHtml(wrapPreviewHtml(cleaned));
              }
            }, PREVIEW_STREAM_DEBOUNCE_MS);
          },
        },
        {
          narrationContext,
          modelId: effectiveModelId,
          outputMode: isFullAppGen ? 'full-app' : 'simple',
        }
      );

      const durationMs = Math.round(performance.now() - genStartedAt);
      const markerCount = countProgressMarkers(code);
      const finalProgress =
        lastProgressSource !== 'none'
          ? lastProgressSource
          : resolveLiveProgress(code).source;
      reportBuildPerformance({
        source: 'cloud_stream',
        ttfcMs: clientTtfcMs,
        durationMs,
        success: !error && !!code.trim(),
        codeChars: code.length,
        progressSource: finalProgress,
        markerCount,
      });

      setStreamingCode('');
      setStreamingNarration('');
      setStreamingSteps([]);

      const selectedModelMeta = getGenerationModel(effectiveModelId);

      if (error) {
        if (!code.trim()) {
          setGeneratedCode(`// Error: ${error}`);
          setPreviewHtml(
            `<div style="padding:2rem;color:#EF4444;background:#1a0a0a;height:100%;text-align:center"><h3>❌ Generation Failed</h3><p>${error}</p><p style="margin-top:1rem"><a href="/pricing" style="color:#d49a5c">View plans</a></p></div>`
          );
          setStatusMessage(`❌ ${error}`);
          void recordBuilderTurn({
            prompt: userFacingPrompt,
            outcome: 'failed',
            outcome_detail: error,
            model_id: selectedModelMeta.id,
            model_label: selectedModelMeta.shortLabel,
            credits_used: 0,
          });
          return;
        }

        // Mid-stream interruption: keep partial code for recovery, but do not treat as success.
        setGeneratedCode(code);
        setPreviewHtml(
          `<div style="padding:2rem;color:#FBBF24;background:#1a1612;height:100%;text-align:center"><h3>⚠️ Generation Interrupted</h3><p>${error}</p><p style="margin-top:0.75rem;color:#94A3B8">We kept the partial output in the editor. Click Generate again to retry.</p></div>`
        );
        setStatusMessage(`⚠️ Generation interrupted — ${error}`);
        void recordBuilderTurn({
          prompt: userFacingPrompt,
          outcome: 'interrupted',
          outcome_detail: error,
          model_id: selectedModelMeta.id,
          model_label: selectedModelMeta.shortLabel,
          credits_used: 0,
        });
        return;
      }

      if (!code.trim()) {
        setGeneratedCode('// Error: Generation returned empty code');
        setPreviewHtml(
          '<div style="padding:2rem;color:#EF4444;background:#1a0a0a;height:100%;text-align:center"><h3>❌ Generation Failed</h3><p>Empty response from cloud AI</p></div>'
        );
        setStatusMessage('❌ Generation failed');
        void recordBuilderTurn({
          prompt: userFacingPrompt,
          outcome: 'failed',
          outcome_detail: 'Empty response from cloud AI',
          model_id: selectedModelMeta.id,
          model_label: selectedModelMeta.shortLabel,
          credits_used: 0,
        });
        return;
      }

      if (session?.user?.id) {
        recordCloudGeneration(
          session.user.id,
          userFacingPrompt,
          code,
          selectedModelMeta.creditCost
        );
      }
      applyGeneratedCode(
        code,
        isFullAppGen
          ? '✅ Full App generated (React + Vite) — inspect files in the tree'
          : '✅ Generated via Cloud AI (live)',
        historyEntry,
        {
          activePage: activeForGen,
          files: filesForGen,
          outputMode: isFullAppGen ? 'full-app' : 'simple',
        }
      );
      const cloudMerged = isFullAppGen
        ? fullAppFilesToProjectFiles(parseFullAppBundle(code).files)
        : mergeGeneratedIntoFiles(filesForGen, activeForGen, code);
      const cloudPrimary = isFullAppGen
        ? fullAppPrimaryCode(parseFullAppBundle(code).files)
        : code;
      const cloudProjectId = await persistGenerationAfterSuccess(
        cloudPrimary,
        userFacingPrompt,
        selectedModelMeta.creditCost,
        cloudMerged.length ? cloudMerged : filesForGen,
        isFullAppGen
          ? cloudMerged.find((f) => f.path === 'src/App.jsx')?.path ||
              cloudMerged[0]?.path ||
              'package.json'
          : activeForGen
      );
      void recordBuilderTurn(
        {
          prompt: userFacingPrompt,
          outcome: 'built',
          outcome_detail: isFullAppGen
            ? `Full App via ${selectedModelMeta.shortLabel} (${cloudMerged.length} files)`
            : `Generated via ${selectedModelMeta.shortLabel}`,
          model_id: selectedModelMeta.id,
          model_label: selectedModelMeta.shortLabel,
          credits_used: selectedModelMeta.creditCost,
        },
        cloudProjectId
      );
    } catch {
      setStreamingCode('');
      setStreamingNarration('');
      setStreamingSteps([]);
      setGeneratedCode('// Failed to generate. Please try again.');
      setPreviewHtml('<div style="padding:2rem;color:#EF4444;text-align:center">❌ Network error — please try again</div>');
      setStatusMessage('❌ Network error');
      void recordBuilderTurn({
        prompt: userFacingPrompt,
        outcome: 'failed',
        outcome_detail: 'Network error',
        model_id: effectiveModelId,
        model_label: getGenerationModel(effectiveModelId).shortLabel,
        credits_used: 0,
      });
    } finally {
      setIsGenerating(false);
      setStreamingCode('');
      setStreamingNarration('');
      setStreamingSteps([]);
      setTimeout(() => setStatusMessage(''), 8000);
      // Credits are charged server-side during the stream, so re-read the balance
      // (otherwise the badge keeps showing the pre-build number until reload).
      fetch('/api/billing/summary', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && typeof d.creditsRemaining === 'number') setCloudCreditsRemaining(d.creditsRemaining);
        })
        .catch(() => {});
    }
  };

  const handleExportZip = async () => {
    const canExportFullApp = isFullAppProjectFiles(projectFiles);
    if (!canExportFullApp && !isExportableCode(generatedCode)) {
      showToast('Generate an app first before exporting.', { error: true });
      return;
    }

    setIsExporting(true);
    try {
      const response = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: generatedCode,
          prompt,
          promptHistory,
          files: filesToMap(projectFiles),
          activeFile,
          projectName: prompt.substring(0, 50) || 'NiskBuild Project',
          seo: seoSettings,
          outputMode: canExportFullApp || outputMode === 'full-app' ? 'full-app' : 'simple',
          backend:
            canExportFullApp || outputMode === 'full-app'
              ? {
                  connected: Boolean(fullAppBackendEnv?.supabaseUrl),
                  supabaseUrl: fullAppBackendEnv?.supabaseUrl ?? null,
                }
              : undefined,
        }),
      });

      if (!response.ok) {
        // Server may return HTML (e.g. unhandled module crash) — never assume JSON.
        const raw = await response.text();
        let err: { error?: string; upgrade?: boolean } = {};
        try {
          err = JSON.parse(raw) as { error?: string; upgrade?: boolean };
        } catch {
          const sniff = raw.trimStart().slice(0, 120).replace(/\s+/g, ' ');
          throw new Error(
            sniff.startsWith('<')
              ? `Export failed (HTTP ${response.status}): server returned HTML instead of JSON — check server logs`
              : sniff || `Export failed (HTTP ${response.status})`
          );
        }
        if (response.status === 403 && err.upgrade) {
          const upgrade = confirm(
            `${err.error}\n\nOpen Pricing to upgrade?`
          );
          if (upgrade) window.location.href = '/pricing';
          return;
        }
        throw new Error(err.error || 'Export failed');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const savedTitle = activeProjectId
        ? savedProjects.find((p) => p.id === activeProjectId)?.title
        : null;
      const baseName = slugifyProjectName(savedTitle || prompt.substring(0, 50) || 'project');
      const versionSuffix = currentVersionNumber > 0 ? `-v${currentVersionNumber}` : '';
      a.download = `${baseName}${versionSuffix}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      const watermarked = response.headers.get('X-NiskBuild-Watermarked') === '1';
      const runtime = response.headers.get('X-NiskBuild-Export-Runtime') || '';
      const shipCss = response.headers.get('X-NiskBuild-Ship-Css') || 'unknown';
      showToast(
        watermarked
          ? '✅ ZIP exported with Sandbox watermark — upgrade for clean exports'
          : runtime === 'full-app'
            ? '✅ Full App ZIP exported — unzip, npm install && npm run dev'
            : shipCss === 'compiled'
              ? '✅ ZIP exported with compiled Tailwind CSS — your code, your ownership'
              : shipCss === 'cdn-fallback'
                ? '✅ ZIP exported (Tailwind CDN fallback — check server logs)'
                : '✅ ZIP exported — your code, your ownership'
      );
    } catch (err) {
      showToast(`Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`, { error: true });
    } finally {
      setIsExporting(false);
    }
  };

  const buildMobileExportPayload = (): MobileExportPayload => {
    if (activeProjectId) {
      return { projectId: activeProjectId };
    }
    return {
      inline: {
        title: prompt.substring(0, 50) || 'NiskBuild Project',
        prompt,
        generated_code: generatedCode,
        blueprint_json: blueprintData ?? undefined,
      },
    };
  };

  const handleOpenMobileExport = () => {
    if (!isExportableCode(generatedCode)) {
      showToast('Generate an app first before exporting.', { error: true });
      return;
    }
    if (!canExportPwa(subscriptionTier, subscriptionStatus)) {
      handleExportError('PWA export requires an active Basic plan or above.', true);
      return;
    }
    setShowMobileExport(true);
  };

  const handleExportPwa = async () => {
    setMobileExporting('pwa');
    try {
      const result = await requestPwaExport(buildMobileExportPayload());
      if (!result.ok) {
        handleExportError(result.error || 'PWA export failed', result.upgrade);
        return;
      }
      downloadBlob(result.blob!, result.filename!);
      setShowMobileExport(false);
      setStatusMessage('✅ PWA bundle exported');
      setTimeout(() => setStatusMessage(''), 5000);
    } catch (err) {
      handleExportError(err instanceof Error ? err.message : 'PWA export failed');
    } finally {
      setMobileExporting(null);
    }
  };

  const handleExportNative = async () => {
    setMobileExporting('native');
    try {
      const result = await requestNativeExport(buildMobileExportPayload());
      if (!result.ok) {
        handleExportError(result.error || 'Native export failed', result.upgrade);
        return;
      }
      downloadBlob(result.blob!, result.filename!);
      setShowMobileExport(false);
      setStatusMessage('✅ Native bundle exported');
      setTimeout(() => setStatusMessage(''), 5000);
    } catch (err) {
      handleExportError(err instanceof Error ? err.message : 'Native export failed');
    } finally {
      setMobileExporting(null);
    }
  };

  const handleDeployLive = async () => {
    if (!isExportableCode(generatedCode)) {
      showToast('Generate an app first before deploying.', { error: true });
      return;
    }

    // Clean only here — /api/previews compiles static Tailwind server-side (Node-only).
    let html = cleanGeneratedCode(
      projectFiles.find((f) => f.path === 'index.html')?.content?.trim() || generatedCode
    );
    if (seoSettings.title || seoSettings.metaDescription) {
      html = injectSeoIntoHtml(html, seoSettings);
    }
    setStatusMessage('🌐 Publishing live preview link...');

    try {
      const res = await fetch('/api/previews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          html,
          title: prompt?.substring(0, 80) || 'NiskBuild Preview',
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 403) {
          const upgrade = confirm(
            `${data.error || 'Live preview requires an active paid plan.'}\n\nOpen Pricing?`
          );
          if (upgrade) window.location.href = '/pricing';
        } else {
          showToast(data.error || 'Failed to publish preview link', { error: true });
        }
        setStatusMessage(`❌ ${data.error || 'Preview publish failed'}`);
        return;
      }

      const opened = window.open(data.url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        try {
          await navigator.clipboard.writeText(data.url);
          setStatusMessage(`✅ Link copied — ${data.url}`);
        } catch {
          setStatusMessage(`✅ Live preview: ${data.url}`);
        }
      } else {
        setStatusMessage(`✅ Live preview published — ${data.url}`);
      }
    } catch {
      setStatusMessage('❌ Failed to publish preview link');
    }

    setTimeout(() => setStatusMessage(''), 8000);
  };

  const loadProjectSeo = async (projectId: string) => {
    try {
      const res = await fetch(`/api/seo?projectId=${projectId}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (data.seo) setSeoSettings(data.seo);
      } else {
        setSeoSettings({ ...DEFAULT_SEO_SETTINGS });
      }
    } catch {
      setSeoSettings({ ...DEFAULT_SEO_SETTINGS });
    }
  };

  const handleSaveSeo = async () => {
    if (!activeProjectId) {
      setSeoMessage('Save your project first to persist SEO settings.');
      return;
    }
    setSeoSaving(true);
    setSeoMessage('');
    try {
      const res = await fetch('/api/seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ projectId: activeProjectId, seo: seoSettings }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.upgrade) {
          const upgrade = confirm(`${data.error}\n\nOpen Pricing?`);
          if (upgrade) window.location.href = '/pricing';
        } else {
          setSeoMessage(data.error || 'Failed to save SEO');
        }
        return;
      }
      if (data.seo) setSeoSettings(data.seo);
      setSeoMessage('✅ SEO settings saved');
    } catch {
      setSeoMessage('Failed to save SEO');
    } finally {
      setSeoSaving(false);
      setTimeout(() => setSeoMessage(''), 5000);
    }
  };

  const handleGenerateSeo = async () => {
    setSeoGenerating(true);
    setSeoMessage('');
    try {
      const res = await fetch('/api/seo/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          prompt,
          pageContent: cleanGeneratedCode(
            projectFiles.find((f) => f.path === 'index.html')?.content || generatedCode
          ),
          blueprint: blueprintData,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.upgrade) {
          const upgrade = confirm(`${data.error}\n\nOpen Pricing?`);
          if (upgrade) window.location.href = '/pricing';
        } else {
          setSeoMessage(data.error || 'AI SEO generation failed');
        }
        return;
      }
      const s = data.suggestion;
      setSeoSettings((prev) => ({
        ...prev,
        title: s.title || prev.title,
        metaDescription: s.metaDescription || prev.metaDescription,
        focusKeyword: s.focusKeyword || prev.focusKeyword,
        ogTitle: s.ogTitle || s.title || prev.ogTitle,
        ogDescription: s.ogDescription || s.metaDescription || prev.ogDescription,
        schemaJson: canUseSeoSchema(subscriptionTier, subscriptionStatus)
          ? s.suggestedSchema || prev.schemaJson
          : prev.schemaJson,
        seoScore: data.seoScore ?? prev.seoScore,
      }));
      setSeoMessage('✨ SEO fields updated from AI');
      setProjectSettingsTab('seo');
      setProjectSettingsOpen(true);
    } catch {
      setSeoMessage('AI SEO generation failed');
    } finally {
      setSeoGenerating(false);
      setTimeout(() => setSeoMessage(''), 6000);
    }
  };

  const handleIntegrationAdded = (code: string, message: string, creditsRemaining?: number) => {
    applyGeneratedCode(code, `✅ ${message}`);
    if (typeof creditsRemaining === 'number') {
      setCloudCreditsRemaining(creditsRemaining);
    }
    setStatusMessage(message);
    setTimeout(() => setStatusMessage(''), 8000);
    setProjectSettingsTab('integrations');
    setProjectSettingsOpen(true);
  };

  const filteredProjects = useMemo(() => {
    let list = [...savedProjects];
    const q = projectSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.prompt.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      if (projectSort === 'name') return a.title.localeCompare(b.title);
      if (projectSort === 'oldest') return a.created_at.localeCompare(b.created_at);
      return b.created_at.localeCompare(a.created_at);
    });
    return list;
  }, [savedProjects, projectSearch, projectSort]);

  const handleDeleteProject = async (project: SavedProject, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    if (!confirm(`Delete "${project.title}"? This cannot be undone.`)) return;

    const res = await fetch(`/api/projects?id=${project.id}`, { method: 'DELETE' });
    const data = await res.json();

    if (!res.ok) {
      showToast(`Delete failed: ${data.error || 'Unknown error'}`, { error: true });
    } else {
      setSavedProjects((prev) => prev.filter((p) => p.id !== project.id));
      setStatusMessage('🗑️ Project deleted');
      setTimeout(() => setStatusMessage(''), 3000);
    }
  };

  const handleSaveProject = async () => {
    if (!user) return;
    if (!isExportableCode(generatedCode)) {
      showToast('Generate an app first before saving.', { error: true });
      return;
    }

    const sandbox = !platformOwnerBypass && isSandboxTier(subscriptionTier);
    const limit = projectLimit || getProjectLimit(subscriptionTier);
    if (sandbox && savedProjects.length >= limit) {
      const upgrade = confirm(
        `Free tier limited to ${limit} project. Upgrade to Pro for more.\n\nOpen Pricing?`
      );
      if (upgrade) window.location.href = '/pricing';
      return;
    }

    const title = window.prompt('Project name:', prompt.substring(0, 50) || 'Untitled Project');
    if (!title) return;

    let org_id: string | null = null;
    if (teamOrgs.length > 0) {
      const lines = teamOrgs.map((o, i) => `${i + 1}) Team: ${o.name}`).join('\n');
      const pick = window.prompt(
        `Save location:\n0) Personal (only you)\n${lines}\n\nEnter 0 or a number:`,
        '0'
      );
      if (pick === null) return;
      const n = Number.parseInt(pick.trim(), 10);
      if (Number.isFinite(n) && n >= 1 && n <= teamOrgs.length) {
        org_id = teamOrgs[n - 1].id;
      }
    }

    const syncedFiles = projectFiles.map((f) =>
      f.path === 'index.html' ? { ...f, content: generatedCode } : f
    );
    const filesPayload = buildProjectFilesPayload(syncedFiles, activeFile);

    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        prompt,
        generated_code: generatedCode,
        files_json: filesPayload,
        project_context: projectContext,
        org_id,
      }),
    });
    const data = await res.json();

    if (!res.ok) {
      if (res.status === 403) {
        const upgrade = confirm(`${data.error}\n\nOpen Pricing to upgrade?`);
        if (upgrade) window.location.href = '/pricing';
      } else {
        showToast(`Save failed: ${data.error || 'Unknown error'}`, { error: true });
      }
    } else {
      setStatusMessage('✅ Project saved');
      if (data.project?.id) {
        setActiveProjectId(data.project.id);
        setActiveProjectIdLocal(data.project.id);
        saveWorkspaceSnapshot({
          generatedCode,
          prompt,
          activeFile,
          projectFiles: syncedFiles,
          projectId: data.project.id,
          updatedAt: new Date().toISOString(),
        });
        void flushPendingBuilderTurns(data.project.id);
        void fetchBuilderTurns(data.project.id).then(setBuilderTurns);
      }
      loadProjects();
      setTimeout(() => setStatusMessage(''), 3000);
    }
  };

  const loadProject = (project: SavedProject) => {
    setActiveProjectId(project.id);
    setActiveProjectIdLocal(project.id);
    void fetchProjectVersionNumber(project.id);
    void fetchBuilderTurns(project.id).then(setBuilderTurns);
    pendingBuilderTurnsRef.current = [];
    setPrompt(extractUserPromptFromScoped(project.prompt || ''));
    const ctx =
      project.project_context?.type === 'google_places' ? project.project_context : null;
    setProjectContext(ctx);

    const resolved = resolveProjectFiles(project.generated_code, project.files_json);
    setProjectFiles(resolved.files);
    setActiveFile(resolved.activeFile);
    const loadedMode: BuilderOutputMode = isFullAppProjectFiles(resolved.files)
      ? 'full-app'
      : 'simple';
    setOutputMode(loadedMode);
    setFullAppBackend(loadFullAppBackendLocal(project.id));
    lastCodeLenRef.current = project.generated_code.length;
    setGeneratedCode(project.generated_code);
    if (loadedMode === 'full-app') {
      setPreviewHtml(fullAppPreviewPlaceholder({ fileCount: resolved.files.length }));
    } else {
      const preview = getPreviewHtmlForPage(
        resolved.activeFile,
        resolved.files,
        project.generated_code
      );
      setPreviewHtml(wrapPreviewHtml(preview));
    }
    if (isExportableCode(project.generated_code) || isFullAppProjectFiles(resolved.files)) {
      aiOriginalCodeRef.current = project.generated_code;
      saveWorkspaceSnapshot({
        generatedCode: project.generated_code,
        prompt: project.prompt,
        activeFile: resolved.activeFile,
        projectFiles: resolved.files,
        projectId: project.id,
        updatedAt: new Date().toISOString(),
        outputMode: loadedMode,
      });
    }
    setStatusMessage(`📂 Loaded: ${project.title}`);
    setTimeout(() => setStatusMessage(''), 4000);

    void loadProjectSeo(project.id);
    setShowProjects(false);
    setActiveEditorTab('preview');
  };

  const handleGooglePlacesImport = (
    _business: GooglePlacesBusiness,
    context: GooglePlacesProjectContext
  ) => {
    setProjectContext(context);
    setPrompt(buildGooglePlacesUserPrompt(context.business));
    setStatusMessage(`📍 Imported ${context.business.name} — hit Generate to pre-fill`);
    setTimeout(() => setStatusMessage(''), 8000);
    setActiveEditorTab('chat');
  };

  const handleFigmaScreenshotBuild = async (combinedPrompt: string) => {
    setPlanMode(false);
    setPrompt(combinedPrompt);
    setStatusMessage('🎨 Building from Figma screenshot…');
    await handleGenerate(combinedPrompt);
  };

  const handleNewProject = () => {
    if (
      (isExportableCode(generatedCode) || isFullAppProjectFiles(projectFiles)) &&
      !confirm('Start a new project? Current unsaved work will be cleared.')
    ) {
      return;
    }
    setPrompt('');
    setGeneratedCode('');
    setPreviewHtml(
      outputMode === 'full-app' ? fullAppPreviewPlaceholder() : PLACEHOLDER_PREVIEW
    );
    setProjectFiles(buildProjectFiles(''));
    setActiveFile('index.html');
    setPromptHistory([]);
    setBlueprintData(null);
    setActiveProjectId(null);
    setActiveProjectIdLocal(null);
    setFullAppBackend(null);
    clearWorkspaceSnapshot();
    clearPromptDraft(null);
    setBuilderTurns([]);
    pendingBuilderTurnsRef.current = [];
    setCurrentVersionNumber(0);
    setVersionHistoryOpen(false);
    setSeoSettings({ ...DEFAULT_SEO_SETTINGS });
    setSeoMessage('');
    setVisualEditHistory([]);
    setSelectedVisualElement(null);
    setVisualEditMode(false);
    setInspectMode(false);
    setInspectTarget(null);
    setArchitecturePlan(null);
    setProjectContext(null);
    setStatusMessage('');
    aiOriginalCodeRef.current = null;
    setActiveEditorTab('preview');
    setInspectorOpen(false);
    setInspectorTab('code');
  };

  const handleTargetedEdit = async (changePrompt: string) => {
    if (!inspectTarget) return;
    const userRequest = changePrompt.trim();
    // Keep the textarea on the user's short instruction — TARGETED EDIT context is AI-only.
    if (userRequest) setPrompt(userRequest);
    const scoped = `${extractUserPromptFromScoped(prompt)}\n\nTARGETED EDIT — only modify this element, do not change unrelated layout:\nElement: <${inspectTarget.tag.toLowerCase()}>${inspectTarget.id ? ` id="${inspectTarget.id}"` : ''}${inspectTarget.classes ? ` class="${inspectTarget.classes}"` : ''}\nText snippet: "${inspectTarget.text}"\nChange requested: ${changePrompt}`;
    setInspectTarget(null);
    setInspectMode(false);
    await handleGenerate(scoped);
  };

  if (authChecking) {
    return (
      <div className="h-screen flex items-center justify-center bg-[var(--background)]">
        <div className="text-center p-8 rounded-2xl bg-nisk-card shadow-lg border border-nisk">
          <div className="w-10 h-10 border-4 border-[var(--primary)] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-nisk-muted text-sm font-medium">Loading builder...</p>
        </div>
      </div>
    );
  }

  const userName = user?.email?.split('@')[0];
  const canAct = isExportableCode(generatedCode) || isFullAppProjectFiles(projectFiles);
  const canPwa = canExportPwa(subscriptionTier, subscriptionStatus);
  const canNative = canExportNative(subscriptionTier, subscriptionStatus);
  const canVisualEdit = canUseVisualEditor(subscriptionTier, subscriptionStatus);
  const canVisualEditFull = canUseVisualEditorFull(subscriptionTier, subscriptionStatus);
  const canGooglePlaces = canImportGooglePlaces(subscriptionTier, subscriptionStatus);
  const canCompetitorIntel = canUseCompetitorIntel(subscriptionTier, subscriptionStatus);
  const canSocialProof = canUseSocialProofAggregator(subscriptionTier, subscriptionStatus);
  const cloudCreditsAllowance = getCloudCreditsForTier(subscriptionTier);
  const importedBusinessName = projectContext?.business?.name ?? null;
  const recentProjects = savedProjects.slice(0, 5);

  const previewFrameClass =
    visualMobilePreview && canVisualEditFull
      ? previewFrameClassForDevice('mobile')
      : previewFrameClassForDevice(previewDevice);

  return (
    <SubscriptionGuard>
    <Layout variant="builder">
      <AgeGateModal open={showAgeGate} onComplete={handleAgeGateComplete} />
      <DemographicOnboarding open={showDemographic} onComplete={handleDemographicComplete} />
      <WelcomeAssistant open={showWelcome} onComplete={handleWelcomeComplete} userName={userName} />
      <HelpAssistant
        mode="user"
        projectId={activeProjectId}
        builderSurface={{
          projectSettingsOpen,
          projectSettingsTab,
          inspectorOpen,
          inspectorTab,
          visualEditMode,
        }}
      />
      <MobileExportModal
        open={showMobileExport}
        projectTitle={prompt.substring(0, 50) || 'Untitled Project'}
        canPwa={canPwa}
        canNative={canNative}
        exporting={mobileExporting}
        onClose={() => setShowMobileExport(false)}
        onExportPwa={handleExportPwa}
        onExportNative={handleExportNative}
      />
      <SocialPublisherPanel
        open={socialPublisherOpen}
        onClose={() => setSocialPublisherOpen(false)}
        prompt={prompt}
        blueprint={blueprintData}
        subscriptionTier={subscriptionTier}
        subscriptionStatus={subscriptionStatus}
        purchasedTemplates={purchasedTemplates}
      />

        <button
        onClick={() => setShowWelcome(true)}
        className="hidden md:flex fixed bottom-4 right-20 z-40 w-10 h-10 rounded-full bg-nisk-card border border-nisk text-[var(--primary)] hover:border-[var(--primary)] shadow-lg transition-colors items-center justify-center text-sm font-bold"
        title="Help tour (? for shortcuts)"
        aria-label="Open help tour"
      >
        ?
      </button>

      <div className="h-full flex">
        <BuilderSidebar
          onProjectsClick={() => setShowProjects((v) => !v)}
          projectCount={savedProjects.length}
          projectsOpen={showProjects}
        />

        <div className="flex-1 min-w-0 flex flex-col min-h-0 relative">
        {!platformOwnerBypass && isSandboxTier(subscriptionTier) && savedProjects.length >= projectLimit && (
          <div className="shrink-0 bg-[var(--copper-primary)]/10 border-b border-[var(--copper-primary)]/30 p-3 text-center">
            <p className="text-[var(--copper-melt)] text-sm">
              Free tier limit: {savedProjects.length}/{projectLimit} project.{' '}
              <a href="/pricing" className="text-[var(--primary)] hover:underline ml-1">
                Upgrade to Pro →
              </a>
            </p>
          </div>
        )}
        {showProOllamaBanner && subscriptionTier === 'pro' && (
          <div className="shrink-0 flex items-start justify-between gap-3 px-4 py-2.5 border-b border-[var(--accent-cyan)]/30 bg-[var(--accent-cyan)]/10">
            <p className="text-xs text-gray-200 leading-relaxed">{LOCAL_OLLAMA_PRO_BANNER}</p>
            <button
              type="button"
              onClick={() => setShowProOllamaBanner(false)}
              className="shrink-0 text-nisk-muted hover:text-white text-sm px-1"
              aria-label="Dismiss banner"
            >
              ✕
            </button>
          </div>
        )}
        <BuilderProjectsDrawer
          open={showProjects}
          onClose={() => setShowProjects(false)}
          projects={savedProjects}
          filteredProjects={filteredProjects}
          projectSearch={projectSearch}
          projectSort={projectSort}
          onSearchChange={setProjectSearch}
          onSortChange={setProjectSort}
          onLoad={loadProject}
          onDelete={handleDeleteProject}
        />

        <BuilderWorkspaceLayout
          userId={user?.id}
          subscriptionTier={subscriptionTier}
          subscriptionStatus={subscriptionStatus}
          platformOwnerBypass={platformOwnerBypass}
          cloudCreditsRemaining={cloudCreditsRemaining}
          cloudCreditsAllowance={cloudCreditsAllowance}
          recentProjects={recentProjects}
          onNewProject={handleNewProject}
          onLoadRecentProject={(p) => {
            const full = savedProjects.find((s) => s.id === p.id);
            if (full) loadProject(full);
          }}
          onOpenAllProjects={() => setShowProjects(true)}
          projectLimit={projectLimit}
          savedProjectsCount={savedProjects.length}
          canAct={canAct}
          canPwa={canPwa}
          canVisualEdit={canVisualEdit}
          canVisualEditFull={canVisualEditFull}
          canUseLocalOllama={canUseLocalOllama(subscriptionTier)}
          prompt={prompt}
          onPromptChange={setPrompt}
          onGenerate={() => handleGenerate()}
          promptAutosaveEnabled={promptAutosaveEnabled}
          onPromptAutosaveChange={handlePromptAutosaveChange}
          isGenerating={isGenerating}
          statusMessage={statusMessage}
          activityLog={activityLog}
          streamingCode={streamingCode}
          streamingNarration={streamingNarration}
          streamingSteps={streamingSteps}
          builderTurns={builderTurns}
          onReuseBuilderTurnPrompt={(p) => {
            setPrompt(extractUserPromptFromScoped(p));
            setActiveEditorTab('chat');
          }}
          planMode={planMode}
          onPlanModeChange={setPlanMode}
          outputMode={outputMode}
          onOutputModeChange={setOutputMode}
          fullAppBackendEnv={fullAppBackendEnv}
          onFullAppBackendChange={setFullAppBackend}
          previewHtml={previewHtml}
          placeholderPreview={PLACEHOLDER_PREVIEW}
          previewFrameClass={previewFrameClass}
          previewDevice={previewDevice}
          onPreviewDeviceChange={setPreviewDevice}
          canShareSocial={canAct}
          onOpenSocialPublisher={() => setSocialPublisherOpen(true)}
          visualEditMode={visualEditMode}
          visualMobilePreview={visualMobilePreview}
          selectedVisualElement={selectedVisualElement}
          stylePanel={stylePanel}
          visualEditApplying={visualEditApplying}
          visualEditHistoryLength={visualEditHistory.length}
          hasAiOriginal={!!aiOriginalCodeRef.current}
          inspectMode={inspectMode}
          inspectTarget={inspectTarget}
          onToggleVisualEdit={toggleVisualEditMode}
          onToggleMobilePreview={() => setVisualMobilePreview((v) => !v)}
          onVisualUndo={handleVisualUndo}
          onVisualReset={handleVisualReset}
          onStyleChange={handleVisualStyleChange}
          onToggleInspect={() => {
            setInspectMode((v) => !v);
            setInspectTarget(null);
          }}
          onClearInspectTarget={() => setInspectTarget(null)}
          onTargetedEdit={handleTargetedEdit}
          onSave={handleSaveProject}
          onExportZip={handleExportZip}
          onMobileExport={handleOpenMobileExport}
          onDeployLive={handleDeployLive}
          isExporting={isExporting}
          mobileExporting={mobileExporting !== null}
          onRestoreZip={restoreFromZip}
          isDraggingZip={isDraggingZip}
          onDragOver={(e) => { e.preventDefault(); setIsDraggingZip(true); }}
          onDragLeave={() => setIsDraggingZip(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setIsDraggingZip(false);
            const file = e.dataTransfer.files[0];
            if (file?.name.endsWith('.zip')) await restoreFromZip(file);
          }}
          mobileTab={activeEditorTab}
          onMobileTabChange={setActiveEditorTab}
          inspectorOpen={inspectorOpen}
          onInspectorOpenChange={setInspectorOpen}
          inspectorTab={inspectorTab}
          onInspectorTabChange={setInspectorTab}
          projectSettingsOpen={projectSettingsOpen}
          onProjectSettingsOpenChange={setProjectSettingsOpen}
          projectSettingsTab={projectSettingsTab}
          onProjectSettingsTabChange={setProjectSettingsTab}
          projectFiles={projectFiles}
          activeFile={activeFile}
          onSelectFile={handleSelectFile}
          promptSuggestions={promptSuggestions}
          editingPageLabel={
            isExportableCode(generatedCode) && isHtmlPage(activeFile)
              ? pageContext.pageLabel
              : undefined
          }
          onAddPage={handleAddPage}
          onRenamePage={handleRenamePage}
          onDeletePage={handleDeletePage}
          canAddPage={
            outputMode !== 'full-app' &&
            (canAct || !isExportableCode(generatedCode))
          }
          onAddFullAppPage={
            outputMode === 'full-app' && canAct ? handleAddFullAppPage : undefined
          }
          onRunExportAudit={() => void runExportAudit()}
          codeEditor={
            <CodeEditor
              path={activeFile}
              value={activeFileContent || EDITOR_PLACEHOLDER}
              onChange={updateActiveFileContent}
            />
          }
          blueprintData={blueprintData}
          useLocalOllama={useLocalOllama}
          onUseLocalOllamaChange={(enabled) => {
            setUseLocalOllama(enabled);
            localStorage.setItem('niskbuild_use_local_ollama', String(enabled));
          }}
          generationModelId={generationModelId}
          onGenerationModelChange={setGenerationModelId}
          onOllamaUpgrade={() => {
            if (subscriptionTier === 'pro') setShowProOllamaBanner(true);
            else router.push('/pricing');
          }}
          isSandboxAtLimit={!platformOwnerBypass && isSandboxTier(subscriptionTier) && savedProjects.length >= projectLimit}
          canImportGooglePlaces={canGooglePlaces}
          canUseCompetitorIntel={canCompetitorIntel}
          canUseSocialProof={canSocialProof}
          importedBusinessName={importedBusinessName}
          onGooglePlacesImport={handleGooglePlacesImport}
          onBuildFromFigmaScreenshot={(p) => void handleFigmaScreenshotBuild(p)}
          seoSettings={seoSettings}
          onSeoChange={setSeoSettings}
          activeProjectId={activeProjectId}
          onSaveSeo={handleSaveSeo}
          onGenerateSeo={handleGenerateSeo}
          seoSaving={seoSaving}
          seoGenerating={seoGenerating}
          seoMessage={seoMessage}
          generatedCode={generatedCode}
          onIntegrationAdded={handleIntegrationAdded}
          onIntegrationStatus={setStatusMessage}
          onOpenHistory={() => setVersionHistoryOpen((v) => !v)}
          versionHistoryOpen={versionHistoryOpen}
        />

        <VersionHistoryPanel
          open={versionHistoryOpen}
          onClose={() => setVersionHistoryOpen(false)}
          projectId={activeProjectId}
          subscriptionTier={subscriptionTier}
          onRestore={(payload) => {
            setPrompt(extractUserPromptFromScoped(payload.prompt || ''));
            if (payload.blueprint_json) {
              setBlueprintData(payload.blueprint_json as ComponentBlueprint);
            }
            const resolved = resolveProjectFiles(payload.generated_code, payload.files_json);
            setProjectFiles(resolved.files);
            setActiveFile(resolved.activeFile);
            lastCodeLenRef.current = payload.generated_code.length;
            setGeneratedCode(payload.generated_code);
            const preview = getPreviewHtmlForPage(
              resolved.activeFile,
              resolved.files,
              payload.generated_code
            );
            setPreviewHtml(wrapPreviewHtml(preview));
            setStatusMessage(`↩️ Restored from v${payload.restored_version}`);
            setTimeout(() => setStatusMessage(''), 5000);
            setCurrentVersionNumber(payload.restored_version);
          }}
        />


          {architecturePlan && (
            <PlanPanel
              plan={architecturePlan}
              onClose={() => setArchitecturePlan(null)}
              onBuildFromPlan={async () => {
                const planContext = `${prompt}\n\n--- APPROVED ARCHITECTURE PLAN ---\n${architecturePlan}`;
                setPlanMode(false);
                setArchitecturePlan(null);
                setPrompt(planContext);
                await handleGenerate(planContext);
              }}
              isBuilding={isGenerating}
            />
          )}

        </div>
      </div>
    </Layout>
    </SubscriptionGuard>
  );
}

export default function BuilderPage() {
  return (
    <Suspense fallback={
      <div className="h-screen flex items-center justify-center bg-nisk">
        <div className="w-10 h-10 border-4 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <BuilderContent />
    </Suspense>
  );
}
