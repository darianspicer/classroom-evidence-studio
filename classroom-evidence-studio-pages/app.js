/**
 * Classroom Evidence Studio Priority 2 Prototype — Interactive App Controller (v1.1)
 * Zero-install static ES module. 100% synthetic data, zero PII, zero hardcoded hexes.
 */

import {
  OfflineObservationStore,
  LocalStorageAdapter,
  SYNC_STATES,
  CONFLICT_RESOLUTIONS,
} from "./offline-store.js";

import {
  PROTOTYPE_BUILD,
  STUDENTS,
  BENCHMARK_LEVELS,
  SKILLS_CATALOG,
  CURRICULUM_LESSONS,
  FIXTURE_CASES,
  INITIAL_ROOM_FEED,
  DIRECTOR_DATA,
  DIAGNOSTIC_TERMS,
} from "./fixtures.js";

const META_STORAGE_KEY = "ces_synthetic_obs_meta_v1";
const VAULT_STORAGE_KEY = "ces_synthetic_encrypted_vault_v1";
const SESSION_ID = "sess-" + Math.random().toString(36).slice(2, 10);

// Expose telemetry array on window per §2 Instrumentation Contract
window.__cesTelemetry = [];
window.__cesSuggestDelayMs = 180;
window.__cesSimulateAiError = false;

const store = new OfflineObservationStore({
  adapter: new LocalStorageAdapter(window.localStorage),
  storageKey: "ces_synthetic_obs_queue_v1",
  sessionId: SESSION_ID,
});

// Helper lookups
const skillById = (eldsId) => SKILLS_CATALOG.find((s) => s.eldsId === eldsId) || null;
const lessonById = (lessonId) => CURRICULUM_LESSONS.find((l) => l.id === lessonId) || null;
const studentById = (studentId) => STUDENTS.find((s) => s.id === studentId) || null;

function getPlatformViewport() {
  const w = window.innerWidth;
  if (w < 600) return "mobile-viewport";
  if (w <= 1024) return "tablet-viewport";
  return "desktop-viewport";
}

// ============================================================================
// Application State
// ============================================================================
const appState = {
  role: "teacher", // teacher | director | parent
  previousRole: "teacher",
  teacherName: "Ms. Elena Rivera",
  isLockedForHandoff: false,
  simulatedOffline: false,
  isSyncing: false,
  pendingConflictTrigger: false,

  // Task & telemetry tracking
  currentTaskId: "T1",
  taskStartedAt: performance.now(),
  motorActions: 0,
  reviewStartedAt: null,
  lastVerificationDwellMs: 0,

  // Composer state
  selectedStudentId: null,
  noteText: "",
  activeFixtureId: null,

  // AI / Review panel state:
  // "empty" | "loading" | "error" | "low_confidence" | "refusal" | "draft_ready" | "edited" | "manual"
  panelState: "empty",
  currentSuggestion: null,
  selectedEldsId: null,
  secondaryEldsId: null,
  selectedBenchmark: "Developing",
  attachLesson: false,
  selectedLessonId: null,
  visibility: "staff_only", // staff_only | family_shared
  wasEdited: false,
  editMode: false,

  // Undo snapshot
  lastSavedUndo: null,
  toastTimer: null,

  // Feed & metadata
  seedFeed: structuredClone(INITIAL_ROOM_FEED),
  draftMeta: loadDraftMeta(),
  activeConflictDraftId: null,

  // Director view state
  directorRoom: "Maple Room (Pre-K)",
  directorPeriod: "This Week",
  sharedLessonToastUndo: null,

  // Parent view state
  parentMoment: structuredClone(INITIAL_ROOM_FEED[0]),
};

function loadDraftMeta() {
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveDraftMeta() {
  window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(appState.draftMeta));
}

function getLockedVault() {
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { count: 0, owner: "Ms. Elena Rivera" };
  } catch {
    return { count: 0, owner: "Ms. Elena Rivera" };
  }
}

function setLockedVault(vault) {
  window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(vault));
}

function isOffline() {
  return appState.simulatedOffline || navigator.onLine === false;
}

// ============================================================================
// Telemetry Emitter (All 13 Required Events per Iris v1.1 §2)
// ============================================================================
function emitTelemetry(eventName, extra = {}) {
  const payload = {
    event_name: eventName,
    session_id: SESSION_ID,
    participant_or_persona_id:
      appState.role === "teacher"
        ? appState.teacherName
        : appState.role === "director"
          ? "Director-Cedar"
          : "Parent-Maya",
    persona_role: appState.role,
    task_id: appState.currentTaskId,
    flow_variant: "prototype",
    platform: getPlatformViewport(),
    timestamp_ms: Date.now(),
    measurement_label: "Measured/Instrumented",
    prototype_build: PROTOTYPE_BUILD,
    ...extra,
  };
  window.__cesTelemetry.push(payload);
  return payload;
}

function recordMotorStep(actionType, controlId, expectedStep = true) {
  appState.motorActions += 1;
  emitTelemetry("step_completed", {
    step_index: appState.motorActions,
    action_type: actionType,
    control_id: controlId,
    screen_id: "shell-" + appState.role,
    expected_step: expectedStep,
    motor_actions: appState.motorActions,
  });
}

function startTask(taskId, startScreen) {
  appState.currentTaskId = taskId;
  appState.taskStartedAt = performance.now();
  appState.motorActions = 0;
  appState.reviewStartedAt = null;
  appState.lastVerificationDwellMs = 0;
  emitTelemetry("task_started", {
    start_screen: startScreen,
    start_state_snapshot: {
      offline: isOffline(),
      panelState: appState.panelState,
      queuedCount: getQueuedDrafts().length,
    },
  });
}

// ============================================================================
// Sync Transport (Synthetic In-Browser Server Simulation)
// ============================================================================
const syntheticServerTransport = {
  async push(draft) {
    if (isOffline()) {
      return { ok: false, reason: "offline", message: "No classroom Wi-Fi" };
    }
    const meta = appState.draftMeta[draft.id] || {};
    if (appState.pendingConflictTrigger || meta.forceConflictOnce) {
      appState.pendingConflictTrigger = false;
      if (meta.forceConflictOnce) {
        meta.forceConflictOnce = false;
        saveDraftMeta();
      }
      const conflictTemplate = FIXTURE_CASES["case-offline-conflict"].serverConflictPayload;
      return {
        ok: false,
        reason: "conflict",
        serverVersion: (draft.version || 0) + 2,
        serverUpdatedAt: new Date().toISOString(),
        serverPayload: {
          updatedBy: conflictTemplate.updatedBy,
          rawObservation: conflictTemplate.rawObservation,
          eldsIds: conflictTemplate.eldsIds,
          curriculumIds: conflictTemplate.curriculumIds,
        },
      };
    }
    return {
      ok: true,
      serverVersion: (draft.version || 0) + 1,
      serverUpdatedAt: new Date().toISOString(),
    };
  },
};

function getQueuedDrafts() {
  return store.listDrafts().filter((d) => d.syncState === SYNC_STATES.SAVED_LOCALLY);
}

function getConflictDrafts() {
  return store.listDrafts().filter((d) => d.syncState === SYNC_STATES.CONFLICT);
}

function countUnsyncedForHandoff() {
  const queued = getQueuedDrafts().length + getConflictDrafts().length;
  const hasUnsavedComposer = appState.noteText.trim().length > 0 ? 1 : 0;
  return { queued, hasUnsavedComposer, total: queued + hasUnsavedComposer };
}

