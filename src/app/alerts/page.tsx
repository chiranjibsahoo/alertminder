// UI-V2 START
import { V2_FEATURES } from "@/lib/v2/flags";
import { getUiMode } from "@/lib/v2/mode";
import { getV2ServerBootstrap } from "@/lib/v2/server-data";
import { AlertsV2 } from "@/components/v2/AlertsV2";
// UI-V2 END
import AlertsClassic from "./AlertsClassic";

export default async function Page() {
  // UI-V2 START
  const mode = await getUiMode();
  if (mode === "v2") {
    if (V2_FEATURES.loadingState) {
      const boot = await getV2ServerBootstrap({
        includeAlerts: true,
      });
      return <AlertsV2 initialAlerts={boot.alerts} />;
    }
    return <AlertsV2 />;
  }
  // UI-V2 END
  return <AlertsClassic />;
}
