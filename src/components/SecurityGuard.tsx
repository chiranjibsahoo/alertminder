"use client";

import { useEffect } from "react";
import type { SecuritySettings } from "@/lib/types";

export function SecurityGuard({
  settings,
}: {
  settings?: SecuritySettings | null;
}) {
  useEffect(() => {
    // Register PWA Service Worker
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore service worker registration errors in dev
      });
    }
  }, []);

  useEffect(() => {
    if (!settings) return;

    const handleContextMenu = (e: MouseEvent) => {
      if (!settings.disable_right_click) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!settings.block_devtools_shortcuts) return;
      const key = e.key.toLowerCase();
      const blocked =
        e.key === "F12" ||
        (e.ctrlKey && e.shiftKey && (key === "i" || key === "j" || key === "c")) ||
        (e.ctrlKey && (key === "u" || key === "s"));

      if (blocked) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      if (!settings.anti_copy_protection) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.closest("[data-allow-copy='true']"))
      ) {
        return;
      }
      e.preventDefault();
    };

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("copy", handleCopy);

    if (settings.anti_copy_protection) {
      document.body.classList.add("protected-no-select");
    } else {
      document.body.classList.remove("protected-no-select");
    }

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("copy", handleCopy);
      document.body.classList.remove("protected-no-select");
    };
  }, [settings]);

  return null;
}
