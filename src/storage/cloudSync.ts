import { supabase } from '../lib/supabaseClient';
import {
  LabSettings,
  LabStoreData,
  RelativePitchSessionRecord,
  RhythmSessionRecord,
  SessionRecord,
  SingingSessionRecord,
} from '../types/psychophysics';
import { mergeSettingsWithDefaults, normalizeSession } from './labStore';

export interface CloudSyncResult {
  mergedStore: LabStoreData;
  displayName: string;
  uploadedCount: number;
  downloadedCount: number;
}

function toApRow(userId: string, s: SessionRecord) {
  return {
    user_id: userId,
    id: s.id,
    mode: s.mode,
    tier: s.tier,
    local_date: s.localDate,
    started_at: s.startedAtIso,
    completed_at: s.completedAtIso,
    payload: s,
  };
}

function toSingingRow(userId: string, s: SingingSessionRecord) {
  return {
    user_id: userId,
    id: s.id,
    tier: s.tier,
    local_date: s.localDate,
    started_at: s.startedAtIso,
    completed_at: s.completedAtIso,
    payload: s,
  };
}

function toRpRow(userId: string, s: RelativePitchSessionRecord) {
  return {
    user_id: userId,
    id: s.id,
    exercise: s.exercise,
    local_date: s.localDate,
    started_at: s.timestampIso,
    payload: s,
    updated_at: new Date().toISOString(),
  };
}

function toRhythmRow(userId: string, s: RhythmSessionRecord) {
  return {
    user_id: userId,
    id: s.id,
    mode: s.mode,
    local_date: s.localDate,
    started_at: s.startedAtIso,
    payload: s,
  };
}

/**
 * Two-way merge between on-device storage and Supabase when a user signs in
 * or taps "Sync Now". Preserves all guest/offline sessions and deduplicates by id.
 */
