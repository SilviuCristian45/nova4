"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useLanguage } from "./language-provider";
import { IconButton } from "./ui";

const subscribeNoop = () => () => {};

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { t } = useLanguage();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const isDark = mounted && resolvedTheme === "dark";

  return (
    <IconButton
      size={compact ? "sm" : "md"}
      variant={compact ? "ghost" : "secondary"}
      icon={isDark ? Sun : Moon}
      label={isDark ? t("Comută pe tema Lab Paper", "Switch to Lab Paper theme") : t("Comută pe tema Obsidian", "Switch to Obsidian theme")}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    />
  );
}
