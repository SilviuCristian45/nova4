"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  Bookmark,
  BookmarkPlus,
  Plus,
  Save,
  ScanBarcode,
  Search,
  Trash2,
  X,
} from "lucide-react";
import confetti from "canvas-confetti";
import { Text, useLanguage } from "@/app/components/language-provider";
import { FoodLabel } from "@/app/components/food-label";
import { saveCompleteMeal, saveMealTemplate, getUserTemplates } from "../action";
import {
  Badge,
  Button,
  Card,
  Empty,
  IconButton,
  Input,
  Message,
  NumberWell,
  Readout,
  Screen,
  Segmented,
} from "@/app/components/ui";

const BarcodeScanner = dynamic(() => import("@/app/components/barcode-scanner"), { ssr: false });

const MEAL_TYPES = [
  { id: "Breakfast", label: "Mic Dejun" },
  { id: "Lunch", label: "Prânz" },
  { id: "Dinner", label: "Cină" },
  { id: "Snack", label: "Gustare" },
];

const DRAFT_KEY = "meal_draft_v1";

interface DraftFood {
  id?: string;
  name: string;
  brand?: string;
  barcode?: string | null;
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g?: number;
  source?: string;
  image_url?: string | null;
}

interface DraftItem {
  id: string;
  food: DraftFood;
  grams: number;
}

interface MealTemplate {
  id: string;
  name: string;
  items: DraftItem[];
}

function readThemeConfettiColors(): string[] {
  if (typeof window === "undefined") return [];
  const style = window.getComputedStyle(document.documentElement);
  return ["--accent", "--gold", "--ice"]
    .map((v) => style.getPropertyValue(v).trim())
    .filter(Boolean);
}