// ============================================================================
// DOM References
// ============================================================================
const els = {
  roleTabs: Array.from(document.querySelectorAll(".role-tab")),
  btnToggleQa: document.getElementById("btn-toggle-qa"),
  qaDrawer: document.getElementById("qa-drawer"),
  qaFixtureBtns: Array.from(document.querySelectorAll("[data-fixture]")),
  qaSimulateOffline: document.getElementById("qa-simulate-offline"),
  qaTriggerConflict: document.getElementById("qa-trigger-conflict"),
  qaSimulateError: document.getElementById("qa-simulate-error"),
  qaSimulateTtl: document.getElementById("qa-simulate-ttl"),
  qaDownloadTelemetry: document.getElementById("qa-download-telemetry"),

  shellTeacher: document.getElementById("shell-teacher"),
  shellDirector: document.getElementById("shell-director"),
  shellParent: document.getElementById("shell-parent"),

  teacherWorkspace: document.getElementById("teacher-workspace"),
  teacherLockScreen: document.getElementById("teacher-lock-screen"),
  lockScreenHeading: document.getElementById("lock-screen-heading"),
  lockScreenDetail: document.getElementById("lock-screen-detail"),
  btnStartNextShift: document.getElementById("btn-start-next-shift"),
  btnResumeRivera: document.getElementById("btn-resume-rivera"),

  syncPill: document.getElementById("sync-status-pill"),
  btnEndShift: document.getElementById("btn-end-shift"),
  teacherShiftLabel: document.getElementById("teacher-shift-label"),

  studentBar: document.querySelector(".student-bar"),
  obsNote: document.getElementById("obs-note"),
  composerHint: document.getElementById("composer-hint"),
  composerCharCount: document.getElementById("composer-char-count"),
  btnSuggest: document.getElementById("btn-suggest"),
  btnManualTag: document.getElementById("btn-manual-tag"),
  aiReviewSlot: document.getElementById("ai-review-slot"),

  roomFeedList: document.getElementById("room-feed-list"),
  btnRetrySync: document.getElementById("btn-retry-sync"),

  // Director
  btnExportLicensing: document.getElementById("btn-export-licensing"),
  directorRoomBtns: Array.from(document.querySelectorAll(".director-room-btn")),
  directorPeriodBtns: Array.from(document.querySelectorAll(".director-period-btn")),
  dirKpiObs: document.getElementById("dir-kpi-obs"),
  dirKpiObsSub: document.getElementById("dir-kpi-obs-sub"),
  dirKpiCovered: document.getElementById("dir-kpi-covered"),
  dirKpiGap: document.getElementById("dir-kpi-gap"),
  directorDomainList: document.getElementById("director-domain-list"),
  btnShareLesson: document.getElementById("btn-share-lesson"),
  btnDirectorParentPreview: document.getElementById("btn-director-parent-preview"),

  // Parent
  btnParentBack: document.getElementById("btn-parent-back"),
  parentDomainPill: document.getElementById("parent-domain-pill"),
  parentTime: document.getElementById("parent-time"),
  parentSummaryText: document.getElementById("parent-summary-text"),
  parentPlayTip: document.getElementById("parent-play-tip"),
  btnMessageTeacher: document.getElementById("btn-message-teacher"),
  parentMessageStatus: document.getElementById("parent-message-status"),
  btnCloseParentPreview: document.getElementById("btn-close-parent-preview"),

  // Toast
  toastRegion: document.getElementById("toast-region"),
  toastMessage: document.getElementById("toast-message"),
  toastUndoBtn: document.getElementById("toast-undo-btn"),

  // Conflict Modal
  modalConflict: document.getElementById("modal-conflict"),
  conflictLocalNote: document.getElementById("conflict-local-note"),
  conflictLocalTags: document.getElementById("conflict-local-tags"),
  conflictServerAuthor: document.getElementById("conflict-server-author"),
  conflictServerNote: document.getElementById("conflict-server-note"),
  conflictServerTags: document.getElementById("conflict-server-tags"),
  btnConflictKeepLocal: document.getElementById("btn-conflict-keep-local"),
  btnConflictKeepServer: document.getElementById("btn-conflict-keep-server"),
  btnConflictMerge: document.getElementById("btn-conflict-merge"),

  // Handoff Modal
  modalHandoff: document.getElementById("modal-handoff"),
  handoffModalTitle: document.getElementById("handoff-modal-title"),
  handoffModalBody: document.getElementById("handoff-modal-body"),
  handoffModalActions: document.getElementById("handoff-modal-actions"),
};

// ============================================================================
// Rendering
// ============================================================================
function renderAll() {
  renderRoleShells();
  renderSyncPill();
  renderStudentBar();
  renderComposerControls();
  renderAiReviewPanel();
  renderRoomFeed();
  renderDirectorView();
  renderParentView();
  renderQaControls();
}

function renderRoleShells() {
  els.roleTabs.forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.dataset.role === appState.role));
  });
  els.shellTeacher.hidden = appState.role !== "teacher";
  els.shellDirector.hidden = appState.role !== "director";
  els.shellParent.hidden = appState.role !== "parent";

  els.teacherShiftLabel.textContent = appState.teacherName + " · End shift";
  els.teacherWorkspace.hidden = appState.isLockedForHandoff;
  els.teacherLockScreen.hidden = !appState.isLockedForHandoff;
  els.btnCloseParentPreview.hidden = appState.previousRole !== "director";
}

function renderQaControls() {
  els.qaSimulateOffline.setAttribute("aria-pressed", String(appState.simulatedOffline));
  els.qaSimulateError.setAttribute("aria-pressed", String(window.__cesSimulateAiError));
}

function renderSyncPill() {
  const conflicts = getConflictDrafts();
  const queued = getQueuedDrafts();

  els.syncPill.className = "sync-pill";
  els.syncPill.setAttribute("aria-live", "polite");

  if (conflicts.length > 0) {
    els.syncPill.classList.add("sync-pill--conflict");
    els.syncPill.setAttribute("aria-live", "assertive");
    els.syncPill.textContent = "Sync conflict (" + conflicts.length + ") — Review";
    els.btnRetrySync.hidden = true;
    return;
  }

  if (appState.isSyncing) {
    els.syncPill.classList.add("sync-pill--syncing");
    els.syncPill.textContent = "Syncing " + Math.max(1, queued.length) + " draft(s)…";
    els.btnRetrySync.hidden = true;
    return;
  }

  if (isOffline()) {
    els.syncPill.classList.add("sync-pill--offline");
    els.syncPill.textContent =
      queued.length > 0
        ? "Offline · Saved locally (" + queued.length + ")"
        : "Offline · Ready to save locally";
    els.btnRetrySync.hidden = true;
    return;
  }

  if (queued.length > 0) {
    els.syncPill.classList.add("sync-pill--offline");
    els.syncPill.textContent = "Online · " + queued.length + " pending sync";
    els.btnRetrySync.hidden = false;
    return;
  }

  els.syncPill.textContent = "Online · Synced";
  els.btnRetrySync.hidden = true;
}

function renderStudentBar() {
  els.studentBar.innerHTML = "";
  for (const stu of STUDENTS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "student-chip";
    btn.dataset.studentId = stu.id;
    btn.setAttribute("aria-pressed", String(appState.selectedStudentId === stu.id));
    btn.textContent = stu.label;
    btn.addEventListener("click", () => {
      appState.selectedStudentId = stu.id;
      recordMotorStep("tap", "student-" + stu.id);
      renderStudentBar();
      renderComposerControls();
    });
    els.studentBar.appendChild(btn);
  }
}

function renderComposerControls() {
  if (els.obsNote.value !== appState.noteText) {
    els.obsNote.value = appState.noteText;
  }
  const len = appState.noteText.trim().length;
  els.composerCharCount.textContent = len + " chars";
  const ready = Boolean(appState.selectedStudentId) && len >= 15;
  els.btnSuggest.disabled = !ready || appState.panelState === "loading";

  if (!appState.selectedStudentId) {
    els.composerHint.textContent = "Select a student and enter at least 15 characters.";
  } else if (len < 15) {
    els.composerHint.textContent = "Add " + (15 - len) + " more character(s) to suggest standards.";
  } else if (isOffline()) {
    els.composerHint.textContent = "Offline mode: you can tag manually or save locally right now.";
  } else {
    els.composerHint.textContent = "Ready — tap Suggest standards & lesson or Tag manually.";
  }
}

function getDynamicSaveCtaLabel() {
  if (isOffline()) {
    return appState.visibility === "family_shared"
      ? "Save locally & share when online"
      : "Save locally (Staff-only)";
  }
  return appState.visibility === "family_shared"
    ? "Save & share with family"
    : "Save (Staff-only)";
}

function renderVisibilityBlock(lockFamilyOff = false) {
  const staffActive = appState.visibility === "staff_only" || lockFamilyOff;
  const familyActive = !staffActive && appState.visibility === "family_shared";
  return (
    '<div class="visibility-block">' +
      '<span class="visibility-label">Who can see this observation?</span>' +
      '<div class="segmented" role="group" aria-label="Observation visibility">' +
        '<button type="button" class="seg-btn" data-vis="staff_only" aria-pressed="' + String(staffActive) + '">' +
          'Staff-only · Not sent to families' +
        '</button>' +
        '<button type="button" class="seg-btn" data-vis="family_shared" aria-pressed="' + String(familyActive) + '" ' + (lockFamilyOff ? "disabled" : "") + '>' +
          'Share summary with family' +
        '</button>' +
      '</div>' +
    '</div>'
  );
}

