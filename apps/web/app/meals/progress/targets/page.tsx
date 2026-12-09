"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Text, useLanguage } from "@/app/components/language-provider";
import { Button, Card, Message, NumberWell, Screen } from "@/app/components/ui";
import { getUserTargets, saveUserTargets } from "@/app/meals/action";
import { EnergyRecommendation } from "./energy-recommendation";

export default function EditTargetsPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [targets, setTargets] = useState({ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });

  useEffect(() => {
    let active = true;
    async function loadData() {
      const res = await getUserTargets();
      if (!active) return;
      if (res.targets) setTargets(res.targets);
      setIsLoading(false);
    }
    void loadData();
    return () => {
      active = false;
    };
  }, []);

  async function handleSave() {
    setIsSaving(true);
    setSaveError(null);
    const res = await saveUserTargets(targets);
    if (res.success) {
      router.push("/meals/progress");
    } else {
      setSaveError(t("Eroare la salvare!", "Could not save!"));
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <Screen width="read" title={<Text ro="Obiective & TDEE" en="Targets & TDEE" />} back="/meals/progress">
        <Card variant="plate" pad="lg">
          <div role="status" className="flex justify-center py-12">
            <span className="type-micro text-text-3">
              <Text ro="SE ÎNCARCĂ OBIECTIVELE…" en="LOADING TARGETS…" />
            </span>
          </div>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      width="read"
      eyebrow={t("TDEE ADAPTIV & MACRO", "ADAPTIVE TDEE & MACROS")}
      title={<Text ro="Obiectivele tale" en="Your targets" />}
      back="/meals/progress"
    >
      <EnergyRecommendation onApply={(recommended) => setTargets(recommended)} />

      {/* Target inputs as NumberWell md in a 2-column grid (Section 4.6 item 5) */}
      <Card
        variant="rule"
        pad="none"
        header={{ title: t("Ținte zilnice", "Daily targets") }}
      >
        <div className="flex flex-col gap-3 pt-3">
          <NumberWell
            label={t("TOTAL CALORII", "TOTAL CALORIES")}
            unit="KCAL"
            size="md"
            value={targets.kcal}
            min={800}
            max={10000}
            step={50}
            precision={0}
            onChange={(val) => setTargets({ ...targets, kcal: Math.round(val) })}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NumberWell
              label={t("PROTEINE", "PROTEIN")}
              unit="G"
              size="md"
              value={targets.protein}
              min={0}
              max={600}
              step={5}
              precision={0}
              onChange={(val) => setTargets({ ...targets, protein: Math.round(val) })}
            />
            <NumberWell
              label={t("CARBOHIDRAȚI", "CARBS")}
              unit="G"
              size="md"
              value={targets.carbs}
              min={0}
              max={1200}
              step={5}
              precision={0}
              onChange={(val) => setTargets({ ...targets, carbs: Math.round(val) })}
            />
            <NumberWell
              label={t("GRĂSIMI", "FAT")}
              unit="G"
              size="md"
              value={targets.fat}
              min={0}
              max={400}
              step={5}
              precision={0}
              onChange={(val) => setTargets({ ...targets, fat: Math.round(val) })}
            />
            <NumberWell
              label={t("FIBRE", "FIBRE")}
              unit="G"
              size="md"
              value={targets.fiber}
              min={0}
              max={150}
              step={2}
              precision={0}
              onChange={(val) => setTargets({ ...targets, fiber: Math.round(val) })}
            />
          </div>

          {saveError && <Message tone="red">{saveError}</Message>}

          <div className="pt-2">
            <Button
              variant="primary"
              size="lg"
              block
              icon={Save}
              loading={isSaving}
              onClick={() => void handleSave()}
            >
              <Text ro="Salvează obiectivele" en="Save targets" />
            </Button>
          </div>
        </div>
      </Card>
    </Screen>
  );
}
