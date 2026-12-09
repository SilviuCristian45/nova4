"use client";

import { useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import {
  Activity,
  ArrowRight,
  Disc3,
  Dumbbell,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  Trash2,
} from "lucide-react";
import { useLanguage } from "@/app/components/language-provider";
import {
  Badge,
  Button,
  Card,
  Empty,
  Eyebrow,
  IconButton,
  Input,
  Message,
  NumberWell,
  ProgressBar,
  Readout,
  Screen,
  Segmented,
  Select,
  Sheet,
  Table,
  type SheetSize,
  type TableColumn,
} from "@/app/components/ui";
import { KG_PLATE_SPECS } from "@/lib/plates";
import { SupersetBar } from "@/app/components/superset-bar";
import { PlateCalculatorButton } from "@/app/components/plate-calculator";
import { RestTimerBar, useRestTimer } from "@/app/components/rest-timer";
import { SetRows, type SetRowData } from "@/app/components/workout-parts";
import { BodyHeatmapCard } from "@/app/components/body-heatmap";
import { ShareCardDialog } from "@/app/components/share-card-dialog";
import { BeforeAfterSlider } from "@/app/photos/photo-gallery";
import { MacroInstrument } from "@/app/components/macro-instrument";
import { GymScanOutcomePanel } from "@/app/gym/scan/gym-scan-client";
import {
  advanceSuperset,
  buildWrappedSummary,
  createActiveSuperset,
  type ActiveSuperset,
  type HeatmapSetInput,
} from "@replog/shared";

interface SampleRecordRow {
  rank: string;
  exercise: string;
  bestSet: string;
  e1rm: string;
  date: string;
  recentPr: boolean;
}

const SAMPLE_RECORDS: SampleRecordRow[] = [
  { rank: "01", exercise: "Back Squat", bestSet: "142.5 × 5", e1rm: "166.3 KG", date: "08 DEC", recentPr: true },
  { rank: "02", exercise: "Bench Press", bestSet: "107.5 × 6", e1rm: "129.0 KG", date: "04 DEC", recentPr: true },
  { rank: "03", exercise: "Romanian Deadlift", bestSet: "130.0 × 8", e1rm: "164.7 KG", date: "22 NOV", recentPr: false },
];

const SAMPLE_HEATMAP_SETS: HeatmapSetInput[] = [
  { performedOn: "2026-12-09", exercise: "Bench Press (Barbell)", setType: "Working Set", reps: 8, weight: 100 },
  { performedOn: "2026-12-09", exercise: "Bench Press (Barbell)", setType: "Working Set", reps: 8, weight: 100 },
  { performedOn: "2026-12-09", exercise: "Bench Press (Barbell)", setType: "Working Set", reps: 6, weight: 107.5 },
  { performedOn: "2026-12-08", exercise: "Squat (Barbell)", setType: "Working Set", reps: 5, weight: 142.5 },
  { performedOn: "2026-12-08", exercise: "Squat (Barbell)", setType: "Working Set", reps: 5, weight: 142.5 },
  { performedOn: "2026-12-08", exercise: "Squat (Barbell)", setType: "Working Set", reps: 5, weight: 142.5 },
  { performedOn: "2026-12-07", exercise: "Barbell Row", setType: "Working Set", reps: 10, weight: 90 },
  { performedOn: "2026-12-07", exercise: "Barbell Row", setType: "Working Set", reps: 10, weight: 90 },
  { performedOn: "2026-12-06", exercise: "Romanian Deadlift (Barbell)", setType: "Working Set", reps: 8, weight: 130 },
];

const SAMPLE_WRAPPED = buildWrappedSummary(
  [
    {
      performedOn: "2026-12-09",
      sets: SAMPLE_HEATMAP_SETS.map((s) => ({
        exercise: s.exercise,
        weight: s.weight ?? 0,
        reps: s.reps ?? 0,
        setType: s.setType,
      })),
      cardio: [],
    },
  ],
  {
    today: "2026-12-09",
    windowDays: 30,
    periodLabelRo: "Decembrie 2026",
    periodLabelEn: "December 2026",
  },
);

const subscribeNoop = () => () => {};

export function InstrumentShowcase() {
  const { language, setLanguage, t } = useLanguage();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const isDark = mounted && resolvedTheme === "dark";

  const [segTab, setSegTab] = useState("train");
  const [scrollTab, setScrollTab] = useState("strength");
  const [ledValue, setLedValue] = useState("4");
  const [weight, setWeight] = useState(107.5);
  const [reps, setReps] = useState(8);
  const [submittedCount, setSubmittedCount] = useState(0);
  const [selectedEx, setSelectedEx] = useState("squat");
  const [pressedToggle, setPressedToggle] = useState(true);
  const [dangerConfirmed, setDangerConfirmed] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetSize, setSheetSize] = useState<SheetSize>("auto");
  const [sharePreviewKind, setSharePreviewKind] = useState<"pr" | "wrapped" | null>(null);

  // M3 Gym Floor interactive QA state
  const restTimer = useRestTimer();
  const [demoSuperset, setDemoSuperset] = useState<ActiveSuperset | null>(() =>
    createActiveSuperset("A", ["Bench Press (Barbell)", "Barbell Row", "Triceps Pushdown"], true),
  );
  const [demoExercise, setDemoExercise] = useState("Bench Press (Barbell)");
  const [demoWeight, setDemoWeight] = useState("107.5");
  const [demoReps, setDemoReps] = useState("8");
  const [demoSets, setDemoSets] = useState<SetRowData[]>([
    {
      key: "s1",
      ordinal: 1,
      exercise: "Bench Press (Barbell)",
      weightKg: 100,
      reps: 8,
      rir: 2,
      setType: "Working Set",
      record: true,
      supersetGroup: "A",
      supersetOrder: 1,
    },
    {
      key: "s2",
      ordinal: 1,
      exercise: "Barbell Row",
      weightKg: 90,
      reps: 10,
      rir: 1,
      setType: "Working Set",
      supersetGroup: "A",
      supersetOrder: 2,
    },
  ]);

  function handleLogDemoFloorSet(event: React.FormEvent) {
    event.preventDefault();
    const w = Number(demoWeight) || 0;
    const r = Number(demoReps) || 0;
    if (r <= 0) return;
    const ssStep =
      demoSuperset && demoSuperset.exercises.includes(demoExercise)
        ? advanceSuperset(demoSuperset, demoExercise)
        : null;
    setDemoSets((prev) => [
      ...prev,
      {
        key: `s-${prev.length + 1}`,
        ordinal: prev.filter((x) => x.exercise === demoExercise).length + 1,
        exercise: demoExercise,
        weightKg: w,
        reps: r,
        rir: 2,
        setType: "Working Set",
        supersetGroup: ssStep ? demoSuperset!.group : null,
        supersetOrder: ssStep ? ssStep.loggedOrder : null,
      },
    ]);
    if (ssStep) {
      setDemoSuperset(ssStep.next);
      setDemoExercise(ssStep.nextExercise);
      if (ssStep.shouldStartRest) restTimer.start();
    } else {
      restTimer.start();
    }
  }

  const columns: TableColumn<SampleRecordRow>[] = [
    { key: "rank", header: "#", numeric: true, align: "left", cell: (row) => <span className="text-text-3">{row.rank}</span> },
    {
      key: "exercise",
      header: t("Exercițiu", "Exercise"),
      primary: true,
      cell: (row) => (
        <span className="inline-flex items-center gap-2">
          {row.recentPr && <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />}
          <span>{row.exercise}</span>
        </span>
      ),
    },
    { key: "bestSet", header: t("Cel mai bun set", "Best set"), numeric: true, cell: (row) => row.bestSet },
    { key: "e1rm", header: "E1RM", numeric: true, cell: (row) => <span className="font-semibold">{row.e1rm}</span> },
    { key: "date", header: t("Dată", "Date"), align: "right", cell: (row) => <span className="type-micro text-text-3">{row.date}</span> },
  ];

  return (
    <Screen
      width="wide"
      back={false}
      eyebrow={t("M1 · SISTEM DE DESIGN INSTRUMENT", "M1 · INSTRUMENT DESIGN SYSTEM")}
      title={t("Catalog de primitive UI", "UI Primitives Showcase")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            label={t("Limbă", "Language")}
            value={language}
            onChange={(val) => setLanguage(val as "ro" | "en")}
            options={[
              { value: "ro", label: "RO" },
              { value: "en", label: "EN" },
            ]}
          />
          <IconButton
            size="sm"
            variant="secondary"
            icon={isDark ? Sun : Moon}
            label={isDark ? t("Temă Lab Paper", "Lab Paper theme") : t("Temă Obsidian", "Obsidian theme")}
            onClick={() => setTheme(isDark ? "light" : "dark")}
          />
        </div>
      }
    >
      {/* 1. Romanian glyph gate */}
      <Card
        variant="plate"
        header={{
          title: t("Poartă diacritice românești (U+0218–U+021B)", "Romanian Glyph Gate (U+0218–U+021B)"),
          meta: "GEIST + JETBRAINS MONO",
        }}
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Card variant="well" pad="md">
            <Eyebrow>GEIST · 400 / 500 / 600</Eyebrow>
            <p className="type-body font-normal text-text">400: ȘȚșțĂÂÎăâî — Ședință de forță, măsurat la gram.</p>
            <p className="type-body font-medium text-text">500: ȘȚșțĂÂÎăâî — Îndreptări cu bară, pauză 90s.</p>
            <p className="type-title text-text">600: ȘȚșțĂÂÎăâî — Record personal nou.</p>
          </Card>
          <Card variant="well" pad="md">
            <Eyebrow>JETBRAINS MONO · 500 / 600</Eyebrow>
            <p className="type-readout-s font-medium text-text">500: ȘȚșțĂÂÎăâî · 107,5 KG · 12 480</p>
            <p className="type-readout font-semibold text-text">600: ȘȚșțĂÂÎăâî · 00:42:13</p>
            <p className="type-micro text-text-3">MICRO: ȘEDINȚĂ · ÎNCĂRCARE · SĂPTĂMÂNA 49</p>
          </Card>
        </div>
      </Card>

      {/* 2. Surface hierarchy */}
      <Card variant="rule" header={{ title: t("Niveluri de suprafață", "Surface Levels"), meta: "L0 -> L3" }}>
        <div className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-4">
          <div className="rounded-lg border border-line bg-canvas p-4">
            <Eyebrow>L0 · CANVAS</Eyebrow>
            <p className="type-body-s mt-1 text-text-2">{t("Fundalul aplicației", "Application background")}</p>
          </div>
          <Card variant="plate" pad="md">
            <Eyebrow>L1 · PLATE</Eyebrow>
            <p className="type-body-s text-text-2">{t("Carduri, rail, tabele", "Cards, rail, tables")}</p>
          </Card>
          <Card variant="well" pad="md">
            <Eyebrow>L2 · WELL</Eyebrow>
            <p className="type-body-s text-text-2">{t("Câmpuri numerice, grafice", "Numeric wells, charts")}</p>
          </Card>
          <Card variant="float" pad="md">
            <Eyebrow>L3 · FLOAT</Eyebrow>
            <p className="type-body-s text-text-2">{t("Dock, sheet-uri, tooltip", "Dock, sheets, tooltips")}</p>
          </Card>
        </div>
      </Card>

      {/* 3. Readouts & Badges */}
      <Card variant="rule" header={{ title: t("Readout-uri și Badge-uri", "Readouts & Badges"), meta: "MONO TABULAR" }}>
        <div className="flex flex-col gap-5 pt-4">
          <Card variant="well" pad="none">
            <div className="grid grid-cols-2 divide-y divide-line md:grid-cols-4 md:divide-x md:divide-y-0">
              <div className="p-4">
                <Readout label={t("CRONOMETRU", "STOPWATCH")} value="42:13" size="m" live />
              </div>
              <div className="p-4">
                <Readout
                  label={t("VOLUM", "VOLUME")}
                  value={language === "ro" ? "12 480" : "12 480"}
                  unit="KG"
                  delta="▲ 420 KG"
                  deltaTone="progress"
                  size="l"
                />
              </div>
              <div className="p-4">
                <Readout
                  label={t("GREUTATE", "BODY WT")}
                  value={language === "ro" ? "77,8" : "77.8"}
                  unit="KG"
                  delta="▼ 0.4 KG"
                  deltaTone="neutral"
                  size="l"
                />
              </div>
              <div className="p-4">
                <Readout
                  label="E1RM"
                  value={language === "ro" ? "127,5" : "127.5"}
                  unit="KG"
                  delta={t("PLATOU · 4 SES.", "PLATEAU · 4 SESS.")}
                  deltaTone="risk"
                  size="l"
                />
              </div>
            </div>
          </Card>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{t("NEUTRU", "NEUTRAL")}</Badge>
            <Badge tone="outline">AUTO</Badge>
            <Badge tone="accent" live>{t("ACTIV", "LIVE")}</Badge>
            <Badge tone="pr" />
            <Badge tone="coral" dot>{t("FORȚĂ", "STRENGTH")}</Badge>
            <Badge tone="ice" dot>{t("RECUPERARE", "RECOVERY")}</Badge>
            <Badge tone="lilac" dot>{t("SOMN", "SLEEP")}</Badge>
            <Badge tone="gold" dot>{t("OFFLINE · 3 SERII", "OFFLINE · 3 SETS")}</Badge>
            <Badge tone="red" dot>{t("EROARE", "ERROR")}</Badge>
          </div>
        </div>
      </Card>

      {/* 4. Buttons & IconButtons */}
      <Card variant="rule" header={{ title: t("Butoane și stări", "Buttons & States"), meta: "1 SIGNAL LAW" }}>
        <div className="flex flex-col gap-4 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="lg" icon={Dumbbell}>
              {t("Salvează seria", "Log set")}
            </Button>
            <Button variant="secondary" size="md" iconRight={ArrowRight}>
              {t("Secundar", "Secondary")}
            </Button>
            <Button variant="ghost" size="sm">
              {t("Ghost mic", "Small ghost")}
            </Button>
            <Button
              variant="danger"
              size="md"
              icon={Trash2}
              twoStepConfirm
              onClick={() => setDangerConfirmed((c) => c + 1)}
            >
              {t("Șterge (2 pași)", "Delete (2-step)")} {dangerConfirmed > 0 ? `(${dangerConfirmed})` : ""}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="md" loading>
              {t("Se încarcă", "Loading")}
            </Button>
            <Button variant="primary" size="md" disabled>
              {t("Primar dezactivat", "Disabled primary")}
            </Button>
            <Button variant="secondary" size="md" disabled>
              {t("Secundar dezactivat", "Disabled secondary")}
            </Button>
            <IconButton size="sm" variant="ghost" icon={Plus} label={t("Adaugă", "Add")} />
            <IconButton
              size="md"
              variant="secondary"
              icon={SlidersHorizontal}
              pressed={pressedToggle}
              label={t("Filtre active", "Toggle filters")}
              onClick={() => setPressedToggle((v) => !v)}
            />
            <IconButton size="lg" variant="secondary" icon={Disc3} label={t("Discuri", "Plates")} />
          </div>
        </div>
      </Card>

      {/* 5. Segmented (ResizeObserver + Scroll + LED) */}
      <Card variant="rule" header={{ title: t("Segmented și LED", "Segmented & LED Rows"), meta: "RO/EN WIDTHS" }}>
        <div className="flex flex-col gap-4 pt-4">
          <div className="flex flex-col gap-2">
            <Eyebrow>{t("LĂȚIMI INEGALE (RESIZEOBSERVER)", "UNEQUAL WIDTHS (RESIZEOBSERVER)")}</Eyebrow>
            <Segmented
              size="md"
              label={t("Secțiuni", "Sections")}
              value={segTab}
              onChange={setSegTab}
              options={[
                { value: "train", label: t("Antrenament", "Train") },
                { value: "pr", label: "PR" },
                { value: "nutrition", label: t("Nutriție & Calorii", "Nutrition & Calories") },
                { value: "recovery", label: t("Recuperare", "Recovery") },
              ]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Eyebrow>{t("SCROLL ORIZONTAL", "HORIZONTAL SCROLL")}</Eyebrow>
            <Segmented
              size="sm"
              scroll
              label={t("Statistici", "Stats tabs")}
              value={scrollTab}
              onChange={setScrollTab}
              options={[
                { value: "strength", label: t("Forță", "Strength") },
                { value: "cardio", label: "Cardio" },
                { value: "steps", label: t("Pași zilnici", "Daily steps") },
                { value: "weight", label: t("Greutate corporală", "Body weight") },
                { value: "readiness", label: t("Stare de pregătire", "Readiness") },
                { value: "heatmap", label: t("Hartă musculară", "Muscle heatmap") },
              ]}
            />
          </div>

          <div className="flex max-w-md flex-col gap-2">
            <Eyebrow>{t("VARIANTĂ LED (1–5 PREGĂTIRE)", "LED VARIANT (1–5 READINESS)")}</Eyebrow>
            <div className="flex items-center gap-4">
              <span className="type-body min-w-28 text-text">{t("Energie", "Energy")}</span>
              <Segmented
                variant="led"
                label={t("Nivel energie", "Energy rating")}
                value={ledValue}
                onChange={setLedValue}
                options={[
                  { value: "1", label: "1" },
                  { value: "2", label: "2" },
                  { value: "3", label: "3" },
                  { value: "4", label: "4" },
                  { value: "5", label: "5" },
                ]}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* 6. NumberWell, Input, Select */}
      <Card variant="rule" header={{ title: t("NumberWell și Input-uri", "NumberWell & Inputs"), meta: "GYM FLOOR" }}>
        <div className="grid grid-cols-1 gap-6 pt-4 lg:grid-cols-2">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setSubmittedCount((c) => c + 1);
            }}
            className="flex flex-col gap-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <NumberWell
                label={t("GREUTATE", "WEIGHT")}
                unit="KG"
                value={weight}
                onChange={setWeight}
                step={2.5}
                min={0}
                max={500}
                precision={2}
                size="lg"
              />
              <NumberWell
                label={t("REPETĂRI", "REPS")}
                value={reps}
                onChange={setReps}
                step={1}
                min={0}
                max={100}
                precision={0}
                size="lg"
              />
            </div>
            <NumberWell
              label={t("ȚINTĂ CALORII (MD)", "CALORIE TARGET (MD)")}
              unit="KCAL"
              value={2450}
              onChange={() => {}}
              step={50}
              precision={0}
              size="md"
            />
            <p className="type-micro text-text-3">
              {t("SUBMIT-URI DIN ENTER:", "ENTER SUBMITS:")} {submittedCount}
            </p>
          </form>

          <div className="flex flex-col gap-3">
            <Input
              label={t("NUME EXERCIȚIU", "EXERCISE NAME")}
              placeholder={t("ex. Împins la piept", "e.g. Bench Press")}
            />
            <Input
              label={t("CÂMP CU EROARE", "FIELD WITH ERROR")}
              defaultValue="invalid"
              error={t("Introdu o valoare validă.", "Enter a valid value.")}
            />
            <Select
              title={t("Alege exercițiul", "Choose exercise")}
              placeholder={t("Selectează...", "Select...")}
              searchable
              value={selectedEx}
              onChange={setSelectedEx}
              options={[
                { value: "squat", label: "Back Squat", subtitle: t("Cvadriceps · Glutei", "Quads · Glutes") },
                { value: "bench", label: "Bench Press", subtitle: t("Piept · Triceps", "Chest · Triceps") },
                { value: "rdl", label: "Romanian Deadlift", subtitle: t("Biceps femural", "Hamstrings") },
              ]}
            />
          </div>
        </div>
      </Card>

      {/* 7. ProgressBar, Message, Empty, Sheet, Table */}
      <Card variant="rule" header={{ title: t("Progres, mesaje, tabel și sheet", "Progress, Messages, Table & Sheet") }}>
        <div className="flex flex-col gap-5 pt-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card variant="plate" pad="md">
              <Eyebrow>{t("BARE LINIARE & LED", "LINEAR & LED BARS")}</Eyebrow>
              <ProgressBar value={72} max={100} target={80} tone="accent" size="md" label="Calorii" />
              <ProgressBar value={118} max={100} tone="coral" size="md" label="Proteine (peste țintă)" />
              <ProgressBar value={65} max={100} tone="ice" size="sm" label="Carbohidrați" />
              <ProgressBar value={5} max={7} segments={7} tone="accent" size="md" label="Aderență 5/7" />
            </Card>
            <div className="flex flex-col gap-3">
              <Message tone="ice">{t("Date sincronizate local.", "Data synced locally.")}</Message>
              <Message tone="gold">{t("Platou detectat · 4 sesiuni la 100 kg.", "Plateau detected · 4 sessions at 100 kg.")}</Message>
              <Message tone="red">{t("Conexiunea cu serverul a eșuat.", "Server connection failed.")}</Message>
              <Message tone="accent">{t("Record personal salvat.", "Personal record saved.")}</Message>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["auto", "half", "full"] as SheetSize[]).map((sz) => (
              <Button
                key={sz}
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSheetSize(sz);
                  setSheetOpen(true);
                }}
              >
                {t("Deschide Sheet", "Open Sheet")} ({sz})
              </Button>
            ))}
          </div>

          <Table
            caption={t("Recorduri recente", "Recent records")}
            columns={columns}
            rows={SAMPLE_RECORDS}
            rowKey={(row) => row.rank}
          />

          <Empty
            icon={Activity}
            title={t("Nicio sesiune în ultimele 7 zile", "No sessions in the last 7 days")}
            action={
              <Button variant="secondary" size="sm">
                {t("Începe un antrenament", "Start a workout")}
              </Button>
            }
          >
            {t(
              "Seriile logate vor apărea aici împreună cu volumul și progresul e1RM.",
              "Logged sets will appear here along with volume and e1RM progression.",
            )}
          </Empty>

          {/* Calibrated competition plates preview */}
          <Card variant="well" pad="md">
            <Eyebrow>{t("DISCURI CALIBRATE (PLATES.TS)", "CALIBRATED PLATES (PLATES.TS)")}</Eyebrow>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              {Object.values(KG_PLATE_SPECS)
                .sort((a, b) => b.weightKg - a.weightKg)
                .map((plate) => (
                  <div
                    key={plate.weightKg}
                    className="flex flex-col items-center gap-1"
                  >
                    <div
                      style={{
                        backgroundColor: plate.fill,
                        color: plate.ink,
                        height: `${Math.round(plate.heightRatio * 64)}px`,
                      }}
                      className="type-micro-s flex min-w-8 items-center justify-center rounded-xs border border-line-strong px-1.5"
                    >
                      {plate.weightKg}
                    </div>
                  </div>
                ))}
            </div>
          </Card>
        </div>
      </Card>

      {/* 8. M3 Gym Floor Verification Harness */}
      <Card
        variant="rule"
        header={{
          title: t("M3 · Sală de forță (Superset, Discuri, Pauză)", "M3 · Gym Floor (Superset, Plates, Rest)"),
          meta: "TARGETS >= 48PX · LOG 64PX",
          action: (
            <Button variant="secondary" size="sm" onClick={() => restTimer.start()}>
              {t("Pornește pauza", "Start rest bar")}
            </Button>
          ),
        }}
      >
        <div className="grid grid-cols-1 gap-6 pt-4 lg:grid-cols-12">
          <form onSubmit={handleLogDemoFloorSet} className="flex flex-col gap-4 lg:col-span-7">
            <SupersetBar
              active={demoSuperset}
              currentExercise={demoExercise}
              existingSets={demoSets}
              onStart={(ss) => {
                setDemoSuperset(ss);
                if (ss.exercises[0]) setDemoExercise(ss.exercises[0]);
              }}
              onSelectExercise={(ex, idx) => {
                setDemoExercise(ex);
                setDemoSuperset((prev) => (prev ? { ...prev, cursor: idx } : null));
              }}
              onToggleRestMode={() =>
                setDemoSuperset((prev) =>
                  prev ? { ...prev, restOnlyAfterRound: !prev.restOnlyAfterRound } : null,
                )
              }
              onEnd={() => setDemoSuperset(null)}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <NumberWell
                label={t("GREUTATE M3", "M3 WEIGHT")}
                unit="KG"
                value={Number(demoWeight) || 0}
                onChange={(n) => setDemoWeight(String(n))}
                step={2.5}
                min={0}
                max={500}
                precision={2}
                size="lg"
                headerAction={
                  <PlateCalculatorButton
                    compactIcon
                    exercise={demoExercise}
                    currentWeight={demoWeight}
                    onApply={(val) => setDemoWeight(val)}
                  />
                }
              />
              <NumberWell
                label={t("REPETĂRI M3", "M3 REPS")}
                value={Number(demoReps) || 0}
                onChange={(n) => setDemoReps(String(Math.round(n)))}
                step={1}
                min={0}
                max={100}
                precision={0}
                size="lg"
              />
            </div>

            <Button type="submit" variant="primary" size="xl" block>
              {t("Salvează seria M3", "Log M3 set")}
            </Button>
          </form>

          <div className="flex flex-col gap-3 lg:col-span-5">
            <Eyebrow>{t("JURNAL M3", "M3 SESSION LOG")}</Eyebrow>
            <SetRows
              rows={demoSets}
              onRemove={(key) => setDemoSets((prev) => prev.filter((x) => x.key !== key))}
            />
          </div>
        </div>
      </Card>

      <RestTimerBar timer={restTimer} nextLabel={`A2 ${demoExercise}`} />

      {/* 9. M4 Analytics, Heatmap, Share Cards & Before/After Slider Harness */}
      <BodyHeatmapCard sets={SAMPLE_HEATMAP_SETS} today="2026-12-09" maxWindowDays={30} />

      <Card
        variant="rule"
        header={{
          title: t("M4 · Carduri PNG & Slider Before/After", "M4 · Share Cards & Before/After Slider"),
          action: (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => setSharePreviewKind("pr")}>
                {t("Deschide PR Card", "Open PR Card")}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setSharePreviewKind("wrapped")}>
                {t("Deschide Wrapped", "Open Wrapped")}
              </Button>
            </div>
          ),
        }}
      >
        <div className="pt-4">
          <BeforeAfterSlider
            beforeUrl="/landing/hero-showcase.jpg"
            afterUrl="/landing/mobile-gym.jpg"
            beforeLabel="12 MAR 2026"
            afterLabel="9 DEC 2026"
            beforeWeight="84.2 KG"
            afterWeight="77.8 KG"
            daysDelta={272}
            weightDelta="−6.4 KG"
            poseText={t("Față", "Front")}
          />
        </div>
      </Card>

      {sharePreviewKind === "pr" && (
        <ShareCardDialog
          payload={{
            kind: "pr",
            data: {
              exercise: "Bench Press (Barbell)",
              weightKg: 107.5,
              reps: 6,
              oneRmKg: 129,
              rir: 1,
              performedOn: "2026-12-09",
            },
          }}
          onClose={() => setSharePreviewKind(null)}
        />
      )}
      {sharePreviewKind === "wrapped" && (
        <ShareCardDialog
          payload={{ kind: "wrapped", data: SAMPLE_WRAPPED }}
          onClose={() => setSharePreviewKind(null)}
        />
      )}

      {/* 10. M5 Nutrition, Coach & QR Gym Harness */}
      <Card
        variant="rule"
        header={{
          title: t("M5 · Nutriție, MacroInstrument & Recepție QR", "M5 · Nutrition, MacroInstrument & QR Gym"),
        }}
      >
        <div className="flex flex-col gap-5 pt-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <MacroInstrument
              kcal={1840}
              targetKcal={2450}
              protein={142}
              targetProtein={180}
              carbs={198}
              targetCarbs={260}
              fat={54}
              targetFat={72}
              fiber={26}
              targetFiber={30}
            />
            <MacroInstrument
              kcal={2680}
              targetKcal={2450}
              protein={195}
              targetProtein={180}
              carbs={280}
              targetCarbs={260}
              fat={76}
              targetFat={72}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <GymScanOutcomePanel
              variant="success"
              headline="Andrei Popescu"
              timestampLabel={`${t("VALIDAT", "CHECKED IN")} · 18:42`}
              statusLine={t("Acces permis · abonament activ", "Access granted · active membership")}
              membershipLine={`FULL 30 ${t("ZILE", "DAYS")} · 14 ${t("ZILE RĂMASE", "DAYS LEFT")}`}
            />
            <GymScanOutcomePanel
              variant="warning"
              headline="Elena Ionescu"
              timestampLabel={`${t("VALIDAT", "CHECKED IN")} · 18:45`}
              statusLine={t("Abonamentul expiră în 2 zile.", "Membership expires in 2 days.")}
              membershipLine={`DAY TIME 07–16 · 2 ${t("ZILE RĂMASE", "DAYS LEFT")}`}
            />
            <GymScanOutcomePanel
              variant="error"
              headline={t("Acces respins", "Access denied")}
              timestampLabel={`${t("EXPIRAT", "EXPIRED")} · 18:48`}
              statusLine={t("Abonament expirat pe 4 dec 2026.", "Membership expired on 4 Dec 2026.")}
              membershipLine={t("REÎNNOIRE NECESARĂ LA RECEPȚIE", "RENEWAL REQUIRED AT RECEPTION")}
            />
          </div>
        </div>
      </Card>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={t("Sheet Instrument", "Instrument Sheet")}
        size={sheetSize}
        footer={
          <>
            <Button variant="ghost" size="md" onClick={() => setSheetOpen(false)}>
              {t("Anulează", "Cancel")}
            </Button>
            <Button variant="primary" size="md" onClick={() => setSheetOpen(false)}>
              {t("Aplică", "Apply")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="type-body text-text-2">
            {t(
              "Testează blocarea focusului cu Tab, închiderea cu Esc și revenirea focusului la butonul declanșator.",
              "Test Tab focus trapping, Esc dismissal, and focus restoration back to the trigger button.",
            )}
          </p>
          <Input label={t("NOTIȚĂ RAPIDĂ", "QUICK NOTE")} placeholder={t("Scrie ceva...", "Type something...")} />
        </div>
      </Sheet>
    </Screen>
  );
}