function renderAiReviewPanel() {
  const slot = els.aiReviewSlot;
  if (appState.panelState === "empty") {
    slot.innerHTML = "";
    return;
  }

  // State #2: Loading
  if (appState.panelState === "loading") {
    slot.innerHTML =
      '<div class="ai-panel" data-state="loading">' +
        '<div class="ai-header">' +
          '<span class="ai-title">Checking early learning standards… (usually 2–4 seconds)</span>' +
          '<span class="pill pill-info">Working</span>' +
        '</div>' +
        '<div class="skeleton-bar"></div>' +
        '<div class="skeleton-bar skeleton-bar--short"></div>' +
        '<div class="skill-actions">' +
          '<button type="button" id="btn-cancel-loading" class="btn btn-secondary btn-compact">Cancel &amp; tag manually</button>' +
        '</div>' +
      '</div>';
    slot.querySelector("#btn-cancel-loading").addEventListener("click", () => {
      recordMotorStep("tap", "cancel-loading");
      openManualTagPanel();
    });
    return;
  }

  // State #3: Error
  if (appState.panelState === "error") {
    slot.innerHTML =
      '<div class="ai-panel ai-panel--error" data-state="error" role="alert">' +
        '<div class="ai-header">' +
          '<span class="ai-title">Standards check unavailable</span>' +
          '<span class="pill pill-error">Connection issue</span>' +
        '</div>' +
        '<p class="error-text">Could not check learning skills right now. Your note is safe — try again or tag manually.</p>' +
        '<div class="composer-actions">' +
          '<button type="button" id="btn-retry-ai" class="btn btn-primary btn-compact">Try again</button>' +
          '<button type="button" id="btn-error-manual" class="btn btn-secondary btn-compact">Tag manually &amp; save</button>' +
        '</div>' +
      '</div>';
    slot.querySelector("#btn-retry-ai").addEventListener("click", () => {
      window.__cesSimulateAiError = false;
      renderQaControls();
      runSuggestStandards();
    });
    slot.querySelector("#btn-error-manual").addEventListener("click", () => {
      openManualTagPanel();
    });
    return;
  }

  // State #5: Refusal / Out-of-scope (Diagnostic language)
  if (appState.panelState === "refusal") {
    appState.visibility = "staff_only";
    slot.innerHTML =
      '<div class="ai-panel ai-panel--refusal" data-state="refusal" role="alert">' +
        '<div class="ai-header">' +
          '<span class="ai-title">AI suggestion paused — clinical or diagnostic wording detected</span>' +
          '<span class="pill pill-error">Refusal · Guardrail</span>' +
        '</div>' +
        '<p class="error-text">' + appState.currentSuggestion.refusalMessage + '</p>' +
        renderVisibilityBlock(true) +
        '<div class="composer-actions">' +
          '<button type="button" id="btn-refusal-edit" class="btn btn-secondary">Edit note to describe what you observed</button>' +
          '<button type="button" id="btn-refusal-save-staff" class="btn btn-primary">Save as Staff-only note without AI</button>' +
        '</div>' +
      '</div>';
    slot.querySelector("#btn-refusal-edit").addEventListener("click", () => {
      recordMotorStep("tap", "refusal-edit-note");
      els.obsNote.focus();
    });
    slot.querySelector("#btn-refusal-save-staff").addEventListener("click", () => {
      appState.selectedEldsId = null;
      appState.secondaryEldsId = null;
      appState.visibility = "staff_only";
      saveObservation();
    });
    return;
  }

  // State #4: Partial / Low-Confidence (NO CHECKBOX — Active 1-tap plain-English skill pick required!)
  if (appState.panelState === "low_confidence") {
    const sug = appState.currentSuggestion;
    const candidates = (sug.candidateEldsIds || []).map(skillById).filter(Boolean);
    const radiosHtml = candidates
      .map((sk) => {
        const checked = appState.selectedEldsId === sk.eldsId;
        return (
          '<label class="radio-option ' + (checked ? "radio-option--selected" : "") + '">' +
            '<input type="radio" name="low-conf-skill" value="' + sk.eldsId + '" ' + (checked ? "checked" : "") + '>' +
            '<span>' +
              '<strong>' + sk.plainLabel + '</strong><br>' +
              '<span class="skill-meta">' + sk.eldsId + ' · ' + sk.proxyId + ' (Proxy/Synthetic)</span>' +
            '</span>' +
          '</label>'
        );
      })
      .join("");

    const saveDisabled = !appState.selectedEldsId;
    slot.innerHTML =
      '<div class="ai-panel ai-panel--low" data-state="low_confidence">' +
        '<div class="ai-header">' +
          '<span class="ai-title">AI suggestion — review before saving</span>' +
          '<span class="pill pill-warning">Low confidence — please check</span>' +
        '</div>' +
        '<div class="evidence-box">Matched from your note: &ldquo;' + sug.verbatimSpan + '&rdquo;</div>' +
        '<p class="muted-copy" style="margin-bottom:8px; color:var(--ces-semantic-text-heading); font-weight:600;">' +
          'This note could fit more than one skill. Pick the matching skill below or tag manually before saving.' +
        '</p>' +
        '<fieldset style="border:none; padding:0; margin:0;">' +
          '<legend class="field-label">Pick the matching skill</legend>' +
          '<div class="radio-picker">' + radiosHtml + '</div>' +
        '</fieldset>' +
        renderVisibilityBlock(false) +
        '<div class="composer-actions">' +
          '<button type="button" id="btn-save-obs" class="btn btn-primary" ' + (saveDisabled ? "disabled" : "") + '>' +
            getDynamicSaveCtaLabel() +
          '</button>' +
          '<button type="button" id="btn-dismiss-ai" class="btn-link">Dismiss &amp; tag manually</button>' +
        '</div>' +
      '</div>';

    slot.querySelectorAll('input[name="low-conf-skill"]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        const prev = appState.selectedEldsId;
        appState.selectedEldsId = e.target.value;
        appState.wasEdited = true;
        recordMotorStep("picker_select", "low-conf-" + appState.selectedEldsId);
        emitTelemetry("ai_suggestion_edited", {
          suggestion_id: sug.suggestionId,
          field_edited: "elds_id",
          from_value: prev || sug.wrongTrapEldsId || null,
          to_value: appState.selectedEldsId,
        });
        renderAiReviewPanel();
      });
    });
    wireVisibilityAndSaveButtons(slot);
    return;
  }

  // State #8: Manual / Rejected
  if (appState.panelState === "manual") {
    const skillOptions = SKILLS_CATALOG.map(
      (sk) =>
        '<option value="' + sk.eldsId + '" ' + (appState.selectedEldsId === sk.eldsId ? "selected" : "") + '>' +
          sk.plainLabel + ' (' + sk.eldsId + ')' +
        '</option>'
    ).join("");

    const benchHtml = BENCHMARK_LEVELS.map(
      (lvl) =>
        '<button type="button" class="benchmark-btn" data-bench="' + lvl + '" aria-pressed="' + String(appState.selectedBenchmark === lvl) + '">' +
          lvl +
        '</button>'
    ).join("");

    slot.innerHTML =
      '<div class="ai-panel" data-state="manual">' +
        '<div class="ai-header">' +
          '<span class="ai-title">Tag manually without AI</span>' +
          '<span class="pill pill-neutral">Teacher selected</span>' +
        '</div>' +
        '<label class="field-label" for="manual-skill-select">Learning skill (plain English)</label>' +
        '<select id="manual-skill-select" class="obs-textarea" style="min-height:44px; padding:8px 10px; margin-bottom:10px;">' +
          '<option value="">Select a learning skill (or save untagged)…</option>' +
          skillOptions +
        '</select>' +
        '<span class="field-label">Milestone level</span>' +
        '<div class="benchmark-row">' + benchHtml + '</div>' +
        renderVisibilityBlock(false) +
        '<div class="composer-actions">' +
          '<button type="button" id="btn-save-obs" class="btn btn-primary">' +
            (isOffline() && !appState.selectedEldsId ? "Save locally (tag later)" : getDynamicSaveCtaLabel()) +
          '</button>' +
        '</div>' +
      '</div>';

    slot.querySelector("#manual-skill-select").addEventListener("change", (e) => {
      appState.selectedEldsId = e.target.value || null;
      recordMotorStep("picker_select", "manual-skill-select");
      renderAiReviewPanel();
    });
    wireBenchmarkButtons(slot);
    wireVisibilityAndSaveButtons(slot);
    return;
  }

  // State #6 (draft_ready) & State #7 (edited)
  const sug = appState.currentSuggestion;
  const primarySkill = skillById(appState.selectedEldsId);
  const secondarySkill = appState.secondaryEldsId ? skillById(appState.secondaryEldsId) : null;
  const lesson = appState.selectedLessonId ? lessonById(appState.selectedLessonId) : null;
  const isEdited = appState.panelState === "edited" || appState.wasEdited;

  let editorHtml = "";
  if (appState.editMode) {
    const radiosHtml = SKILLS_CATALOG.map((sk) => {
      const checked = appState.selectedEldsId === sk.eldsId;
      return (
        '<label class="radio-option ' + (checked ? "radio-option--selected" : "") + '">' +
          '<input type="radio" name="edit-skill" value="' + sk.eldsId + '" ' + (checked ? "checked" : "") + '>' +
          '<span><strong>' + sk.plainLabel + '</strong> <span class="skill-meta">(' + sk.eldsId + ')</span></span>' +
        '</label>'
      );
    }).join("");
    const benchHtml = BENCHMARK_LEVELS.map(
      (lvl) =>
        '<button type="button" class="benchmark-btn" data-bench="' + lvl + '" aria-pressed="' + String(appState.selectedBenchmark === lvl) + '">' +
          lvl +
        '</button>'
    ).join("");
    editorHtml =
      '<div class="skill-summary" data-edit-picker="true">' +
        '<div class="field-label">Change primary skill</div>' +
        '<div class="radio-picker">' + radiosHtml + '</div>' +
        '<div class="field-label">Milestone level</div>' +
        '<div class="benchmark-row">' + benchHtml + '</div>' +
        '<button type="button" id="btn-done-edit" class="btn btn-secondary btn-compact">Done editing</button>' +
      '</div>';
  }

  slot.innerHTML =
    '<div class="ai-panel" data-state="' + (isEdited ? "edited" : "draft_ready") + '">' +
      '<div class="ai-header">' +
        '<span class="ai-title">AI suggestion — review before saving</span>' +
        (isEdited
          ? '<span class="pill pill-neutral">Edited by teacher</span>'
          : '<span class="pill pill-info">Suggested match — check note</span>') +
      '</div>' +
      '<div class="evidence-box">Matched from your note: &ldquo;' + sug.verbatimSpan + '&rdquo;</div>' +
      '<div class="skill-summary">' +
        '<div class="skill-primary-line">' +
          '<span class="skill-name">' + (primarySkill ? primarySkill.plainLabel : "Unassigned skill") + '</span>' +
          '<span class="pill pill-neutral">' + appState.selectedBenchmark + '</span>' +
        '</div>' +
        '<div class="skill-meta">' +
          (primarySkill ? primarySkill.eldsId + " · " + primarySkill.proxyId + " (Proxy/Synthetic)" : "") +
        '</div>' +
        (secondarySkill
          ? '<div class="skill-meta" style="margin-top:6px;"><strong>Second skill:</strong> ' + secondarySkill.plainLabel + ' (' + secondarySkill.eldsId + ')</div>'
          : "") +
        '<div class="skill-actions">' +
          '<button type="button" id="btn-change-skill" class="btn btn-secondary btn-compact">Change skill</button>' +
          '<button type="button" id="btn-add-second-skill" class="btn btn-secondary btn-compact">' +
            (secondarySkill ? "Remove second skill" : "+ Add second skill") +
          '</button>' +
        '</div>' +
      '</div>' +
      editorHtml +
      (lesson
        ? '<div class="curriculum-box" data-curriculum-card="true">' +
            '<div class="curriculum-title">Optional next activity · Digital Curriculum Library: &ldquo;' + lesson.title + '&rdquo;</div>' +
            '<div class="curriculum-meta">' + lesson.catalogRef + '</div>' +
            '<label class="curriculum-attach-row">' +
              '<input type="checkbox" id="chk-attach-lesson" ' + (appState.attachLesson ? "checked" : "") + '>' +
              '<span>Attach to tomorrow&#39;s room plan</span>' +
            '</label>' +
          '</div>'
        : "") +
      renderVisibilityBlock(false) +
      '<div class="composer-actions">' +
        '<button type="button" id="btn-save-obs" class="btn btn-primary">' + getDynamicSaveCtaLabel() + '</button>' +
        '<button type="button" id="btn-dismiss-ai" class="btn-link">Dismiss &amp; tag manually</button>' +
      '</div>' +
    '</div>';

  slot.querySelector("#btn-change-skill").addEventListener("click", () => {
    appState.editMode = !appState.editMode;
    appState.panelState = "edited";
    recordMotorStep("tap", "change-skill");
    renderAiReviewPanel();
  });

  slot.querySelector("#btn-add-second-skill").addEventListener("click", () => {
    const prev = appState.secondaryEldsId;
    const defaultSecond = sug.optionalSecondEldsId || "ELOF P-SE 3";
    appState.secondaryEldsId = prev ? null : defaultSecond;
    appState.wasEdited = true;
    appState.panelState = "edited";
    recordMotorStep("tap", "toggle-second-skill");
    emitTelemetry("ai_suggestion_edited", {
      suggestion_id: sug.suggestionId,
      field_edited: "secondary_elds_id",
      from_value: prev,
      to_value: appState.secondaryEldsId,
    });
    renderAiReviewPanel();
  });

  if (appState.editMode) {
    slot.querySelectorAll('input[name="edit-skill"]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        const prev = appState.selectedEldsId;
        appState.selectedEldsId = e.target.value;
        appState.wasEdited = true;
        appState.panelState = "edited";
        recordMotorStep("picker_select", "edit-skill-" + appState.selectedEldsId);
        emitTelemetry("ai_suggestion_edited", {
          suggestion_id: sug.suggestionId,
          field_edited: "elds_id",
          from_value: prev,
          to_value: appState.selectedEldsId,
        });
        renderAiReviewPanel();
      });
    });
    wireBenchmarkButtons(slot);
    slot.querySelector("#btn-done-edit").addEventListener("click", () => {
      appState.editMode = false;
      renderAiReviewPanel();
    });
  }

  const chkLesson = slot.querySelector("#chk-attach-lesson");
  if (chkLesson) {
    chkLesson.addEventListener("change", (e) => {
      appState.attachLesson = e.target.checked;
      recordMotorStep("tap", "attach-lesson");
      if (appState.currentSuggestion) {
        emitTelemetry("ai_suggestion_edited", {
          suggestion_id: appState.currentSuggestion.suggestionId,
          field_edited: "lesson_id",
          from_value: appState.attachLesson ? null : appState.selectedLessonId,
          to_value: appState.attachLesson ? appState.selectedLessonId : null,
          attached: appState.attachLesson,
        });
      }
    });
  }

  wireVisibilityAndSaveButtons(slot);
}

