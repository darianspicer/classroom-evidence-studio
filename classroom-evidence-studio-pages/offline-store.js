/**
 * Classroom Evidence Studio Offline Observation Draft Queue & Sync-Conflict Core
 * ----------------------------------------------------------------
 * Zero-dependency ES module for classroom reliability (Bet 1).
 *
 * SYNTHETIC DATA NOTICE:
 *   All data stored by this prototype is 100% synthetic (zero real PII,
 *   zero real child/student records, zero COPPA/FERPA data).
 *
 * PRODUCTION REGULATORY REQUIREMENT (FTC COPPA Amended Rule, eff. Apr 22, 2026):
 *   Offline draft queuing on shared classroom tablets (e.g., classroom iPads
 *   handed between morning/afternoon teachers) creates a local retention surface.
 *   Before production deployment, replace the prototype adapter with:
 *     1. Session-scoped encrypted IndexedDB (per-user WebCrypto AES-GCM key
 *        derived at sign-in and held only in memory, never persisted in plaintext).
 *     2. Automatic cryptographic purge (purgeSession) on teacher sign-out,
 *        classroom handoff, or idle TTL expiry (<= 15 minutes).
 */

export const SYNC_STATES = Object.freeze({
  SAVED_LOCALLY: "saved_locally",
  SYNCING: "syncing",
  SYNCED: "synced",
  CONFLICT: "conflict",
});

export const CONFLICT_RESOLUTIONS = Object.freeze({
  KEEP_LOCAL: "keep_local",
  KEEP_SERVER: "keep_server",
  MERGE: "merge",
});

export class MemoryStorageAdapter {
  constructor(backingMap = new Map()) {
    this._map = backingMap;
  }

  getItem(key) {
    return this._map.has(key) ? this._map.get(key) : null;
  }

  setItem(key, value) {
    this._map.set(key, String(value));
  }

  removeItem(key) {
    this._map.delete(key);
  }
}

export class LocalStorageAdapter {
  constructor(storage = globalThis.localStorage) {
    if (!storage) {
      throw new Error("LocalStorageAdapter requires a Web Storage instance");
    }
    this._storage = storage;
  }

  getItem(key) {
    return this._storage.getItem(key);
  }

  setItem(key, value) {
    this._storage.setItem(key, String(value));
  }

  removeItem(key) {
    this._storage.removeItem(key);
  }
}

function nowIso(clock) {
  return new Date(clock()).toISOString();
}

function clone(obj) {
  return structuredClone(obj);
}

function dedupeStrings(arr) {
  return Array.from(new Set((arr || []).map(String)));
}

export class OfflineObservationStore {
  constructor({
    adapter = new MemoryStorageAdapter(),
    storageKey = "ces_synthetic_obs_queue_v1",
    sessionId = "synthetic-session",
    clock = () => Date.now(),
  } = {}) {
    if (
      !adapter ||
      typeof adapter.getItem !== "function" ||
      typeof adapter.setItem !== "function" ||
      typeof adapter.removeItem !== "function"
    ) {
      throw new Error(
        "OfflineObservationStore requires a storage adapter with getItem, setItem, and removeItem"
      );
    }
    this._adapter = adapter;
    this._storageKey = storageKey;
    this._sessionId = sessionId;
    this._clock = clock;
    this._drafts = new Map();
    this.reload();
  }

