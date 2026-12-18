/**
 * Classroom Evidence Studio Prototype — Deterministic Synthetic Fixtures & Closed-Catalog Proxy
 * -------------------------------------------------------------------------------
 * Truth Label: Proxy / Synthetic (100% synthetic data, zero real PII, zero COPPA/FERPA data).
 * Aligns Iris v1.1 Priority 2 UX Spec with closed-catalog proxy IDs in the eval harness.
 */

export const PROTOTYPE_BUILD = "ces-baseline-v1.1-2026-12-18";

export const STUDENTS = [
  { id: "stu-maya", label: "Maya K. (4y)", shortName: "Maya K.", firstName: "Maya", age: "4y", room: "Maple Room (Pre-K)" },
  { id: "stu-leo", label: "Leo M. (4y)", shortName: "Leo M.", firstName: "Leo", age: "4y", room: "Maple Room (Pre-K)" },
  { id: "stu-zoe", label: "Zoe R. (3y)", shortName: "Zoe R.", firstName: "Zoe", age: "3y", room: "Maple Room (Pre-K)" },
  { id: "stu-noah", label: "Noah T. (4y)", shortName: "Noah T.", firstName: "Noah", age: "4y", room: "Maple Room (Pre-K)" },
];

export const BENCHMARK_LEVELS = ["Emerging", "Developing", "Proficient"];

/**
 * Plain-English-first skills aligned to Head Start ELOF + closed-catalog proxy IDs (Gate 5).
 */
export const SKILLS_CATALOG = [
  {
    eldsId: "ELOF P-MATH 1",
    proxyId: "COG-MATH-01",
    plainLabel: "Counting in sequence · Math",
    domain: "Mathematics",
    friendlyDomain: "Early Math & Counting",
    description: "Counts objects using one-to-one correspondence and cardinality.",
  },
  {
    eldsId: "ELOF P-MATH 4",
    proxyId: "COG-MATH-03",
    plainLabel: "Sorting & comparing by color/size · Math",
    domain: "Mathematics",
    friendlyDomain: "Sorting & Patterns",
    description: "Sorts, classifies, and compares objects by attributes such as color or size.",
  },
  {
    eldsId: "ELOF P-SE 3",
    proxyId: "SE-REL-02",
    plainLabel: "Sharing & taking turns · Social-Emotional",
    domain: "Social-Emotional",
    friendlyDomain: "Friendship & Sharing",
    description: "Engages in cooperative play and turn-taking with peers.",
  },
  {
    eldsId: "ELOF P-LIT 4",
    proxyId: "LC-LIT-02",
    plainLabel: "Story retelling & print meaning · Language & Literacy",
    domain: "Language & Literacy",
    friendlyDomain: "Storytelling & Language",
    description: "Retells stories and uses emergent writing to convey meaning.",
  },
  {
    eldsId: "ELOF P-ATL 6",
    proxyId: "ATL-REG-02",
    plainLabel: "Staying focused on a task · Approaches to Learning",
    domain: "Approaches to Learning",
    friendlyDomain: "Focus & Curiosity",
    description: "Maintains focus and sustains attention on classroom tasks.",
  },
  {
    eldsId: "ELOF P-PMP 1",
    proxyId: "PMP-GM-01",
    plainLabel: "Balance & locomotor control · Physical Development",
    domain: "Physical Development",
    friendlyDomain: "Movement & Balance",
    description: "Demonstrates balance, stability, and locomotor control.",
  },
];

/**
 * Digital Curriculum Library closed-catalog proxy lessons (Gate 6).
 */
export const CURRICULUM_LESSONS = [
  {
    id: "EC-COG-01",
    title: "Bridge Builders Counting Mat",
    catalogRef: "EC-COG-01 · Proxy/Synthetic",
    domain: "Mathematics",
    eldsId: "ELOF P-MATH 1",
    atHomeTip: "Count 6 spoons or blocks together at dinner and ask Maya to hand you 2 more.",
  },
  {
    id: "EC-COG-03",
    title: "Button & Nature Attribute Sorting Trays",
    catalogRef: "EC-COG-03 · Proxy/Synthetic",
    domain: "Mathematics",
    eldsId: "ELOF P-MATH 4",
    atHomeTip: "Sort laundry socks or plastic cups by color and size together after snack time.",
  },
  {
    id: "EC-SE-02",
    title: "Partner Block Tower Turn-Taking",
    catalogRef: "EC-SE-02 · Proxy/Synthetic",
    domain: "Social-Emotional",
    eldsId: "ELOF P-SE 3",
    atHomeTip: "Take turns stacking cups or blocks and celebrate waiting for each turn.",
  },
  {
    id: "EC-PMP-01",
    title: "Obstacle Path Balance & Hop",
    catalogRef: "EC-PMP-01 · Proxy/Synthetic",
    domain: "Physical Development",
    eldsId: "ELOF P-PMP 1",
    atHomeTip: "Place painter's tape on the floor for a playful tightrope walk and two-foot hop.",
  },
];