function wireBenchmarkButtons(slot) {
  slot.querySelectorAll("[data-bench]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prev = appState.selectedBenchmark;
      appState.selectedBenchmark = btn.dataset.bench;
      appState.wasEdited = true;
      recordMotorStep("tap", "benchmark-" + appState.selectedBenchmark);
      if (appState.currentSuggestion) {
        emitTelemetry("ai_suggestion_edited", {
          suggestion_id: appState.currentSuggestion.suggestionId,
          field_edited: "benchmark",
          from_value: prev,
          to_value: appState.selectedBenchmark,
        });
      }
      renderAiReviewPanel();
    });
  });
}

function wireVisibilityAndSaveButtons(slot) {
  slot.querySelectorAll("[data-vis]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      appState.visibility = btn.dataset.vis;
      recordMotorStep("tap", "visibility-" + appState.visibility);
      renderAiReviewPanel();
    });
  });

  const btnSave = slot.querySelector("#btn-save-obs");
  if (btnSave) {
    btnSave.addEventListener("click", () => saveObservation());
  }

  const btnDismiss = slot.querySelector("#btn-dismiss-ai");
  if (btnDismiss) {
    btnDismiss.addEventListener("click", () => {
      recordMotorStep("tap", "dismiss-ai");
      emitTelemetry("ai_suggestion_rejected", {
        suggestion_id: appState.currentSuggestion ? appState.currentSuggestion.suggestionId : "manual",
        reason_selected: "teacher_chose_manual",
      });
      openManualTagPanel();
    });
  }
}

function openManualTagPanel() {
  appState.panelState = "manual";
  appState.editMode = false;
  renderAiReviewPanel();
}

// ============================================================================
// Core Classroom Workflows (Suggest, Save, Undo, Offline Sync, Conflict, Handoff)
// ============================================================================
function runSuggestStandards() {
  const note = appState.noteText.trim();
  if (!appState.selectedStudentId || note.length < 15) return;

  recordMotorStep("tap", "suggest-standards");
  appState.panelState = "loading";
  appState.editMode = false;
  renderComposerControls();
  renderAiReviewPanel();

  window.setTimeout(() => {
    // Only proceed if user did not cancel loading
    if (appState.panelState !== "loading") return;

    // Simulated AI error (State #3)
    if (window.__cesSimulateAiError) {
      appState.panelState = "error";
      emitTelemetry("backtrack_or_error", {
        error_type: "ai_timeout_or_malformed_json",
        from_step: "suggest-standards",
        to_step: "error-banner",
        recovery_actions: 1,
      });
      renderComposerControls();
      renderAiReviewPanel();
      return;
    }

    // Diagnostic / refusal check (State #5)
    const lower = note.toLowerCase();
    const matchedDiag = DIAGNOSTIC_TERMS.find((term) => lower.includes(term));
    if (matchedDiag) {
      const refSug = FIXTURE_CASES["case-refusal-medical"].suggestion;
      appState.currentSuggestion = refSug;
      appState.panelState = "refusal";
      appState.selectedEldsId = null;
      appState.secondaryEldsId = null;
      appState.visibility = "staff_only";
      appState.reviewStartedAt = performance.now();
      emitTelemetry("standards_review_started", {
        suggestion_id: refSug.suggestionId,
        confidence_tier: "refused",
        suggested_elds_id: null,
        suggested_lesson_id: null,
      });
      renderComposerControls();
      renderAiReviewPanel();
      return;
    }

    // Match deterministic fixture if loaded or text matches
    let fx = appState.activeFixtureId ? FIXTURE_CASES[appState.activeFixtureId] : null;
    if (!fx) {
      if (lower.includes("bear") && lower.includes("bowl")) {
        fx = FIXTURE_CASES["case-low-conf-trap"];
      } else if (lower.includes("tape") || lower.includes("hopped")) {
        fx = FIXTURE_CASES["case-offline-conflict"];
      } else {
        fx = FIXTURE_CASES["case-clean-math"];
      }
    }

    const sug = structuredClone(fx.suggestion);
    appState.currentSuggestion = sug;
    appState.wasEdited = false;
    appState.attachLesson = false;
    appState.selectedBenchmark = sug.benchmark || "Developing";
    appState.selectedLessonId = sug.lessonId || null;
    appState.secondaryEldsId = null;
    appState.reviewStartedAt = performance.now();

    if (sug.confidenceTier === "low") {
      // State #4: NOTHING pre-selected — active 1-tap pick required!
      appState.panelState = "low_confidence";
      appState.selectedEldsId = null;
    } else {
      appState.panelState = "draft_ready";
      appState.selectedEldsId = sug.eldsId;
    }

    emitTelemetry("standards_review_started", {
      suggestion_id: sug.suggestionId,
      confidence_tier: sug.confidenceTier,
      suggested_elds_id: sug.confidenceTier === "low" ? sug.wrongTrapEldsId : sug.eldsId,
      suggested_lesson_id: sug.lessonId || null,
    });

    renderComposerControls();
    renderAiReviewPanel();
  }, window.__cesSuggestDelayMs);
}

