// Curated Core RO food catalog (generic Romanian staples, fitness essentials, traditional dishes,
// and popular Romanian supermarket products) with verified per-100g macros.
// Shared across nova4 (Web/API) and nova3 (Android offline catalog) with #1 search priority.

export interface CoreFood {
  code: string;
  nameRo: string;
  nameEn: string;
  brand: string;
  aliases: string;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  saturatedFatPer100g: number;
  fiberPer100g: number;
  sodiumMgPer100g: number;
}

type CoreFoodTuple = readonly [
  code: string,
  nameRo: string,
  nameEn: string,
  brand: string,
  aliases: string,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  satFat: number,
  fiber: number,
  sodiumMg: number,
];

/** Normalizes Romanian & Unicode diacritics and lowercases text for accent-insensitive food search. */
export function normalizeFoodText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[șş]/gi, "s")
    .replace(/[țţ]/gi, "t")
    .replace(/[ăâ]/gi, "a")
    .replace(/[î]/gi, "i")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const RAW_CORE_FOODS: readonly CoreFoodTuple[] = [
  // ---- Carne & Păsări (Meat & Poultry) ----
  ["CORE-RO-001", "Piept de pui (crud)", "Chicken breast (raw)", "Generic RO", "pui carne pasare dezosat fara piele", 120, 22.5, 0, 2.6, 0.6, 0, 45],
  ["CORE-RO-002", "Piept de pui (la grătar / fiert)", "Chicken breast (grilled / boiled)", "Generic RO", "pui gatit fript gratar fiert", 165, 31.0, 0, 3.6, 1.0, 0, 74],
  ["CORE-RO-003", "Pulpă de pui dezosată fără piele (crudă)", "Chicken thigh boneless skinless (raw)", "Generic RO", "pulpe pui carne", 121, 19.7, 0, 4.1, 1.1, 0, 86],
  ["CORE-RO-004", "Pulpă de pui (gătită, fără piele)", "Chicken thigh (cooked, skinless)", "Generic RO", "pulpe pui cuptor gratar", 179, 24.8, 0, 8.2, 2.2, 0, 95],
  ["CORE-RO-005", "Pulpă de pui cu piele (la cuptor)", "Chicken thigh with skin (baked)", "Generic RO", "pulpe pui cuptor", 229, 23.0, 0, 14.7, 4.1, 0, 88],
  ["CORE-RO-006", "Aripioare de pui (la cuptor)", "Chicken wings (baked)", "Generic RO", "aripi pui", 254, 24.2, 0, 16.8, 4.7, 0, 90],
  ["CORE-RO-007", "Ficat de pui (crud)", "Chicken liver (raw)", "Generic RO", "ficatei pui organe", 119, 16.9, 0.7, 4.8, 1.6, 0, 71],
  ["CORE-RO-008", "Piept de curcan (crud)", "Turkey breast (raw)", "Generic RO", "curcan carne slaba", 114, 23.7, 0, 1.5, 0.4, 0, 52],
  ["CORE-RO-009", "Piept de curcan (la grătar)", "Turkey breast (grilled)", "Generic RO", "curcan gatit fript", 147, 30.1, 0, 2.1, 0.6, 0, 70],
  ["CORE-RO-010", "Carne tocată de curcan slabă (crudă)", "Lean ground turkey (raw)", "Generic RO", "tocata curcan", 148, 19.7, 0, 7.7, 2.0, 0, 75],
  ["CORE-RO-011", "Mușchiuleț de porc (crud)", "Pork tenderloin (raw)", "Generic RO", "muschi porc carne slaba", 120, 21.0, 0, 3.5, 1.2, 0, 52],
  ["CORE-RO-012", "Mușchiuleț de porc (la grătar)", "Pork tenderloin (grilled)", "Generic RO", "muschi porc gatit", 143, 26.2, 0, 3.5, 1.2, 0, 62],
  ["CORE-RO-013", "Cotlet de porc fără os (crud)", "Pork loin chop boneless (raw)", "Generic RO", "cotlet porc", 143, 21.4, 0, 5.7, 2.0, 0, 55],
  ["CORE-RO-014", "Ceafă de porc (crudă)", "Pork neck / shoulder (raw)", "Generic RO", "ceafa porc gratar", 242, 16.5, 0, 19.5, 7.2, 0, 65],
  ["CORE-RO-015", "Carne tocată de porc (crudă)", "Ground pork (raw)", "Generic RO", "tocata porc", 263, 16.9, 0, 21.2, 7.9, 0, 62],
  ["CORE-RO-016", "Carne tocată amestec porc-vită (crudă)", "Ground pork & beef mix (raw)", "Generic RO", "tocata amestec", 235, 18.0, 0, 17.5, 6.8, 0, 68],
  ["CORE-RO-017", "Mușchi de vită slab (crud)", "Beef tenderloin lean (raw)", "Generic RO", "vita muschi carne", 143, 21.6, 0, 5.7, 2.2, 0, 54],
  ["CORE-RO-018", "Antricot de vită (crud)", "Beef ribeye (raw)", "Generic RO", "vita steak antricot", 217, 19.4, 0, 15.0, 6.2, 0, 58],
  ["CORE-RO-019", "Carne tocată de vită slabă 5% (crudă)", "Lean ground beef 95/5 (raw)", "Generic RO", "vita tocata slaba 5%", 137, 21.4, 0, 5.0, 2.2, 0, 66],
  ["CORE-RO-020", "Carne tocată de vită 15% (crudă)", "Ground beef 85/15 (raw)", "Generic RO", "vita tocata 15%", 215, 18.6, 0, 15.0, 5.8, 0, 68],
  ["CORE-RO-021", "Șuncă de pui / curcan (slăbuță)", "Chicken / turkey ham", "Generic RO", "sunca piept pui curcan mezel", 105, 19.0, 1.5, 2.2, 0.6, 0, 820],
  ["CORE-RO-022", "Șuncă Praga", "Prague ham", "Generic RO", "sunca porc praga mezel", 118, 17.5, 1.5, 4.5, 1.6, 0, 950],
  ["CORE-RO-023", "Prosciutto crudo", "Prosciutto crudo", "Generic RO", "prosciuto jambon uscat", 235, 26.0, 0.5, 14.0, 5.0, 0, 1900],
  ["CORE-RO-024", "Bacon afumat (crud)", "Smoked bacon (raw)", "Generic RO", "kaizer costita bacon", 393, 13.7, 1.3, 37.0, 13.0, 0, 1250],
  ["CORE-RO-025", "Salam uscat (tip Sibiu)", "Dry salami", "Generic RO", "salam sibiu mezel", 440, 23.0, 1.0, 38.0, 15.0, 0, 1750],
  ["CORE-RO-026", "Crenvurști de pui", "Chicken frankfurters", "Generic RO", "crenvusti pui", 215, 13.0, 2.5, 17.0, 4.8, 0, 880],
  ["CORE-RO-027", "Pate de ficat de porc", "Pork liver pate", "Generic RO", "pateu ficat", 285, 11.5, 3.0, 25.0, 9.0, 0, 720],

  // ---- Pește & Fructe de mare (Fish & Seafood) ----
  ["CORE-RO-028", "Somon proaspăt (crud)", "Atlantic salmon (raw)", "Generic RO", "peste somon file", 208, 20.4, 0, 13.4, 3.1, 0, 59],
  ["CORE-RO-029", "Somon (la cuptor / grătar)", "Atlantic salmon (baked)", "Generic RO", "peste somon gatit", 206, 22.1, 0, 12.4, 2.5, 0, 61],
  ["CORE-RO-030", "Somon afumat", "Smoked salmon", "Generic RO", "peste somon afumat", 185, 22.0, 0, 10.5, 2.0, 0, 1100],
  ["CORE-RO-031", "Ton în suc propriu (scurs)", "Tuna in water (drained)", "Generic RO", "conserva ton apa", 116, 25.5, 0, 0.8, 0.2, 0, 320],
  ["CORE-RO-032", "Ton în ulei de măsline (scurs)", "Tuna in olive oil (drained)", "Generic RO", "conserva ton ulei", 198, 25.0, 0, 10.5, 1.8, 0, 360],
  ["CORE-RO-033", "Macrou proaspăt / la cuptor", "Mackerel", "Generic RO", "peste macrou", 205, 18.6, 0, 13.9, 3.3, 0, 90],
  ["CORE-RO-034", "Păstrăv (crud / la grătar)", "Trout", "Generic RO", "peste pastrav", 141, 20.5, 0, 6.2, 1.4, 0, 52],
  ["CORE-RO-035", "Cod file (crud)", "Cod fillet (raw)", "Generic RO", "peste cod alb slab", 82, 17.8, 0, 0.7, 0.1, 0, 54],
  ["CORE-RO-036", "Doradă (crudă / la grătar)", "Sea bream", "Generic RO", "peste dorada", 115, 20.0, 0, 3.5, 0.8, 0, 65],
  ["CORE-RO-037", "Creveți decorticați (cruzi / fierți)", "Shrimp (raw / boiled)", "Generic RO", "creveti fructe mare", 99, 24.0, 0.2, 0.3, 0.1, 0, 111],
  ["CORE-RO-038", "Sardine în ulei (scurse)", "Sardines in oil (drained)", "Generic RO", "conserva sardine", 208, 24.6, 0, 11.5, 1.5, 0, 307],

  // ---- Ouă & Lactate (Eggs & Dairy) ----
  ["CORE-RO-039", "Ou întreg de găină (crud / fiert)", "Whole egg (raw / boiled)", "Generic RO", "oua ou fiert gaina", 143, 12.6, 0.7, 9.5, 3.1, 0, 142],
  ["CORE-RO-040", "Albuș de ou", "Egg white", "Generic RO", "albus oua lichid", 52, 10.9, 0.7, 0.2, 0, 0, 166],
  ["CORE-RO-041", "Gălbenuș de ou", "Egg yolk", "Generic RO", "galbenus oua", 322, 15.9, 3.6, 26.5, 9.6, 0, 48],
  ["CORE-RO-042", "Lapte de vacă 1.5% grăsime", "Milk 1.5% fat", "Generic RO", "lapte semidegresat 1.5", 46, 3.3, 4.8, 1.5, 1.0, 0, 44],
  ["CORE-RO-043", "Lapte de vacă 3.5% grăsime", "Whole milk 3.5% fat", "Generic RO", "lapte integral 3.5", 64, 3.2, 4.7, 3.5, 2.2, 0, 44],
  ["CORE-RO-044", "Lapte degresat 0.1% grăsime", "Skim milk 0.1%", "Generic RO", "lapte degresat 0.1", 34, 3.4, 4.9, 0.1, 0.1, 0, 44],
  ["CORE-RO-045", "Iaurt simplu 2% grăsime", "Plain yogurt 2%", "Generic RO", "iaurt natural 2%", 56, 3.8, 4.5, 2.0, 1.3, 0, 50],
  ["CORE-RO-046", "Iaurt simplu 3.5% grăsime", "Plain yogurt 3.5%", "Generic RO", "iaurt natural 3.5%", 66, 3.5, 4.5, 3.5, 2.3, 0, 48],
  ["CORE-RO-047", "Iaurt grecesc 2% grăsime", "Greek yogurt 2%", "Generic RO", "iaurt grecesc 2% proteic", 73, 9.0, 4.0, 2.0, 1.3, 0, 40],
  ["CORE-RO-048", "Iaurt grecesc 10% grăsime", "Greek yogurt 10%", "Generic RO", "iaurt grecesc 10%", 128, 6.0, 4.0, 10.0, 6.5, 0, 40],
  ["CORE-RO-049", "Iaurt grecesc 0% grăsime", "Greek yogurt 0%", "Generic RO", "iaurt grecesc 0% degresat", 59, 10.2, 3.6, 0.4, 0.1, 0, 36],
  ["CORE-RO-050", "Skyr natural (0.2% grăsime)", "Plain Skyr", "Generic RO", "skyr iaurt islandez proteic", 63, 11.0, 4.0, 0.2, 0.1, 0, 40],
  ["CORE-RO-051", "Chefir 3.3% grăsime", "Kefir 3.3%", "Generic RO", "kefir chefir", 60, 3.2, 4.2, 3.3, 2.1, 0, 45],
  ["CORE-RO-052", "Sana 3.6% grăsime", "Sana cultured milk", "Generic RO", "sana lapte batut", 63, 3.2, 4.2, 3.6, 2.3, 0, 45],
  ["CORE-RO-053", "Lapte bătut 2%", "Buttermilk 2%", "Generic RO", "lapte batut", 48, 3.2, 4.2, 2.0, 1.3, 0, 45],
  ["CORE-RO-054", "Smântână 12% grăsime", "Sour cream 12%", "Generic RO", "smantana 12%", 138, 3.0, 3.8, 12.0, 7.8, 0, 40],
  ["CORE-RO-055", "Smântână 20% grăsime", "Sour cream 20%", "Generic RO", "smantana 20%", 206, 2.7, 3.5, 20.0, 13.0, 0, 38],
  ["CORE-RO-056", "Brânză de vaci slabă (0.2–1%)", "Low-fat quark / cottage", "Generic RO", "branza vaci slaba degresata", 72, 13.0, 3.5, 0.5, 0.3, 0, 40],
  ["CORE-RO-057", "Brânză de vaci semidegresată (2–5%)", "Semi-skimmed cottage / farmer cheese", "Generic RO", "branza vaci 2% 5% proaspata", 105, 13.5, 3.5, 4.0, 2.6, 0, 50],
  ["CORE-RO-058", "Brânză de vaci grasă (9%)", "Full-fat farmer cheese", "Generic RO", "branza vaci grasa", 150, 13.0, 3.2, 9.5, 6.0, 0, 50],
  ["CORE-RO-059", "Brânză Cottage (perlă, 4%)", "Cottage cheese 4%", "Generic RO", "cottage perle branza fagaras", 98, 11.5, 3.0, 4.3, 2.7, 0, 320],
  ["CORE-RO-060", "Brânză Cottage Light (2%)", "Cottage cheese light 2%", "Generic RO", "cottage light perle branza", 82, 12.0, 3.0, 2.2, 1.4, 0, 300],
  ["CORE-RO-061", "Ricotta", "Ricotta cheese", "Generic RO", "branza ricotta urda", 154, 10.5, 3.5, 11.0, 7.0, 0, 110],
  ["CORE-RO-062", "Urdă proaspătă", "Urda whey cheese", "Generic RO", "urda branza", 136, 14.0, 3.0, 7.5, 4.8, 0, 90],
  ["CORE-RO-063", "Mozzarella (bilă în saramură)", "Fresh mozzarella", "Generic RO", "mozzarella mozarella", 254, 18.5, 1.5, 19.5, 13.0, 0, 450],
  ["CORE-RO-064", "Mozzarella Light", "Light mozzarella", "Generic RO", "mozzarella light slaba", 163, 20.0, 1.5, 8.5, 5.5, 0, 450],
  ["CORE-RO-065", "Telemea de vacă", "Cow telemea cheese", "Generic RO", "telemea branza sarata vaca", 265, 17.0, 1.0, 21.5, 14.0, 0, 1150],
  ["CORE-RO-066", "Telemea de oaie", "Sheep telemea cheese", "Generic RO", "telemea oaie branza", 295, 18.5, 1.0, 24.0, 16.0, 0, 1200],
  ["CORE-RO-067", "Brânză Feta", "Feta cheese", "Generic RO", "feta branza greceasca", 264, 14.2, 4.1, 21.3, 14.9, 0, 1116],
  ["CORE-RO-068", "Cașcaval clasic", "Yellow kashkaval cheese", "Generic RO", "cascaval branza", 335, 24.0, 1.0, 26.0, 17.0, 0, 750],
  ["CORE-RO-069", "Parmezan ras (Parmigiano)", "Parmesan cheese", "Generic RO", "parmezan grana padano", 402, 35.8, 0.5, 28.4, 18.0, 0, 1529],
  ["CORE-RO-070", "Brânză Cheddar", "Cheddar cheese", "Generic RO", "cheddar cedar", 403, 24.9, 1.3, 33.1, 21.1, 0, 621],
  ["CORE-RO-071", "Cremă de brânză (tip Philadelphia)", "Cream cheese", "Generic RO", "crema branza philadelphia almette", 245, 5.8, 4.0, 23.0, 15.0, 0, 320],
  ["CORE-RO-072", "Cremă de brânză Light", "Light cream cheese", "Generic RO", "crema branza light philadelphia", 155, 7.5, 4.5, 12.0, 8.0, 0, 350],
  ["CORE-RO-073", "Unt 82% grăsime", "Butter 82% fat", "Generic RO", "unt 82%", 742, 0.6, 0.6, 82.0, 52.0, 0, 12],
  ["CORE-RO-074", "Lapte de migdale neîndulcit", "Unsweetened almond milk", "Generic RO", "bautura migdale vegetal", 15, 0.5, 0.3, 1.2, 0.1, 0.3, 55],
  ["CORE-RO-075", "Lapte de ovăz neîndulcit", "Unsweetened oat milk", "Generic RO", "bautura ovaz vegetal", 42, 0.6, 6.8, 1.4, 0.2, 0.8, 45],
  ["CORE-RO-076", "Lapte de soia neîndulcit", "Unsweetened soy milk", "Generic RO", "bautura soia vegetal", 33, 3.3, 0.5, 1.8, 0.3, 0.6, 35],

  // ---- Cereale, Orez, Paste & Pâine (Grains, Rice, Pasta & Bread) ----
  ["CORE-RO-077", "Fulgi de ovăz (cruzi)", "Rolled oats (dry)", "Generic RO", "ovaz fulgi cereale porridge", 379, 13.2, 67.7, 6.5, 1.2, 10.1, 6],
  ["CORE-RO-078", "Orez alb (crud)", "White rice (uncooked)", "Generic RO", "orez alb boabe crud", 360, 7.0, 79.0, 0.7, 0.2, 1.3, 5],
  ["CORE-RO-079", "Orez alb (fiert)", "White rice (cooked)", "Generic RO", "orez alb fiert gatit", 130, 2.7, 28.2, 0.3, 0.1, 0.4, 1],
  ["CORE-RO-080", "Orez Basmati (crud)", "Basmati rice (uncooked)", "Generic RO", "orez basmati crud", 356, 8.2, 78.0, 0.8, 0.2, 1.4, 4],
  ["CORE-RO-081", "Orez Basmati (fiert)", "Basmati rice (cooked)", "Generic RO", "orez basmati fiert gatit", 121, 3.0, 25.5, 0.4, 0.1, 0.4, 2],
  ["CORE-RO-082", "Orez brun integral (crud)", "Brown rice (uncooked)", "Generic RO", "orez brun integral crud", 367, 7.5, 76.2, 3.2, 0.6, 3.6, 5],
  ["CORE-RO-083", "Orez brun integral (fiert)", "Brown rice (cooked)", "Generic RO", "orez brun fiert", 123, 2.7, 25.6, 1.0, 0.2, 1.6, 4],
  ["CORE-RO-084", "Paste făinoase din grâu dur (crude)", "Durum wheat pasta (dry)", "Generic RO", "paste spaghete penne macaroane crude", 355, 12.5, 71.0, 1.5, 0.3, 3.0, 6],
  ["CORE-RO-085", "Paste făinoase (fierte)", "Cooked pasta", "Generic RO", "paste spaghete penne fierte", 157, 5.8, 30.9, 0.9, 0.2, 1.8, 1],
  ["CORE-RO-086", "Paste integrale (crude)", "Whole wheat pasta (dry)", "Generic RO", "paste integrale crude", 348, 13.5, 65.0, 2.5, 0.5, 7.5, 8],
  ["CORE-RO-087", "Paste integrale (fierte)", "Whole wheat pasta (cooked)", "Generic RO", "paste integrale fierte", 149, 5.5, 29.0, 0.9, 0.2, 3.9, 3],
  ["CORE-RO-088", "Cușcuș (crud)", "Couscous (dry)", "Generic RO", "cuscus couscous", 356, 12.5, 72.0, 1.5, 0.3, 4.0, 10],
  ["CORE-RO-089", "Cușcuș (fiert)", "Couscous (cooked)", "Generic RO", "cuscus fiert", 112, 3.8, 23.2, 0.2, 0, 1.4, 5],
  ["CORE-RO-090", "Quinoa (crudă)", "Quinoa (uncooked)", "Generic RO", "quinoa", 368, 14.1, 64.2, 6.1, 0.7, 7.0, 5],
  ["CORE-RO-091", "Quinoa (fiartă)", "Quinoa (cooked)", "Generic RO", "quinoa fiarta", 120, 4.4, 21.3, 1.9, 0.2, 2.8, 7],
  ["CORE-RO-092", "Hrișcă (crudă)", "Buckwheat (dry)", "Generic RO", "hrisca", 343, 13.3, 71.5, 3.4, 0.7, 10.0, 1],
  ["CORE-RO-093", "Bulgur (crud)", "Bulgur (dry)", "Generic RO", "bulgur", 342, 12.3, 75.9, 1.3, 0.2, 12.5, 17],
  ["CORE-RO-094", "Mălai (făină de porumb)", "Cornmeal / polenta dry", "Generic RO", "malai mamaliga porumb", 358, 7.5, 77.0, 1.8, 0.3, 4.0, 5],
  ["CORE-RO-095", "Mămăligă (fiartă)", "Polenta (cooked)", "Generic RO", "mamaliga fiarta", 78, 1.7, 16.5, 0.4, 0.1, 1.0, 150],
  ["CORE-RO-096", "Făină albă de grâu", "All-purpose white flour", "Generic RO", "faina alba grau", 364, 10.3, 76.3, 1.0, 0.2, 2.7, 2],
  ["CORE-RO-097", "Pâine albă", "White bread", "Generic RO", "paine alba franzela", 265, 8.5, 50.0, 2.5, 0.5, 2.5, 490],
  ["CORE-RO-098", "Pâine integrală / neagră", "Whole wheat bread", "Generic RO", "paine integrala neagra", 247, 10.0, 43.0, 3.2, 0.6, 6.5, 450],
  ["CORE-RO-099", "Pâine de secară", "Rye bread", "Generic RO", "paine secara", 250, 8.5, 48.0, 2.5, 0.4, 6.0, 520],
  ["CORE-RO-100", "Pâine cu maia", "Sourdough bread", "Generic RO", "paine maia artizanala", 258, 9.0, 51.0, 1.5, 0.3, 3.2, 480],
  ["CORE-RO-101", "Pâine toast integrală", "Whole wheat toast bread", "Generic RO", "paine toast feliata", 252, 9.5, 44.0, 3.5, 0.7, 5.5, 460],
  ["CORE-RO-102", "Lipie / Tortilla de grâu", "Wheat tortilla wrap", "Generic RO", "lipie tortilla wrap shaorma", 304, 8.0, 51.0, 7.2, 2.5, 3.0, 620],
  ["CORE-RO-103", "Rondele de orez expandat", "Puffed rice cakes", "Generic RO", "rondele orez expandat", 387, 8.0, 81.5, 2.8, 0.6, 4.0, 120],
  ["CORE-RO-104", "Biscuiți digestivi", "Digestive biscuits", "Generic RO", "biscuiti digestivi", 475, 7.0, 65.0, 20.5, 9.5, 4.5, 480],
  ["CORE-RO-105", "Granola / Musli crocant", "Crunchy granola", "Generic RO", "granola musli cereale", 450, 9.5, 62.0, 17.5, 4.5, 7.5, 120],
  ["CORE-RO-106", "Covrig cu susan", "Sesame pretzel / bagel", "Generic RO", "covrig susan patiserie", 285, 9.0, 55.0, 3.2, 0.6, 2.8, 560],

  // ---- Legume & Leguminoase (Vegetables & Legumes) ----
  ["CORE-RO-107", "Cartofi albi (cruzi)", "White potatoes (raw)", "Generic RO", "cartof cartofi cruzi", 77, 2.0, 17.5, 0.1, 0, 2.2, 6],
  ["CORE-RO-108", "Cartofi fierți / copți", "Boiled / baked potatoes", "Generic RO", "cartofi fierti copti natur", 87, 1.9, 20.1, 0.1, 0, 1.8, 5],
  ["CORE-RO-109", "Piure de cartofi (cu lapte și unt)", "Mashed potatoes", "Generic RO", "piure cartofi", 113, 2.0, 15.5, 4.7, 2.5, 1.5, 310],
  ["CORE-RO-110", "Cartofi dulci (cruzi)", "Sweet potatoes (raw)", "Generic RO", "cartof dulce", 86, 1.6, 20.1, 0.1, 0, 3.0, 55],
  ["CORE-RO-111", "Cartofi dulci (copți)", "Baked sweet potatoes", "Generic RO", "cartofi dulci copti cuptor", 90, 2.0, 20.7, 0.2, 0, 3.3, 36],
  ["CORE-RO-112", "Roșii proaspete", "Tomatoes", "Generic RO", "rosii rosie tomate", 18, 0.9, 3.9, 0.2, 0, 1.2, 5],
  ["CORE-RO-113", "Roșii cherry", "Cherry tomatoes", "Generic RO", "rosii cherry", 21, 0.9, 4.5, 0.2, 0, 1.2, 5],
  ["CORE-RO-114", "Castraveți proaspeți", "Cucumber", "Generic RO", "castravete castraveti", 15, 0.7, 3.6, 0.1, 0, 0.5, 2],
  ["CORE-RO-115", "Ardei gras / Kapia", "Bell pepper", "Generic RO", "ardei gras kapia rosu galben", 31, 1.0, 6.0, 0.3, 0, 2.1, 4],
  ["CORE-RO-116", "Ceapă galbenă / roșie", "Onion", "Generic RO", "ceapa galbena rosie", 40, 1.1, 9.3, 0.1, 0, 1.7, 4],
  ["CORE-RO-117", "Usturoi", "Garlic", "Generic RO", "usturoi", 149, 6.4, 33.1, 0.5, 0.1, 2.1, 17],
  ["CORE-RO-118", "Morcov", "Carrot", "Generic RO", "morcovi morcov", 41, 0.9, 9.6, 0.2, 0, 2.8, 69],
  ["CORE-RO-119", "Broccoli", "Broccoli", "Generic RO", "brocoli broccoli", 34, 2.8, 6.6, 0.4, 0.1, 2.6, 33],
  ["CORE-RO-120", "Conopidă", "Cauliflower", "Generic RO", "conopida", 25, 1.9, 5.0, 0.3, 0.1, 2.0, 30],
  ["CORE-RO-121", "Dovlecel (Zucchini)", "Zucchini", "Generic RO", "dovlecel dovlecei zucchini", 17, 1.2, 3.1, 0.3, 0.1, 1.0, 8],
  ["CORE-RO-122", "Vinete (crude)", "Eggplant (raw)", "Generic RO", "vanata vinete", 25, 1.0, 5.9, 0.2, 0, 3.0, 2],
  ["CORE-RO-123", "Spanac proaspăt", "Fresh spinach", "Generic RO", "spanac baby spinach", 23, 2.9, 3.6, 0.4, 0.1, 2.2, 79],
  ["CORE-RO-124", "Salată verde / Iceberg", "Lettuce / Iceberg", "Generic RO", "salata verde iceberg", 15, 1.2, 2.9, 0.2, 0, 1.3, 18],
  ["CORE-RO-125", "Rucola", "Arugula / Rocket", "Generic RO", "rucola salata", 25, 2.6, 3.7, 0.7, 0.1, 1.6, 27],
  ["CORE-RO-126", "Varză albă proaspătă", "White cabbage", "Generic RO", "varza alba", 25, 1.3, 5.8, 0.1, 0, 2.5, 18],
  ["CORE-RO-127", "Varză murată", "Sauerkraut", "Generic RO", "varza murata acra", 19, 0.9, 4.3, 0.1, 0, 2.9, 661],
  ["CORE-RO-128", "Ciuperci Champignon", "Button mushrooms", "Generic RO", "ciuperci champignon", 22, 3.1, 3.3, 0.3, 0.1, 1.0, 5],
  ["CORE-RO-129", "Fasole verde (păstăi)", "Green beans", "Generic RO", "fasole verde pastai", 31, 1.8, 7.0, 0.2, 0, 2.7, 6],
  ["CORE-RO-130", "Mazăre verde (fiartă / congelată)", "Green peas", "Generic RO", "mazare verde", 81, 5.4, 14.5, 0.4, 0.1, 5.1, 5],
  ["CORE-RO-131", "Porumb dulce (conservă, scurs)", "Sweet corn (canned)", "Generic RO", "porumb dulce conserva", 86, 3.2, 18.7, 1.2, 0.2, 2.4, 210],
  ["CORE-RO-132", "Sfeclă roșie (fiartă / coaptă)", "Beetroot (cooked)", "Generic RO", "sfecla rosie", 44, 1.7, 10.0, 0.2, 0, 2.0, 77],
  ["CORE-RO-133", "Avocado", "Avocado", "Generic RO", "avocado guacamole", 160, 2.0, 8.5, 14.7, 2.1, 6.7, 7],
  ["CORE-RO-134", "Măsline negre (fără sâmburi)", "Black olives", "Generic RO", "masline negre", 145, 1.0, 3.8, 15.0, 2.0, 3.2, 735],
  ["CORE-RO-135", "Linte roșie / verde (crudă)", "Lentils (dry)", "Generic RO", "linte rosie verde cruda", 352, 24.6, 63.4, 1.1, 0.2, 10.7, 6],
  ["CORE-RO-136", "Linte (fiartă)", "Lentils (cooked)", "Generic RO", "linte fiarta", 116, 9.0, 20.1, 0.4, 0.1, 7.9, 2],
  ["CORE-RO-137", "Năut (fiert / conservă scurs)", "Chickpeas (cooked / canned)", "Generic RO", "naut conserva fiert", 164, 8.9, 27.4, 2.6, 0.3, 7.6, 220],
  ["CORE-RO-138", "Fasole boabe albă / roșie (fiartă / conservă)", "Kidney / white beans (cooked)", "Generic RO", "fasole boabe rosie alba conserva", 127, 8.7, 22.8, 0.5, 0.1, 6.4, 190],
  ["CORE-RO-139", "Humus clasic", "Classic hummus", "Generic RO", "humus hummus naut", 215, 7.5, 15.0, 13.5, 2.0, 5.5, 380],
  ["CORE-RO-140", "Tofu simplu (ferm)", "Firm tofu", "Generic RO", "tofu soia vegan", 125, 13.0, 2.0, 7.2, 1.1, 1.2, 14],
  ["CORE-RO-141", "Edamame (boabe soia verzi)", "Edamame", "Generic RO", "edamame soia", 121, 11.9, 8.9, 5.2, 0.6, 5.2, 6],

  // ---- Fructe (Fruits) ----
  ["CORE-RO-142", "Banană", "Banana", "Generic RO", "banana banane", 89, 1.1, 22.8, 0.3, 0.1, 2.6, 1],
  ["CORE-RO-143", "Măr", "Apple", "Generic RO", "mar mere", 52, 0.3, 13.8, 0.2, 0, 2.4, 1],
  ["CORE-RO-144", "Portocală", "Orange", "Generic RO", "portocala portocale", 47, 0.9, 11.8, 0.1, 0, 2.4, 0],
  ["CORE-RO-145", "Mandarină / Clementină", "Mandarin / Clementine", "Generic RO", "mandarina clementina", 53, 0.8, 13.3, 0.3, 0, 1.8, 2],
  ["CORE-RO-146", "Căpșuni", "Strawberries", "Generic RO", "capsuni capsune", 32, 0.7, 7.7, 0.3, 0, 2.0, 1],
  ["CORE-RO-147", "Afine", "Blueberries", "Generic RO", "afine fructe padure", 57, 0.7, 14.5, 0.3, 0, 2.4, 1],
  ["CORE-RO-148", "Zmeură", "Raspberries", "Generic RO", "zmeura fructe padure", 52, 1.2, 11.9, 0.7, 0, 6.5, 1],
  ["CORE-RO-149", "Cireșe", "Cherries", "Generic RO", "cirese", 63, 1.1, 16.0, 0.2, 0, 2.1, 0],
  ["CORE-RO-150", "Piersică / Nectarină", "Peach / Nectarine", "Generic RO", "piersica nectarina", 42, 1.0, 10.0, 0.3, 0, 1.6, 0],
  ["CORE-RO-151", "Struguri", "Grapes", "Generic RO", "struguri", 69, 0.7, 18.1, 0.2, 0.1, 0.9, 2],
  ["CORE-RO-152", "Pepene roșu (lebeniță)", "Watermelon", "Generic RO", "pepene rosu lubenita", 30, 0.6, 7.6, 0.2, 0, 0.4, 1],
  ["CORE-RO-153", "Pepene galben", "Cantaloupe melon", "Generic RO", "pepene galben", 34, 0.8, 8.2, 0.2, 0, 0.9, 16],
  ["CORE-RO-154", "Kiwi", "Kiwi", "Generic RO", "kiwi", 61, 1.1, 14.7, 0.5, 0, 3.0, 3],
  ["CORE-RO-155", "Ananas proaspăt", "Fresh pineapple", "Generic RO", "ananas", 50, 0.5, 13.1, 0.1, 0, 1.4, 1],
  ["CORE-RO-156", "Mango", "Mango", "Generic RO", "mango", 60, 0.8, 15.0, 0.4, 0.1, 1.6, 1],
  ["CORE-RO-157", "Pară", "Pear", "Generic RO", "para pere", 57, 0.4, 15.2, 0.1, 0, 3.1, 1],
  ["CORE-RO-158", "Prune", "Plums", "Generic RO", "pruna prune", 46, 0.7, 11.4, 0.3, 0, 1.4, 0],
  ["CORE-RO-159", "Rodie (semințe)", "Pomegranate seeds", "Generic RO", "rodie", 83, 1.7, 18.7, 1.2, 0.1, 4.0, 3],
  ["CORE-RO-160", "Curmale uscate", "Dried dates", "Generic RO", "curmale", 282, 2.5, 75.0, 0.4, 0, 8.0, 2],
  ["CORE-RO-161", "Stafide", "Raisins", "Generic RO", "stafide", 299, 3.1, 79.2, 0.5, 0.1, 3.7, 11],

  // ---- Nuci, Semințe, Grăsimi, Sosuri & Dulciuri ----
  ["CORE-RO-162", "Migdale crude", "Raw almonds", "Generic RO", "migdale nuci", 579, 21.2, 21.6, 49.9, 3.8, 12.5, 1],
  ["CORE-RO-163", "Miez de nucă", "Walnuts", "Generic RO", "nuci miez nuca", 654, 15.2, 13.7, 65.2, 6.1, 6.7, 2],
  ["CORE-RO-164", "Caju", "Cashews", "Generic RO", "caju nuci", 553, 18.2, 30.2, 43.9, 7.8, 3.3, 12],
  ["CORE-RO-165", "Alune de pădure", "Hazelnuts", "Generic RO", "alune padure", 628, 15.0, 16.7, 60.8, 4.5, 9.7, 0],
  ["CORE-RO-166", "Fistic (miez)", "Pistachios", "Generic RO", "fistic", 560, 20.2, 27.2, 45.3, 5.9, 10.6, 1],
  ["CORE-RO-167", "Arahide prăjite", "Roasted peanuts", "Generic RO", "arahide alune", 585, 23.7, 21.5, 49.7, 6.9, 8.0, 18],
  ["CORE-RO-168", "Unt de arahide 100%", "100% Peanut butter", "Generic RO", "unt arahide peanut butter", 598, 25.0, 16.0, 50.0, 7.5, 8.0, 10],
  ["CORE-RO-169", "Unt de migdale 100%", "100% Almond butter", "Generic RO", "unt migdale", 614, 21.0, 19.0, 55.5, 4.2, 10.3, 7],
  ["CORE-RO-170", "Semințe de chia", "Chia seeds", "Generic RO", "seminte chia", 486, 16.5, 42.1, 30.7, 3.3, 34.4, 16],
  ["CORE-RO-171", "Semințe de in", "Flaxseeds", "Generic RO", "seminte in", 534, 18.3, 28.9, 42.2, 3.7, 27.3, 30],
  ["CORE-RO-172", "Semințe de dovleac (miez)", "Pumpkin seeds", "Generic RO", "seminte dovleac", 559, 30.2, 10.7, 49.0, 8.7, 6.0, 7],
  ["CORE-RO-173", "Semințe de floarea-soarelui (miez)", "Sunflower seeds", "Generic RO", "seminte floarea soarelui", 584, 20.8, 20.0, 51.5, 4.5, 8.6, 9],
  ["CORE-RO-174", "Tahini (pastă de susan)", "Tahini", "Generic RO", "tahini pasta susan", 595, 17.0, 21.2, 53.8, 7.5, 9.3, 115],
  ["CORE-RO-175", "Ulei de măsline extravirgin", "Extra virgin olive oil", "Generic RO", "ulei masline", 884, 0, 0, 100, 13.8, 0, 2],
  ["CORE-RO-176", "Ulei de floarea-soarelui", "Sunflower oil", "Generic RO", "ulei floarea soarelui", 884, 0, 0, 100, 10.3, 0, 0],
  ["CORE-RO-177", "Ulei de cocos", "Coconut oil", "Generic RO", "ulei cocos", 862, 0, 0, 100, 82.5, 0, 0],
  ["CORE-RO-178", "Maioneză clasică", "Mayonnaise", "Generic RO", "maioneza sos", 680, 1.0, 2.5, 74.0, 11.0, 0, 580],
  ["CORE-RO-179", "Ketchup", "Ketchup", "Generic RO", "ketchup sos rosii", 112, 1.3, 25.8, 0.2, 0, 0.3, 907],
  ["CORE-RO-180", "Muștar clasic", "Mustard", "Generic RO", "mustar", 92, 4.5, 7.5, 4.5, 0.3, 3.0, 1100],
  ["CORE-RO-181", "Sos de soia", "Soy sauce", "Generic RO", "sos soia", 53, 8.1, 4.9, 0.1, 0, 0.8, 5493],
  ["CORE-RO-182", "Passata / Suc de roșii", "Tomato passata", "Generic RO", "passata sos rosii bulion", 32, 1.5, 5.5, 0.2, 0, 1.5, 180],
  ["CORE-RO-183", "Sos Pesto verde (Genovese)", "Green pesto sauce", "Generic RO", "pesto busuioc", 420, 4.5, 6.0, 42.0, 6.5, 2.0, 850],
  ["CORE-RO-184", "Miere de albine", "Honey", "Generic RO", "miere albine", 304, 0.3, 82.4, 0, 0, 0.2, 4],
  ["CORE-RO-185", "Zahăr alb", "White sugar", "Generic RO", "zahar", 387, 0, 100, 0, 0, 0, 1],
  ["CORE-RO-186", "Dulceață / Gem de fructe", "Fruit jam", "Generic RO", "gem dulceata", 250, 0.4, 61.0, 0.1, 0, 1.2, 15],
  ["CORE-RO-187", "Ciocolată neagră 70%", "Dark chocolate 70%", "Generic RO", "ciocolata neagra 70", 598, 7.8, 45.9, 42.6, 24.5, 10.9, 20],
  ["CORE-RO-188", "Ciocolată neagră 85%", "Dark chocolate 85%", "Generic RO", "ciocolata neagra 85", 592, 10.0, 22.0, 48.0, 29.0, 14.0, 20],
  ["CORE-RO-189", "Ciocolată cu lapte", "Milk chocolate", "Generic RO", "ciocolata lapte", 535, 7.6, 59.4, 29.7, 18.5, 3.4, 79],

  // ---- Suplimente & Fitness ----
  ["CORE-RO-190", "Proteină Whey Concentrat (pudră)", "Whey protein concentrate", "Generic RO", "proteina whey zer pudra shake", 395, 78.0, 7.5, 6.0, 3.5, 1.0, 220],
  ["CORE-RO-191", "Proteină Whey Izolat (pudră)", "Whey protein isolate", "Generic RO", "proteina whey izolat iso zer", 372, 87.0, 2.5, 1.5, 0.8, 0.5, 200],
  ["CORE-RO-192", "Proteină Cazeină (pudră)", "Casein protein powder", "Generic RO", "cazeina proteina", 365, 78.0, 6.0, 2.5, 1.5, 1.0, 250],
  ["CORE-RO-193", "Proteină Vegană (mazăre / orez)", "Vegan protein powder", "Generic RO", "proteina vegana mazare orez", 380, 74.0, 7.0, 6.0, 1.2, 5.0, 450],
  ["CORE-RO-194", "Baton proteic (mediu)", "Protein bar (average)", "Generic RO", "baton proteic protein bar", 365, 33.0, 34.0, 12.0, 5.5, 8.0, 280],

  // ---- Mâncăruri românești & uzuale gătite ----
  ["CORE-RO-195", "Ciorbă de pui (cu legume)", "Chicken vegetable sour soup", "Mâncare RO", "ciorba pui supa", 48, 4.5, 4.0, 1.5, 0.4, 0.8, 340],
  ["CORE-RO-196", "Ciorbă de văcuță", "Beef vegetable sour soup", "Mâncare RO", "ciorba vacuta vita", 56, 5.2, 4.5, 1.8, 0.7, 0.9, 360],
  ["CORE-RO-197", "Ciorbă de burtă", "Tripe sour soup", "Mâncare RO", "ciorba burta smantana", 95, 6.5, 2.5, 6.5, 3.2, 0.2, 420],
  ["CORE-RO-198", "Ciorbă de perișoare", "Meatball sour soup", "Mâncare RO", "ciorba perisoare", 64, 4.8, 5.0, 2.7, 1.0, 0.7, 370],
  ["CORE-RO-199", "Supă de pui cu tăiței", "Chicken noodle soup", "Mâncare RO", "supa pui taitei", 45, 3.8, 5.2, 1.0, 0.3, 0.4, 320],
  ["CORE-RO-200", "Sarmale în foi de varză (cu porc)", "Stuffed cabbage rolls (pork)", "Mâncare RO", "sarmale varza porc orez", 152, 7.8, 9.5, 9.2, 3.4, 1.8, 520],
  ["CORE-RO-201", "Ardei umpluți (cu carne și orez)", "Stuffed bell peppers", "Mâncare RO", "ardei umpluti carne orez", 118, 7.2, 9.8, 5.5, 2.0, 1.5, 390],
  ["CORE-RO-202", "Mici la grătar (mititei)", "Grilled mici / mititei", "Mâncare RO", "mici mititei gratar", 268, 16.5, 1.5, 21.8, 8.5, 0.3, 780],
  ["CORE-RO-203", "Șnițel de pui (prăjit)", "Fried chicken schnitzel", "Mâncare RO", "snitel pui pane", 242, 19.5, 13.0, 12.2, 2.2, 0.8, 420],
  ["CORE-RO-204", "Pilaf de pui", "Chicken rice pilaf", "Mâncare RO", "pilaf pui orez", 142, 9.2, 17.5, 3.8, 1.0, 0.9, 340],
  ["CORE-RO-205", "Tocăniță de pui", "Chicken stew", "Mâncare RO", "tocanita pui", 115, 12.5, 5.0, 4.8, 1.2, 1.0, 380],
  ["CORE-RO-206", "Iahnie de fasole", "Romanian bean stew", "Mâncare RO", "iahnie fasole boabe", 128, 6.5, 18.0, 3.2, 0.5, 5.5, 410],
  ["CORE-RO-207", "Fasole bătută", "Mashed white beans dip", "Mâncare RO", "fasole batuta frecata", 148, 6.2, 16.5, 6.2, 0.8, 5.2, 420],
  ["CORE-RO-208", "Salată de vinete (cu ulei)", "Roasted eggplant salad", "Mâncare RO", "salata vinete", 122, 1.2, 5.5, 10.5, 1.3, 2.8, 280],
  ["CORE-RO-209", "Salată de boeuf (cu maioneză)", "Beef & vegetable mayo salad", "Mâncare RO", "salata boeuf beuf", 195, 6.5, 11.5, 13.8, 2.4, 1.8, 450],
  ["CORE-RO-210", "Zacuscă de vinete", "Zacusca vegetable spread", "Mâncare RO", "zacusca vinete ardei", 112, 1.5, 9.0, 7.5, 1.0, 2.5, 410],
  ["CORE-RO-211", "Omletă simplă (2–3 ouă cu puțin ulei)", "Plain omelette", "Mâncare RO", "omleta oua", 168, 11.5, 1.0, 13.2, 3.8, 0, 280],
  ["CORE-RO-212", "Clătite simple (foi)", "Plain crepes / pancakes", "Mâncare RO", "clatite foi", 218, 6.5, 29.0, 8.2, 2.5, 1.0, 240],
  ["CORE-RO-213", "Pizza Margherita", "Pizza Margherita", "Mâncare RO", "pizza margherita", 252, 10.5, 32.0, 9.0, 4.2, 2.2, 560],
  ["CORE-RO-214", "Pizza Diavola / Pepperoni", "Pizza Pepperoni", "Mâncare RO", "pizza diavola pepperoni salam", 278, 12.0, 30.0, 12.0, 5.5, 2.0, 680],
  ["CORE-RO-215", "Shaorma de pui la lipie", "Chicken shawarma wrap", "Mâncare RO", "shaorma saorma pui lipie", 215, 11.5, 20.5, 9.5, 2.2, 2.0, 540],
  ["CORE-RO-216", "Burger de vită (complet)", "Beef burger", "Mâncare RO", "burger vita cheeseburger", 258, 14.0, 23.0, 12.2, 4.8, 1.5, 520],
  ["CORE-RO-217", "Cartofi prăjiți", "French fries", "Mâncare RO", "cartofi prajiti pai", 312, 3.4, 41.4, 14.7, 2.3, 3.8, 210],

  // ---- Produse populare supermarket RO (Lidl / Kaufland / Mega / Auchan) ----
  ["CORE-RO-218", "Brânză de vaci 2% Pilos", "Pilos Quark 2%", "Pilos", "pilos lidl branza vaci 2%", 82, 12.5, 3.8, 2.0, 1.3, 0, 45],
  ["CORE-RO-219", "Brânză de vaci 5% Pilos", "Pilos Quark 5%", "Pilos", "pilos lidl branza vaci 5%", 112, 12.2, 3.6, 5.0, 3.2, 0, 45],
  ["CORE-RO-220", "Brânză Cottage 4% Pilos", "Pilos Cottage Cheese 4%", "Pilos", "pilos lidl cottage perle", 97, 11.0, 2.8, 4.5, 2.9, 0, 320],
  ["CORE-RO-221", "Iaurt grecesc 2% Pilos", "Pilos Greek Yogurt 2%", "Pilos", "pilos lidl iaurt grecesc 2%", 72, 9.0, 4.2, 2.0, 1.3, 0, 45],
  ["CORE-RO-222", "Iaurt grecesc 10% Pilos", "Pilos Greek Yogurt 10%", "Pilos", "pilos lidl iaurt grecesc 10%", 128, 5.6, 4.0, 10.0, 6.6, 0, 40],
  ["CORE-RO-223", "Skyr natural Milbona (Lidl)", "Milbona Plain Skyr", "Milbona", "milbona lidl skyr proteic", 62, 11.0, 4.0, 0.2, 0.1, 0, 40],
  ["CORE-RO-224", "High Protein Pudding ciocolată / vanilie Milbona", "Milbona High Protein Pudding", "Milbona", "milbona lidl budinca proteica high protein", 76, 10.0, 5.2, 1.5, 1.0, 0.5, 65],
  ["CORE-RO-225", "High Protein Drink Milbona (Lidl)", "Milbona High Protein Drink", "Milbona", "milbona lidl bautura proteica shake", 60, 10.0, 4.5, 0.2, 0.1, 0.2, 60],
  ["CORE-RO-226", "Iaurt grecesc 2% Olympus", "Olympus Greek Yogurt 2%", "Olympus", "olympus iaurt grecesc 2%", 73, 9.0, 4.0, 2.0, 1.4, 0, 40],
  ["CORE-RO-227", "Iaurt grecesc 10% Olympus", "Olympus Greek Yogurt 10%", "Olympus", "olympus iaurt grecesc 10%", 126, 5.6, 3.8, 10.0, 6.8, 0, 40],
  ["CORE-RO-228", "Lapte 1.5% Zuzu", "Zuzu Milk 1.5%", "Zuzu", "zuzu lapte 1.5%", 45, 3.2, 4.6, 1.5, 1.0, 0, 44],
  ["CORE-RO-229", "Lapte 3.5% Zuzu", "Zuzu Milk 3.5%", "Zuzu", "zuzu lapte 3.5%", 63, 3.2, 4.6, 3.5, 2.2, 0, 44],
  ["CORE-RO-230", "Chefir 3.3% Napolact", "Napolact Kefir", "Napolact", "napolact chefir kefir", 59, 3.2, 4.1, 3.3, 2.1, 0, 45],
  ["CORE-RO-231", "Cașcaval Clasic Hochland", "Hochland Classic Kashkaval", "Hochland", "hochland cascaval clasic", 342, 23.0, 0.8, 27.5, 18.0, 0, 760],
  ["CORE-RO-232", "Fulgi de ovăz SanoVita", "SanoVita Rolled Oats", "SanoVita", "sanovita fulgi ovaz", 374, 13.5, 60.0, 7.0, 1.3, 10.0, 5],
  ["CORE-RO-233", "Ton în suc propriu Rio Mare", "Rio Mare Tuna in Brine", "Rio Mare", "rio mare ton suc propriu apa", 107, 25.0, 0, 0.8, 0.2, 0, 440],
  ["CORE-RO-234", "Paste Barilla (grâu dur, crude)", "Barilla Durum Wheat Pasta (dry)", "Barilla", "barilla paste spaghete penne", 359, 12.5, 71.2, 2.0, 0.5, 3.0, 5],
  ["CORE-RO-235", "Băutură de migdale fără zahăr Alpro", "Alpro Almond Unsweetened", "Alpro", "alpro lapte migdale fara zahar", 13, 0.4, 0, 1.1, 0.1, 0.4, 56],
  ["CORE-RO-236", "Băutură de ovăz fără zahăr Alpro", "Alpro Oat Unsweetened", "Alpro", "alpro lapte ovaz fara zahar", 40, 0.3, 6.7, 1.5, 0.2, 0.8, 44],
];