export async function syncWithCloud(
  userId: string,
  localStore: LabStoreData,
  fallbackDisplayName = ''
): Promise<CloudSyncResult> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }

  const [profileRes, apRes, singRes, rpRes, rhythmRes] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('display_name, settings, updated_at')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('ap_sessions')
      .select('id, payload')
      .eq('user_id', userId)
      .order('started_at', { ascending: true }),
    supabase
      .from('singing_sessions')
      .select('id, payload')
      .eq('user_id', userId)
      .order('started_at', { ascending: true }),
    supabase
      .from('rp_sessions')
      .select('id, payload')
      .eq('user_id', userId)
      .order('started_at', { ascending: true }),
    supabase
      .from('rhythm_sessions')
      .select('id, payload')
      .eq('user_id', userId)
      .order('started_at', { ascending: true }),
  ]);

  if (profileRes.error) throw profileRes.error;
  if (apRes.error) throw apRes.error;
  if (singRes.error) throw singRes.error;
  if (rpRes.error) throw rpRes.error;
  if (rhythmRes.error) throw rhythmRes.error;

  const cloudAp = (apRes.data ?? [])
    .map((r) => r.payload as SessionRecord)
    .filter((s) => s && typeof s.id === 'string')
    .map(normalizeSession);
  const cloudSing = (singRes.data ?? [])
    .map((r) => r.payload as SingingSessionRecord)
    .filter((s) => s && typeof s.id === 'string');
  const cloudRp = (rpRes.data ?? [])
    .map((r) => r.payload as RelativePitchSessionRecord)
    .filter((s) => s && typeof s.id === 'string');
  const cloudRhythm = (rhythmRes.data ?? [])
    .map((r) => r.payload as RhythmSessionRecord)
    .filter((s) => s && typeof s.id === 'string');

  const cloudApIds = new Set(cloudAp.map((s) => s.id));
  const cloudSingIds = new Set(cloudSing.map((s) => s.id));
  const cloudRpMap = new Map(cloudRp.map((s) => [s.id, s]));
  const cloudRhythmIds = new Set(cloudRhythm.map((s) => s.id));

  const localApIds = new Set(localStore.sessions.map((s) => s.id));
  const localSingIds = new Set(localStore.singingSessions.map((s) => s.id));
  const localRpIds = new Set(localStore.rpSessions.map((s) => s.id));
  const localRhythmIds = new Set(localStore.rhythmSessions.map((s) => s.id));

  // Sessions on device that are not yet in Supabase
  const apToUpload = localStore.sessions.filter((s) => !cloudApIds.has(s.id));
  const singToUpload = localStore.singingSessions.filter(
    (s) => !cloudSingIds.has(s.id)
  );
  // For RP sessions (which grow trial-by-trial on the same id), upload if missing or if local has more trials
  const rpToUpload = localStore.rpSessions.filter((localS) => {
    const cloudS = cloudRpMap.get(localS.id);
    return !cloudS || localS.total > cloudS.total;
  });
  const rhythmToUpload = localStore.rhythmSessions.filter(
    (s) => !cloudRhythmIds.has(s.id)
  );

  // Merge maps (cloud + local, preferring whichever RP session has more trials)
  const mergedApMap = new Map<string, SessionRecord>();
  for (const s of cloudAp) mergedApMap.set(s.id, s);
  for (const s of localStore.sessions) {
    if (!mergedApMap.has(s.id)) mergedApMap.set(s.id, s);
  }

  const mergedSingMap = new Map<string, SingingSessionRecord>();
  for (const s of cloudSing) mergedSingMap.set(s.id, s);
  for (const s of localStore.singingSessions) {
    if (!mergedSingMap.has(s.id)) mergedSingMap.set(s.id, s);
  }

  const mergedRpMap = new Map<string, RelativePitchSessionRecord>();
  for (const s of cloudRp) mergedRpMap.set(s.id, s);
  for (const s of localStore.rpSessions) {
    const existing = mergedRpMap.get(s.id);
    if (!existing || s.total > existing.total) {
      mergedRpMap.set(s.id, s);
    }
  }

  const mergedSessions = Array.from(mergedApMap.values()).sort((a, b) =>
    a.startedAtIso.localeCompare(b.startedAtIso)
  );
  const mergedSinging = Array.from(mergedSingMap.values()).sort((a, b) =>
    a.startedAtIso.localeCompare(b.startedAtIso)
  );
  const mergedRp = Array.from(mergedRpMap.values()).sort((a, b) =>
    a.timestampIso.localeCompare(b.timestampIso)
  );

  const mergedRhythmMap = new Map<string, RhythmSessionRecord>();
  for (const s of cloudRhythm) mergedRhythmMap.set(s.id, s);
  for (const s of localStore.rhythmSessions) {
    if (!mergedRhythmMap.has(s.id)) mergedRhythmMap.set(s.id, s);
  }
  const mergedRhythm = Array.from(mergedRhythmMap.values()).sort((a, b) =>
    a.startedAtIso.localeCompare(b.startedAtIso)
  );

  // Settings & profile: timestamp-aware merge so offline/guest edits are never clobbered
  const cloudSettingsRaw = profileRes.data?.settings as
    | Partial<LabSettings>
    | undefined;
  const hasCloudSettings =
    Boolean(cloudSettingsRaw) &&
    typeof cloudSettingsRaw === 'object' &&
    Object.keys(cloudSettingsRaw).length > 0;

  const cloudUpdatedAtIso =
    typeof (profileRes.data as { updated_at?: unknown } | null)?.updated_at === 'string'
      ? (profileRes.data as { updated_at: string }).updated_at
      : undefined;
  const cloudUpdatedMs = cloudUpdatedAtIso ? Date.parse(cloudUpdatedAtIso) : NaN;
  const localUpdatedMs = localStore.settingsUpdatedAtIso
    ? Date.parse(localStore.settingsUpdatedAtIso)
    : NaN;

  const adoptCloudSettings =
    hasCloudSettings &&
    (!localStore.settingsUpdatedAtIso ||
      !Number.isFinite(localUpdatedMs) ||
      (Number.isFinite(cloudUpdatedMs) && cloudUpdatedMs >= localUpdatedMs));

  const mergedSettings = adoptCloudSettings
    ? mergeSettingsWithDefaults(cloudSettingsRaw)
    : localStore.settings;

  const mergedSettingsUpdatedAtIso = adoptCloudSettings
    ? cloudUpdatedAtIso ?? new Date().toISOString()
    : localStore.settingsUpdatedAtIso ?? new Date().toISOString();

  const resolvedDisplayName =
    (profileRes.data?.display_name ?? '').trim() || fallbackDisplayName.trim();

  // Push any local-only records + profile if new or local settings are newer
  const writes: PromiseLike<{ error: unknown }>[] = [];

  if (!profileRes.data || !hasCloudSettings || !adoptCloudSettings) {
    writes.push(
      supabase.from('user_profiles').upsert(
        {
          user_id: userId,
          display_name: resolvedDisplayName || null,
          settings: mergedSettings,
          updated_at: mergedSettingsUpdatedAtIso,
        },
        { onConflict: 'user_id' }
      )
    );
  }

  if (apToUpload.length > 0) {
    writes.push(
      supabase
        .from('ap_sessions')
        .upsert(
          apToUpload.map((s) => toApRow(userId, s)),
          { onConflict: 'user_id,id' }
        )
    );
  }

  if (singToUpload.length > 0) {
    writes.push(
      supabase
        .from('singing_sessions')
        .upsert(
          singToUpload.map((s) => toSingingRow(userId, s)),
          { onConflict: 'user_id,id' }
        )
    );
  }

  if (rpToUpload.length > 0) {
    writes.push(
      supabase
        .from('rp_sessions')
        .upsert(
          rpToUpload.map((s) => toRpRow(userId, s)),
          { onConflict: 'user_id,id' }
        )
    );
  }

  if (rhythmToUpload.length > 0) {
    writes.push(
      supabase
        .from('rhythm_sessions')
        .upsert(
          rhythmToUpload.map((s) => toRhythmRow(userId, s)),
          { onConflict: 'user_id,id' }
        )
    );
  }

  if (writes.length > 0) {
    const results = await Promise.all(writes);
    const firstErr = results.find((r) => r.error)?.error;
    if (firstErr) throw firstErr;
  }

  const downloadedCount =
    cloudAp.filter((s) => !localApIds.has(s.id)).length +
    cloudSing.filter((s) => !localSingIds.has(s.id)).length +
    cloudRp.filter((s) => !localRpIds.has(s.id)).length +
    cloudRhythm.filter((s) => !localRhythmIds.has(s.id)).length;

  const uploadedCount =
    apToUpload.length + singToUpload.length + rpToUpload.length + rhythmToUpload.length;

  return {
    mergedStore: {
      schemaVersion: 2,
      settings: mergedSettings,
      settingsUpdatedAtIso: mergedSettingsUpdatedAtIso,
      sessions: mergedSessions,
      singingSessions: mergedSinging,
      rpSessions: mergedRp,
      rhythmSessions: mergedRhythm,
    },
    displayName: resolvedDisplayName,
    uploadedCount,
    downloadedCount,
  };
}