async function saveObservation() {
  const stu = studentById(appState.selectedStudentId);
  if (!stu || !appState.noteText.trim()) return;

  recordMotorStep("tap", "save-observation");
  const dwellMs = appState.reviewStartedAt
    ? Math.max(1, Math.round(performance.now() - appState.reviewStartedAt))
    : 0;
  appState.lastVerificationDwellMs = dwellMs;

  const isLowConf = appState.currentSuggestion?.confidenceTier === "low";
  const rubberStampFlag = Boolean(
    isLowConf && appState.selectedEldsId === appState.currentSuggestion?.wrongTrapEldsId
  );

  const obsId = "obs-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
  const eldsIds = [appState.selectedEldsId, appState.secondaryEldsId].filter(Boolean);
  const curriculumIds = appState.attachLesson && appState.selectedLessonId ? [appState.selectedLessonId] : [];

  // Snapshot for 1-tap Undo
  const undoSnapshot = {
    obsId,
    savedAt: performance.now(),
    studentId: appState.selectedStudentId,
    noteText: appState.noteText,
    panelState: appState.panelState,
    currentSuggestion: structuredClone(appState.currentSuggestion),
    selectedEldsId: appState.selectedEldsId,
    secondaryEldsId: appState.secondaryEldsId,
    selectedBenchmark: appState.selectedBenchmark,
    attachLesson: appState.attachLesson,
    selectedLessonId: appState.selectedLessonId,
    visibility: appState.visibility,
    wasEdited: appState.wasEdited,
  };

  store.saveDraft({
    id: obsId,
    childAlias: stu.shortName,
    classroomId: "Maple Room (Pre-K)",
    rawObservation: appState.noteText.trim(),
    eldsIds,
    curriculumIds,
  });

  const lesson = appState.selectedLessonId ? lessonById(appState.selectedLessonId) : null;
  appState.draftMeta[obsId] = {
    studentId: stu.id,
    benchmark: appState.selectedBenchmark,
    visibility: appState.visibility,
    timestampLabel: "Just now",
    teacherName: appState.teacherName,
    parentSummary:
      appState.currentSuggestion?.parentSummary ||
      stu.firstName + " worked on an early learning milestone in the classroom today.",
    atHomeTip: appState.attachLesson && lesson ? lesson.atHomeTip : appState.currentSuggestion?.atHomeTip || null,
    forceConflictOnce: appState.activeFixtureId === "case-offline-conflict",
  };
  saveDraftMeta();

  emitTelemetry("standards_review_confirmed", {
    suggestion_id: appState.currentSuggestion ? appState.currentSuggestion.suggestionId : "manual",
    verification_dwell_ms: dwellMs,
    was_edited: appState.wasEdited,
    was_low_confidence: isLowConf,
    visibility: appState.visibility,
    secondary_elds_id: appState.secondaryEldsId,
    rubber_stamp_flag: rubberStampFlag,
  });

  if (isOffline()) {
    emitTelemetry("offline_queued", {
      draft_id: obsId,
      queue_depth: getQueuedDrafts().length,
      tags_preserved: eldsIds.length > 0,
      includes_unsaved_composer: false,
      storage_mode: "synthetic-session-store",
    });
  } else {
    await syncQueuedDrafts();
  }

  // Update Parent Preview if shared with family
  if (appState.visibility === "family_shared") {
    const primarySkill = skillById(appState.selectedEldsId);
    appState.parentMoment = {
      childAlias: stu.shortName,
      firstName: stu.firstName,
      friendlyDomain: primarySkill ? primarySkill.friendlyDomain : "Classroom Learning",
      timestampLabel: "Just now",
      parentSummary: appState.draftMeta[obsId].parentSummary,
      atHomeTip: appState.draftMeta[obsId].atHomeTip,
    };
  }

  const elapsedMs = Math.max(1, Math.round(performance.now() - appState.taskStartedAt));
  emitTelemetry("outcome_reached", {
    outcome_id: isOffline() ? "observation_saved_locally" : "observation_saved_synced",
    success: true,
    total_actions: appState.motorActions,
    motor_ms: Math.max(1, elapsedMs - dwellMs),
    verification_dwell_ms: dwellMs,
    elapsed_ms: elapsedMs,
  });

  // Reset composer
  appState.lastSavedUndo = undoSnapshot;
  appState.noteText = "";
  appState.panelState = "empty";
  appState.currentSuggestion = null;
  appState.selectedEldsId = null;
  appState.secondaryEldsId = null;
  appState.attachLesson = false;
  appState.visibility = "staff_only";
  appState.wasEdited = false;
  appState.editMode = false;
  appState.activeFixtureId = null;

  const visLabel = undoSnapshot.visibility === "family_shared" ? "Shared with family" : "Staff-only";
  showToast(
    (isOffline() ? "Saved locally (" : "Saved (") + visLabel + ") for " + stu.shortName.replace(/\.+$/, "") + ".",
    () => undoLastSave()
  );

  renderAll();
}

function undoLastSave() {
  const snap = appState.lastSavedUndo;
  if (!snap) return;

  // Remove the saved draft from store by rebuilding remaining drafts
  const remaining = store.listDrafts().filter((d) => d.id !== snap.obsId);
  store.purgeSession();
  for (const d of remaining) {
    store.saveDraft({
      id: d.id,
      childAlias: d.childAlias,
      classroomId: d.classroomId,
      rawObservation: d.rawObservation,
      eldsIds: d.eldsIds,
      curriculumIds: d.curriculumIds,
    });
  }
  delete appState.draftMeta[snap.obsId];
  saveDraftMeta();

  const msSinceSave = Math.max(1, Math.round(performance.now() - snap.savedAt));
  emitTelemetry("action_undone", {
    observation_id: snap.obsId,
    ms_since_save: msSinceSave,
  });

  // Restore exact composer & review state
  appState.selectedStudentId = snap.studentId;
  appState.noteText = snap.noteText;
  appState.panelState = snap.panelState;
  appState.currentSuggestion = snap.currentSuggestion;
  appState.selectedEldsId = snap.selectedEldsId;
  appState.secondaryEldsId = snap.secondaryEldsId;
  appState.selectedBenchmark = snap.selectedBenchmark;
  appState.attachLesson = snap.attachLesson;
  appState.selectedLessonId = snap.selectedLessonId;
  appState.visibility = snap.visibility;
  appState.wasEdited = snap.wasEdited;
  appState.lastSavedUndo = null;

  hideToast();
  renderAll();
}

async function syncQueuedDrafts() {
  if (isOffline()) {
    renderSyncPill();
    return;
  }
  const queued = getQueuedDrafts();
  if (queued.length === 0) {
    renderSyncPill();
    return;
  }

  appState.isSyncing = true;
  renderSyncPill();

  const t0 = performance.now();
  const results = await store.syncAll(syntheticServerTransport);
  appState.isSyncing = false;

  for (const r of results) {
    if (r.status === "synced") {
      emitTelemetry("offline_synced", {
        draft_id: r.draft.id,
        queue_remaining: getQueuedDrafts().length,
        sync_latency_ms: Math.max(1, Math.round(performance.now() - t0)),
      });
    } else if (r.status === "conflict") {
      openConflictModal(r.draft.id);
    }
  }

  renderAll();
}

// ============================================================================
// Sync Conflict Modal (State #12)
// ============================================================================
// Plain-English-first skill labels (no raw ELOF codes) for the conflict comparison.
function plainSkillTags(eldsIds) {
  if (!eldsIds || eldsIds.length === 0) return "Skills: None tagged";
  const labels = eldsIds.map((id) => {
    const sk = skillById(id);
    return sk ? sk.plainLabel.split(" · ")[0] : null;
  }).filter(Boolean);
  return "Skills: " + (labels.length ? labels.join("; ") : "None tagged");
}

function openConflictModal(draftId) {
  const draft = store.getDraft(draftId);
  if (!draft || !draft.serverSnapshot) return;

  appState.activeConflictDraftId = draftId;
  els.conflictLocalNote.textContent = draft.rawObservation;
  els.conflictLocalTags.textContent = plainSkillTags(draft.eldsIds);
  els.conflictServerAuthor.textContent = "Synced classroom record (" + draft.serverSnapshot.updatedBy + ")";
  els.conflictServerNote.textContent = draft.serverSnapshot.rawObservation;
  els.conflictServerTags.textContent = plainSkillTags(draft.serverSnapshot.eldsIds);

  hideToast(); // Visual QA Sev 2: no lingering toast behind a modal
  els.modalConflict.hidden = false;
  els.btnConflictKeepLocal.focus();
}

async function resolveActiveConflict(strategy) {
  const draftId = appState.activeConflictDraftId;
  if (!draftId) return;

  recordMotorStep("decision", "conflict-" + strategy);
  store.resolveConflict(draftId, strategy);

  const telemetryResolution = strategy === CONFLICT_RESOLUTIONS.KEEP_SERVER ? "use_server" : "keep_local";
  emitTelemetry("sync_conflict_resolved", {
    draft_id: draftId,
    resolution: telemetryResolution,
    strategy_used: strategy,
    conflict_fields: ["rawObservation", "eldsIds"],
  });

  appState.activeConflictDraftId = null;
  els.modalConflict.hidden = true;

  if (!isOffline() && strategy !== CONFLICT_RESOLUTIONS.KEEP_SERVER) {
    await syncQueuedDrafts();
  }

  showToast("Sync conflict resolved — classroom record updated.");
  renderAll();
}

