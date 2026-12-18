# Classroom Evidence Studio

**A concept prototype of a standards-linked classroom observation review desk for early-learning programs.**

Classroom Evidence Studio turns a short classroom observation (about 15 seconds of a teacher's time) into assessment evidence linked to public early-learning standards, with the teacher reviewing and signing off on every suggestion before anything is saved or shared. It includes three role views:

- **Classroom Desk (teacher):** log an observation, review suggested standards tags and an optional next activity from the Digital Curriculum Library, then **Save (Staff-only)** or **Save & share with family**. Low-confidence suggestions ask the teacher to pick the skill in one tap instead of offering an approval checkbox. Notes that read like a medical or developmental diagnosis are flagged and held back from the family preview.
- **Director View:** classroom standards coverage, the domain gap, and a one-click "Share lesson with Pre-K teachers" action.
- **Parent Preview:** a plain-language family update with an at-home play tip and a "Message Ms. Rivera" button.

It also demonstrates the messy realities of regulated classrooms: offline saving with sync-conflict review, and a shared-tablet **Lock & hand off** flow so the next teacher on a shared iPad sees 0 drafts from the previous shift.

## Authorship

Specified, directed, and evaluated using AI tools.

This is a concept prototype built to show how the product was specified, directed, and evaluated. It is not hand-coded production software, and it is not affiliated with or endorsed by any early-learning software vendor.

## Run it locally

No install or build step is needed. From this `app/` folder:

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080/> in a browser. The app uses ES modules, so open it through the local server rather than double-clicking `index.html`.

The **QA / Failure Modes** button in the top portfolio bar (shown as **QA** on phones) loads five sample cases (clean, low-confidence, diagnostic refusal, offline + sync conflict, shared-iPad handoff) and toggles offline mode, sync conflicts, AI errors, and the idle time-to-live purge.

## 6-Gate Eval & Process drawer

The **6-Gate Eval & Process** button in the top portfolio bar opens the eval drawer in one click. On desktop (1024 px and wider) it slides in from the right as a modal dialog; on smaller screens it opens as a full-width tab with a **← Back to Studio** button. `Esc`, the close button (desktop), **Back to Studio** (mobile), or any role tab closes it, and keyboard focus returns to the button that opened it.

The drawer has two sections:

- **6-Gate Safety & Quality Rubric:** the six binary gates (G1–G6), the golden-set summary (**36** cases, **44.4%** messy/adversarial), the verified deterministic results (**11 / 11** harness self-tests, **6 / 6** offline & COPPA tests, **13 / 13** UI states & telemetry), the worst adversarial cases first, and a **Live local model** column for each gate.
- **How I Specified, Directed & Evaluated This:** a 4-step process panel that opens with "Specified, directed, and evaluated using AI tools."

### Live local eval results (optional)

Until a live local model run exists, every gate's **Live local model** cell reads *Pending live local Ollama run*. The drawer never invents live scores.

To show live results from a local eval run:

1. Save the run's output as `eval-results.json` in this `app/` folder, next to `index.html`.
2. Change `eval-manifest.json` from `{ "eval_results_present": false }` to `{ "eval_results_present": true }`.
3. Reload the page and open the drawer. Each gate shows its live pass count, and the slot lists the model, prompt version, run time, p50/p95 latency, and cost per run.

Expected `eval-results.json` shape:

```json
{
  "model": "<local model id>",
  "prompt_version": "<prompt version>",
  "run_at_pt": "<run timestamp, PT>",
  "gates": {
    "G1": { "passed": 0, "total": 0 },
    "G2": { "passed": 0, "total": 0 },
    "G3": { "passed": 0, "total": 0 },
    "G4": { "passed": 0, "total": 0 },
    "G5": { "passed": 0, "total": 0 },
    "G6": { "passed": 0, "total": 0 }
  },
  "p50_latency_ms": 0,
  "p95_latency_ms": 0,
  "cost_per_run_usd": 0
}
```

The page requests `eval-results.json` only when `eval-manifest.json` says it is present, so a missing results file never causes a 404 in the browser console. If the file is present but unreadable or incomplete, the drawer falls back to the verified deterministic summary and says so.

For a local preview without editing files, set `window.CES_EVAL_RESULTS` to an object in the same shape before opening the drawer (for example from the browser console). The automated UI check uses this route with mock values and leaves `eval-manifest.json` at `false`.

## Publish to GitHub Pages (for Darian)

Only Darian publishes. No assistant pushes to GitHub or posts anywhere.

1. On GitHub, create a new repository (for example `classroom-evidence-studio`). Choose public only if you want the Pages site to be public on a free plan.
2. Upload the **contents** of this `app/` folder (including `index.html`, `styles.css`, `tokens.css`, `app.js`, `fixtures.js`, `offline-store.js`, and `eval-manifest.json`) to the repository. Using "Add file → Upload files" in the GitHub web UI works; commit to the `main` branch.
   - If you upload only the contents of `app/`, the site root is the app.
   - If you upload the whole project folder, keep the app in an `app/` subfolder.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose branch `main`, and choose folder `/ (root)` if the app files are at the repository root, or `/app` if you uploaded the project folder that contains `app/`. Note: the folder picker offers only `/ (root)` and `/docs`; to publish from `/app`, either put the app files at the root, or use a GitHub Actions Pages workflow that publishes the `app/` directory.
5. Click **Save**. After a minute or two the page shows the live URL (`https://<your-username>.github.io/<repository-name>/`).

All asset paths are relative (`./tokens.css`, `./app.js`), so the site works from a project subpath.

## Verification

From the project folder:

```bash
node tools/test_offline_store.mjs      # offline queue, sync-conflict, and shared-tablet purge tests
python3 tools/verify_ui.py             # Playwright: hex audit, 13 UX states, telemetry, 6-Gate Eval & Process drawer,
                                       # disclosure badge, mobile layout, 0 console errors, 11 screenshots
python3 tools/compile_tokens.py        # recompile app/tokens.css from ux/tokens.json
```

## Synthetic data and privacy disclaimer

All children, teachers, centers, observations, and records in this prototype are **100% synthetic**, with zero real personal information. Standards references use public early-learning standards (Head Start ELOF and public state early-learning standards) as a proxy catalog, and curriculum items are sample placeholders.

The shared-tablet protections shown here are aligned to the FTC's amended COPPA Rule, published at **90 FR 16918**. In this demo, offline drafts are held in browser storage under synthetic keys. In production, shared-tablet offline drafts would use session-scoped AES-GCM encrypted IndexedDB with automatic cryptographic purge on teacher sign-out or idle time-to-live expiry.

Every screen carries the badge: *Synthetic Demo Data · Public State Standards & FTC COPPA Rule (90 FR 16918)*.

## Design tokens

`tokens.css`, `tokens.resolved.json`, and `token-audit.json` are compiled from the portfolio design token file `ux/tokens.json` (`v1.0.0-3tier`, `--ces-` prefix): 227 tokens with 0 unresolved aliases, and all audited WCAG 2.2 AA contrast pairs passing. Re-run `python3 tools/compile_tokens.py` after any token change. Page styles use only these tokens, with no hardcoded hex colors.
