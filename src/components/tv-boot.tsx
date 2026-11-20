"use client";

import { useEffect } from "react";
import { detectTvEnvironment, enableTvNavigation } from "@/lib/tv";
import { readField, writeField } from "@/lib/storage/profiles";

/** Pornește navigarea D-pad pe browsere TV sau la alegerea explicită a utilizatorului. */
export function TvBoot() {
  useEffect(() => {
    const stored = readField<unknown>("cadru-next.tv-mode", "default");
    const explicit =
      typeof stored === "boolean" ? stored : typeof (stored as { enabled?: boolean })?.enabled === "boolean" ? (stored as { enabled: boolean }).enabled : null;
    const auto = detectTvEnvironment();
    if (explicit === true || (auto && explicit !== false)) {
      enableTvNavigation();
      document.documentElement.classList.add("tv-mode");
    }
    if (auto) document.documentElement.classList.add("tv-detected");
  }, []);
  return null;
}
