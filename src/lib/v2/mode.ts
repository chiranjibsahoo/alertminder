import { cookies } from "next/headers";
import { UI_COOKIE, resolveUiMode, type UiMode } from "./flags";

// Server only. Call it in layouts and pages, then pass the result down.
export async function getUiMode(): Promise<UiMode> {
  const store = await cookies();
  return resolveUiMode(store.get(UI_COOKIE)?.value);
}
