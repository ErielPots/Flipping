// Datos de la obra y cuentas que usan todas las pantallas.
export type Currency = "ARS" | "USD";
export type Category = { id: string; name: string; archived: boolean; subcategoryIds?: string[] };
export type Subcategory = Category;
export type ExpenseKind = "manual" | "approved" | "additional";
export type Expense = {
  id: string;
  date: string;
  description: string;
  categoryId: string;
  subcategoryId: string;
  responsible: string;
  amount: number;
  currency: Currency;
  rate: number;
  kind: ExpenseKind;
  budgetGroupId?: string;
};
export type Payment = {
  id: string;
  expenseId: string;
  date: string;
  description: string;
  amount: number;
  currency: Currency;
  rate: number;
};
export type ProgressItem = { id: string; categoryId: string; subcategoryId: string; percent: number };
export type BudgetOffer = {
  id: string;
  supplier: string;
  date: string;
  description: string;
  amount: number;
  currency: Currency;
  rate: number;
};
export type BudgetGroup = {
  id: string;
  name: string;
  categoryId: string;
  subcategoryId: string;
  offers: BudgetOffer[];
  approvedOfferId?: string;
};
// Partida del presupuesto general de la obra (lo que se piensa gastar por rubro y tipo).
export type BudgetItem = {
  id: string;
  categoryId: string;
  subcategoryId: string;
  description: string;
  amount: number;
  currency: Currency;
  rate: number;
  comparisonId?: string;
};
// Algo que se puede pagar (hoy, una línea del presupuesto).
export type Payable = { id: string; amount: number; currency: Currency; description: string; responsible?: string };
export type InvestorContribution = { id: string; date: string; amount: number; currency?: Currency; rate?: number };
export type Investor = {
  id: string;
  name: string;
  profitUsd: number;
  profitAmount?: number;
  profitCurrency?: Currency;
  profitRate?: number;
  contributions: InvestorContribution[];
};
export type InvestmentPlan = {
  propertyValueUsd: number;
  propertyCommissionPercent: number;
  ownCapitalUsd: number;
  ownCapitalManual: boolean;
  remodelBudgetUsd: number;
  projectedSalePriceUsd: number;
  purchaseDate: string;
  projectedSaleDate: string;
};
export type PlanField = "property" | "remodel" | "sale" | "own";
export type ExchangeRateRecord = { date: string; rate: number; source: string };
export type AppState = {
  catalogVersion?: number;
  categories: Category[];
  subcategories: Subcategory[];
  expenses: Expense[];
  payments: Payment[];
  progress: ProgressItem[];
  budgetGroups: BudgetGroup[];
  budgetItems?: BudgetItem[];
  investors: Investor[];
  investmentPlan: InvestmentPlan;
  exchangeRateHistory?: ExchangeRateRecord[];
};
export const emptyInvestmentPlan: InvestmentPlan = {
  propertyValueUsd: 0,
  propertyCommissionPercent: 3,
  ownCapitalUsd: 0,
  ownCapitalManual: false,
  remodelBudgetUsd: 0,
  projectedSalePriceUsd: 0,
  purchaseDate: "",
  projectedSaleDate: "",
};

export const defaultSubcategories: Subcategory[] = [
  { id: "sub-mano-obra", name: "Mano de obra", archived: false },
  { id: "sub-materiales", name: "Materiales", archived: false },
  { id: "sub-mano-obra-materiales", name: "Mano de obra y materiales", archived: false },
  { id: "sub-adicionales", name: "Adicionales", archived: false },
];

export const defaultCategories: Category[] = [
  { id: "cat-contratista", name: "Contratista", archived: false, subcategoryIds: ["sub-mano-obra", "sub-materiales", "sub-adicionales"] },
  { id: "cat-electricista", name: "Electricista", archived: false, subcategoryIds: ["sub-mano-obra", "sub-materiales"] },
  { id: "cat-plomeria", name: "Plomería", archived: false, subcategoryIds: ["sub-mano-obra", "sub-materiales"] },
  { id: "cat-pintor", name: "Pintor", archived: false, subcategoryIds: ["sub-mano-obra", "sub-materiales"] },
  { id: "cat-colocador-pisos", name: "Colocador de pisos", archived: false, subcategoryIds: ["sub-mano-obra", "sub-materiales"] },
  { id: "cat-zinguero", name: "Zinguero", archived: false, subcategoryIds: [] },
  { id: "cat-muebles-cocina", name: "Muebles de cocina", archived: false, subcategoryIds: [] },
  { id: "cat-placares", name: "Placares", archived: false, subcategoryIds: [] },
  { id: "cat-ventanas", name: "Aberturas", archived: false, subcategoryIds: [] },
];
export const defaultCategoryIds = new Set(defaultCategories.map((item) => item.id));
export const defaultSubcategoryIds = new Set(defaultSubcategories.map((item) => item.id));

