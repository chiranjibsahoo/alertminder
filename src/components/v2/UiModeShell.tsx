import type { ReactNode } from "react";
import { getUiMode } from "@/lib/v2/mode";
import { UiProvider } from "@/components/v2/UiProvider";

// Async Server Component rendered inside <Suspense> in RootLayout so
// `cookies()` stays 100% compatible with Next.js 16 `cacheComponents: true`.
export async function UiModeShell({ children }: { children: ReactNode }) {
  const mode = await getUiMode();
  return (
    <div data-ui={mode} className="min-h-full">
      <UiProvider mode={mode}>{children}</UiProvider>
    </div>
  );
}
