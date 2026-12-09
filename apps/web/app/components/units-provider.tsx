"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { formatWeight, kgToUnit, unitToKg, WEIGHT_UNIT_COOKIE, type WeightUnit } from "@/lib/units";
import { useLanguage } from "./language-provider";

type UnitsContextValue = {
  unit: WeightUnit;
  setUnit: (next: WeightUnit) => void;
  // kg -> number in the user's unit, for inputs and charts
  toUnit: (kg: number) => number;
  // number typed in the user's unit -> kg, for saving
  toKg: (value: number) => number;
  // kg -> "135 lb"
  format: (kg: number) => string;
};

const UnitsContext = createContext<UnitsContextValue | null>(null);

export function UnitsProvider({ initialUnit, children }: { initialUnit: WeightUnit; children: ReactNode }) {
  const { locale } = useLanguage();
  const router = useRouter();
  const [unit, updateUnit] = useState(initialUnit);

  useEffect(() => {
    async function restoreOfflineUnit() {
      const saved = document.cookie
        .split("; ")
        .find((entry) => entry.startsWith(`${WEIGHT_UNIT_COOKIE}=`))
        ?.split("=")[1];
      updateUnit(saved === "kg" || saved === "lb" ? saved : initialUnit);
    }
    void restoreOfflineUnit();
  }, [initialUnit]);

  const setUnit = useCallback(
    (next: WeightUnit) => {
      if (next === unit) return;
      document.cookie = `${WEIGHT_UNIT_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${
        typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : ""
      }`;
      updateUnit(next);
      if (typeof navigator !== "undefined" && navigator.onLine) {
        void fetch("/api/v1/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ weightUnit: next }),
        }).catch(() => {
          // Offline or unauthenticated; cookie already updated locally.
        });
        router.refresh();
      }
    },
    [unit, router],
  );

  const toUnit = useCallback((kg: number) => kgToUnit(kg, unit), [unit]);
  const toKg = useCallback((value: number) => unitToKg(value, unit), [unit]);
  const format = useCallback((kg: number) => formatWeight(kg, unit, locale), [unit, locale]);

  return (
    <UnitsContext.Provider value={{ unit, setUnit, toUnit, toKg, format }}>
      {children}
    </UnitsContext.Provider>
  );
}

export function useUnits() {
  const context = useContext(UnitsContext);
  if (!context) throw new Error("useUnits must be used within UnitsProvider");
  return context;
}
