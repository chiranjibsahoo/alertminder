import Link from "next/link";
import { V2_FEATURES } from "@/lib/v2/flags";
import { getUiMode } from "@/lib/v2/mode";
import { getV2ServerBootstrap } from "@/lib/v2/server-data";
import { MoneyViewV2 } from "@/components/v2/MoneyViewV2";

export default async function MoneyPage() {
  const mode = await getUiMode();
  if (mode !== "v2" || !V2_FEATURES.moneyView) {
    return (
      <div className="max-w-lg mx-auto p-6 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
        <h1 className="text-lg font-extrabold text-slate-900">
          Money View is a V2 feature
        </h1>
        <p className="text-sm text-slate-600">
          Switch to V2 to inspect monthly totals, payment history, and category charts.
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-bold"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const boot = await getV2ServerBootstrap({ includeReminders: true });
  return <MoneyViewV2 initialReminders={boot.reminders} />;
}