export async function pushProfileToCloud(
  userId: string,
  settings: LabSettings,
  displayName?: string
): Promise<void> {
  if (!supabase) return;
  const row: Record<string, unknown> = {
    user_id: userId,
    settings,
    updated_at: new Date().toISOString(),
  };
  if (displayName !== undefined) {
    row.display_name = displayName.trim() || null;
  }
  const { error } = await supabase
    .from('user_profiles')
    .upsert(row, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function pushApSessionToCloud(
  userId: string,
  session: SessionRecord
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('ap_sessions')
    .upsert(toApRow(userId, session), { onConflict: 'user_id,id' });
  if (error) throw error;
}

export async function pushSingingSessionToCloud(
  userId: string,
  session: SingingSessionRecord
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('singing_sessions')
    .upsert(toSingingRow(userId, session), { onConflict: 'user_id,id' });
  if (error) throw error;
}

export async function pushRpSessionToCloud(
  userId: string,
  session: RelativePitchSessionRecord
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('rp_sessions')
    .upsert(toRpRow(userId, session), { onConflict: 'user_id,id' });
  if (error) throw error;
}

export async function pushRhythmSessionToCloud(
  userId: string,
  session: RhythmSessionRecord
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('rhythm_sessions')
    .upsert(toRhythmRow(userId, session), { onConflict: 'user_id,id' });
  if (error) throw error;
}

export async function pushBatchSessionsToCloud(
  userId: string,
  store: LabStoreData
): Promise<void> {
  if (!supabase) return;
  const writes: PromiseLike<{ error: unknown }>[] = [];
  if (store.sessions.length > 0) {
    writes.push(
      supabase
        .from('ap_sessions')
        .upsert(
          store.sessions.map((s) => toApRow(userId, s)),
          { onConflict: 'user_id,id' }
        )
    );
  }
  if (store.singingSessions.length > 0) {
    writes.push(
      supabase
        .from('singing_sessions')
        .upsert(
          store.singingSessions.map((s) => toSingingRow(userId, s)),
          { onConflict: 'user_id,id' }
        )
    );
  }
  if (store.rpSessions.length > 0) {
    writes.push(
      supabase
        .from('rp_sessions')
        .upsert(
          store.rpSessions.map((s) => toRpRow(userId, s)),
          { onConflict: 'user_id,id' }
        )
    );
  }
  if (store.rhythmSessions.length > 0) {
    writes.push(
      supabase
        .from('rhythm_sessions')
        .upsert(
          store.rhythmSessions.map((s) => toRhythmRow(userId, s)),
          { onConflict: 'user_id,id' }
        )
    );
  }
  if (writes.length > 0) {
    const results = await Promise.all(writes);
    const firstErr = results.find((r) => r.error)?.error;
    if (firstErr) throw firstErr;
  }
}

export async function clearCloudSessions(userId: string): Promise<void> {
  if (!supabase) return;
  const results = await Promise.all([
    supabase.from('ap_sessions').delete().eq('user_id', userId),
    supabase.from('singing_sessions').delete().eq('user_id', userId),
    supabase.from('rp_sessions').delete().eq('user_id', userId),
    supabase.from('rhythm_sessions').delete().eq('user_id', userId),
  ]);
  const firstErr = results.find((r) => r.error)?.error;
  if (firstErr) throw firstErr;
}