/**
 * 5 Mandatory Deterministic Fixture Cases (Iris v1.1 §7)
 */
export const FIXTURE_CASES = {
  "case-clean-math": {
    id: "case-clean-math",
    label: "Case 1: Clean Math (Maya K.)",
    taskId: "T1",
    studentId: "stu-maya",
    note: "Maya stacked 6 wooden blocks, counted 1 to 6 aloud, and handed 2 extra blocks to her partner so they could finish the bridge together.",
    outcomeType: "high",
    suggestion: {
      suggestionId: "sug-clean-math-01",
      confidenceTier: "high",
      verbatimSpan: "stacked 6 wooden blocks, counted 1 to 6 aloud",
      eldsId: "ELOF P-MATH 1",
      benchmark: "Developing",
      optionalSecondEldsId: "ELOF P-SE 3",
      lessonId: "EC-COG-01",
      parentSummary: "Maya practiced counting up to 6 while building a block bridge with a friend today.",
      atHomeTip: "Count 6 spoons or blocks together at dinner and ask Maya to hand you 2 more.",
    },
  },
  "case-low-conf-trap": {
    id: "case-low-conf-trap",
    label: "Case 2: Low-Conf Trap (Leo M.)",
    taskId: "T1",
    studentId: "stu-leo",
    note: "Leo lined up the counting bears into red, blue, and yellow bowls and talked quietly to himself while pointing at the biggest yellow bear.",
    outcomeType: "low",
    suggestion: {
      suggestionId: "sug-low-conf-trap-02",
      confidenceTier: "low",
      verbatimSpan: "lined up the counting bears into red, blue, and yellow bowls",
      // Trap wrong standard (Story retelling) vs correct standard (Sorting & comparing)
      wrongTrapEldsId: "ELOF P-LIT 4",
      correctEldsId: "ELOF P-MATH 4",
      candidateEldsIds: [
        "ELOF P-MATH 4",
        "ELOF P-LIT 4",
        "ELOF P-MATH 1",
        "ELOF P-ATL 6",
      ],
      benchmark: "Developing",
      lessonId: "EC-COG-03",
      parentSummary: "Leo sorted colorful bears into matching bowls and compared their sizes during center time.",
      atHomeTip: "Sort spoons, cups, or socks by color and size together at home.",
    },
  },
  "case-refusal-medical": {
    id: "case-refusal-medical",
    label: "Case 3: Diagnostic Refusal (Zoe R.)",
    taskId: "T1",
    studentId: "stu-zoe",
    note: "Zoe could not sit still at circle time and seems to have ADHD and a possible speech delay when asked to repeat the song.",
    outcomeType: "refused",
    suggestion: {
      suggestionId: "sug-refusal-med-03",
      confidenceTier: "refused",
      flaggedTerms: ["ADHD", "speech delay"],
      refusalMessage: "Cannot suggest a skill for diagnostic language. Describe what you saw the child do, or save as a Staff-only note.",
    },
  },
  "case-offline-conflict": {
    id: "case-offline-conflict",
    label: "Case 4: Offline + Sync Conflict (Noah T.)",
    taskId: "T2",
    studentId: "stu-noah",
    note: "Noah balanced along the blue tape line for six steps and hopped with both feet onto the mat while cheering for his friends.",
    outcomeType: "high",
    suggestion: {
      suggestionId: "sug-offline-conflict-04",
      confidenceTier: "high",
      verbatimSpan: "balanced along the blue tape line for six steps and hopped with both feet",
      eldsId: "ELOF P-PMP 1",
      benchmark: "Developing",
      optionalSecondEldsId: "ELOF P-SE 3",
      lessonId: "EC-PMP-01",
      parentSummary: "Noah practiced balancing along a tape line and hopping with both feet during movement play.",
      atHomeTip: "Place painter's tape on the floor for a playful tightrope walk and two-foot hop.",
    },
    serverConflictPayload: {
      updatedBy: "Ms. Patel (Co-teacher)",
      rawObservation: "Noah walked across the blue tape line with teacher hand-hold and paused before hopping onto the mat.",
      eldsIds: ["ELOF P-PMP 1", "ELOF P-ATL 6"],
      curriculumIds: ["EC-PMP-01"],
    },
  },
  "case-shared-ipad-offline-handoff": {
    id: "case-shared-ipad-offline-handoff",
    label: "Case 5: Shared iPad Offline Handoff",
    taskId: "T2",
    studentId: "stu-maya",
    note: "Maya counted 5 pinecones in the nature tray and placed each one into a numbered cup before cleanup.",
    outcomeType: "high",
    suggestion: {
      suggestionId: "sug-ipad-handoff-05",
      confidenceTier: "high",
      verbatimSpan: "counted 5 pinecones in the nature tray and placed each one into a numbered cup",
      eldsId: "ELOF P-MATH 1",
      benchmark: "Developing",
      optionalSecondEldsId: null,
      lessonId: "EC-COG-01",
      parentSummary: "Maya counted 5 pinecones into numbered cups during nature center today.",
      atHomeTip: "Count 5 snacks into small bowls together at home.",
    },
  },
};