export const initialState: AppState = {
  catalogVersion: 2,
  categories: defaultCategories,
  subcategories: defaultSubcategories,
  expenses: [],
  payments: [],
  progress: [],
  budgetGroups: [],
  budgetItems: [],
  investors: [],
  investmentPlan: emptyInvestmentPlan,
  exchangeRateHistory: [],
};

export function normalizeState(candidate: AppState | undefined): AppState {
  if (!candidate?.categories || !candidate?.subcategories) return initialState;
  const savedPlan = candidate.investmentPlan;
  const investmentState = {
    budgetItems: [
      ...(Array.isArray(candidate.budgetItems) ? candidate.budgetItems : []),
      // Los costos de la versión anterior pasan al presupuesto con el mismo id, así conservan sus pagos.
      ...(Array.isArray(candidate.expenses) ? candidate.expenses : []).map((expense): BudgetItem => ({
        id: expense.id,
        categoryId: expense.categoryId,
        subcategoryId: expense.subcategoryId,
        description: [expense.description, expense.responsible].filter(Boolean).join(" · "),
        amount: expense.amount,
        currency: expense.currency,
        rate: expense.rate,
        comparisonId: expense.budgetGroupId,
      })),
    ],
    expenses: [],
    investors: Array.isArray(candidate.investors) ? candidate.investors.map((investor) => ({
      ...investor,
      profitAmount: investor.profitAmount ?? investor.profitUsd,
      profitCurrency: investor.profitCurrency ?? "USD",
      profitRate: investor.profitRate ?? 1500,
      contributions: (investor.contributions ?? []).map((contribution) => ({ ...contribution, currency: contribution.currency ?? "USD", rate: contribution.rate ?? 1500 })),
    })) : [],
    investmentPlan: {
      ...emptyInvestmentPlan,
      ...(savedPlan ?? {}),
      propertyCommissionPercent: Number.isFinite(savedPlan?.propertyCommissionPercent) ? savedPlan.propertyCommissionPercent : 3,
      ownCapitalManual: savedPlan?.ownCapitalManual ?? Boolean(savedPlan?.ownCapitalUsd),
    },
    exchangeRateHistory: Array.isArray(candidate.exchangeRateHistory)
      ? candidate.exchangeRateHistory.filter((item) => item?.date && Number.isFinite(item?.rate))
      : [],
  };
  // "Ventanas" pasó a llamarse "Aberturas" (solo si no se le había puesto otro nombre a mano).
  const renamedCategories = candidate.categories.map((item) => item.id === "cat-ventanas" && item.name === "Ventanas" ? { ...item, name: "Aberturas" } : item);
  // Los tipos que se agregaron después de guardar los datos se suman acá, en el orden de siempre.
  const currentSubcategories = [
    ...defaultSubcategories.map((item) => candidate.subcategories.find((saved) => saved.id === item.id) ?? item),
    ...candidate.subcategories.filter((item) => !defaultSubcategoryIds.has(item.id)),
  ];
  if ((candidate.catalogVersion ?? 0) >= 2) return { ...candidate, categories: renamedCategories, subcategories: currentSubcategories, ...investmentState };

  const referencedCategories = new Set([
    ...candidate.expenses.map((item) => item.categoryId),
    ...candidate.progress.map((item) => item.categoryId),
    ...candidate.budgetGroups.map((item) => item.categoryId),
  ]);
  const referencedSubcategories = new Set([
    ...candidate.expenses.map((item) => item.subcategoryId),
    ...candidate.progress.map((item) => item.subcategoryId),
    ...candidate.budgetGroups.map((item) => item.subcategoryId),
  ]);
  const oldSeedCategories = new Set(["cat-materiales", "cat-mano-obra"]);

  const preservedCategories = candidate.categories
    .filter((item) => !defaultCategoryIds.has(item.id))
    .filter((item) => !oldSeedCategories.has(item.id) || referencedCategories.has(item.id))
    .map((item) => oldSeedCategories.has(item.id) ? { ...item, archived: true } : item);
  const preservedSubcategories = candidate.subcategories
    .filter((item) => !defaultSubcategoryIds.has(item.id))
    .filter((item) => item.id !== "sub-bano-cocina" || referencedSubcategories.has(item.id))
    .map((item) => item.id === "sub-bano-cocina" ? { ...item, archived: true } : item);

  return {
    ...candidate,
    catalogVersion: 2,
    categories: [...defaultCategories, ...preservedCategories],
    subcategories: [...defaultSubcategories, ...preservedSubcategories],
    ...investmentState,
  };
}

