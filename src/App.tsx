import React from 'react';
import { User } from '@supabase/supabase-js';
import {
  ArrowRight,
  BarChart3,
  ChevronLeft,
  Download,
  Loader2,
  Moon,
  Settings,
  Share,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  AppRoute,
  CoachMessage,
  CustomSoundPackRecord,
  LabSettings,
  LabStoreData,
  RelativePitchSessionRecord,
  RhythmSessionRecord,
  SessionRecord,
  SingingSessionRecord,
  SoundPackMeta,
  TierId,
} from './types/psychophysics';
import { clearLabStore, loadLabStore, saveLabStore } from './storage/labStore';
import {
  clearCloudSessions,
  pushApSessionToCloud,
  pushBatchSessionsToCloud,
  pushProfileToCloud,
  pushRhythmSessionToCloud,
  pushRpSessionToCloud,
  pushSingingSessionToCloud,
  syncWithCloud,
} from './storage/cloudSync';
import { supabase } from './lib/supabaseClient';
import {
  deleteCustomSoundPack,
  getAllCustomSoundPacks,
  getAllSoundPackMetas,
  loadBundledSoundPacksManifest,
  registerSoundPackMeta,
  saveCustomSoundPack,
  unregisterSoundPackMeta,
  updateCustomSoundPackMeta,
} from './storage/soundPackDb';
import { dspEngine, SampleLoadStatus } from './audio/dspEngine';
import { rhythmAudio } from './audio/rhythmAudio';
import {
  computeDailyTrainingMinutes,
  getLocalDateString,
} from './utils/psychophysics';
import {
  mergeDataIntoStore,
  MergeSummary,
  ParsedDataMerge,
} from './utils/dataBridge';
import { LandingHome } from './components/LandingHome';
import { HubHome } from './components/HubHome';
import { TrainConsole } from './components/TrainConsole';
import { ResetBreakView } from './components/ResetBreakView';
import { ColdBootView } from './components/ColdBootView';
import { SingingLabView } from './components/SingingLabView';
import { RelativePitchView } from './components/RelativePitchView';
import { RhythmLabView } from './components/RhythmLabView';
import { AiCoachView } from './components/AiCoachView';
import { TelemetryDashboard } from './components/TelemetryDashboard';
import { SettingsView } from './components/SettingsView';
import { ProtocolReference } from './components/ProtocolReference';
import { ReportModal } from './components/ReportModal';
import { AccountModal, SyncStatus } from './components/AccountModal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const ROUTE_TITLES: Record<AppRoute, string> = {
  home: 'Bilingual Ear',
  hub: 'Studio',
  block1_calibration: 'Calibration',
  block2_drill: 'Practice Drill',
  block3_reset: 'Ear Reset',
  block4_verification: 'Blind Test',
  cold_boot: 'First Note',
  ap_singing: 'Sing Note',
  singing_calibration: 'Mic Tuner',
  rp_intervals: 'Intervals',
  rp_chords: 'Chords',
  rhythm_tap: 'Tap Rhythm',
  rhythm_echo: 'Echo Rhythm',
  rhythm_pulse: 'Pulse & Gap',
  rhythm_poly: 'Polyrhythm',
  ai_coach: 'AI Coach',
  telemetry: 'Stats',
  settings: 'Settings',
  protocol: 'Sound Test',
};

function detectStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'app') return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export default function App() {
  const [store, setStore] = React.useState<LabStoreData>(() => loadLabStore());
  const [isStandalone, setIsStandalone] = React.useState<boolean>(() =>
    detectStandaloneApp()
  );
  const isStandaloneRef = React.useRef<boolean>(isStandalone);
  isStandaloneRef.current = isStandalone;
  const initialRoot: AppRoute = isStandalone ? 'hub' : 'home';
  const [route, setRoute] = React.useState<AppRoute>(initialRoot);
  const routeRef = React.useRef<AppRoute>(initialRoot);
  routeRef.current = route;
  const routeStackRef = React.useRef<AppRoute[]>([initialRoot]);
  const [canGoBackInApp, setCanGoBackInApp] = React.useState<boolean>(false);
  const [telemetryFocusSessionId, setTelemetryFocusSessionId] = React.useState<
    string | null
  >(null);
  const [reportMarkdown, setReportMarkdown] = React.useState<string | null>(null);
  const [soundPacks, setSoundPacks] = React.useState<SoundPackMeta[]>(() =>
    getAllSoundPackMetas()
  );
  const [loadStatus, setLoadStatus] = React.useState<SampleLoadStatus>(() =>
    dspEngine.getLoadStatus()
  );

  // Optional Supabase Auth & Cloud Sync state (guests work 100% offline with zero DB calls)
  const [authUser, setAuthUser] = React.useState<User | null>(null);
  const [displayName, setDisplayName] = React.useState<string>('');
  const [syncStatus, setSyncStatus] = React.useState<SyncStatus>('idle');
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [accountOpen, setAccountOpen] = React.useState<boolean>(false);

  // 1-Tap PWA Install state (Chrome/Android/Edge beforeinstallprompt + iOS Safari fallback)
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalledInBrowser, setIsInstalledInBrowser] =
    React.useState<boolean>(false);
  const [isIosSafari] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
    return isIos && isSafari;
  });
  const [iosInstallOpen, setIosInstallOpen] = React.useState<boolean>(false);

  React.useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsInstalledInBrowser(true);
      setIosInstallOpen(false);
    };
    const mql = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = () => {
      const standaloneNow = detectStandaloneApp();
      setIsStandalone(standaloneNow);
      if (standaloneNow && routeRef.current === 'home') {
        routeStackRef.current = ['hub'];
        setCanGoBackInApp(false);
        setRoute('hub');
      }
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onDisplayModeChange);
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', onDisplayModeChange);
      }
    };
  }, []);

  const handleInstallClick = React.useCallback(async () => {
    if (deferredInstallPrompt) {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredInstallPrompt(null);
      }
      return;
    }
    if (isIosSafari) {
      setIosInstallOpen(true);
    }
  }, [deferredInstallPrompt, isIosSafari]);

  const storeRef = React.useRef<LabStoreData>(store);
  storeRef.current = store;
  const authUserRef = React.useRef<User | null>(authUser);
  authUserRef.current = authUser;
  const settingsSyncTimerRef = React.useRef<number | null>(null);
  const rpSyncTimerRef = React.useRef<number | null>(null);
  const lastSyncedUserIdRef = React.useRef<string | null>(null);

  const runCloudSync = React.useCallback(async (user: User) => {
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const metaName =
        typeof user.user_metadata?.display_name === 'string'
          ? user.user_metadata.display_name
          : '';
      const result = await syncWithCloud(user.id, storeRef.current, metaName);
      saveLabStore(result.mergedStore);
      setStore(result.mergedStore);
      setDisplayName(result.displayName);
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      setSyncError(
        err instanceof Error ? err.message : 'Cloud sync failed — local progress is safe.'
      );
    }
  }, []);

  // Listen to optional Supabase auth session (no-op if Supabase env is not configured)
  React.useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const user = data.session?.user ?? null;
      setAuthUser(user);
      if (user && lastSyncedUserIdRef.current !== user.id) {
        lastSyncedUserIdRef.current = user.id;
        void runCloudSync(user);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;
        const user = session?.user ?? null;
        setAuthUser(user);
        if (user) {
          if (lastSyncedUserIdRef.current !== user.id) {
            lastSyncedUserIdRef.current = user.id;
            void runCloudSync(user);
          }
        } else {
          lastSyncedUserIdRef.current = null;
          setDisplayName('');
          setSyncStatus('idle');
          setSyncError(null);
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
      if (settingsSyncTimerRef.current !== null) {
        window.clearTimeout(settingsSyncTimerRef.current);
      }
      if (rpSyncTimerRef.current !== null) {
        window.clearTimeout(rpSyncTimerRef.current);
      }
    };
  }, [runCloudSync]);

  // Sync Tailwind v4 class-based dark mode on <html> and mobile status-bar theme-color
  React.useEffect(() => {
    const isDark = store.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#111214' : '#F8F7F4');
    }
  }, [store.settings.theme]);

  // Subscribe to acoustic sample / sound pack loading status & bootstrap bundled + IndexedDB packs
  React.useEffect(() => {
    const unsubscribe = dspEngine.subscribeLoadStatus(setLoadStatus);
    let cancelled = false;

    void (async () => {
      const [bundled, customPacks] = await Promise.all([
        loadBundledSoundPacksManifest(),
        getAllCustomSoundPacks(),
      ]);
      if (cancelled) return;

      const BUILTIN_BACKING_BUNDLED_IDS = new Set([
        'studio_violin',
        'studio_clarinet',
        'studio_harp',
      ]);

      for (const entry of bundled) {
        dspEngine.registerBundledPack(entry);
        // Core non-piano studio packs power `bowed_string`, `woodwind_clarinet`, and `plucked_harp` directly
        if (!BUILTIN_BACKING_BUNDLED_IDS.has(entry.id)) {
          registerSoundPackMeta({
            id: entry.id,
            label: entry.name,
            shortLabel: entry.name.slice(0, 14),
            isPianoLike: entry.isPianoLike,
            source: 'bundled',
            description: entry.description,
            sampleCount: Object.keys(entry.samples).length,
          });
        }
      }

      for (const pack of customPacks) {
        registerSoundPackMeta({
          id: pack.id,
          label: pack.name,
          shortLabel: pack.name.slice(0, 14),
          isPianoLike: pack.isPianoLike,
          source: 'custom',
          sampleCount: pack.samples.length,
        });
        dspEngine.registerCustomPack(pack);
      }

      setSoundPacks(getAllSoundPackMetas());
    })();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Push studio audio & envelope settings into dspEngine whenever settings or packs update
  React.useEffect(() => {
    dspEngine.applySettings(store.settings);
    rhythmAudio.setVolume(store.settings.masterVolume);
  }, [store.settings, soundPacks]);

  const persistStore = React.useCallback(
    (updater: (prev: LabStoreData) => LabStoreData) => {
      setStore((prev) => {
        const next = updater(prev);
        saveLabStore(next);
        return next;
      });
    },
    []
  );

  const modalOpenRef = React.useRef<'account' | 'report' | 'ios_install' | null>(null);

  const openModalWithHistory = React.useCallback(
    (modal: 'account' | 'report' | 'ios_install') => {
      if (modalOpenRef.current !== modal) {
        modalOpenRef.current = modal;
        try {
          window.history.pushState(
            {
              route: routeRef.current,
              depth: routeStackRef.current.length - 1,
              modal,
            },
            '',
            window.location.pathname + window.location.search
          );
        } catch {
          // ignore
        }
      }
      if (modal === 'account') setAccountOpen(true);
      else if (modal === 'ios_install') setIosInstallOpen(true);
    },
    []
  );

  const closeModalCleanly = React.useCallback(
    (modal: 'account' | 'report' | 'ios_install') => {
      if (modal === 'account') setAccountOpen(false);
      else if (modal === 'report') setReportMarkdown(null);
      else if (modal === 'ios_install') setIosInstallOpen(false);

      if (modalOpenRef.current === modal) {
        modalOpenRef.current = null;
        if (window.history.state?.modal === modal) {
          window.history.back();
        }
      }
    },
    []
  );

  // Sync Browser History API so Android/browser Back navigates to the previous page instead of exiting the app
  React.useEffect(() => {
    const initialRootRoute: AppRoute = isStandaloneRef.current ? 'hub' : 'home';
    try {
      window.history.replaceState(
        { route: initialRootRoute, depth: 0, modal: null },
        '',
        window.location.pathname + window.location.search
      );
    } catch {
      // ignore
    }

    const onPopState = (e: PopStateEvent) => {
      const state = e.state as {
        route?: AppRoute;
        depth?: number;
        modal?: 'account' | 'report' | 'ios_install' | null;
      } | null;

      // Close modals if popped out of a modal state
      const activeModal = state?.modal ?? null;
      if (activeModal !== 'account') setAccountOpen(false);
      if (activeModal !== 'report') setReportMarkdown(null);
      if (activeModal !== 'ios_install') setIosInstallOpen(false);
      modalOpenRef.current = activeModal;

      const rootRoute: AppRoute = isStandaloneRef.current ? 'hub' : 'home';
      let targetRoute: AppRoute =
        state?.route && state.route in ROUTE_TITLES ? state.route : rootRoute;
      if (isStandaloneRef.current && targetRoute === 'home') {
        targetRoute = 'hub';
      }

      if (targetRoute !== routeRef.current) {
        dspEngine.stopAll(0.015);
        rhythmAudio.stopAll();
        if (targetRoute !== 'telemetry') {
          setTelemetryFocusSessionId(null);
        }
        const targetDepth =
          typeof state?.depth === 'number' && state.depth >= 0 ? state.depth : 0;
        const trimmed = routeStackRef.current.slice(0, targetDepth + 1);
        if (trimmed.length === 0) trimmed.push(rootRoute);
        trimmed[trimmed.length - 1] = targetRoute;
        routeStackRef.current = trimmed;
        setCanGoBackInApp(trimmed.length > 1);
        setRoute(targetRoute);
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = React.useCallback((rawNext: AppRoute) => {
    const standalone = isStandaloneRef.current;
    const next: AppRoute = standalone && rawNext === 'home' ? 'hub' : rawNext;
    if (next === routeRef.current) return;
    dspEngine.stopAll(0.015);
    rhythmAudio.stopAll();
    if (next !== 'telemetry') {
      setTelemetryFocusSessionId(null);
    }

    if (next === 'home') {
      routeStackRef.current = ['home'];
      setCanGoBackInApp(false);
      try {
        window.history.pushState(
          { route: 'home', depth: 0, modal: null },
          '',
          window.location.pathname + window.location.search
        );
      } catch {
        // ignore
      }
      setRoute('home');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    if (next === 'hub') {
      if (standalone) {
        routeStackRef.current = ['hub'];
        setCanGoBackInApp(false);
        try {
          window.history.pushState(
            { route: 'hub', depth: 0, modal: null },
            '',
            window.location.pathname + window.location.search
          );
        } catch {
          // ignore
        }
      } else {
        routeStackRef.current = ['home', 'hub'];
        setCanGoBackInApp(true);
        try {
          window.history.pushState(
            { route: 'hub', depth: 1, modal: null },
            '',
            window.location.pathname + window.location.search
          );
        } catch {
          // ignore
        }
      }
      setRoute('hub');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    const nextStack = [...routeStackRef.current, next];
    routeStackRef.current = nextStack;
    setCanGoBackInApp(nextStack.length > 1);
    try {
      window.history.pushState(
        { route: next, depth: nextStack.length - 1, modal: null },
        '',
        window.location.pathname + window.location.search
      );
    } catch {
      // ignore
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleBack = React.useCallback(() => {
    if (routeStackRef.current.length > 1) {
      window.history.back();
      return;
    }
    const rootRoute: AppRoute = isStandaloneRef.current ? 'hub' : 'home';
    if (routeRef.current !== rootRoute) {
      dspEngine.stopAll(0.015);
      rhythmAudio.stopAll();
      routeStackRef.current = [rootRoute];
      setCanGoBackInApp(false);
      setRoute(rootRoute);
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, []);

  const handleUpdateCoachHistory = React.useCallback(
    (updater: (prev: CoachMessage[]) => CoachMessage[]) => {
      persistStore((prev) => ({
        ...prev,
        coachHistory: updater(prev.coachHistory ?? []).slice(-60),
      }));
    },
    [persistStore]
  );

  const handleUpdateSettings = React.useCallback(
    (patch: Partial<LabSettings>) => {
      persistStore((prev) => {
        const nextSettings = {
          ...prev.settings,
          ...patch,
        };
        const user = authUserRef.current;
        if (user) {
          if (settingsSyncTimerRef.current !== null) {
            window.clearTimeout(settingsSyncTimerRef.current);
          }
          settingsSyncTimerRef.current = window.setTimeout(() => {
            setSyncStatus('syncing');
            void pushProfileToCloud(user.id, nextSettings)
              .then(() => {
                setSyncStatus('synced');
                setSyncError(null);
              })
              .catch((err) => {
                setSyncStatus('error');
                setSyncError(
                  err instanceof Error ? err.message : 'Settings sync failed.'
                );
              });
          }, 700);
        }
        return {
          ...prev,
          settings: nextSettings,
          settingsUpdatedAtIso: new Date().toISOString(),
        };
      });
    },
    [persistStore]
  );

  const handleSessionComplete = React.useCallback(
    (session: SessionRecord) => {
      persistStore((prev) => ({
        ...prev,
        sessions: [...prev.sessions, session],
      }));
      const user = authUserRef.current;
      if (user) {
        setSyncStatus('syncing');
        void pushApSessionToCloud(user.id, session)
          .then(() => {
            setSyncStatus('synced');
            setSyncError(null);
          })
          .catch((err) => {
            setSyncStatus('error');
            setSyncError(
              err instanceof Error ? err.message : 'Session sync failed.'
            );
          });
      }
    },
    [persistStore]
  );

  const handleSaveRhythmSession = React.useCallback(
    (session: RhythmSessionRecord) => {
      persistStore((prev) => ({
        ...prev,
        rhythmSessions: [...prev.rhythmSessions, session],
      }));
      const user = authUserRef.current;
      if (user) {
        setSyncStatus('syncing');
        void pushRhythmSessionToCloud(user.id, session)
          .then(() => {
            setSyncStatus('synced');
            setSyncError(null);
          })
          .catch((err) => {
            setSyncStatus('error');
            setSyncError(
              err instanceof Error ? err.message : 'Rhythm session sync failed.'
            );
          });
      }
    },
    [persistStore]
  );

  const handleSaveSingingSession = React.useCallback(
    (session: SingingSessionRecord) => {
      persistStore((prev) => ({
        ...prev,
        singingSessions: [...prev.singingSessions, session],
      }));
      const user = authUserRef.current;
      if (user) {
        setSyncStatus('syncing');
        void pushSingingSessionToCloud(user.id, session)
          .then(() => {
            setSyncStatus('synced');
            setSyncError(null);
          })
          .catch((err) => {
            setSyncStatus('error');
            setSyncError(
              err instanceof Error ? err.message : 'Singing session sync failed.'
            );
          });
      }
    },
    [persistStore]
  );

  const handleRecordRpTrial = React.useCallback(
    (session: RelativePitchSessionRecord) => {
      persistStore((prev) => {
        const existingIdx = prev.rpSessions.findIndex((s) => s.id === session.id);
        if (existingIdx >= 0) {
          const updated = [...prev.rpSessions];
          updated[existingIdx] = session;
          return { ...prev, rpSessions: updated };
        }
        return { ...prev, rpSessions: [...prev.rpSessions, session] };
      });
      const user = authUserRef.current;
      if (user) {
        if (rpSyncTimerRef.current !== null) {
          window.clearTimeout(rpSyncTimerRef.current);
        }
        rpSyncTimerRef.current = window.setTimeout(() => {
          setSyncStatus('syncing');
          void pushRpSessionToCloud(user.id, session)
            .then(() => {
              setSyncStatus('synced');
              setSyncError(null);
            })
            .catch((err) => {
              setSyncStatus('error');
              setSyncError(
                err instanceof Error ? err.message : 'RP sync failed.'
              );
            });
        }, 500);
      }
    },
    [persistStore]
  );

  const handleOpenTelemetryForSession = React.useCallback(
    (sessionId: string) => {
      setTelemetryFocusSessionId(sessionId);
      navigateTo('telemetry');
    },
    [navigateTo]
  );

  const handleResetAllData = React.useCallback(() => {
    const fresh = clearLabStore();
    setStore((prev) => ({
      ...fresh,
      settings: prev.settings,
    }));
    saveLabStore({
      ...fresh,
      settings: store.settings,
    });
    setTelemetryFocusSessionId(null);

    const user = authUserRef.current;
    if (user) {
      setSyncStatus('syncing');
      void clearCloudSessions(user.id)
        .then(() => {
          setSyncStatus('synced');
          setSyncError(null);
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncError(
            err instanceof Error ? err.message : 'Could not clear cloud history.'
          );
        });
    }
  }, [store.settings]);

  const handleMergeData = React.useCallback(
    (parsed: ParsedDataMerge, applySettings: boolean): MergeSummary => {
      const { nextStore, summary } = mergeDataIntoStore(
        store,
        parsed,
        applySettings
      );
      saveLabStore(nextStore);
      setStore(nextStore);

      const user = authUserRef.current;
      if (user) {
        setSyncStatus('syncing');
        void Promise.all([
          pushBatchSessionsToCloud(user.id, nextStore),
          applySettings
            ? pushProfileToCloud(user.id, nextStore.settings)
            : Promise.resolve(),
        ])
          .then(() => {
            setSyncStatus('synced');
            setSyncError(null);
          })
          .catch((err) => {
            setSyncStatus('error');
            setSyncError(
              err instanceof Error ? err.message : 'Import sync failed.'
            );
          });
      }

      return summary;
    },
    [store]
  );

  const handleUpdateDisplayName = React.useCallback(
    async (nextName: string) => {
      const user = authUserRef.current;
      if (!user) return;
      await pushProfileToCloud(user.id, storeRef.current.settings, nextName);
      setDisplayName(nextName);
    },
    []
  );

  const handleSignOut = React.useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setAccountOpen(false);
  }, []);

  const handleAddCustomPack = React.useCallback(
    async (pack: CustomSoundPackRecord) => {
      await saveCustomSoundPack(pack);
      registerSoundPackMeta({
        id: pack.id,
        label: pack.name,
        shortLabel: pack.name.slice(0, 14),
        isPianoLike: pack.isPianoLike,
        source: 'custom',
        sampleCount: pack.samples.length,
      });
      dspEngine.registerCustomPack(pack);
      setSoundPacks(getAllSoundPackMetas());
    },
    []
  );

  const handleToggleCustomPackClass = React.useCallback(
    async (packId: string, isPianoLike: boolean) => {
      const updated = await updateCustomSoundPackMeta(packId, { isPianoLike });
      if (!updated) return;
      registerSoundPackMeta({
        id: updated.id,
        label: updated.name,
        shortLabel: updated.name.slice(0, 14),
        isPianoLike: updated.isPianoLike,
        source: 'custom',
        sampleCount: updated.samples.length,
      });
      setSoundPacks(getAllSoundPackMetas());
    },
    []
  );

  const handleDeleteCustomPack = React.useCallback(
    async (packId: string) => {
      await deleteCustomSoundPack(packId);
      unregisterSoundPackMeta(packId);
      dspEngine.unregisterCustomPack(packId);
      setSoundPacks(getAllSoundPackMetas());

      persistStore((prev) => {
        const filteredTimbres = prev.settings.enabledTimbres.filter(
          (id) => id !== packId
        );
        return {
          ...prev,
          settings: {
            ...prev.settings,
            enabledTimbres:
              filteredTimbres.length > 0 ? filteredTimbres : ['grand_piano'],
            singleTimbreId:
              prev.settings.singleTimbreId === packId
                ? 'grand_piano'
                : prev.settings.singleTimbreId,
            rpTimbre:
              prev.settings.rpTimbre === packId
                ? 'grand_piano'
                : prev.settings.rpTimbre,
            singingRefTimbre:
              prev.settings.singingRefTimbre === packId
                ? 'grand_piano'
                : prev.settings.singingRefTimbre,
          },
        };
      });
    },
    [persistStore]
  );

  const isLanding = !isStandalone && route === 'home';
  const isStudioHub = route === 'hub';
  const showInstallButton =
    !isStandalone && !isInstalledInBrowser && (deferredInstallPrompt || isIosSafari);
  const totalSessionsCount =
    store.sessions.length +
    store.singingSessions.length +
    store.rpSessions.length +
    store.rhythmSessions.length;

  const scrollLandingSection = React.useCallback((id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const todayActiveMinutes = React.useMemo(
    () =>
      computeDailyTrainingMinutes(
        store.sessions,
        store.singingSessions,
        getLocalDateString()
      ),
    [store.sessions, store.singingSessions]
  );

  const prevRoute =
    routeStackRef.current.length > 1
      ? routeStackRef.current[routeStackRef.current.length - 2]
      : isStandalone
        ? 'hub'
        : 'home';

  return (
    <div className="min-h-screen text-zinc-900 dark:text-[#EDEDEA] flex flex-col transition-colors">
      {/* Seamless Open Top Navigation */}
      <header className="sticky top-0 z-30 bg-[#F8F7F4]/85 dark:bg-[#111214]/85 backdrop-blur-md">
        <div
          className={`mx-auto ${
            isLanding ? 'max-w-5xl' : 'max-w-6xl'
          } px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 border-b border-zinc-900/[0.07] dark:border-white/[0.07]`}
        >
          {/* Left Zone: Brand on Home/Hub or Back button on inner views */}
          <div className="flex items-center gap-2 shrink-0 sm:min-w-[140px]">
            {isLanding || (isStudioHub && isStandalone) ? (
              <span className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-zinc-900 dark:text-[#EDEDEA] whitespace-nowrap">
                <img
                  src="/icons/icon-192.png"
                  alt=""
                  className="w-7 h-7 rounded-lg shrink-0"
                />
                <span>Bilingual Ear</span>
              </span>
            ) : isStudioHub ? (
              <button
                type="button"
                onClick={() => navigateTo('home')}
                title="Back to Home overview"
                className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-zinc-900 dark:text-[#EDEDEA] hover:opacity-80 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <img
                  src="/icons/icon-192.png"
                  alt=""
                  className="w-7 h-7 rounded-lg shrink-0"
                />
                <span>Bilingual Ear</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1 -ml-2 px-2 sm:px-2.5 py-1.5 rounded-full text-sm font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
                aria-label="Go back"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {isStandalone
                    ? canGoBackInApp && prevRoute !== 'hub'
                      ? 'Back'
                      : 'Home'
                    : canGoBackInApp && prevRoute === 'hub'
                      ? 'Studio'
                      : canGoBackInApp && prevRoute === 'home'
                        ? 'Home'
                        : 'Back'}
                </span>
              </button>
            )}
          </div>

          {/* Center Zone: Clean section anchors on Home, or active view title inside Studio */}
          <div className="min-w-0 flex-1 text-left sm:text-center truncate">
            {isLanding ? (
              <nav
                aria-label="Page sections"
                className="hidden md:inline-flex items-center gap-7 text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                <button
                  type="button"
                  onClick={() => scrollLandingSection('concept')}
                  className="hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Concept
                </button>
                <button
                  type="button"
                  onClick={() => scrollLandingSection('labs')}
                  className="hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Labs
                </button>
                <button
                  type="button"
                  onClick={() => scrollLandingSection('method')}
                  className="hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Method
                </button>
              </nav>
            ) : (
              !isStudioHub && (
                <span className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-[#EDEDEA] truncate">
                  {ROUTE_TITLES[route]}
                </span>
              )
            )}
          </div>

          {/* Right Zone: Minimalist CTA on Home, full studio controls inside Studio */}
          {isLanding ? (
            <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  handleUpdateSettings({
                    theme: store.settings.theme === 'dark' ? 'light' : 'dark',
                  })
                }
                aria-label={
                  store.settings.theme === 'dark'
                    ? 'Switch to light mode'
                    : 'Switch to dark mode'
                }
                title={store.settings.theme === 'dark' ? 'Light mode' : 'Dark mode'}
                className="w-9 h-9 inline-flex items-center justify-center rounded-full text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                {store.settings.theme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
              {showInstallButton && (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  aria-label="Install app"
                  title="Install app"
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigateTo('hub')}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span>Open Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-0.5 sm:gap-1 shrink-0 sm:min-w-[120px]">
              {store.settings.audioEngineMode === 'sampled' && loadStatus.isLoading && (
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Loading…
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  handleUpdateSettings({
                    theme: store.settings.theme === 'dark' ? 'light' : 'dark',
                  })
                }
                aria-label={
                  store.settings.theme === 'dark'
                    ? 'Switch to light mode'
                    : 'Switch to dark mode'
                }
                title={store.settings.theme === 'dark' ? 'Light mode' : 'Dark mode'}
                className="w-9 h-9 inline-flex items-center justify-center rounded-full text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                {store.settings.theme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  route === 'ai_coach' ? handleBack() : navigateTo('ai_coach')
                }
                aria-label="AI Coach"
                title="AI Coach"
                className={`w-9 h-9 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                  route === 'ai_coach'
                    ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  route === 'telemetry' ? handleBack() : navigateTo('telemetry')
                }
                aria-label="Stats"
                title="Stats"
                className={`w-9 h-9 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                  route === 'telemetry'
                    ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  route === 'settings' ? handleBack() : navigateTo('settings')
                }
                aria-label="Settings"
                title="Settings"
                className={`w-9 h-9 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                  route === 'settings'
                    ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
              {showInstallButton && (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  aria-label="Install app"
                  title="Install app"
                  className="ml-1 inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Install</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openModalWithHistory('account')}
                aria-label={authUser ? 'Account' : 'Sign in'}
                title={authUser ? displayName || authUser.email || 'Account' : 'Sign in (optional)'}
                className={`ml-1 inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  authUser
                    ? 'bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white hover:bg-zinc-900/[0.1] dark:hover:bg-white/[0.12]'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                {authUser ? (
                  <>
                    {syncStatus === 'syncing' ? (
                      <Loader2 className="w-3 h-3 animate-spin text-zinc-500" />
                    ) : (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          syncStatus === 'error' ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                      />
                    )}
                    <span className="max-w-[90px] truncate">
                      {displayName || authUser.email?.split('@')[0] || 'Account'}
                    </span>
                  </>
                ) : (
                  <>
                    <UserIcon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sign in</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Active Route */}
      <main className="flex-1 pb-10">
        {isLanding && (
          <LandingHome
            totalSessions={totalSessionsCount}
            onNavigate={navigateTo}
          />
        )}

        {(route === 'hub' || (isStandalone && route === 'home')) && (
          <HubHome
            settings={store.settings}
            sessions={store.sessions}
            singingSessions={store.singingSessions}
            rpSessions={store.rpSessions}
            rhythmSessions={store.rhythmSessions}
            showOverviewButton={!isStandalone}
            onNavigate={navigateTo}
          />
        )}

        {(route === 'block1_calibration' ||
          route === 'block2_drill' ||
          route === 'block4_verification') && (
          <TrainConsole
            mode={route}
            settings={store.settings}
            soundPacks={soundPacks}
            todayActiveMinutes={todayActiveMinutes}
            onUpdateSettings={handleUpdateSettings}
            onSessionComplete={handleSessionComplete}
            onOpenTelemetryForSession={handleOpenTelemetryForSession}
            onNavigate={navigateTo}
          />
        )}

        {route === 'block3_reset' && (
          <ResetBreakView settings={store.settings} onNavigate={navigateTo} />
        )}

        {route === 'cold_boot' && (
          <ColdBootView
            settings={store.settings}
            sessions={store.sessions}
            onRecordColdBoot={handleSessionComplete}
          />
        )}

        {(route === 'ap_singing' || route === 'singing_calibration') && (
          <SingingLabView
            mode={route}
            settings={store.settings}
            onUpdateSettings={handleUpdateSettings}
            onSaveSingingSession={handleSaveSingingSession}
          />
        )}

        {(route === 'rp_intervals' || route === 'rp_chords') && (
          <RelativePitchView
            mode={route}
            settings={store.settings}
            onUpdateSettings={handleUpdateSettings}
            onRecordRpTrial={handleRecordRpTrial}
          />
        )}

        {(route === 'rhythm_tap' ||
          route === 'rhythm_echo' ||
          route === 'rhythm_pulse' ||
          route === 'rhythm_poly') && (
          <RhythmLabView
            mode={route}
            settings={store.settings}
            onSaveRhythmSession={handleSaveRhythmSession}
            onNavigate={navigateTo}
          />
        )}

        {route === 'ai_coach' && (
          <AiCoachView
            store={store}
            onUpdateSettings={handleUpdateSettings}
            onUpdateCoachHistory={handleUpdateCoachHistory}
          />
        )}

        {route === 'telemetry' && (
          <TelemetryDashboard
            store={store}
            settings={store.settings}
            soundPacks={soundPacks}
            sessions={store.sessions}
            singingSessions={store.singingSessions}
            rpSessions={store.rpSessions}
            rhythmSessions={store.rhythmSessions}
            initialSessionId={telemetryFocusSessionId}
            onSelectTier={(tierId: TierId) =>
              handleUpdateSettings({ activeTier: tierId, useCustomPitchPool: false })
            }
            onOpenReport={(md) => {
              setReportMarkdown(md);
              openModalWithHistory('report');
            }}
            onMergeData={handleMergeData}
            onApplyPrescription={handleUpdateSettings}
            onResetAllData={handleResetAllData}
          />
        )}

        {route === 'settings' && (
          <SettingsView
            store={store}
            settings={store.settings}
            soundPacks={soundPacks}
            loadStatus={loadStatus}
            onUpdateSettings={handleUpdateSettings}
            onMergeData={handleMergeData}
            onAddCustomPack={handleAddCustomPack}
            onToggleCustomPackClass={handleToggleCustomPackClass}
            onDeleteCustomPack={handleDeleteCustomPack}
          />
        )}

        {route === 'protocol' && (
          <ProtocolReference
            settings={store.settings}
            soundPacks={soundPacks}
            loadStatus={loadStatus}
            onUpdateSettings={handleUpdateSettings}
            onAddCustomPack={handleAddCustomPack}
            onToggleCustomPackClass={handleToggleCustomPackClass}
            onDeleteCustomPack={handleDeleteCustomPack}
          />
        )}
      </main>

      <ReportModal
        markdown={reportMarkdown}
        onClose={() => closeModalCleanly('report')}
      />

      <AccountModal
        open={accountOpen}
        user={authUser}
        displayName={displayName}
        syncStatus={syncStatus}
        syncError={syncError}
        totalSessionsCount={
          store.sessions.length +
          store.singingSessions.length +
          store.rpSessions.length +
          store.rhythmSessions.length
        }
        onClose={() => closeModalCleanly('account')}
        onSyncNow={async () => {
          if (authUser) await runCloudSync(authUser);
        }}
        onUpdateDisplayName={handleUpdateDisplayName}
        onSignOut={handleSignOut}
      />

      {iosInstallOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => closeModalCleanly('ios_install')}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-[#F8F7F4] dark:bg-[#18191C] border border-zinc-900/10 dark:border-white/10 p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-900 dark:text-[#EDEDEA]">
                Add to Home Screen
              </span>
              <button
                type="button"
                onClick={() => closeModalCleanly('ios_install')}
                aria-label="Close"
                className="w-7 h-7 inline-flex items-center justify-center rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
              <li className="flex items-center gap-2">
                <span className="font-semibold text-zinc-900 dark:text-white">1.</span>
                <span>Tap</span>
                <Share className="w-3.5 h-3.5 inline text-zinc-900 dark:text-white" />
                <span>Share in Safari</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-semibold text-zinc-900 dark:text-white">2.</span>
                <span>Tap &ldquo;Add to Home Screen&rdquo;</span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
