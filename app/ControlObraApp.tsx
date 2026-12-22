"use client";

import { Fragment, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ActionPreview, AssistantAction, AssistantChat } from "./AssistantChat";
import { BudgetItemForm, BudgetModal, ContributionModal, InvestmentPlanModal, InvestorModal, LinePayments, OfferModal, RateModal } from "./modals";
import { AppState, BudgetGroup, BudgetItem, Category, contributionInUsd, Currency, defaultCategoryIds, defaultSubcategoryIds, ExchangeRateRecord, initialState, Investor, InvestorContribution, investorMetrics, linkedSubcategories, money, normalizeState, Payable, Payment, percent, PlanField, propertyCostWithCommission, shortDate, toArs, today, toUsd, uid, updateRateHistory, yesterday } from "./model";
import { PayForm, PaymentHistory, PlanBudget, Rubro, RubroList } from "./Obra";
import { Modal } from "./ui";

type View = "home" | "plan" | "payments" | "investors" | "more";
type ModalName = "pay" | "budget" | "budgetItem" | "offer" | "rate" | "investor" | "contribution" | "investmentPlan" | null;

type IconName = "home" | "payments" | "investors" | "more";
const iconPaths: Record<IconName, ReactNode> = {
  home: <path d="M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6" />,
  payments: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  investors: <path d="M4 19h16M7 16v-4M12 16V8M17 16V5" />,
  more: <path d="M5 7h14M5 12h14M5 17h14" />,
};

function NavIcon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name]}</svg>;
}

const nav: Array<{ id: IconName; label: string }> = [
  { id: "home", label: "Obra" },
  { id: "payments", label: "Pagos" },
  { id: "investors", label: "Inversión" },
  { id: "more", label: "Más" },
];

// Cada pantalla tiene su dirección, así el botón Atrás del celular o del navegador vuelve a la anterior.
const viewPaths: Record<View, string> = { home: "obra", plan: "presupuestar", payments: "pagos", investors: "inversion", more: "mas" };
const viewFromHash = (hash: string) => (Object.keys(viewPaths) as View[]).find((id) => `#${viewPaths[id]}` === hash) ?? "home";

