export const UI_COOKIE = "am_ui";

export type UiMode = "classic" | "v2";

// Turn a single item off by setting it to false.
// Keep every item false until it has been built and tested.
export const V2_FEATURES = {
  // Phase 1: fixes
  loadingState: false, // F1
  summaryLayout: false, // F2
  shortDates: false, // F3
  fullOverlay: false, // F4
  alertTimeFix: false, // F5
  mobileQueueFirst: false, // F6
  plainLabels: false, // F7
  // Phase 2: new look
  skyScene: false, // 1 and 8
  iconSidebar: false, // 2
  frostedCards: false, // 3
  weekStrip: false, // 6
  tickUndo: false, // 7
  cardMotion: false, // 9
  // Phase 3: daily use
  smartAdd: false, // 11
  billCalendar: false, // 12
  moneyView: false, // 13
  lateSnooze: false, // 14
  repeatReminders: false, // 21
  backupExport: false, // 28
  // Phase 4: extras
  themes: false, // 4
  widgetLayout: false, // 5
  pageTurn: false, // 10
  journey: false, // 15
  onTimeRecord: false, // 16
  subscriptions: false, // 17
  pinnedNotes: false, // 18
  monthlyReview: false, // 19
  focusTimer: false, // 20
  upiPay: false, // 22
  recordFiles: false, // 25
  commandSearch: false, // 26
  languages: false, // 27
  // Phase 5: needs a decision first
  whatsapp: false, // 23
  familySharing: false, // 24
};

export type V2Feature = keyof typeof V2_FEATURES;

export function resolveUiMode(cookieValue: string | undefined): UiMode {
  // Master switch. Anything other than "true" means Classic for everyone.
  if (process.env.UI_V2_ENABLED !== "true") return "classic";
  if (cookieValue === "v2" || cookieValue === "classic") return cookieValue;
  return process.env.UI_DEFAULT === "v2" ? "v2" : "classic";
}

export function isOn(mode: UiMode, feature: V2Feature): boolean {
  return mode === "v2" && V2_FEATURES[feature];
}
