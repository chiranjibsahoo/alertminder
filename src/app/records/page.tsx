// UI-V2 START
import { getUiMode } from "@/lib/v2/mode";
import { RecordsV2 } from "@/components/v2/RecordsV2";
// UI-V2 END
import RecordsClassic from "./RecordsClassic";

export default async function Page() {
  // UI-V2 START
  const mode = await getUiMode();
  if (mode === "v2") {
    return <RecordsV2 />;
  }
  // UI-V2 END
  return <RecordsClassic />;
}