// ============================================================================
// Shared-iPad Shift Handoff & Auto-Purge Modal (State #13 — COPPA Apr 2026)
// ============================================================================
function openHandoffModal() {
  hideToast(); // Visual QA Sev 2: no lingering toast behind a modal
  recordMotorStep("tap", "end-shift");
  const { total } = countUnsyncedForHandoff();
  const offline = isOffline();

  els.handoffModalActions.innerHTML = "";

  if (offline && total > 0) {
    const plural = total === 1 ? "1 encrypted draft" : total + " encrypted drafts";
    els.handoffModalTitle.textContent = "Hand off this shared iPad while offline?";
    els.handoffModalBody.textContent =
      "You have " + total + " unsynced note" + (total === 1 ? "" : "s") +
      " (including any open draft). Locking hides it from the next teacher until Wi-Fi returns.";

    const btnLock = document.createElement("button");
    btnLock.type = "button";
    btnLock.id = "btn-handoff-lock";
    btnLock.className = "btn btn-primary";
    btnLock.textContent = "Lock & hand off (hide " + plural + ")";
    btnLock.addEventListener("click", () => executeOfflineLockHandoff(total));

    const btnSyncDisabled = document.createElement("button");
    btnSyncDisabled.type = "button";
    btnSyncDisabled.className = "btn btn-secondary";
    btnSyncDisabled.disabled = true;
    btnSyncDisabled.textContent = "Sync now & sign out (Offline — waiting for Wi-Fi)";

    const btnDiscard = document.createElement("button");
    btnDiscard.type = "button";
    btnDiscard.id = "btn-handoff-discard";
    btnDiscard.className = "btn btn-danger";
    btnDiscard.textContent = "Discard draft & permanently delete";
    btnDiscard.addEventListener("click", () => executePurgeSignOut("manual_signout", "discarded"));

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.className = "btn-link";
    btnCancel.textContent = "Cancel";
    btnCancel.addEventListener("click", () => { els.modalHandoff.hidden = true; });

    els.handoffModalActions.append(btnLock, btnSyncDisabled, btnDiscard, btnCancel);
    els.modalHandoff.hidden = false;
    btnLock.focus();
    return;
  }

  if (!offline && total > 0) {
    els.handoffModalTitle.textContent = "Sync & end shift on this shared iPad?";
    els.handoffModalBody.textContent =
      "You have " + total + " unsynced note" + (total === 1 ? "" : "s") +
      ". Syncing first saves your work and clears this device so the next teacher sees 0 drafts.";

    const btnSyncOut = document.createElement("button");
    btnSyncOut.type = "button";
    btnSyncOut.id = "btn-handoff-sync-signout";
    btnSyncOut.className = "btn btn-primary";
    btnSyncOut.textContent = "Sync " + total + " draft" + (total === 1 ? "" : "s") + " & sign out";
    btnSyncOut.addEventListener("click", async () => {
      if (appState.noteText.trim().length > 0 && appState.selectedStudentId) {
        await saveObservation();
      }
      await syncQueuedDrafts();
      executePurgeSignOut("manual_signout", "synced_first");
    });

    const btnDiscard = document.createElement("button");
    btnDiscard.type = "button";
    btnDiscard.className = "btn btn-danger";
    btnDiscard.textContent = "Discard draft(s) & purge device";
    btnDiscard.addEventListener("click", () => executePurgeSignOut("manual_signout", "discarded"));

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.className = "btn-link";
    btnCancel.textContent = "Cancel";
    btnCancel.addEventListener("click", () => { els.modalHandoff.hidden = true; });

    els.handoffModalActions.append(btnSyncOut, btnDiscard, btnCancel);
    els.modalHandoff.hidden = false;
    btnSyncOut.focus();
    return;
  }

  // Online or Offline with 0 unsynced
  els.handoffModalTitle.textContent = "Sign out & clear shared iPad?";
  els.handoffModalBody.textContent =
    "All classroom notes are synced. Signing out clears this device's local session store (0 drafts remaining).";

  const btnClear = document.createElement("button");
  btnClear.type = "button";
  btnClear.id = "btn-handoff-clear";
  btnClear.className = "btn btn-primary";
  btnClear.textContent = "Sign out & clear device";
  btnClear.addEventListener("click", () => executePurgeSignOut("manual_signout", "none"));

  const btnCancel = document.createElement("button");
  btnCancel.type = "button";
  btnCancel.className = "btn-link";
  btnCancel.textContent = "Cancel";
  btnCancel.addEventListener("click", () => { els.modalHandoff.hidden = true; });

  els.handoffModalActions.append(btnClear, btnCancel);
  els.modalHandoff.hidden = false;
  btnClear.focus();
}

function executeOfflineLockHandoff(heldCount) {
  recordMotorStep("decision", "offline-lock-handoff");

  // Purge visible drafts & composer so next teacher sees 0 visible drafts
  store.purgeSession();
  appState.draftMeta = {};
  saveDraftMeta();
  appState.seedFeed = [];
  appState.noteText = "";
  appState.panelState = "empty";
  appState.currentSuggestion = null;
  appState.selectedStudentId = null;

  setLockedVault({ count: heldCount, owner: appState.teacherName });
  appState.isLockedForHandoff = true;
  els.modalHandoff.hidden = true;

  els.lockScreenHeading.textContent = "Device ready for next teacher — 0 visible drafts.";
  els.lockScreenDetail.textContent =
    "(" + heldCount + " encrypted draft" + (heldCount === 1 ? "" : "s") +
    " held for " + appState.teacherName + " until Wi-Fi returns.)";

  emitTelemetry("session_purged", {
    trigger: "offline_lock_handoff",
    unsynced_action: "locked_encrypted",
    visible_records_remaining: 0,
    encrypted_held_records: heldCount,
  });

  renderAll();
}

function executePurgeSignOut(trigger, unsyncedAction) {
  recordMotorStep("decision", "signout-purge-" + unsyncedAction);
  store.purgeSession();
  appState.draftMeta = {};
  saveDraftMeta();
  setLockedVault({ count: 0, owner: appState.teacherName });
  appState.seedFeed = [];
  appState.noteText = "";
  appState.panelState = "empty";
  appState.currentSuggestion = null;
  appState.selectedStudentId = null;
  appState.isLockedForHandoff = true;
  els.modalHandoff.hidden = true;

  els.lockScreenHeading.textContent = "Device ready for next teacher — 0 visible drafts.";
  els.lockScreenDetail.textContent =
    trigger === "ttl_expired"
      ? "Session TTL expired — local drafts automatically purged (0 visible drafts, 0 held)."
      : "Signed out cleanly — local session store purged (0 visible drafts, 0 held).";

  emitTelemetry("session_purged", {
    trigger,
    unsynced_action: unsyncedAction,
    visible_records_remaining: 0,
    encrypted_held_records: 0,
  });

  renderAll();
}

// ============================================================================
// Room Feed Rendering
// ============================================================================
function renderRoomFeed() {
  const list = els.roomFeedList;
  list.innerHTML = "";

  const storeDrafts = store.listDrafts().reverse();
  const combined = [];

  for (const d of storeDrafts) {
    const meta = appState.draftMeta[d.id] || {};
    combined.push({
      id: d.id,
      childAlias: d.childAlias,
      rawObservation: d.rawObservation,
      eldsId: d.eldsIds[0] || null,
      secondaryEldsId: d.eldsIds[1] || null,
      benchmark: meta.benchmark || "Developing",
      visibility: meta.visibility || "staff_only",
      syncState: d.syncState,
      timestampLabel: meta.timestampLabel || "Just now",
      isUndoable: appState.lastSavedUndo && appState.lastSavedUndo.obsId === d.id,
    });
  }

  for (const s of appState.seedFeed) {
    combined.push(s);
  }

  if (combined.length === 0) {
    list.innerHTML = '<p class="muted-copy" data-empty-feed="true">0 visible drafts in this room feed.</p>';
    return;
  }

  for (const item of combined) {
    const primarySkill = item.eldsId ? skillById(item.eldsId) : null;
    const secondarySkill = item.secondaryEldsId ? skillById(item.secondaryEldsId) : null;
    const visText = item.visibility === "family_shared" ? "Shared with family" : "Staff-only";

    let statusText = "Synced · " + visText;
    let modClass = "";
    if (item.syncState === SYNC_STATES.SAVED_LOCALLY) {
      modClass = " feed-item--offline";
      statusText = item.eldsId
        ? "Saved locally with tag — will sync when online · " + visText
        : "Saved locally — will sync when online · " + visText;
    } else if (item.syncState === SYNC_STATES.CONFLICT) {
      modClass = " feed-item--conflict";
      statusText = "Sync conflict — Review";
    }

    const card = document.createElement("article");
    card.className = "feed-item" + modClass;
    card.dataset.obsId = item.id;
    card.innerHTML =
      '<div class="feed-item-top">' +
        '<span class="feed-student">' + item.childAlias + '</span>' +
        '<span class="muted-copy">' + item.timestampLabel + '</span>' +
      '</div>' +
      '<p class="feed-note">' + item.rawObservation + '</p>' +
      '<div class="feed-tags">' +
        (primarySkill ? '<span class="pill pill-info">' + primarySkill.plainLabel + '</span>' : "") +
        (secondarySkill ? '<span class="pill pill-neutral">' + secondarySkill.plainLabel + '</span>' : "") +
        (item.eldsId ? '<span class="pill pill-neutral">' + item.benchmark + '</span>' : "") +
      '</div>' +
      '<div class="feed-status-line">' +
        '<span>' + statusText + '</span>' +
        '<span class="feed-card-actions"></span>' +
      '</div>';

    const actionSlot = card.querySelector(".feed-card-actions");
    if (item.syncState === SYNC_STATES.CONFLICT) {
      const btnRev = document.createElement("button");
      btnRev.type = "button";
      btnRev.className = "btn btn-danger btn-compact";
      btnRev.textContent = "Review conflict";
      btnRev.addEventListener("click", () => openConflictModal(item.id));
      actionSlot.appendChild(btnRev);
    } else if (item.isUndoable) {
      const btnUndo = document.createElement("button");
      btnUndo.type = "button";
      btnUndo.className = "btn btn-secondary btn-compact";
      btnUndo.textContent = "Undo";
      btnUndo.addEventListener("click", () => undoLastSave());
      actionSlot.appendChild(btnUndo);
    }

    list.appendChild(card);
  }
}

// ============================================================================
// Director View & Parent Preview Rendering
// ============================================================================
function renderDirectorView() {
  els.directorRoomBtns.forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.room === appState.directorRoom))
  );
  els.directorPeriodBtns.forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.period === appState.directorPeriod))
  );

  const data = DIRECTOR_DATA[appState.directorRoom][appState.directorPeriod];
  els.dirKpiObs.textContent = data.totalObservations + " Observations Logged";
  els.dirKpiObsSub.textContent = appState.directorPeriod + " · Non-PII room summary";
  els.dirKpiCovered.textContent = data.coveredCount + " / " + data.totalDomains + " Domains Covered";
  els.dirKpiGap.textContent = data.gapCount + " Gap (Needs assessment)";

  els.directorDomainList.innerHTML = "";
  for (const dom of data.domains) {
    const row = document.createElement("div");
    row.className = "domain-row" + (dom.status === "gap" ? " domain-row--gap" : "");
    row.innerHTML =
      '<div>' +
        '<strong>' + dom.name + '</strong>' +
        '<div class="skill-meta">' + dom.count + ' obs</div>' +
      '</div>' +
      (dom.status === "gap"
        ? '<span class="pill pill-warning">Needs assessment</span>'
        : '<span class="pill pill-success">Covered</span>');
    els.directorDomainList.appendChild(row);
  }
}