export const CORE_FOODS: readonly CoreFood[] = RAW_CORE_FOODS.map(
  ([code, nameRo, nameEn, brand, aliases, kcal, protein, carbs, fat, satFat, fiber, sodiumMg]) => ({
    code,
    nameRo,
    nameEn,
    brand,
    aliases,
    kcalPer100g: kcal,
    proteinPer100g: protein,
    carbsPer100g: carbs,
    fatPer100g: fat,
    saturatedFatPer100g: satFat,
    fiberPer100g: fiber,
    sodiumMgPer100g: sodiumMg,
  }),
);

interface IndexedCoreFood {
  food: CoreFood;
  codeNorm: string;
  nameRoNorm: string;
  nameEnNorm: string;
  haystack: string;
}

const INDEXED_CORE_FOODS: readonly IndexedCoreFood[] = CORE_FOODS.map((food) => {
  const nameRoNorm = normalizeFoodText(food.nameRo);
  const nameEnNorm = normalizeFoodText(food.nameEn);
  const brandNorm = normalizeFoodText(food.brand);
  const aliasesNorm = normalizeFoodText(food.aliases);
  return {
    food,
    codeNorm: food.code.toLowerCase(),
    nameRoNorm,
    nameEnNorm,
    haystack: `${nameRoNorm} ${nameEnNorm} ${brandNorm} ${aliasesNorm}`,
  };
});

