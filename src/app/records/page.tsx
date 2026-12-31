// UI-V2 START
import { V2_FEATURES } from "@/lib/v2/flags";
import { getUiMode } from "@/lib/v2/mode";
import { getV2ServerBootstrap } from "@/lib/v2/server-data";
import { RecordsV2 } from "@/components/v2/RecordsV2";
// UI-V2 END
import RecordsClassic from "./RecordsClassic";

export default async function Page() {
  // UI-V2 START
  const mode = await getUiMode();
  if (mode === "v2") {
    if (V2_FEATURES.loadingState) {
      const boot = await getV2ServerBootstrap({
        includeReminders: true,
      });
      return <RecordsV2 initialReminders={boot.reminders} />;
    }
    return <RecordsV2 />;
  }
  // UI-V2 END
  return <RecordsClassic />;
}