  reload() {
    this._drafts.clear();
    const raw = this._adapter.getItem(this._storageKey);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.drafts)) {
      throw new Error("Corrupted offline store payload");
    }
    for (const d of parsed.drafts) {
      const recovered = clone(d);
      if (recovered.syncState === SYNC_STATES.SYNCING) {
        recovered.syncState = SYNC_STATES.SAVED_LOCALLY;
      }
      this._drafts.set(recovered.id, recovered);
    }
    return this._drafts.size;
  }

  _persist() {
    const payload = {
      schemaVersion: 1,
      sessionId: this._sessionId,
      syntheticOnly: true,
      savedAt: nowIso(this._clock),
      drafts: Array.from(this._drafts.values()),
    };
    this._adapter.setItem(this._storageKey, JSON.stringify(payload));
  }

  listDrafts() {
    return Array.from(this._drafts.values()).map(clone);
  }

  getDraft(id) {
    const d = this._drafts.get(id);
    return d ? clone(d) : null;
  }

  saveDraft({
    id,
    childAlias,
    classroomId = "room-synthetic-1",
    rawObservation,
    eldsIds = [],
    curriculumIds = [],
  }) {
    if (!id || typeof id !== "string") {
      throw new Error("Draft requires a non-empty string id");
    }
    if (!rawObservation || typeof rawObservation !== "string" || !rawObservation.trim()) {
      throw new Error("Draft requires a non-empty rawObservation");
    }

    const existing = this._drafts.get(id);
    const ts = nowIso(this._clock);

    if (existing && existing.syncState === SYNC_STATES.CONFLICT) {
      throw new Error("Draft " + id + " is in conflict state; call resolveConflict() before overwriting");
    }

    const record = {
      id,
      childAlias: childAlias ?? existing?.childAlias ?? "Child A",
      classroomId: classroomId ?? existing?.classroomId ?? "room-synthetic-1",
      rawObservation: rawObservation.trim(),
      eldsIds: dedupeStrings(eldsIds),
      curriculumIds: dedupeStrings(curriculumIds),
      baseVersion: existing ? existing.baseVersion : 0,
      version: existing ? existing.version : 0,
      syncState: SYNC_STATES.SAVED_LOCALLY,
      createdAt: existing ? existing.createdAt : ts,
      updatedAt: ts,
      localUpdatedAt: ts,
      serverSnapshot: null,
      retryCount: existing ? existing.retryCount : 0,
      lastError: null,
    };

    this._drafts.set(id, record);
    this._persist();
    return clone(record);
  }

  async syncDraft(id, transport) {
    const draft = this._drafts.get(id);
    if (!draft) {
      throw new Error("Unknown draft id: " + id);
    }
    if (draft.syncState === SYNC_STATES.SYNCED) {
      return { status: "already_synced", draft: clone(draft) };
    }
    if (draft.syncState === SYNC_STATES.CONFLICT) {
      return { status: "conflict_pending", draft: clone(draft) };
    }

    draft.syncState = SYNC_STATES.SYNCING;
    draft.lastError = null;
    this._persist();

    try {
      const res = await transport.push(clone(draft));
      if (res && res.ok) {
        draft.baseVersion = res.serverVersion;
        draft.version = res.serverVersion;
        draft.updatedAt = res.serverUpdatedAt || nowIso(this._clock);
        draft.syncState = SYNC_STATES.SYNCED;
        draft.serverSnapshot = null;
        draft.lastError = null;
        this._persist();
        return { status: "synced", draft: clone(draft) };
      }

      if (res && res.reason === "conflict") {
        draft.syncState = SYNC_STATES.CONFLICT;
        draft.serverSnapshot = {
          version: res.serverVersion,
          updatedAt: res.serverUpdatedAt || nowIso(this._clock),
          rawObservation: res.serverPayload?.rawObservation ?? "",
          eldsIds: dedupeStrings(res.serverPayload?.eldsIds),
          curriculumIds: dedupeStrings(res.serverPayload?.curriculumIds),
          updatedBy: res.serverPayload?.updatedBy ?? "remote-user",
        };
        draft.lastError = "Version mismatch: concurrent edit detected";
        this._persist();
        return { status: "conflict", draft: clone(draft) };
      }

      draft.syncState = SYNC_STATES.SAVED_LOCALLY;
      draft.retryCount += 1;
      draft.lastError = res?.message || res?.reason || "Sync failed";
      this._persist();
      return { status: "retry_later", draft: clone(draft) };
    } catch (err) {
      draft.syncState = SYNC_STATES.SAVED_LOCALLY;
      draft.retryCount += 1;
      draft.lastError = err instanceof Error ? err.message : String(err);
      this._persist();
      return { status: "retry_later", draft: clone(draft) };
    }
  }

  async syncAll(transport) {
    const results = [];
    for (const draft of this._drafts.values()) {
      if (draft.syncState === SYNC_STATES.SAVED_LOCALLY) {
        results.push(await this.syncDraft(draft.id, transport));
      }
    }
    return results;
  }

  resolveConflict(id, strategy, mergedFields = null) {
    const draft = this._drafts.get(id);
    if (!draft) {
      throw new Error("Unknown draft id: " + id);
    }
    if (draft.syncState !== SYNC_STATES.CONFLICT || !draft.serverSnapshot) {
      throw new Error("Draft " + id + " is not in conflict state");
    }

    const snap = draft.serverSnapshot;
    const ts = nowIso(this._clock);

    if (strategy === CONFLICT_RESOLUTIONS.KEEP_LOCAL) {
      draft.baseVersion = snap.version;
      draft.updatedAt = ts;
      draft.localUpdatedAt = ts;
      draft.syncState = SYNC_STATES.SAVED_LOCALLY;
      draft.serverSnapshot = null;
      draft.lastError = null;
    } else if (strategy === CONFLICT_RESOLUTIONS.KEEP_SERVER) {
      draft.rawObservation = snap.rawObservation;
      draft.eldsIds = dedupeStrings(snap.eldsIds);
      draft.curriculumIds = dedupeStrings(snap.curriculumIds);
      draft.baseVersion = snap.version;
      draft.version = snap.version;
      draft.updatedAt = snap.updatedAt;
      draft.syncState = SYNC_STATES.SYNCED;
      draft.serverSnapshot = null;
      draft.lastError = null;
    } else if (strategy === CONFLICT_RESOLUTIONS.MERGE) {
      const mergedObs =
        mergedFields?.rawObservation?.trim() ||
        snap.rawObservation + "\n[Local classroom addition] " + draft.rawObservation;
      const mergedElds = dedupeStrings(
        mergedFields?.eldsIds ?? [...snap.eldsIds, ...draft.eldsIds]
      );
      const mergedCurr = dedupeStrings(
        mergedFields?.curriculumIds ?? [...snap.curriculumIds, ...draft.curriculumIds]
      );
      draft.rawObservation = mergedObs;
      draft.eldsIds = mergedElds;
      draft.curriculumIds = mergedCurr;
      draft.baseVersion = snap.version;
      draft.updatedAt = ts;
      draft.localUpdatedAt = ts;
      draft.syncState = SYNC_STATES.SAVED_LOCALLY;
      draft.serverSnapshot = null;
      draft.lastError = null;
    } else {
      throw new Error("Unsupported conflict resolution strategy: " + strategy);
    }

    this._persist();
    return clone(draft);
  }

  purgeSession() {
    const purgedCount = this._drafts.size;
    this._drafts.clear();
    this._adapter.removeItem(this._storageKey);
    return {
      purgedCount,
      wipedAt: nowIso(this._clock),
      storageKey: this._storageKey,
    };
  }
}
