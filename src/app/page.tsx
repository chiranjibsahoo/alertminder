// UI-V2 START
import { getUiMode } from "@/lib/v2/mode";
import { DashboardV2 } from "@/components/v2/DashboardV2";
// UI-V2 END
import DashboardClassic from "./DashboardClassic";

export default async function Page() {
  // UI-V2 START
  const mode = await getUiMode();
  if (mode === "v2") {
    return <DashboardV2 />;
  }
  // UI-V2 END
  return <DashboardClassic />;
}