export function ControlObraApp() {
  const [data, setData] = useState<AppState>(initialState);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("home");
  const [modal, setModal] = useState<ModalName>(null);
  const [openRubro, setOpenRubro] = useState("");
  // Rubro elegido para pagar. El número cambia en cada pedido, para que el formulario arranque de nuevo.
  const [payTarget, setPayTarget] = useState({ rubro: "", request: 0 });
  const [planRubro, setPlanRubro] = useState("");
  const [selectedBudgetId, setSelectedBudgetId] = useState<string>("");
  const [selectedBudgetItemId, setSelectedBudgetItemId] = useState<string>("");
  const [selectedInvestorId, setSelectedInvestorId] = useState<string>("");
  const [selectedContributionId, setSelectedContributionId] = useState<string>("");
  const [expandedInvestorId, setExpandedInvestorId] = useState<string>("");
  const [investmentField, setInvestmentField] = useState<PlanField>("property");
  const [rate, setRate] = useState(1500);
  const [rateDate, setRateDate] = useState(today());
  const [rateSource, setRateSource] = useState("Cotización manual");
  const [saveStatus, setSaveStatus] = useState<"loading" | "saved" | "saving" | "offline">("loading");
  const [toast, setToast] = useState<{ message: string; undo?: AppState } | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/state").then((response) => response.ok ? response.json() : Promise.reject()),
      fetch("/api/exchange-rate").then((response) => response.ok ? response.json() : Promise.reject()),
      fetch("/api/exchange-rate-history").then((response) => response.ok ? response.json() : Promise.resolve({ history: [] })),
    ])
      .then(([stateResult, rateResult, historyResult]) => {
        const savedState = normalizeState(stateResult.state);
        const nextRate = Number(rateResult.rate) || 1500;
        const nextDate = (rateResult.date ?? today()).slice(0, 10);
        const nextSource = rateResult.source ?? "Dólar oficial · promedio compra/venta";
        const downloadedHistory = Array.isArray(historyResult.history) ? historyResult.history as ExchangeRateRecord[] : [];
        const importedHistory = downloadedHistory.reduce((current, item) => updateRateHistory(current, item), [] as ExchangeRateRecord[]);
        const manualHistory = (savedState.exchangeRateHistory ?? []).filter((item) => item.source === "Cotización ajustada manualmente");
        const withManualAdjustments = manualHistory.reduce((current, item) => updateRateHistory(current, item), importedHistory);
        const updatedHistory = updateRateHistory(withManualAdjustments, { date: nextDate, rate: nextRate, source: nextSource });
        setData({ ...savedState, exchangeRateHistory: updatedHistory });
        setRate(nextRate);
        setRateDate(nextDate);
        setRateSource(nextSource);
        setSaveStatus("saved");
      })
      .catch(async () => {
        try {
          const stateResponse = await fetch("/api/state");
          if (stateResponse.ok) setData(normalizeState((await stateResponse.json()).state));
        } catch { /* El editor local puede iniciar antes que la base. */ }
        setSaveStatus("offline");
      })
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    setSaveStatus("saving");
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        setSaveStatus(response.ok ? "saved" : "offline");
      } catch {
        setSaveStatus("offline");
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [data, loaded]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.undo ? 7000 : 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Muestra una pantalla y cierra lo que estaba abierto en la anterior.
  const showView = (next: View) => {
    setView(next);
    setExpandedInvestorId("");
    window.scrollTo({ top: 0 });
  };
  const goTo = (next: View) => {
    if (next !== view) window.history.pushState(null, "", `#${viewPaths[next]}`);
    showView(next);
  };
  const closeModal = () => {
    setModal(null);
    setSelectedBudgetItemId(""); setSelectedBudgetId(""); setSelectedInvestorId(""); setSelectedContributionId("");
  };

  // Atrás: si hay una ventana abierta la cierra; si no, vuelve a la pantalla anterior.
  const goBackRef = useRef(() => {});
  useEffect(() => {
    goBackRef.current = () => {
      if (modal) {
        window.history.pushState(null, "", `#${viewPaths[view]}`);
        closeModal();
        return;
      }
      showView(viewFromHash(window.location.hash));
    };
  });
  useEffect(() => {
    const onBack = () => goBackRef.current();
    if (window.location.hash) onBack();
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  const categories = data.categories.filter((item) => !item.archived);
  const subcategories = data.subcategories.filter((item) => !item.archived);
  const categoryName = (id: string) => data.categories.find((item) => item.id === id)?.name ?? "Sin categoría";
  const subcategoryName = (id: string) => id ? data.subcategories.find((item) => item.id === id)?.name ?? "Sin subcategoría" : "";
  const pathName = (categoryId: string, subcategoryId: string) =>
    [categoryName(categoryId), subcategoryName(subcategoryId)].filter(Boolean).join(" · ");
  const subcategoriesFor = (categoryId: string) => {
    return linkedSubcategories(categoryId, data.categories, data.subcategories);
  };
  // payment.expenseId guarda el id de la línea del presupuesto que se pagó.
  const paidFor = (expense: Payable) => data.payments
    .filter((payment) => payment.expenseId === expense.id)
    .reduce((sum, payment) => {
      if (expense.currency === payment.currency) return sum + payment.amount;
      return sum + (expense.currency === "ARS" ? payment.amount * payment.rate : payment.amount / payment.rate);
    }, 0);
  const remainingFor = (expense: Payable) => Math.max(0, expense.amount - paidFor(expense));
  const budgetItems = data.budgetItems ?? [];

  const totals = useMemo(() => {
    const committedArs = budgetItems.reduce((sum, item) => sum + toArs(item.amount, item.currency, item.rate), 0);
    const committedUsd = budgetItems.reduce((sum, item) => sum + toUsd(item.amount, item.currency, item.rate), 0);
    const remainingArs = budgetItems.reduce((sum, item) => sum + toArs(remainingFor(item), item.currency, item.rate), 0);
    const remainingUsd = budgetItems.reduce((sum, item) => sum + toUsd(remainingFor(item), item.currency, item.rate), 0);
    return {
      committedArs,
      committedUsd,
      remainingArs,
      remainingUsd,
      paidArs: committedArs - remainingArs,
      paidUsd: committedUsd - remainingUsd,
      paidPercent: committedArs ? ((committedArs - remainingArs) / committedArs) * 100 : 0,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  // Costo real: cada pago pasado a dólares con la cotización del día en que se pagó.
  const paidUsdReal = data.payments.reduce((sum, payment) => sum + toUsd(payment.amount, payment.currency, payment.rate), 0);
  const budgetItemArs = (item: BudgetItem) => toArs(item.amount, item.currency, item.rate);
  const paidArsFor = (item: BudgetItem) => toArs(paidFor(item), item.currency, item.rate);
  const rubros: Rubro[] = categories.concat(data.categories.filter((item) => item.archived && budgetItems.some((line) => line.categoryId === item.id))).map((category) => {
    const items = budgetItems.filter((item) => item.categoryId === category.id);
    const totalArs = items.reduce((sum, item) => sum + budgetItemArs(item), 0);
    const paidArs = items.reduce((sum, item) => sum + Math.min(paidArsFor(item), budgetItemArs(item)), 0);
    return { id: category.id, name: category.name, items, totalArs, paidArs, remainingArs: totalArs - paidArs };
  });
  // Cotización del dólar para una fecha (el historial está ordenado de la más nueva a la más vieja).
  const rateForDate = (date: string) => {
    const history = data.exchangeRateHistory ?? [];
    return (history.find((item) => item.date <= date) ?? history[history.length - 1])?.rate ?? rate;
  };
  const investorCapitalTotal = data.investors.reduce((sum, investor) => sum + investor.contributions.reduce((contributionSum, contribution) => contributionSum + contributionInUsd(contribution), 0), 0);
  const selectedBudgetItem = budgetItems.find((item) => item.id === selectedBudgetItemId);
  const selectedInvestor = data.investors.find((item) => item.id === selectedInvestorId);
  const selectedContribution = selectedInvestor?.contributions.find((item) => item.id === selectedContributionId);

  // Con "undo", el aviso ofrece volver los datos a como estaban.
  const notify = (message: string, undo?: AppState) => setToast({ message, undo });

  const addNamedItem = (kind: "category" | "subcategory") => {
    const name = window.prompt(`Nombre del ${kind === "category" ? "rubro" : "tipo"} nuevo`)?.trim();
    if (!name) return "";
    const id = uid(kind === "category" ? "cat" : "sub");
    setData((current) => kind === "category"
      ? { ...current, categories: [...current.categories, { id, name, archived: false, subcategoryIds: [] }] }
      : { ...current, subcategories: [...current.subcategories, { id, name, archived: false }] });
    return id;
  };

  const addSubcategoryForCategory = (categoryId: string) => {
    if (!categoryId) return "";
    const name = window.prompt("Nombre del tipo nuevo")?.trim();
    if (!name) return "";
    const existing = data.subcategories.find((item) => item.name.toLocaleLowerCase("es") === name.toLocaleLowerCase("es"));
    const id = existing?.id ?? uid("sub");
    setData((current) => ({
      ...current,
      subcategories: existing ? current.subcategories : [...current.subcategories, { id, name, archived: false }],
      categories: current.categories.map((category) => category.id === categoryId
        ? { ...category, subcategoryIds: Array.from(new Set([...(category.subcategoryIds ?? []), id])) }
        : category),
    }));
    return id;
  };

  const deleteBudgetItem = (item: BudgetItem) => {
    const relatedPayments = data.payments.filter((payment) => payment.expenseId === item.id);
    const detail = relatedPayments.length ? ` También se eliminarán ${relatedPayments.length} pago${relatedPayments.length === 1 ? "" : "s"} registrado${relatedPayments.length === 1 ? "" : "s"}.` : "";
    if (!window.confirm(`¿Eliminar esto del presupuesto?${detail}`)) return false;
    setData((current) => ({
      ...current,
      budgetItems: (current.budgetItems ?? []).filter((entry) => entry.id !== item.id),
      payments: current.payments.filter((payment) => payment.expenseId !== item.id),
    }));
    notify("Eliminado del presupuesto", data);
    return true;
  };

  const deletePayment = (payment: Payment) => {
    if (!window.confirm(`¿Eliminar el pago de ${money(payment.amount, payment.currency)} del ${shortDate(payment.date)}?`)) return;
    setData((current) => ({ ...current, payments: current.payments.filter((item) => item.id !== payment.id) }));
    notify("Pago eliminado", data);
  };

  const lineName = (item: BudgetItem) => [item.description, subcategoryName(item.subcategoryId)].filter(Boolean).join(" · ") || "Sin detalle";
  const lineStatus = (item: BudgetItem) => {
    const remaining = remainingFor(item);
    if (remaining <= 0.005) return "✓ Pagado";
    return paidFor(item) > 0.005 ? `Falta ${money(remaining, item.currency)}` : "Sin pagar";
  };

  // En la computadora el pago está siempre a la vista; en el celular se abre desde abajo.
  const openPay = (rubro = "") => {
    setPayTarget((current) => ({ rubro, request: current.request + 1 }));
    if (!window.matchMedia("(min-width: 1000px)").matches || (view !== "home" && view !== "payments")) setModal("pay");
  };
  const openPlan = (rubro = "") => { setPlanRubro(rubro); goTo("plan"); };
  const savePayments = (payments: Payment[], extra?: BudgetItem) => {
    const total = payments.reduce((sum, payment) => sum + payment.amount, 0);
    setData((current) => ({ ...current, payments: [...current.payments, ...payments], budgetItems: extra ? [...(current.budgetItems ?? []), extra] : current.budgetItems }));
    if (modal === "pay") closeModal();
    notify(`Pago de ${money(total, payments[0].currency)} guardado`, data);
  };
  const payForm = <PayForm key={payTarget.request} rubros={rubros} items={budgetItems} remainingFor={remainingFor} rateFor={rateForDate} initialRubro={payTarget.rubro} lineName={lineName} newRubro={() => addNamedItem("category")} save={savePayments} />;

  const renderHome = () => {
    const active = rubros.filter((rubro) => rubro.items.length > 0).sort((a, b) => b.totalArs - a.totalArs);
    return <>
      <section className="hero">
        {active.length ? <>
          <span>Falta pagar</span>
          <strong>{money(totals.remainingArs, "ARS")}</strong>
          <div className="hero-bar" role="img" aria-label={`Pagado ${Math.round(totals.paidPercent)}%`}><span style={{ width: `${totals.paidPercent}%` }} /></div>
          <p><span>Pagaste <b>{money(totals.paidArs, "ARS")}</b> ({money(paidUsdReal, "USD")})</span><span>La obra cuesta <b>{money(totals.committedArs, "ARS")}</b></span></p>
        </> : <><strong className="hero-start">Empecemos por lo que vas a gastar</strong><p>Anotá cuánto calculás para cada rubro. Después solo vas cargando los pagos.</p></>}
      </section>
      <section className="works">
        <div className="works-head"><h1>{active.length ? "Rubros" : "Tu obra está vacía"}</h1><button type="button" className="primary-button" onClick={() => openPlan()}>Presupuestar</button></div>
        <RubroList rubros={active} openId={openRubro} toggle={(id) => setOpenRubro((current) => current === id ? "" : id)} pay={openPay} add={openPlan} editLine={(item) => { setSelectedBudgetItemId(item.id); setModal("budgetItem"); }} lineName={lineName} lineStatus={lineStatus} />
      </section>
    </>;
  };

  const renderPayments = () => <>
    <section className="hero"><span>Pagaste hasta hoy</span><strong>{money(totals.paidArs, "ARS")}</strong><p><span>Son <b>{money(paidUsdReal, "USD")}</b>, al dólar del día de cada pago</span></p></section>
    <section className="works"><PaymentHistory payments={data.payments} items={budgetItems} categories={data.categories} lineName={lineName} remove={deletePayment} /></section>
  </>;

  const deleteInvestor = (investor: Investor) => {
    if (!window.confirm(`¿Eliminar a “${investor.name}” y todos sus aportes? Esta acción no se puede deshacer.`)) return;
    setData((current) => ({ ...current, investors: current.investors.filter((item) => item.id !== investor.id) }));
    notify("Inversor eliminado");
  };

  const deleteContribution = (investor: Investor, contribution: InvestorContribution) => {
    if (!window.confirm(`¿Eliminar el aporte de ${money(contribution.amount, contribution.currency ?? "USD")} del ${shortDate(contribution.date)}?`)) return false;
    setData((current) => ({
      ...current,
      investors: current.investors.map((item) => item.id === investor.id ? { ...item, contributions: item.contributions.filter((entry) => entry.id !== contribution.id) } : item),
    }));
    notify("Aporte eliminado");
    return true;
  };

  const renderInvestors = () => {
    const plan = data.investmentPlan;
    const investorProfit = data.investors.reduce((sum, investor) => sum + investor.profitUsd, 0);
    const ownMoney = plan.ownCapitalUsd;
    // Tu ganancia = ganancia del proyecto (venta − propiedad con comisiones − remodelación) − lo que se les da a los inversores.
    const projectProfit = plan.projectedSalePriceUsd - propertyCostWithCommission(plan.propertyValueUsd, plan.propertyCommissionPercent) - plan.remodelBudgetUsd;
    const ownerProfit = projectProfit - investorProfit;
    const editPlan = (field: PlanField) => { setInvestmentField(field); setModal("investmentPlan"); };
    const addInvestor = () => { setSelectedInvestorId(""); setModal("investor"); };
    const propertyTotal = propertyCostWithCommission(plan.propertyValueUsd, plan.propertyCommissionPercent);
    const account: Array<{ label: string; value: number; field?: PlanField; sign: string }> = [
      { label: "Vendés la propiedad en", value: plan.projectedSalePriceUsd, field: "sale", sign: "" },
      { label: "La compraste, con comisiones, por", value: propertyTotal, field: "property", sign: "−" },
      { label: "Remodelación prevista", value: plan.remodelBudgetUsd, field: "remodel", sign: "−" },
      { label: "Ganancia de los inversores", value: investorProfit, sign: "−" },
    ];
    return <>
      <section className="hero"><span>{ownerProfit < 0 ? "Perderías" : "Te quedarían de ganancia"}</span><strong>{plan.projectedSalePriceUsd > 0 ? money(Math.abs(ownerProfit), "USD") : "Falta el precio de venta"}</strong><p><span>Pusiste <b>{money(ownMoney, "USD")}</b> de tu bolsillo</span><button type="button" onClick={() => editPlan("own")}>Cambiar</button></p></section>
      <section className="works">
      <h1>La cuenta</h1>
      <ul className="account">{account.map((row) => <li key={row.label}>{row.field
        ? <button type="button" onClick={() => editPlan(row.field ?? "sale")}><span>{row.label}</span><b>{row.sign} {money(row.value, "USD")}</b><i aria-hidden="true">›</i></button>
        : <div><span>{row.label}</span><b>{row.sign} {money(row.value, "USD")}</b><i /></div>}</li>)}
        <li className="account-total"><div><span>Te quedan</span><b>{plan.projectedSalePriceUsd > 0 ? money(ownerProfit, "USD") : "—"}</b><i /></div></li></ul>
      <div className="works-head"><h1>Inversores</h1><button type="button" className="primary-button" onClick={addInvestor}>Nuevo inversor</button></div>

      <section>
        {data.investors.length === 0 ? <div className="inline-empty">Todavía no hay inversores.</div> : <div className="investor-list">
          <div className="investor-row head"><span>Inversor</span><span className="num">Invirtió</span><span className="num">Ganancia acordada</span></div>
          {data.investors.map((investor) => {
            const metrics = investorMetrics(investor, plan.projectedSaleDate);
            const expanded = expandedInvestorId === investor.id;
            const contributions = investor.contributions.slice().sort((a, b) => a.date.localeCompare(b.date));
            return <Fragment key={investor.id}>
              <button type="button" className={`investor-row ${expanded ? "expanded" : ""}`} aria-expanded={expanded} onClick={() => setExpandedInvestorId((current) => current === investor.id ? "" : investor.id)}>
                <span><b>{investor.name}</b></span>
                <span className="num">{money(metrics.capital, "USD")}</span>
                <span className="num profit">{money(investor.profitAmount ?? investor.profitUsd, investor.profitCurrency ?? "USD")}</span>
              </button>
              {expanded && <div className="investor-detail">
                <div className="investor-detail-stats">
                  <span>Total a devolver<b>{money(metrics.capital + investor.profitUsd, "USD")}</b></span>
                  <span>Ganancia<b>{percent(metrics.totalReturnPercent)}</b></span>
                  <span>Tasa anual simple<b>{metrics.annualRate === null ? metrics.annualRateStatus : percent(metrics.annualRate)}</b></span>
                  <span>Plazo<b>{metrics.termDays ? `${Math.round(metrics.termDays)} días` : "—"}</b></span>
                </div>
                <div className="investor-contributions">
                  <span>Aportes (tocá uno para editarlo)</span>
                  {contributions.length === 0 ? <small>Sin aportes</small> : contributions.map((contribution) => <button type="button" key={contribution.id} onClick={() => { setSelectedInvestorId(investor.id); setSelectedContributionId(contribution.id); setModal("contribution"); }}>
                    <span>{shortDate(contribution.date)}</span><b>{money(contribution.amount, contribution.currency ?? "USD")}</b>
                  </button>)}
                </div>
                <div className="investor-actions">
                  <button className="row-payment-button" onClick={() => { setSelectedInvestorId(investor.id); setSelectedContributionId(""); setModal("contribution"); }}>＋ Aporte</button>
                  <button className="mini-button" onClick={() => { setSelectedInvestorId(investor.id); setModal("investor"); }}>Editar</button>
                  <button className="danger-button compact" onClick={() => deleteInvestor(investor)}>Eliminar</button>
                </div>
                <small className="investor-note">Tasa anual simple: ganancia % × 365 ÷ días hasta la venta, sin reinversión.</small>
              </div>}
            </Fragment>;
          })}
          <div className="investor-row total"><span>Total</span><span className="num">{money(investorCapitalTotal, "USD")}</span><span className="num">{money(investorProfit, "USD")}</span></div>
        </div>}
      </section>
      </section>
    </>;
  };

  const renderMore = () => <section className="works more">
      <h1>Más</h1>
      <button type="button" className="more-rate" onClick={() => setModal("rate")}><span>Dólar oficial<small>Cotización del {shortDate(rateDate)}. Tocá para cambiarla o ver el historial.</small></span><b>{money(rate, "ARS")}</b></button>
      <section className="comparisons">
        <div className="section-head">
          <div><h2>Comparar proveedores</h2></div>
          <button className="secondary-button" onClick={() => setModal("budget")}>＋ Nueva comparación</button>
        </div>
        {data.budgetGroups.length === 0 ? <div className="inline-empty">No hay comparaciones. Creá una, por ejemplo “sanitarios del baño”, y cargá las ofertas.</div> : (
        <div className="budget-groups">{data.budgetGroups.map((group) => {
          const amounts = group.offers.map((offer) => toArs(offer.amount, offer.currency, offer.rate));
          const cheapest = amounts.length ? Math.min(...amounts) : 0;
          const approved = group.offers.find((offer) => offer.id === group.approvedOfferId);
          return <section className="budget-group" key={group.id}>
            <div className="budget-group-head"><div><span className="soft-label">{pathName(group.categoryId, group.subcategoryId)}</span><h2>{group.name}</h2></div><div className="budget-head-actions">{approved && <span className="approved-pill">✓ Elegido: {approved.supplier}</span>}<button className="secondary-button" onClick={() => { setSelectedBudgetId(group.id); setModal("offer"); }}>＋ Agregar oferta</button><button className="danger-button compact" onClick={() => deleteBudgetGroup(group)}>Eliminar</button></div></div>
            {group.offers.length === 0 ? <div className="inline-empty">Todavía no hay ofertas en esta comparación.</div> : <div className="offers-grid">{group.offers.map((offer) => {
              const ars = toArs(offer.amount, offer.currency, offer.rate);
              const isApproved = offer.id === group.approvedOfferId;
              const isCheapest = Math.abs(ars - cheapest) < 0.01;
              const diff = cheapest ? ((ars - cheapest) / cheapest) * 100 : 0;
              return <article className={`offer-card ${isApproved ? "approved" : isCheapest ? "cheapest" : "higher"}`} key={offer.id} title={isCheapest ? "Es la oferta más económica" : `${Math.round(diff)}% por encima de la oferta más económica`}>
                <div className="offer-top"><span>{isApproved ? "Elegido" : isCheapest ? "Mejor precio" : `+${Math.round(diff)}%`}</span><time>{shortDate(offer.date)}</time></div>
                <h3>{offer.supplier}</h3><p>{offer.description || "Sin descripción adicional"}</p>
                <strong>{money(offer.amount, offer.currency)}</strong><small>{offer.currency === "ARS" ? money(toUsd(offer.amount, offer.currency, offer.rate), "USD") : money(ars, "ARS")} · dólar {money(offer.rate, "ARS")}</small>
                {!group.approvedOfferId && <button className="primary-button full" onClick={() => approveOffer(group.id, offer.id)}>Elegir y sumar al presupuesto</button>}
              </article>;
            })}</div>}
          </section>;
        })}</div>
        )}
      </section>
      <section className="manage-card category-catalog">
        <div className="manage-head"><h2>Rubros</h2><button className="secondary-button" onClick={() => addNamedItem("category")}>Nuevo rubro</button></div>
        {categories.map((category) => {
          const linked = subcategoriesFor(category.id);
          return <div className="category-catalog-row" key={category.id}>
            <div className="category-catalog-main">
              <b>{category.name}</b>
              <div className="subcategory-chips">
                {linked.length ? linked.map((subcategory) => <span className="subcategory-chip" key={subcategory.id}>{subcategory.name}{!defaultSubcategoryIds.has(subcategory.id) && <button title="Eliminar subcategoría" onClick={() => deleteCreatedItem("subcategories", subcategory)}>×</button>}</span>) : <span>Tipos comunes</span>}
              </div>
            </div>
            <div className="catalog-actions"><button onClick={() => addSubcategoryForCategory(category.id)}>+ Tipo</button><button onClick={() => renameItem("categories", category)}>Renombrar</button>{!defaultCategoryIds.has(category.id) && <button className="danger" onClick={() => deleteCreatedItem("categories", category)}>Eliminar</button>}</div>
          </div>;
        })}
      </section>
    </section>;

  const approveOffer = (groupId: string, offerId: string) => {
    const group = data.budgetGroups.find((item) => item.id === groupId);
    const offer = group?.offers.find((item) => item.id === offerId);
    if (!group || !offer || group.approvedOfferId) return;
    const item: BudgetItem = {
      id: uid("bitem"), categoryId: group.categoryId, subcategoryId: group.subcategoryId, description: `${group.name} — ${offer.supplier}`,
      amount: offer.amount, currency: offer.currency, rate: offer.rate, comparisonId: group.id,
    };
    setData((current) => ({
      ...current,
      budgetGroups: current.budgetGroups.map((entry) => entry.id === groupId ? { ...entry, approvedOfferId: offerId } : entry),
      budgetItems: [...(current.budgetItems ?? []), item],
    }));
    notify("Oferta elegida y sumada al presupuesto");
  };

  const deleteBudgetGroup = (group: BudgetGroup) => {
    const approved = group.offers.find((offer) => offer.id === group.approvedOfferId);
    const note = approved ? " Lo que ya se sumó al presupuesto se conserva." : "";
    if (!window.confirm(`¿Eliminar la comparación “${group.name}” y todas sus ofertas?${note}`)) return;
    setData((current) => ({ ...current, budgetGroups: current.budgetGroups.filter((item) => item.id !== group.id) }));
    notify("Comparación eliminada");
  };

  const renameItem = (collection: "categories" | "subcategories", item: Category) => {
    const name = window.prompt("Nuevo nombre", item.name)?.trim();
    if (!name) return;
    setData((current) => ({ ...current, [collection]: current[collection].map((entry) => entry.id === item.id ? { ...entry, name } : entry) }));
  };
  const deleteCreatedItem = (collection: "categories" | "subcategories", item: Category) => {
    const isCategory = collection === "categories";
    const hasReferences = isCategory
      ? data.progress.some((entry) => entry.categoryId === item.id) || data.budgetGroups.some((entry) => entry.categoryId === item.id) || budgetItems.some((entry) => entry.categoryId === item.id)
      : data.progress.some((entry) => entry.subcategoryId === item.id) || data.budgetGroups.some((entry) => entry.subcategoryId === item.id) || budgetItems.some((entry) => entry.subcategoryId === item.id);
    if (hasReferences) {
      window.alert(`No se puede eliminar “${item.name}” porque ya está usado en movimientos, presupuestos o avances.`);
      return;
    }
    if (!window.confirm(`¿Eliminar “${item.name}”? Esta acción no se puede deshacer.`)) return;
    setData((current) => ({
      ...current,
      [collection]: current[collection].filter((entry) => entry.id !== item.id),
      categories: isCategory ? current.categories.filter((entry) => entry.id !== item.id) : current.categories.map((entry) => ({ ...entry, subcategoryIds: entry.subcategoryIds?.filter((id) => id !== item.id) })),
    }));
    notify(`${isCategory ? "Rubro" : "Tipo"} eliminado`);
  };

  // ---------- Asistente: describe y aplica lo que propone el chat ----------
  const assistantTypeIds: Record<string, string> = { mano_de_obra: "sub-mano-obra", materiales: "sub-materiales", mano_de_obra_y_materiales: "sub-mano-obra-materiales", adicionales: "sub-adicionales" };
  const normalizeName = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const findCategoryByName = (list: Category[], name?: string) => name ? list.find((item) => !item.archived && normalizeName(item.name) === normalizeName(name)) : undefined;
  const actionDate = (value?: string) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : today();
  const dateLabel = (value: string) => value === today() ? "hoy" : shortDate(value);
  const lineLabel = (line: BudgetItem) => [pathName(line.categoryId, line.subcategoryId), line.description].filter(Boolean).join(" · ");
  // Si el pago no dice monto, se paga todo lo que falta de esa línea.
  const paymentFromAction = (action: AssistantAction, line: BudgetItem) => {
    const hasAmount = Number(action.monto) > 0;
    const currency: Currency = hasAmount ? action.moneda ?? line.currency : line.currency;
    return { amount: hasAmount ? Number(action.monto) : remainingFor(line), currency, date: actionDate(action.fecha) };
  };

  const assistantContext = () => ({
    hoy: today(),
    dia_de_la_semana: new Intl.DateTimeFormat("es-AR", { weekday: "long" }).format(new Date()),
    ayer: yesterday(),
    dolar_hoy: rate,
    rubros: categories.map((item) => item.name),
    presupuesto: budgetItems.map((item) => ({
      id: item.id,
      // Nombre legible para mostrarle al usuario (nunca el id).
      nombre: [categoryName(item.categoryId), subcategoryName(item.subcategoryId), item.description || `presupuesto de ${money(item.amount, item.currency)}`].filter(Boolean).join(" · "),
      rubro: categoryName(item.categoryId),
      tipo: subcategoryName(item.subcategoryId),
      descripcion: item.description,
      monto: item.amount,
      moneda: item.currency,
      falta: Math.round(remainingFor(item) * 100) / 100,
      con_saldo: remainingFor(item) > 0.005,
    })),
    presupuesto_total_ars: Math.round(totals.committedArs),
    pagado_total_ars: Math.round(totals.paidArs),
    falta_pagar_total_ars: Math.round(totals.remainingArs),
    pagado_total_en_dolares_al_dia_de_cada_pago: Math.round(paidUsdReal * 100) / 100,
    propiedad_usd: data.investmentPlan.propertyValueUsd,
    comisiones_pct: data.investmentPlan.propertyCommissionPercent,
    fecha_compra: data.investmentPlan.purchaseDate,
    venta_proyectada_usd: data.investmentPlan.projectedSalePriceUsd,
    fecha_venta: data.investmentPlan.projectedSaleDate,
    remodelacion_proyectada_usd: data.investmentPlan.remodelBudgetUsd,
    plata_propia_usd: data.investmentPlan.ownCapitalUsd,
    inversores: data.investors.map((item) => item.name),
  });

  const describeAction = (action: AssistantAction): ActionPreview => {
    const amount = Number(action.monto);
    switch (action.tipo) {
      case "agregar_presupuesto": {
        const typeId = action.tipo_gasto ? assistantTypeIds[action.tipo_gasto] : undefined;
        const category = findCategoryByName(data.categories, action.rubro);
        const currency: Currency = action.moneda === "USD" ? "USD" : "ARS";
        return {
          text: `Agregar al presupuesto: ${category?.name ?? action.rubro ?? "?"} · ${typeId ? subcategoryName(typeId) : "?"} — ${money(amount, currency)}${action.descripcion ? ` (${action.descripcion})` : ""}${!category && action.rubro ? " · rubro nuevo" : ""}`,
          problem: !action.rubro ? "Falta el rubro." : !typeId ? "Falta si es mano de obra, materiales, las dos cosas juntas o adicionales." : !(amount > 0) ? "Falta el monto." : undefined,
        };
      }
      case "registrar_pago": {
        const line = budgetItems.find((item) => item.id === action.linea_id);
        if (!line) return { text: "Registrar un pago", problem: "No encontré esa línea del presupuesto." };
        const payment = paymentFromAction(action, line);
        const remaining = remainingFor(line);
        return {
          text: `Registrar pago de ${money(payment.amount, payment.currency)} — ${lineLabel(line)} — ${dateLabel(payment.date)}${action.nota ? ` (${action.nota})` : ""}`,
          problem: remaining <= 0.005 ? "Esa línea ya está pagada." : payment.currency === line.currency && payment.amount > remaining + 0.005 ? `Supera lo que falta (${money(remaining, line.currency)}).` : undefined,
        };
      }
      case "actualizar_propiedad":
        return {
          text: `Propiedad: ${amount > 0 ? money(amount, "USD") : "mismo valor"}${Number.isFinite(action.comisiones_pct) ? ` · comisiones ${percent(Number(action.comisiones_pct))}` : ""}${action.fecha ? ` · comprada el ${shortDate(actionDate(action.fecha))}` : ""}`,
          problem: !(amount > 0) && !Number.isFinite(action.comisiones_pct) && !action.fecha ? "No hay ningún dato para cambiar." : undefined,
        };
      case "actualizar_venta":
        return {
          text: `Venta proyectada: ${amount > 0 ? money(amount, "USD") : "mismo precio"}${action.fecha ? ` · fecha estimada ${shortDate(actionDate(action.fecha))}` : ""}`,
          problem: !(amount > 0) && !action.fecha ? "No hay ningún dato para cambiar." : undefined,
        };
      case "actualizar_remodelacion":
        return { text: `Remodelación proyectada: ${money(amount, "USD")}`, problem: amount > 0 ? undefined : "Falta el monto." };
      case "actualizar_plata_propia":
        return { text: `Plata propia: ${money(amount, "USD")}`, problem: amount > 0 ? undefined : "Falta el monto." };
      case "agregar_inversor":
        return {
          text: `Nuevo inversor: ${action.nombre ?? "?"} — invirtió ${money(amount, action.moneda ?? "USD")}, ganancia ${money(Number(action.ganancia) || 0, action.moneda_ganancia ?? "USD")}${action.fecha ? ` · ${dateLabel(actionDate(action.fecha))}` : ""}`,
          problem: !action.nombre?.trim() ? "Falta el nombre." : !(amount > 0) ? "Falta cuánto invirtió." : undefined,
        };
      default:
        return { text: "Acción desconocida", problem: "Esto no lo puedo cargar." };
    }
  };

  const applyAssistantActions = (actions: AssistantAction[]) => {
    if (!actions.length) return;
    setData((current) => {
      const categoriesNext = [...current.categories];
      const itemsNext = [...(current.budgetItems ?? [])];
      const paymentsNext = [...current.payments];
      const investorsNext = [...current.investors];
      const plan = { ...current.investmentPlan };
      actions.forEach((action) => {
        const amount = Number(action.monto);
        if (action.tipo === "agregar_presupuesto" && action.rubro && action.tipo_gasto && amount > 0) {
          let category = findCategoryByName(categoriesNext, action.rubro);
          if (!category) {
            category = { id: uid("cat"), name: action.rubro.trim(), archived: false, subcategoryIds: [] };
            categoriesNext.push(category);
          }
          itemsNext.push({ id: uid("bitem"), categoryId: category.id, subcategoryId: assistantTypeIds[action.tipo_gasto], description: action.descripcion?.trim() ?? "", amount, currency: action.moneda === "USD" ? "USD" : "ARS", rate });
        }
        if (action.tipo === "registrar_pago") {
          const line = itemsNext.find((item) => item.id === action.linea_id);
          if (line) {
            const payment = paymentFromAction(action, line);
            if (payment.amount > 0) paymentsNext.push({ id: uid("pay"), expenseId: line.id, date: payment.date, description: action.nota?.trim() ?? "", amount: payment.amount, currency: payment.currency, rate: rateForDate(payment.date) });
          }
        }
        if (action.tipo === "actualizar_propiedad") {
          if (amount > 0) plan.propertyValueUsd = amount;
          if (Number.isFinite(action.comisiones_pct)) plan.propertyCommissionPercent = Math.max(0, Number(action.comisiones_pct));
          if (action.fecha) plan.purchaseDate = actionDate(action.fecha);
        }
        if (action.tipo === "actualizar_venta") {
          if (amount > 0) plan.projectedSalePriceUsd = amount;
          if (action.fecha) plan.projectedSaleDate = actionDate(action.fecha);
        }
        if (action.tipo === "actualizar_remodelacion" && amount > 0) plan.remodelBudgetUsd = amount;
        if (action.tipo === "actualizar_plata_propia" && amount > 0) { plan.ownCapitalUsd = amount; plan.ownCapitalManual = true; }
        if (action.tipo === "agregar_inversor" && action.nombre?.trim() && amount > 0) {
          const date = actionDate(action.fecha);
          const profit = Number(action.ganancia) || 0;
          const profitCurrency: Currency = action.moneda_ganancia ?? "USD";
          investorsNext.push({
            id: uid("investor"), name: action.nombre.trim(),
            profitUsd: toUsd(profit, profitCurrency, rate), profitAmount: profit, profitCurrency, profitRate: rate,
            contributions: [{ id: uid("contribution"), date, amount, currency: action.moneda ?? "USD", rate: rateForDate(date) }],
          });
        }
      });
      return { ...current, categories: categoriesNext, budgetItems: itemsNext, payments: paymentsNext, investors: investorsNext, investmentPlan: plan };
    });
    notify(actions.length === 1 ? "Listo, quedó cargado" : `Listo, se cargaron ${actions.length} cosas`);
  };

  if (!loaded) return <div className="app-loading"><h1>Control de Obra</h1><p>Preparando tus datos…</p></div>;

  const activeNav = view === "plan" ? "home" : view;
  const saveLabel = saveStatus === "saved" ? "Todo guardado" : saveStatus === "saving" ? "Guardando…" : "Sin conexión, se reintentará";
  const navButton = (item: typeof nav[number]) => <button type="button" key={item.id} aria-current={activeNav === item.id ? "page" : undefined} onClick={() => goTo(item.id)}><NavIcon name={item.id} /><span>{item.label}</span></button>;
  const withPay = view === "home" || view === "payments";

  return (
    <main className="app-shell">
      <header className="topbar">
        <b className="brand">Control de Obra<i className={`sync-dot ${saveStatus}`} title={saveLabel} /></b>
        <nav aria-label="Secciones">{nav.map(navButton)}</nav>
        <button type="button" className="rate-chip" onClick={() => setModal("rate")} title={`Cotización del ${shortDate(rateDate)}`}>Dólar <b>{money(rate, "ARS")}</b></button>
      </header>
      {view === "plan"
        ? <PlanBudget key={planRubro} rubros={rubros} items={budgetItems} subcategories={data.subcategories} rate={rate} focusRubro={planRubro} newRubro={() => addNamedItem("category")} close={() => goTo("home")}
          save={(items) => {
            setData((current) => ({ ...current, budgetItems: [...(current.budgetItems ?? []), ...items] }));
            goTo("home");
            setOpenRubro(items.length === 1 ? items[0].categoryId : "");
            notify("Presupuesto guardado", data);
          }} />
        : <div className={`page ${withPay ? "with-pay" : ""}`}>
          <div className="page-main">
            {view === "home" && renderHome()}
            {view === "payments" && renderPayments()}
            {view === "investors" && renderInvestors()}
            {view === "more" && renderMore()}
          </div>
          {withPay && <aside className="pay-panel" id="pagar"><h2>Cargar un pago</h2>{payForm}</aside>}
        </div>}
      {view !== "plan" && <nav className="bottom-nav" aria-label="Secciones">{nav.slice(0, 2).map(navButton)}<button type="button" className="pay-tab" onClick={() => openPay()}><b>$</b><span>Pagar</span></button>{nav.slice(2).map(navButton)}</nav>}

      {modal === "pay" && <Modal title="Cargar un pago" close={closeModal}>{payForm}</Modal>}
      {modal === "budgetItem" && selectedBudgetItem && <Modal title={`Editar ${categoryName(selectedBudgetItem.categoryId)}`} close={closeModal}>
        <BudgetItemForm data={data} item={selectedBudgetItem} addNamedItem={addNamedItem}
          remove={() => { if (deleteBudgetItem(selectedBudgetItem)) closeModal(); }}
          save={(item) => {
            setData((current) => ({ ...current, budgetItems: (current.budgetItems ?? []).map((entry) => entry.id === item.id ? item : entry) }));
            closeModal(); notify("Cambios guardados", data);
          }} />
        <LinePayments payments={data.payments.filter((payment) => payment.expenseId === selectedBudgetItem.id)} removePayment={deletePayment} />
      </Modal>}
      {modal === "budget" && <BudgetModal categories={categories} subcategories={subcategories} addNamedItem={addNamedItem} close={() => setModal(null)} save={(group) => { setData((current) => ({ ...current, budgetGroups: [...current.budgetGroups, group] })); setSelectedBudgetId(group.id); setModal("offer"); notify("Comparación creada"); }} />}
      {modal === "offer" && <OfferModal rate={rate} group={data.budgetGroups.find((item) => item.id === selectedBudgetId)} close={() => { setModal(null); setSelectedBudgetId(""); }} save={(offer) => { setData((current) => ({ ...current, budgetGroups: current.budgetGroups.map((group) => group.id === selectedBudgetId ? { ...group, offers: [...group.offers, offer] } : group) })); setModal(null); setSelectedBudgetId(""); notify("Oferta agregada"); }} />}
      {modal === "rate" && <RateModal rate={rate} date={rateDate} source={rateSource} history={data.exchangeRateHistory ?? []} close={() => setModal(null)} save={(nextRate, nextDate) => { const nextSource = "Cotización ajustada manualmente"; setRate(nextRate); setRateDate(nextDate); setRateSource(nextSource); setData((current) => ({ ...current, exchangeRateHistory: updateRateHistory(current.exchangeRateHistory ?? [], { date: nextDate, rate: nextRate, source: nextSource }) })); setModal(null); notify("Cotización actualizada"); }} />}
      {modal === "investmentPlan" && <InvestmentPlanModal field={investmentField} plan={data.investmentPlan} close={() => setModal(null)} save={(investmentPlan) => { setData((current) => ({ ...current, investmentPlan })); setModal(null); notify("Datos de inversión guardados"); }} />}
      {modal === "investor" && <InvestorModal rate={rate} investor={selectedInvestor} close={() => { setModal(null); setSelectedInvestorId(""); }} save={(investor) => {
        setData((current) => ({ ...current, investors: current.investors.some((item) => item.id === investor.id) ? current.investors.map((item) => item.id === investor.id ? investor : item) : [...current.investors, investor] }));
        setModal(null); setSelectedInvestorId(""); notify("Inversor guardado");
      }} />}
      {modal === "contribution" && <ContributionModal rate={rate} investor={selectedInvestor} contribution={selectedContribution} remove={selectedInvestor && selectedContribution ? () => { if (deleteContribution(selectedInvestor, selectedContribution)) { setModal(null); setSelectedInvestorId(""); setSelectedContributionId(""); } } : undefined} close={() => { setModal(null); setSelectedInvestorId(""); setSelectedContributionId(""); }} save={(contribution) => {
        setData((current) => ({ ...current, investors: current.investors.map((investor) => investor.id === selectedInvestorId ? { ...investor, contributions: investor.contributions.some((item) => item.id === contribution.id) ? investor.contributions.map((item) => item.id === contribution.id ? contribution : item) : [...investor.contributions, contribution] } : investor) }));
        setModal(null); setSelectedInvestorId(""); setSelectedContributionId(""); notify("Aporte guardado");
      }} />}
      <AssistantChat getContext={assistantContext} describe={describeAction} apply={applyAssistantActions} />
      {toast && <div className="toast" role="status">✓ {toast.message}{toast.undo && <button type="button" onClick={() => { const previous = toast.undo; if (previous) setData(previous); notify("Listo, volvió a como estaba"); }}>Deshacer</button>}</div>}
    </main>
  );
}