/**
 * Accent-insensitive multi-word search over the curated Core RO catalog.
 * Every query word must match (in any order) against nameRo, nameEn, brand, or aliases.
 */
export function searchCoreFoods(query: string, limit = 15): CoreFood[] {
  const normalized = normalizeFoodText(query);
  if (normalized.length < 2) return [];
  const words = normalized.split(" ").filter(Boolean).slice(0, 5);
  if (words.length === 0) return [];

  const matches: Array<{ item: IndexedCoreFood; rank: number }> = [];
  for (const item of INDEXED_CORE_FOODS) {
    if (item.codeNorm === normalized) {
      matches.push({ item, rank: 0 });
      continue;
    }
    if (!words.every((w) => item.haystack.includes(w))) continue;
    let rank = 3;
    if (item.nameRoNorm.startsWith(normalized) || item.nameEnNorm.startsWith(normalized)) {
      rank = 1;
    } else if (item.nameRoNorm.startsWith(words[0]!) || item.nameEnNorm.startsWith(words[0]!)) {
      rank = 2;
    }
    matches.push({ item, rank });
  }

  matches.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.item.nameRoNorm.length !== b.item.nameRoNorm.length) {
      return a.item.nameRoNorm.length - b.item.nameRoNorm.length;
    }
    return a.item.nameRoNorm.localeCompare(b.item.nameRoNorm);
  });

  return matches.slice(0, limit).map((m) => m.item.food);
}
