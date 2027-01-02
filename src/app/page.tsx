// UI-V2 START
import { V2_FEATURES } from "@/lib/v2/flags";
import { getUiMode } from "@/lib/v2/mode";
import { getV2ServerBootstrap } from "@/lib/v2/server-data";
import { DashboardV2 } from "@/components/v2/DashboardV2";
// UI-V2 END
import DashboardClassic from "./DashboardClassic";

export default async function Page() {
  // UI-V2 START
  const mode = await getUiMode();
  if (mode === "v2") {
    if (V2_FEATURES.loadingState) {
      const boot = await getV2ServerBootstrap({
        includeReminders: true,
        includeAlerts: true,
      });
      return (
        <DashboardV2
          initialUser={boot.user}
          initialReminders={boot.reminders}
          initialAlerts={boot.alerts}
        />
      );
    }
    return <DashboardV2 />;
  }
  // UI-V2 END
  return <DashboardClassic />;
}