// Fecha local (no UTC), así a la noche en Argentina no salta al día siguiente.
export const localDate = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
export const today = () => localDate(new Date());
export const yesterday = () => { const date = new Date(); date.setDate(date.getDate() - 1); return localDate(date); };
export const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
export const money = (value: number, currency: Currency) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "ARS" ? 0 : 2,
  }).format(Number.isFinite(value) ? value : 0);
export const formatEditableAmount = (value: string) => {
  if (!value) return "";
  const [integer = "0", decimals] = value.split(".");
  const grouped = integer.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decimals !== undefined ? `${grouped},${decimals.slice(0, 2)}` : grouped;
};
export const parseEditableAmount = (displayValue: string) => {
  const cleaned = displayValue.replace(/[^\d.,]/g, "");
  if (!cleaned) return "";
  const commaIndex = cleaned.lastIndexOf(",");
  const decimalIndex = commaIndex;
  const integerDigits = (decimalIndex >= 0 ? cleaned.slice(0, decimalIndex) : cleaned).replace(/\D/g, "").replace(/^0+(?=\d)/, "") || "0";
  const decimalDigits = decimalIndex >= 0 ? cleaned.slice(decimalIndex + 1).replace(/\D/g, "").slice(0, 2) : "";
  return decimalIndex >= 0 ? `${integerDigits}.${decimalDigits}` : integerDigits;
};
export const shortDate = (value: string) =>
  new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", year: "numeric" }).format(
    new Date(`${value.slice(0, 10)}T12:00:00`),
  );
export const toArs = (amount: number, currency: Currency, rate: number) =>
  currency === "ARS" ? amount : amount * rate;
export const toUsd = (amount: number, currency: Currency, rate: number) =>
  currency === "USD" ? amount : amount / rate;
export const propertyCostWithCommission = (propertyValueUsd: number, commissionPercent = 3) => propertyValueUsd * (1 + commissionPercent / 100);
export const updateRateHistory = (history: ExchangeRateRecord[], next: ExchangeRateRecord) => [
  ...history.filter((item) => item.date !== next.date),
  { ...next, date: next.date.slice(0, 10) },
].sort((left, right) => right.date.localeCompare(left.date));
export const usdPlain = (value: number) => new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
export const percent = (value: number) => `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(value)}%`;
export const contributionInUsd = (contribution: InvestorContribution) => toUsd(contribution.amount, contribution.currency ?? "USD", contribution.rate ?? 1500);
export const investorMetrics = (investor: Investor, projectedSaleDate: string) => {
  const capital = investor.contributions.reduce((sum, item) => sum + contributionInUsd(item), 0);
  const totalReturnPercent = capital ? (investor.profitUsd / capital) * 100 : 0;
  if (!capital) return { capital, totalReturnPercent, annualRate: null as number | null, termDays: null as number | null, annualRateStatus: "Sin capital" };
  if (!projectedSaleDate) return { capital, totalReturnPercent, annualRate: null as number | null, termDays: null as number | null, annualRateStatus: "Falta fecha de venta" };
  const weightedContributionTime = investor.contributions.reduce((sum, item) => sum + new Date(`${item.date}T12:00:00`).getTime() * contributionInUsd(item), 0) / capital;
  const saleTime = new Date(`${projectedSaleDate}T12:00:00`).getTime();
  const days = (saleTime - weightedContributionTime) / 86_400_000;
  if (!Number.isFinite(days) || days <= 0) return { capital, totalReturnPercent, annualRate: null as number | null, termDays: null as number | null, annualRateStatus: "Revisar fechas" };
  const annualRate = totalReturnPercent * (365 / days);
  return { capital, totalReturnPercent, annualRate: Number.isFinite(annualRate) ? annualRate : null, termDays: days, annualRateStatus: "Calculada" };
};
export const linkedSubcategories = (categoryId: string, categories: Category[], subcategories: Subcategory[]) => {
  const category = categories.find((item) => item.id === categoryId);
  if (!category) return [];
  if (!Array.isArray(category.subcategoryIds)) return subcategories.filter((item) => !item.archived);
  return subcategories.filter((item) => !item.archived && category.subcategoryIds?.includes(item.id));
};
