"use client";

import { useMemo, useState } from "react";
import { Dumbbell, Eye, Heart, Search } from "lucide-react";
import { useLanguage } from "@/app/components/language-provider";
import { equipmentLabel, muscleGroupLabel, useExerciseGif } from "@/app/components/exercise-gif";
import { Badge, Card, Empty, Input, Screen, Segmented, Select } from "@/app/components/ui";
import {
  CARDIO_CATALOG,
  EQUIPMENT,
  EXERCISE_CATALOG,
  MUSCLE_GROUPS,
  cardioNamePair,
  exerciseNamePair,
  matchesCardioQuery,
  matchesExerciseQuery,
  type CardioDefinition,
  type ExerciseDefinition,
  type ExerciseGroup,
  type MuscleGroup,
} from "@/lib/exercise-catalog";
import { getExerciseGifPath, hasExerciseGif } from "@/lib/exercise-gifs";

type GroupFilter = "ALL" | ExerciseGroup | "Cardio";
type IntensityFilter = "ALL" | "LISS" | "HIIT";
type LibraryItem =
  | { kind: "strength"; data: ExerciseDefinition }
  | { kind: "cardio"; data: CardioDefinition };

export default function ExercisesLibraryPage() {
  const { t, language } = useLanguage();
  const { preview } = useExerciseGif();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<GroupFilter>("ALL");
  const [muscle, setMuscle] = useState<string>("ALL");
  const [equipment, setEquipment] = useState<string>("ALL");
  const [intensity, setIntensity] = useState<IntensityFilter>("ALL");
  const [onlyWithGif, setOnlyWithGif] = useState<"gif" | "all">("gif");

  const totalCatalogCount = EXERCISE_CATALOG.length + CARDIO_CATALOG.length;

  const withGifCount = useMemo(
    () =>
      EXERCISE_CATALOG.filter((ex) => hasExerciseGif(ex.id)).length +
      CARDIO_CATALOG.filter((c) => hasExerciseGif(c.id)).length,
    [],
  );

  const filtered = useMemo<LibraryItem[]>(() => {
    const items: LibraryItem[] = [];

    if (group !== "Cardio") {
      for (const ex of EXERCISE_CATALOG) {
        if (onlyWithGif === "gif" && !hasExerciseGif(ex.id)) continue;
        if (group !== "ALL" && ex.group !== group) continue;
        if (muscle !== "ALL" && ex.primary !== muscle && !ex.secondary.includes(muscle as MuscleGroup)) continue;
        if (equipment !== "ALL" && ex.equipment !== equipment) continue;
        if (!matchesExerciseQuery(ex.id, query)) continue;
        items.push({ kind: "strength", data: ex });
      }
    }

    if (group === "Cardio" || (group === "ALL" && muscle === "ALL" && equipment === "ALL")) {
      for (const cardio of CARDIO_CATALOG) {
        if (onlyWithGif === "gif" && !hasExerciseGif(cardio.id)) continue;
        if (group === "Cardio" && intensity !== "ALL" && cardio.intensity !== intensity) continue;
        if (!matchesCardioQuery(cardio.id, query)) continue;
        items.push({ kind: "cardio", data: cardio });
      }
    }

    return items;
  }, [query, group, muscle, equipment, intensity, onlyWithGif]);

  return (
    <Screen title={t("Bibliotecă exerciții", "Exercise library")}>
      <Card>
        <div className="relative">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Caută exercițiu sau cardio (RO / EN)...", "Search exercise or cardio (RO / EN)...")}
            className="pl-10"
          />
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        </div>

        <Segmented<GroupFilter>
          inCard
          value={group}
          onChange={setGroup}
          options={[
            { value: "ALL", label: t("Toate", "All") },
            { value: "Push", label: "Push" },
            { value: "Pull", label: "Pull" },
            { value: "Legs", label: t("Picioare", "Legs") },
            { value: "Core", label: "Core" },
            { value: "FullBody", label: "Full" },
            { value: "Cardio", label: "Cardio" },
          ]}
        />

        <div className={`grid grid-cols-1 gap-2 ${group === "Cardio" ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
          {group === "Cardio" ? (
            <Segmented<IntensityFilter>
              inCard
              value={intensity}
              onChange={setIntensity}
              options={[
                { value: "ALL", label: t("Toate", "All") },
                { value: "LISS", label: "LISS" },
                { value: "HIIT", label: "HIIT" },
              ]}
            />
          ) : (
            <>
              <Select
                value={muscle}
                title={t("Grupă musculară", "Muscle group")}
                onChange={setMuscle}
                options={[
                  { value: "ALL", label: t("Toate grupele", "All muscles") },
                  ...MUSCLE_GROUPS.map((m) => ({ value: m, label: muscleGroupLabel(m, t) })),
                ]}
              />
              <Select
                value={equipment}
                title={t("Echipament", "Equipment")}
                onChange={setEquipment}
                options={[
                  { value: "ALL", label: t("Tot echipamentul", "All equipment") },
                  ...EQUIPMENT.map((eq) => ({ value: eq, label: equipmentLabel(eq, t) })),
                ]}
              />
            </>
          )}
          <Segmented<"gif" | "all">
            inCard
            value={onlyWithGif}
            onChange={setOnlyWithGif}
            options={[
              { value: "gif", label: `${t("Cu animație", "Animated")} (${withGifCount})` },
              { value: "all", label: `${t("Toate", "All")} (${totalCatalogCount})` },
            ]}
          />
        </div>

        <p className="text-xs text-muted">
          {filtered.length} {t("exerciții afișate", "exercises shown")}
        </p>
      </Card>

      {filtered.length === 0 ? (
        <Empty icon={group === "Cardio" ? Heart : Dumbbell}>
          {t("Nu am găsit exerciții pentru filtrele alese.", "No exercises match your filters.")}
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const id = item.data.id;
            const pair =
              item.kind === "cardio"
                ? cardioNamePair(id, language)
                : exerciseNamePair(id, language);
            const gifPath = getExerciseGifPath(id);
            const FallbackIcon = item.kind === "cardio" ? Heart : Dumbbell;
            return (
              <button
                key={`${item.kind}:${id}`}
                type="button"
                onClick={() => preview(id)}
                className="group flex flex-col overflow-hidden rounded-lg bg-card text-left transition-transform active:scale-[0.99]"
              >
                <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-white p-3">
                  {gifPath ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={gifPath}
                      alt={pair.primary}
                      loading="lazy"
                      className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-muted">
                      <FallbackIcon className="size-10" />
                      <span className="text-xs">{t("Fără animație", "No animation")}</span>
                    </div>
                  )}
                  {gifPath && (
                    <span className="absolute right-2.5 top-2.5 inline-flex size-8 items-center justify-center rounded-full bg-black/60 text-white opacity-90 transition-opacity group-hover:opacity-100">
                      <Eye className="size-4" />
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                  <h2 className="text-[15px] font-semibold leading-snug text-foreground">{pair.primary}</h2>
                  {pair.secondary && <p className="text-xs text-muted">{pair.secondary}</p>}
                  <div className="mt-auto flex flex-wrap gap-1 pt-1">
                    {item.kind === "cardio" ? (
                      <>
                        <Badge tone="coral">Cardio</Badge>
                        {item.data.intensity !== "other" && <Badge>{item.data.intensity}</Badge>}
                      </>
                    ) : (
                      <>
                        <Badge tone="lime">{muscleGroupLabel(item.data.primary, t)}</Badge>
                        <Badge>{equipmentLabel(item.data.equipment, t)}</Badge>
                      </>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Screen>
  );
}
