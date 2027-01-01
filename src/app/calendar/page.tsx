import Link from "next/link";
import { V2_FEATURES } from "@/lib/v2/flags";
import { getUiMode } from "@/lib/v2/mode";
import { getV2ServerBootstrap } from "@/lib/v2/server-data";
import { BillCalendarV2 } from "@/components/v2/BillCalendarV2";

export default async function CalendarPage() {
  const mode = await getUiMode();
  if (mode !== "v2" || !V2_FEATURES.billCalendar) {
    return (
      <div className="max-w-lg mx-auto p-6 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
        <h1 className="text-lg font-extrabold text-slate-900">
          Bill Calendar is a V2 feature
        </h1>
        <p className="text-sm text-slate-600">
          Switch to V2 to use the interactive Month and Week bill calendar.
        </p>
        <Link
          href="/records"
          className="inline-block px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-bold"
        >
          Go to Records
        </Link>
      </div>
    );
  }

  const boot = await getV2ServerBootstrap({
    includeReminders: true,
    includeAlerts: true,
  });

  return (
    <BillCalendarV2
      initialReminders={boot.reminders}
      initialAlerts={boot.alerts}
    />
  );
}