export default function InsertMealPage() {
  const { t, locale } = useLanguage();
  const router = useRouter();

  const [mealType, setMealType] = useState("Breakfast");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  const [query, setQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<DraftFood[]>([]);
  const [isScanning, setIsScanning] = useState(false);

  const [selectedFood, setSelectedFood] = useState<DraftFood | null>(null);
  const [grams, setGrams] = useState<number>(100);
  const [isSavingComplete, setIsSavingComplete] = useState(false);

  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [customFood, setCustomFood] = useState({
    name: "",
    kcal: "",
    protein: "",
    carbs: "",
    fat: "",
  });
  const [customFoodError, setCustomFoodError] = useState("");

  const [activeTab, setActiveTab] = useState<"search" | "templates">("search");
  const [templates, setTemplates] = useState<MealTemplate[]>([]);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [showTemplateInput, setShowTemplateInput] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ tone: "accent" | "red"; text: string } | null>(null);

  useEffect(() => {
    if (activeTab === "templates") {
      void getUserTemplates().then((data) => setTemplates(data as MealTemplate[]));
    }
  }, [activeTab]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const savedDraft = localStorage.getItem(DRAFT_KEY);
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);
          if (parsed.items?.length > 0) {
            setDraftItems(parsed.items);
            if (parsed.type) setMealType(parsed.type);
          }
        } catch (e) {
          console.error("Eroare la citirea ciornei:", e);
        }
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (draftItems.length > 0) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ type: mealType, items: draftItems }));
    } else {
      localStorage.removeItem(DRAFT_KEY);
    }
  }, [draftItems, mealType]);

  async function handleSaveTemplate() {
    if (!templateName.trim() || draftItems.length === 0) return;
    setIsSavingTemplate(true);
    setStatusMessage(null);

    const result = await saveMealTemplate(templateName, draftItems);
    if (result.success) {
      setStatusMessage({ tone: "accent", text: t("Șablon salvat cu succes!", "Template saved successfully!") });
      setTemplateName("");
      setShowTemplateInput(false);
    } else {
      setStatusMessage({ tone: "red", text: `${t("Eroare: ", "Error: ")}${result.error ?? ""}` });
    }
    setIsSavingTemplate(false);
  }

  function loadTemplateIntoDraft(templateItems: DraftItem[]) {
    const newItems = templateItems.map((item) => ({
      ...item,
      id: Math.random().toString(36).substring(2, 9),
    }));
    setDraftItems((prev) => [...prev, ...newItems]);
    setActiveTab("search");
  }

  function handleAddCustomFoodToDraft() {
    setCustomFoodError("");

    if (!customFood.name.trim()) {
      setCustomFoodError(t("Te rog să introduci un nume pentru aliment.", "Please enter a food name."));
      return;
    }

    const parsedKcal = Number(customFood.kcal);
    if (customFood.kcal === "" || isNaN(parsedKcal) || parsedKcal < 0) {
      setCustomFoodError(
        t("Caloriile trebuie să fie un număr valid (ex: 150).", "Calories must be a valid number (e.g. 150)."),
      );
      return;
    }

    const p = customFood.protein ? Number(customFood.protein) : 0;
    const c = customFood.carbs ? Number(customFood.carbs) : 0;
    const f = customFood.fat ? Number(customFood.fat) : 0;

    if (isNaN(p) || isNaN(c) || isNaN(f)) {
      setCustomFoodError(
        t(
          "Macronutrienții (Proteine, Carbo, Grăsimi) trebuie să fie numere valide.",
          "Macronutrients (protein, carbs, fat) must be valid numbers.",
        ),
      );
      return;
    }

    if (!grams || isNaN(grams) || grams <= 0) {
      setCustomFoodError(
        t("Porția mâncată trebuie să fie un număr mai mare ca zero.", "The portion must be greater than zero."),
      );
      return;
    }

    const newItem: DraftItem = {
      id: Math.random().toString(36).substring(2, 9),
      food: {
        name: customFood.name.trim(),
        brand: "Creat Manual",
        kcal_per_100g: parsedKcal,
        protein_per_100g: p,
        carbs_per_100g: c,
        fat_per_100g: f,
      },
      grams,
    };

    setDraftItems((prev) => [...prev, newItem]);
    setIsCreatingCustom(false);
    setCustomFood({ name: "", kcal: "", protein: "", carbs: "", fat: "" });
    setQuery("");
    setGrams(100);
    setCustomFoodError("");
  }

  function mapApiFood(f: {
    id?: string;
    name: string;
    brand?: string | null;
    barcode?: string | null;
    kcalPer100g?: number;
    proteinPer100g?: number;
    carbsPer100g?: number;
    fatPer100g?: number;
    fiberPer100g?: number;
    source?: string;
    imageUrl?: string | null;
  }): DraftFood {
    return {
      id: f.id,
      name: f.name,
      brand: f.brand ?? "",
      barcode: f.barcode ?? null,
      kcal_per_100g: f.kcalPer100g ?? 0,
      protein_per_100g: f.proteinPer100g ?? 0,
      carbs_per_100g: f.carbsPer100g ?? 0,
      fat_per_100g: f.fatPer100g ?? 0,
      fiber_per_100g: f.fiberPer100g ?? 0,
      source: f.source,
      image_url: f.imageUrl ?? null,
    };
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query || query.length < 2) return;
    setIsSearching(true);
    setSelectedFood(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/v1/foods/search?q=${encodeURIComponent(query)}`, {
        credentials: "same-origin",
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.results)) setResults(data.results.map(mapApiFood));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  }

  async function handleBarcodeScan(scannedCode: string) {
    setIsScanning(false);
    setIsSearching(true);
    setSelectedFood(null);
    setQuery(scannedCode);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/v1/foods/barcode/${encodeURIComponent(scannedCode)}`, {
        credentials: "same-origin",
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedFood(mapApiFood(data));
        setResults([]);
      } else {
        setStatusMessage({ tone: "red", text: t("Produsul nu a fost găsit.", "Product not found.") });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  }

  function handleAddToDraft() {
    if (!selectedFood || !grams || grams <= 0) return;

    const newItem: DraftItem = {
      id: Math.random().toString(36).substring(2, 9),
      food: selectedFood,
      grams,
    };

    setDraftItems((prev) => [...prev, newItem]);
    setSelectedFood(null);
    setQuery("");
    setResults([]);
    setGrams(100);
  }

  async function handleFinishMeal() {
    if (draftItems.length === 0) return;
    setIsSavingComplete(true);
    setStatusMessage(null);

    const result = await saveCompleteMeal(mealType, draftItems);

    if (result.success) {
      localStorage.removeItem(DRAFT_KEY);
      const colors = readThemeConfettiColors();
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.6 },
        colors: colors.length > 0 ? colors : undefined,
        disableForReducedMotion: true,
      });

      setTimeout(() => {
        router.push("/meals/history");
      }, 1500);
    } else {
      setStatusMessage({ tone: "red", text: `${t("Eroare: ", "Error: ")}${result.error ?? ""}` });
      setIsSavingComplete(false);
    }
  }

  const draftTotals = draftItems.reduce(
    (acc, item) => {
      const multiplier = item.grams / 100;
      acc.kcal += item.food.kcal_per_100g * multiplier;
      acc.p += item.food.protein_per_100g * multiplier;
      acc.c += item.food.carbs_per_100g * multiplier;
      acc.f += item.food.fat_per_100g * multiplier;
      return acc;
    },
    { kcal: 0, p: 0, c: 0, f: 0 },
  );

  return (
    <Screen
      width="wide"
      eyebrow={t("JURNAL ALIMENTAR", "FOOD LOGGER")}
      title={<Text ro="Adaugă masă" en="Add meal" />}
      back="/meals"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label={t("Tipul mesei", "Meal type")}
              size="sm"
              scroll
              value={mealType}
              onChange={setMealType}
              options={MEAL_TYPES.map((type) => ({ value: type.id, label: t(type.label, type.id) }))}
            />
            <Segmented
              label={t("Sursa alimentelor", "Food source")}
              size="sm"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: "search", label: t("Căutare", "Search"), icon: Search },
                { value: "templates", label: t("Șabloane", "Templates"), icon: Bookmark },
              ]}
            />
          </div>

          {statusMessage && <Message tone={statusMessage.tone}>{statusMessage.text}</Message>}

          {activeTab === "search" ? (
            <form onSubmit={handleSearch} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("Caută aliment (ex: orez, pui)…", "Search food (e.g. rice, chicken)…")}
                  aria-label={t("Caută aliment", "Search food")}
                />
              </div>
              <Button type="submit" variant="secondary" size="md" icon={Search} loading={isSearching}>
                <Text ro="Caută" en="Search" />
              </Button>
              <IconButton
                icon={ScanBarcode}
                label={t("Scanează codul de bare", "Scan barcode")}
                variant="secondary"
                size="lg"
                onClick={() => setIsScanning(true)}
              />
            </form>
          ) : templates.length === 0 ? (
            <Empty icon={Bookmark} title={<Text ro="Niciun șablon" en="No templates" />}>
              <Text ro="Nu ai niciun șablon salvat încă." en="You have no saved templates yet." />
            </Empty>
          ) : (
            <Card variant="plate" pad="none">
              <div className="divide-y divide-line">
                {templates.map((tpl) => (
                  <div key={tpl.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="type-heading truncate text-text">{tpl.name}</span>
                        <Badge tone="neutral">
                          {tpl.items.length} {t("ALIMENTE", "FOODS")}
                        </Badge>
                      </div>
                      <p className="type-body-s line-clamp-1 text-text-2">
                        {tpl.items.map((i) => i.food.name).join(", ")}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Plus}
                      onClick={() => loadTemplateIntoDraft(tpl.items)}
                    >
                      <Text ro="Adaugă" en="Add" />
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Selected food portion entry */}
          {selectedFood && (
            <Card
              variant="plate"
              pad="md"
              header={{
                title: <FoodLabel value={selectedFood.name} />,
                meta: selectedFood.brand ? <FoodLabel value={selectedFood.brand} /> : undefined,
                action: (
                  <IconButton
                    icon={X}
                    label={t("Elimină", "Remove")}
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedFood(null)}
                  />
                ),
              }}
            >
              <div className="flex flex-col gap-3">
                <div className="type-micro flex flex-wrap gap-x-3 text-text-3">
                  <span>{selectedFood.kcal_per_100g} KCAL / 100G</span>
                  <span className="text-coral">P {selectedFood.protein_per_100g}G</span>
                  <span className="text-ice">C {selectedFood.carbs_per_100g}G</span>
                  <span className="text-lilac">{t("G", "F")} {selectedFood.fat_per_100g}G</span>
                </div>
                <NumberWell
                  label={t("CANTITATE", "PORTION")}
                  unit="G"
                  size="md"
                  value={grams}
                  min={1}
                  max={5000}
                  step={10}
                  precision={0}
                  onChange={setGrams}
                  onSubmit={handleAddToDraft}
                />
                <Button
                  variant={draftItems.length === 0 ? "primary" : "secondary"}
                  size="md"
                  block
                  icon={Plus}
                  onClick={handleAddToDraft}
                >
                  <Text ro="Adaugă în masă" en="Add to meal" />
                </Button>
              </div>
            </Card>
          )}

          {/* Search results or custom food form */}
          {!selectedFood && activeTab === "search" && (
            <>
              {isCreatingCustom ? (
                <Card
                  variant="plate"
                  pad="md"
                  header={{ title: t("Aliment creat manual (per 100 g)", "Custom food (per 100 g)") }}
                >
                  <Input
                    id="custom-name"
                    label={t("NUME", "NAME")}
                    type="text"
                    placeholder={t("Nume aliment…", "Food name…")}
                    value={customFood.name}
                    onChange={(e) => setCustomFood({ ...customFood, name: e.target.value })}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      id="custom-kcal"
                      label="KCAL"
                      type="number"
                      inputMode="decimal"
                      placeholder="0"
                      value={customFood.kcal}
                      onChange={(e) => setCustomFood({ ...customFood, kcal: e.target.value })}
                    />
                    <Input
                      id="custom-protein"
                      label={t("PROTEINE (G)", "PROTEIN (G)")}
                      type="number"
                      inputMode="decimal"
                      placeholder="0"
                      value={customFood.protein}
                      onChange={(e) => setCustomFood({ ...customFood, protein: e.target.value })}
                    />
                    <Input
                      id="custom-carbs"
                      label={t("CARBOHIDRAȚI (G)", "CARBS (G)")}
                      type="number"
                      inputMode="decimal"
                      placeholder="0"
                      value={customFood.carbs}
                      onChange={(e) => setCustomFood({ ...customFood, carbs: e.target.value })}
                    />
                    <Input
                      id="custom-fat"
                      label={t("GRĂSIMI (G)", "FAT (G)")}
                      type="number"
                      inputMode="decimal"
                      placeholder="0"
                      value={customFood.fat}
                      onChange={(e) => setCustomFood({ ...customFood, fat: e.target.value })}
                    />
                  </div>
                  <NumberWell
                    label={t("PORȚIE MÂNCATĂ", "PORTION EATEN")}
                    unit="G"
                    size="md"
                    value={grams}
                    min={1}
                    max={5000}
                    step={10}
                    precision={0}
                    onChange={setGrams}
                  />
                  {customFoodError && <Message tone="red">{customFoodError}</Message>}
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setIsCreatingCustom(false);
                        setCustomFoodError("");
                      }}
                      className="flex-1"
                    >
                      <Text ro="Anulează" en="Cancel" />
                    </Button>
                    <Button
                      variant={draftItems.length === 0 ? "primary" : "secondary"}
                      icon={Plus}
                      onClick={handleAddCustomFoodToDraft}
                      className="flex-[2]"
                    >
                      <Text ro="Adaugă" en="Add" />
                    </Button>
                  </div>
                </Card>
              ) : (
                <>
                  {results.length > 0 && (
                    <Card variant="plate" pad="none">
                      <div className="divide-y divide-line">
                        {results.map((food, idx) => (
                          <button
                            key={food.id || food.barcode || idx}
                            type="button"
                            onClick={() => setSelectedFood(food)}
                            className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-[background-color] dur-fast hover:bg-control/50"
                          >
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="type-body line-clamp-1 font-medium text-text">
                                <FoodLabel value={food.name} />
                              </span>
                              <span className="type-micro text-text-3">
                                {food.kcal_per_100g} KCAL / 100G · P {food.protein_per_100g}G · C{" "}
                                {food.carbs_per_100g}G · {t("G", "F")} {food.fat_per_100g}G
                              </span>
                            </span>
                            <Plus className="size-4.5 shrink-0 text-text-3" strokeWidth={1.75} />
                          </button>
                        ))}
                      </div>
                    </Card>
                  )}
                  {!isSearching && (
                    <Button variant="ghost" icon={Plus} onClick={() => setIsCreatingCustom(true)}>
                      <Text ro="Nu găsești ce cauți? Creează aliment" en="Can't find your food? Create food" />
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* Right column: Current draft */}
        {draftItems.length > 0 && (
          <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
            <Card variant="well" pad="none">
              <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <Readout
                    label={t("TOTAL MASĂ", "MEAL TOTAL")}
                    value={Math.round(draftTotals.kcal).toLocaleString(locale)}
                    unit="KCAL"
                    size="m"
                  />
                </div>
                <div className="border-l border-line p-4 sm:border-l-0">
                  <Readout
                    label={t("PROTEINE", "PROTEIN")}
                    value={Math.round(draftTotals.p * 10) / 10}
                    unit="G"
                    size="m"
                    tone="coral"
                  />
                </div>
                <div className="p-4">
                  <Readout
                    label={t("CARBO", "CARBS")}
                    value={Math.round(draftTotals.c * 10) / 10}
                    unit="G"
                    size="m"
                    tone="ice"
                  />
                </div>
                <div className="border-l border-line p-4 sm:border-l-0">
                  <Readout
                    label={t("GRĂSIMI", "FAT")}
                    value={Math.round(draftTotals.f * 10) / 10}
                    unit="G"
                    size="m"
                    tone="lilac"
                  />
                </div>
              </div>
            </Card>

            <Card variant="plate" pad="none">
              <ul className="divide-y divide-line">
                {draftItems.map((item) => {
                  const multiplier = item.grams / 100;
                  const itemKcal = Math.round(item.food.kcal_per_100g * multiplier);
                  const itemP = Math.round(item.food.protein_per_100g * multiplier * 10) / 10;
                  const itemC = Math.round(item.food.carbs_per_100g * multiplier * 10) / 10;
                  const itemF = Math.round(item.food.fat_per_100g * multiplier * 10) / 10;
                  return (
                    <li key={item.id} className="flex items-start gap-3 px-4 py-3.5">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="type-body line-clamp-2 font-medium text-text">
                          <FoodLabel value={item.food.name} />
                        </span>
                        <span className="type-readout-s text-text-2">
                          {item.grams} G · <span className="text-text">{itemKcal}</span> KCAL
                        </span>
                        <span className="type-micro flex flex-wrap gap-x-2.5 text-text-3">
                          <span className="text-coral">P {itemP}G</span>
                          <span className="text-ice">C {itemC}G</span>
                          <span className="text-lilac">{t("G", "F")} {itemF}G</span>
                        </span>
                      </div>
                      <IconButton
                        icon={Trash2}
                        label={t("Elimină", "Remove")}
                        variant="ghost"
                        size="sm"
                        onClick={() => setDraftItems((prev) => prev.filter((x) => x.id !== item.id))}
                      />
                    </li>
                  );
                })}
              </ul>
            </Card>

            <Button
              variant="primary"
              size="lg"
              block
              icon={Save}
              loading={isSavingComplete}
              onClick={() => void handleFinishMeal()}
            >
              <Text ro="Finalizează masa" en="Finish meal" />
            </Button>

            {!showTemplateInput ? (
              <Button
                variant="secondary"
                size="md"
                block
                icon={BookmarkPlus}
                onClick={() => setShowTemplateInput(true)}
              >
                <Text ro="Salvează combinația ca șablon" en="Save combination as template" />
              </Button>
            ) : (
              <Card variant="plate" pad="md">
                <Input
                  id="template-name"
                  label={t("NUME ȘABLON", "TEMPLATE NAME")}
                  type="text"
                  placeholder={t("Nume (ex: Omletă dimineață)…", "Name (e.g. Morning omelette)…")}
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => setShowTemplateInput(false)}
                    className="flex-1"
                  >
                    <Text ro="Anulează" en="Cancel" />
                  </Button>
                  <Button
                    variant="secondary"
                    loading={isSavingTemplate}
                    onClick={() => void handleSaveTemplate()}
                    className="flex-[2]"
                  >
                    {t("Salvează șablon", "Save template")}
                  </Button>
                </div>
              </Card>
            )}
          </div>
        )}
      </div>

      {isScanning && (
        <BarcodeScanner onResult={handleBarcodeScan} onClose={() => setIsScanning(false)} />
      )}
    </Screen>
  );
}