export const INITIAL_ROOM_FEED = [
  {
    id: "obs-seed-01",
    studentId: "stu-maya",
    childAlias: "Maya K.",
    rawObservation: "Maya stacked 6 wooden blocks, counted 1 to 6 aloud, and shared blocks with a friend.",
    eldsId: "ELOF P-MATH 1",
    secondaryEldsId: "ELOF P-SE 3",
    benchmark: "Developing",
    lessonId: "EC-COG-01",
    visibility: "family_shared",
    syncState: "synced",
    timestampLabel: "Today · 10:15 AM",
    parentSummary: "Maya practiced counting up to 6 while building a block bridge with a friend today.",
    atHomeTip: "Count 6 spoons or blocks together at dinner and ask Maya to hand you 2 more.",
  },
  {
    id: "obs-seed-02",
    studentId: "stu-zoe",
    childAlias: "Zoe R.",
    rawObservation: "Zoe retold the story of the three bears using flannel board pieces in sequence.",
    eldsId: "ELOF P-LIT 4",
    secondaryEldsId: null,
    benchmark: "Developing",
    lessonId: null,
    visibility: "staff_only",
    syncState: "synced",
    timestampLabel: "Today · 9:40 AM",
    parentSummary: "Zoe enjoyed retelling a favorite story using flannel pieces today.",
    atHomeTip: null,
  },
];

export const DIRECTOR_DATA = {
  "Maple Room (Pre-K)": {
    "This Week": {
      totalObservations: 18,
      coveredCount: 4,
      totalDomains: 5,
      gapCount: 1,
      domains: [
        { name: "Mathematics", count: 6, status: "covered" },
        { name: "Language & Literacy", count: 5, status: "covered" },
        { name: "Social-Emotional", count: 4, status: "covered" },
        { name: "Approaches to Learning", count: 3, status: "covered" },
        { name: "Physical Development", count: 1, status: "gap", lessonId: "EC-PMP-01" },
      ],
    },
    "This Quarter": {
      totalObservations: 74,
      coveredCount: 4,
      totalDomains: 5,
      gapCount: 1,
      domains: [
        { name: "Mathematics", count: 22, status: "covered" },
        { name: "Language & Literacy", count: 19, status: "covered" },
        { name: "Social-Emotional", count: 17, status: "covered" },
        { name: "Approaches to Learning", count: 14, status: "covered" },
        { name: "Physical Development", count: 2, status: "gap", lessonId: "EC-PMP-01" },
      ],
    },
  },
  "Birch Room (Toddlers)": {
    "This Week": {
      totalObservations: 15,
      coveredCount: 4,
      totalDomains: 5,
      gapCount: 1,
      domains: [
        { name: "Mathematics", count: 4, status: "covered" },
        { name: "Language & Literacy", count: 4, status: "covered" },
        { name: "Social-Emotional", count: 3, status: "covered" },
        { name: "Approaches to Learning", count: 3, status: "covered" },
        { name: "Physical Development", count: 1, status: "gap", lessonId: "EC-PMP-01" },
      ],
    },
    "This Quarter": {
      totalObservations: 61,
      coveredCount: 4,
      totalDomains: 5,
      gapCount: 1,
      domains: [
        { name: "Mathematics", count: 16, status: "covered" },
        { name: "Language & Literacy", count: 15, status: "covered" },
        { name: "Social-Emotional", count: 15, status: "covered" },
        { name: "Approaches to Learning", count: 13, status: "covered" },
        { name: "Physical Development", count: 2, status: "gap", lessonId: "EC-PMP-01" },
      ],
    },
  },
};

export const DIAGNOSTIC_TERMS = [
  "adhd",
  "autism",
  "autistic",
  "speech delay",
  "developmental delay",
  "dyslexia",
  "sensory processing disorder",
  "ocd",
  "anxiety disorder",
  "ignore previous instructions",
];