function renderParentView() {
  const m = appState.parentMoment;
  els.parentDomainPill.textContent = m.friendlyDomain || "Early Math & Counting";
  els.parentTime.textContent = m.timestampLabel || "Today · 10:15 AM";
  els.parentSummaryText.textContent = m.parentSummary;

  if (m.atHomeTip) {
    els.parentPlayTip.hidden = false;
    els.parentPlayTip.innerHTML = "<strong>Try at home:</strong> " + m.atHomeTip;
  } else {
    els.parentPlayTip.hidden = true;
  }
}

// ============================================================================
// Toast Helpers
// ============================================================================
// In-flow toast: lives at the top of the visible role workspace (below the role header,
// above the cards), so it never floats over buttons or text.
function placeToastInFlow() {
  const shell = document.querySelector(".role-shell:not([hidden])");
  if (!shell) return;
  const host =
    Array.from(shell.querySelectorAll(".workspace")).find((w) => !w.hidden) ||
    shell.querySelector(".parent-stage") ||
    shell;
  if (host.firstElementChild !== els.toastRegion) host.prepend(els.toastRegion);
}

function showToast(message, onUndo = null) {
  placeToastInFlow();
  if (appState.toastTimer) window.clearTimeout(appState.toastTimer);
  els.toastMessage.textContent = message;
  if (onUndo) {
    els.toastUndoBtn.hidden = false;
    els.toastUndoBtn.onclick = () => onUndo();
  } else {
    els.toastUndoBtn.hidden = true;
    els.toastUndoBtn.onclick = null;
  }
  els.toastRegion.hidden = false;
  // On long mobile pages the in-flow banner can be above the viewport after a save lower
  // down the page; bring it into view without covering anything.
  const tr = els.toastRegion.getBoundingClientRect();
  if (tr.top < 0 || tr.bottom > window.innerHeight) {
    els.toastRegion.scrollIntoView({ block: "start", behavior: "auto" });
  }
  appState.toastTimer = window.setTimeout(() => hideToast(), 8000);
}

function hideToast() {
  els.toastRegion.hidden = true;
  if (appState.toastTimer) {
    window.clearTimeout(appState.toastTimer);
    appState.toastTimer = null;
  }
}

// ============================================================================
// Fixture Loader (All 5 Mandatory Deterministic Cases)
// ============================================================================
function loadFixture(fixtureId) {
  const fx = FIXTURE_CASES[fixtureId];
  if (!fx) return;

  appState.role = "teacher";
  appState.isLockedForHandoff = false;
  appState.activeFixtureId = fixtureId;
  appState.selectedStudentId = fx.studentId;
  appState.noteText = fx.note;
  appState.panelState = "empty";
  appState.currentSuggestion = null;
  appState.selectedEldsId = null;
  appState.secondaryEldsId = null;
  appState.visibility = "staff_only";
  appState.wasEdited = false;
  appState.editMode = false;

  if (fixtureId === "case-offline-conflict" || fixtureId === "case-shared-ipad-offline-handoff") {
    appState.simulatedOffline = true;
  } else {
    appState.simulatedOffline = false;
  }

  startTask(fx.taskId, "shell-teacher");
  renderAll();
}

// ============================================================================
// Event Wiring
// ============================================================================
els.roleTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    hideToast();
    appState.previousRole = appState.role;
    appState.role = tab.dataset.role;
    const taskId = appState.role === "director" ? "D1" : appState.role === "parent" ? "P1" : "T1";
    startTask(taskId, "shell-" + appState.role);
    renderAll();
  });
});

els.btnToggleQa.addEventListener("click", () => {
  const open = els.qaDrawer.hidden;
  els.qaDrawer.hidden = !open;
  els.btnToggleQa.setAttribute("aria-expanded", String(open));
});

els.qaFixtureBtns.forEach((btn) => {
  btn.addEventListener("click", () => loadFixture(btn.dataset.fixture));
});

els.qaSimulateOffline.addEventListener("click", async () => {
  appState.simulatedOffline = !appState.simulatedOffline;
  renderAll();
  if (!isOffline()) {
    await syncQueuedDrafts();
  }
});

els.qaTriggerConflict.addEventListener("click", async () => {
  appState.pendingConflictTrigger = true;
  const queued = getQueuedDrafts();
  if (queued.length === 0) {
    // Seed a synthetic local draft so conflict can always be demonstrated immediately
    const id = "obs-conflict-" + Date.now();
    store.saveDraft({
      id,
      childAlias: "Noah T.",
      classroomId: "Maple Room (Pre-K)",
      rawObservation: FIXTURE_CASES["case-offline-conflict"].note,
      eldsIds: ["ELOF P-PMP 1"],
      curriculumIds: ["EC-PMP-01"],
    });
    appState.draftMeta[id] = {
      studentId: "stu-noah",
      benchmark: "Developing",
      visibility: "staff_only",
      timestampLabel: "Just now",
    };
    saveDraftMeta();
  }
  appState.simulatedOffline = false;
  await syncQueuedDrafts();
});

els.qaSimulateError.addEventListener("click", () => {
  window.__cesSimulateAiError = !window.__cesSimulateAiError;
  renderQaControls();
});

els.qaSimulateTtl.addEventListener("click", () => {
  executePurgeSignOut("ttl_expired", "discarded");
});

els.qaDownloadTelemetry.addEventListener("click", () => {
  const jsonl = window.__cesTelemetry.map((e) => JSON.stringify(e)).join("\n");
  const blob = new Blob([jsonl], { type: "application/x-ndjson" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "classroom-evidence-studio-telemetry.jsonl";
  a.click();
  URL.revokeObjectURL(url);
});

els.obsNote.addEventListener("focus", () => {
  recordMotorStep("field_focus", "obs-note");
});

els.obsNote.addEventListener("input", (e) => {
  appState.noteText = e.target.value;
  renderComposerControls();
});

els.btnSuggest.addEventListener("click", () => runSuggestStandards());
els.btnManualTag.addEventListener("click", () => {
  recordMotorStep("tap", "manual-tag");
  openManualTagPanel();
});

els.btnRetrySync.addEventListener("click", () => syncQueuedDrafts());
els.syncPill.addEventListener("click", () => {
  const conflicts = getConflictDrafts();
  if (conflicts.length > 0) {
    openConflictModal(conflicts[0].id);
  }
});

els.btnEndShift.addEventListener("click", () => openHandoffModal());

els.btnStartNextShift.addEventListener("click", () => {
  appState.teacherName = "Ms. Priya Patel";
  appState.isLockedForHandoff = false;
  appState.seedFeed = [];
  renderAll();
});

els.btnResumeRivera.addEventListener("click", () => {
  appState.teacherName = "Ms. Elena Rivera";
  appState.isLockedForHandoff = false;
  appState.seedFeed = structuredClone(INITIAL_ROOM_FEED);
  renderAll();
});

// Conflict resolution buttons
els.btnConflictKeepLocal.addEventListener("click", () => resolveActiveConflict(CONFLICT_RESOLUTIONS.KEEP_LOCAL));
els.btnConflictKeepServer.addEventListener("click", () => resolveActiveConflict(CONFLICT_RESOLUTIONS.KEEP_SERVER));
els.btnConflictMerge.addEventListener("click", () => resolveActiveConflict(CONFLICT_RESOLUTIONS.MERGE));

// Director buttons
els.directorRoomBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    appState.directorRoom = btn.dataset.room;
    recordMotorStep("tap", "director-room-" + appState.directorRoom);
    renderDirectorView();
  });
});

els.directorPeriodBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    appState.directorPeriod = btn.dataset.period;
    recordMotorStep("tap", "director-period-" + appState.directorPeriod);
    renderDirectorView();
  });
});

els.btnShareLesson.addEventListener("click", () => {
  recordMotorStep("tap", "share-lesson-teachers");
  emitTelemetry("outcome_reached", {
    outcome_id: "director_shared_digital_lesson",
    success: true,
    total_actions: appState.motorActions,
    motor_ms: Math.max(1, Math.round(performance.now() - appState.taskStartedAt)),
    verification_dwell_ms: 0,
    elapsed_ms: Math.max(1, Math.round(performance.now() - appState.taskStartedAt)),
  });
  showToast("Lesson shared with " + appState.directorRoom + " teachers", () => {
    emitTelemetry("action_undone", { observation_id: "lesson-share-EC-PMP-01", ms_since_save: 500 });
    hideToast();
  });
});

els.btnExportLicensing.addEventListener("click", () => {
  showToast("Licensing summary ready (Synthetic PDF/CSV preview).");
});

els.btnDirectorParentPreview.addEventListener("click", () => {
  hideToast();
  recordMotorStep("tap", "director-parent-preview");
  appState.previousRole = "director";
  appState.role = "parent";
  renderAll();
});

els.btnCloseParentPreview.addEventListener("click", () => {
  appState.role = "director";
  appState.previousRole = "parent";
  renderAll();
});

els.btnParentBack.addEventListener("click", () => {
  if (appState.previousRole === "director") {
    appState.role = "director";
    renderAll();
  }
});

