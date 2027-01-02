import type { V2Language } from "@/lib/v2/store";

const EN = {
  "nav.dashboard": "Today's Dashboard",
  "nav.records": "Policies, Cards & Bills",
  "nav.alerts": "Alerts",
  "nav.calendar": "Bill Calendar",
  "nav.money": "Money View",
  "nav.tools": "Daily Tools",
  "nav.settings": "Settings & Help",
  "nav.admin": "Admin ERP",
  "nav.search": "Search everything",
  "nav.signOut": "Sign out",
  "nav.synced": "Synced",

  "dash.dueToday": "Due today",
  "dash.allClear": "All clear. Nothing left for today.",
  "dash.markPaid": "Mark paid",
  "dash.markDone": "Mark done",
  "dash.snooze": "Snooze",
  "dash.customize": "Arrange dashboard",
  "dash.restoreDefault": "Restore default",
  "dash.pinnedNotes": "Pinned notes",
  "dash.focusTimer": "Focus timer",
  "dash.monthlyReview": "Monthly review",

  "cal.title": "Bill Calendar",
  "cal.today": "Today",
  "cal.month": "Month",
  "cal.week": "Week",
  "cal.dayInspector": "Day Inspector",

  "money.title": "Money View",
  "money.onTimeRecord": "On-time record",
  "money.subscriptions": "Subscriptions & budgets",

  "settings.title": "Settings & Help",
  "settings.subtitle":
    "Manage your theme, language, plan, Google Calendar sync, backups, or switch interface versions.",
  "settings.appearance": "Theme & Dark mode",
  "settings.themeLight": "Light",
  "settings.themeDark": "Dark",
  "settings.themeClock": "Follow the clock",
  "settings.themeClockDesc": "Dark from 7 pm to 6 am",
  "settings.language": "Language",
  "settings.languageDesc":
    "Switch interface labels between English and Hindi. Names and notes you typed are never translated.",
  "settings.hindiReviewNote":
    "Hindi labels are ready for preview; please have a native Hindi speaker review the copy before public release.",
  "settings.managePlan": "Manage plan",
  "settings.interfaceVersion": "Interface version",
  "settings.switchClassic": "Switch to Classic",
  "settings.dashboard": "Dashboard",

  "search.placeholder": "Search records, alerts, tools, or pages…",
  "search.noResults": "No matching records, alerts, tools, or pages.",
  "search.hint": "Press Ctrl+K or Cmd+K anywhere to search",
} as const;

export type V2I18nKey = keyof typeof EN;

const HI: Record<V2I18nKey, string> = {
  "nav.dashboard": "आज का डैशबोर्ड",
  "nav.records": "पॉलिसी, कार्ड और बिल",
  "nav.alerts": "अलर्ट",
  "nav.calendar": "बिल कैलेंडर",
  "nav.money": "पैसे का हिसाब",
  "nav.tools": "दैनिक टूल",
  "nav.settings": "सेटिंग्स और मदद",
  "nav.admin": "एडमिन पैनल",
  "nav.search": "सब कुछ खोजें",
  "nav.signOut": "साइन आउट",
  "nav.synced": "सिंक है",

  "dash.dueToday": "आज देय",
  "dash.allClear": "सब पूरा। आज के लिए कुछ बाकी नहीं।",
  "dash.markPaid": "भुगतान हो गया",
  "dash.markDone": "पूरा हुआ",
  "dash.snooze": "बाद में याद दिलाएँ",
  "dash.customize": "डैशबोर्ड सजाएँ",
  "dash.restoreDefault": "डिफ़ॉल्ट वापस लाएँ",
  "dash.pinnedNotes": "पिन किए नोट्स",
  "dash.focusTimer": "फ़ोकस टाइमर",
  "dash.monthlyReview": "मासिक समीक्षा",

  "cal.title": "बिल कैलेंडर",
  "cal.today": "आज",
  "cal.month": "महीना",
  "cal.week": "सप्ताह",
  "cal.dayInspector": "दिन का विवरण",

  "money.title": "पैसे का हिसाब",
  "money.onTimeRecord": "समय पर भुगतान रिकॉर्ड",
  "money.subscriptions": "सब्सक्रिप्शन और बजट",

  "settings.title": "सेटिंग्स और मदद",
  "settings.subtitle":
    "थीम, भाषा, प्लान, Google Calendar सिंक, बैकअप या इंटरफ़ेस वर्ज़न बदलें।",
  "settings.appearance": "थीम और डार्क मोड",
  "settings.themeLight": "लाइट",
  "settings.themeDark": "डार्क",
  "settings.themeClock": "समय के अनुसार",
  "settings.themeClockDesc": "शाम 7 बजे से सुबह 6 बजे तक डार्क",
  "settings.language": "भाषा",
  "settings.languageDesc":
    "इंटरफ़ेस के शब्द अंग्रेज़ी और हिंदी में बदलें। आपके लिखे नाम और नोट्स नहीं बदले जाते।",
  "settings.hindiReviewNote":
    "हिंदी टेक्स्ट प्रीव्यू के लिए तैयार है; पब्लिक रिलीज़ से पहले किसी हिंदी जानकार से जाँच ज़रूर कराएँ।",
  "settings.managePlan": "प्लान प्रबंधन",
  "settings.interfaceVersion": "इंटरफ़ेस वर्ज़न",
  "settings.switchClassic": "क्लासिक पर जाएँ",
  "settings.dashboard": "डैशबोर्ड",

  "search.placeholder": "रिकॉर्ड, अलर्ट, टूल या पेज खोजें…",
  "search.noResults": "कोई मिलता-जुलता रिकॉर्ड, अलर्ट, टूल या पेज नहीं मिला।",
  "search.hint": "कहीं से भी खोजने के लिए Ctrl+K या Cmd+K दबाएँ",
};

export const V2_DICTIONARIES: Record<V2Language, Record<V2I18nKey, string>> = {
  en: EN,
  hi: HI,
};

export function translateV2(lang: V2Language, key: V2I18nKey): string {
  return V2_DICTIONARIES[lang]?.[key] ?? EN[key];
}
