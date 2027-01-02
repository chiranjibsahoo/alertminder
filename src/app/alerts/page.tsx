// UI-V2 START
import { getUiMode } from "@/lib/v2/mode";
import { AlertsV2 } from "@/components/v2/AlertsV2";
// UI-V2 END
import AlertsClassic from "./AlertsClassic";

export default async function Page() {
  // UI-V2 START
  const mode = await getUiMode();
  if (mode === "v2") {
    return <AlertsV2 />;
  }
  // UI-V2 END
  return <AlertsClassic />;
}