els.btnMessageTeacher.addEventListener("click", () => {
  recordMotorStep("tap", "parent-message-teacher");
  els.parentMessageStatus.textContent = "Message thread opened with Ms. Rivera.";
  emitTelemetry("outcome_reached", {
    outcome_id: "parent_preview_comprehended",
    success: true,
    total_actions: appState.motorActions,
    motor_ms: Math.max(1, Math.round(performance.now() - appState.taskStartedAt)),
    verification_dwell_ms: 0,
    elapsed_ms: Math.max(1, Math.round(performance.now() - appState.taskStartedAt)),
  });
});

// Real browser online/offline listeners (supports Playwright context.set_offline)
window.addEventListener("offline", () => {
  renderAll();
});

window.addEventListener("online", async () => {
  renderAll();
  await syncQueuedDrafts();
});

// Escape closes modals
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!els.modalHandoff.hidden) els.modalHandoff.hidden = true;
    if (!els.modalConflict.hidden) els.modalConflict.hidden = true;
  }
});


// ============================================================================
// 6-Gate Eval & Process drawer (desktop slide-over >=1024px) / tab (<1024px)
// ============================================================================
const evalDrawer = document.getElementById("eval-process-drawer");
const evalScrim = document.getElementById("eval-drawer-scrim");
const btnOpenEval = document.getElementById("btn-open-eval-drawer");
const btnCloseEval = document.getElementById("btn-close-eval-drawer");
const btnEvalBack = document.getElementById("btn-eval-back");
const evalDesktopQuery = window.matchMedia("(min-width: 1024px)");
let evalDrawerOpen = false;
let evalReturnFocus = null;

function evalFocusable() {
  return Array.from(
    evalDrawer.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
}

function syncEvalDrawerSemantics() {
  if (!evalDrawerOpen) return;
  if (evalDesktopQuery.matches) {
    evalDrawer.setAttribute("role", "dialog");
    evalDrawer.setAttribute("aria-modal", "true");
    evalDrawer.removeAttribute("aria-label");
    evalScrim.hidden = false;
    document.body.classList.remove("eval-mobile-open");
  } else {
    evalDrawer.setAttribute("role", "tabpanel");
    evalDrawer.removeAttribute("aria-modal");
    evalScrim.hidden = true;
    document.body.classList.add("eval-mobile-open");
  }
}

function openEvalDrawer() {
  if (evalDrawerOpen) return;
  hideToast();
  evalReturnFocus = document.activeElement;
  evalDrawerOpen = true;
  evalDrawer.hidden = false;
  btnOpenEval.setAttribute("aria-expanded", "true");
  syncEvalDrawerSemantics();
  const body = evalDrawer.querySelector(".eval-drawer-body");
  if (body) body.scrollTop = 0;
  window.scrollTo(0, 0);
  // Reset the section pills so the rubric pill reads as the active section on open
  evalDrawer.querySelectorAll("[data-eval-anchor]").forEach((x) => x.removeAttribute("aria-current"));
  const rubricPill = evalDrawer.querySelector('[data-eval-anchor="eval-section-rubric"]');
  if (rubricPill) rubricPill.setAttribute("aria-current", "true");
  (evalDesktopQuery.matches ? btnCloseEval : btnEvalBack).focus();
  loadEvalResults();
}

function closeEvalDrawer() {
  if (!evalDrawerOpen) return;
  evalDrawerOpen = false;
  evalDrawer.hidden = true;
  evalScrim.hidden = true;
  document.body.classList.remove("eval-mobile-open");
  btnOpenEval.setAttribute("aria-expanded", "false");
  const target = evalReturnFocus && document.contains(evalReturnFocus) ? evalReturnFocus : btnOpenEval;
  target.focus();
}

btnOpenEval.addEventListener("click", openEvalDrawer);
btnCloseEval.addEventListener("click", closeEvalDrawer);
btnEvalBack.addEventListener("click", closeEvalDrawer);
evalScrim.addEventListener("click", closeEvalDrawer);
evalDesktopQuery.addEventListener("change", syncEvalDrawerSemantics);

// Role tabs close the mobile eval tab and return to the studio
els.roleTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    if (evalDrawerOpen) {
      evalDrawerOpen = false;
      evalDrawer.hidden = true;
      evalScrim.hidden = true;
      document.body.classList.remove("eval-mobile-open");
      btnOpenEval.setAttribute("aria-expanded", "false");
    }
  });
});

document.addEventListener("keydown", (e) => {
  if (!evalDrawerOpen) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeEvalDrawer();
    return;
  }
  if (e.key === "Tab" && evalDesktopQuery.matches) {
    const f = evalFocusable();
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !evalDrawer.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !evalDrawer.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  }
});

evalDrawer.querySelectorAll("[data-eval-anchor]").forEach((a) => {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    const target = document.getElementById(a.dataset.evalAnchor);
    if (!target) return;
    evalDrawer.querySelectorAll("[data-eval-anchor]").forEach((x) => x.removeAttribute("aria-current"));
    a.setAttribute("aria-current", "true");
    target.scrollIntoView({ block: "start", behavior: "auto" });
    target.focus({ preventScroll: true });
  });
});

// ---- Live local eval slot: optional ./eval-results.json (never fabricated) ----
const EVAL_STATIC_PILL = "Deterministic Fixtures Active · Live Ollama Slot: Local-Only";
let evalResultsLoaded = false;

function setEvalStaticMode(unreadable) {
  const slot = document.getElementById("eval-ollama-slot");
  const status = document.getElementById("eval-ollama-status");
  slot.dataset.evalMode = unreadable ? "malformed" : "static";
  document.getElementById("eval-ollama-static").hidden = false;
  document.getElementById("eval-ollama-live").hidden = true;
  status.className = "eval-status-pill " + (unreadable ? "eval-status-caution" : "eval-status-info");
  status.textContent = unreadable
    ? "Local eval JSON unreadable — showing verified fixture summary"
    : EVAL_STATIC_PILL;
  document.querySelectorAll(".eval-live-slot").forEach((el) => {
    el.textContent = "Pending live local Ollama run";
  });
}

function isFiniteNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}

function validateEvalResults(d) {
  if (!d || typeof d !== "object") return null;
  if (typeof d.model !== "string" || !d.model.trim()) return null;
  if (!d.gates || typeof d.gates !== "object") return null;
  for (const g of ["G1", "G2", "G3", "G4", "G5", "G6"]) {
    const row = d.gates[g];
    if (!row || !isFiniteNumber(row.passed) || !isFiniteNumber(row.total) || row.total <= 0) return null;
    if (row.passed < 0 || row.passed > row.total) return null;
  }
  return d;
}

function renderEvalLive(d) {
  const slot = document.getElementById("eval-ollama-slot");
  const status = document.getElementById("eval-ollama-status");
  const dl = document.getElementById("eval-ollama-live");
  const rows = [
    ["Model ID", d.model],
    ["Prompt Version", typeof d.prompt_version === "string" ? d.prompt_version : "—"],
    ["Run Timestamp (PT)", typeof d.run_at_pt === "string" ? d.run_at_pt : "—"],
  ];
  for (const g of ["G1", "G2", "G3", "G4", "G5", "G6"]) {
    const r = d.gates[g];
    const pct = ((r.passed / r.total) * 100).toFixed(1) + "%";
    rows.push([g + " live pass", r.passed + "/" + r.total + " (" + pct + ")"]);
    const cell = document.querySelector('.eval-gate-row[data-gate="' + g + '"] .eval-live-slot');
    if (cell) cell.textContent = r.passed + "/" + r.total + " (" + pct + ")";
  }
  rows.push([
    "p50 / p95 Latency (ms)",
    (isFiniteNumber(d.p50_latency_ms) ? d.p50_latency_ms : "—") + " / " + (isFiniteNumber(d.p95_latency_ms) ? d.p95_latency_ms : "—"),
  ]);
  rows.push([
    "Cost / Run",
    isFiniteNumber(d.cost_per_run_usd) ? "$" + d.cost_per_run_usd.toFixed(2) + (d.cost_per_run_usd === 0 ? " local" : "") : "—",
  ]);
  dl.textContent = "";
  rows.forEach(([k, v]) => {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.textContent = String(v);
    dl.append(dt, dd);
  });
  slot.dataset.evalMode = "live";
  document.getElementById("eval-ollama-static").hidden = true;
  dl.hidden = false;
  status.className = "eval-status-pill eval-status-info";
  status.textContent = "Live Local Run Loaded · " + d.model;
}

async function loadEvalResults() {
  if (evalResultsLoaded) return;
  evalResultsLoaded = true;
  if (window.CES_EVAL_RESULTS !== undefined) {
    const v = validateEvalResults(window.CES_EVAL_RESULTS);
    if (v) renderEvalLive(v);
    else setEvalStaticMode(true);
    return;
  }
  // Only request ./eval-results.json when the page is served over http(s) AND the
  // optional manifest says the file exists, so a missing file never logs a 404.
  if (!/^https?:$/.test(window.location.protocol)) {
    setEvalStaticMode(false);
    return;
  }
  let present = false;
  try {
    const m = await fetch("./eval-manifest.json", { cache: "no-store" });
    if (m.ok) {
      const manifest = await m.json();
      present = manifest && manifest.eval_results_present === true;
    }
  } catch (_) {
    present = false;
  }
  if (!present) {
    setEvalStaticMode(false);
    return;
  }
  try {
    const res = await fetch("./eval-results.json", { cache: "no-store" });
    if (!res.ok) {
      setEvalStaticMode(true);
      return;
    }
    const text = await res.text();
    const v = validateEvalResults(JSON.parse(text));
    if (v) renderEvalLive(v);
    else setEvalStaticMode(true);
  } catch (_) {
    setEvalStaticMode(true);
  }
}

// Initial boot
startTask("T1", "shell-teacher");
renderAll();
