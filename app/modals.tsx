import { FormEvent, useState } from "react";
import { AppState, BudgetGroup, BudgetItem, BudgetOffer, Category, Currency, ExchangeRateRecord, InvestmentPlan, Investor, InvestorContribution, money, Payment, PlanField, propertyCostWithCommission, shortDate, Subcategory, today, toUsd, uid, usdPlain } from "./model";
import { AmountField, ConversionHint, DateInput, FormActions, FormattedAmountInput, Modal, MoreOptions, RubroPicker, SubcategoryOptions, typeOptions } from "./ui";

// Edición de una línea ya cargada.
export function BudgetItemForm({ data, item, addNamedItem, remove, save }: { data: AppState; item: BudgetItem; addNamedItem: (kind: "category" | "subcategory") => string; remove: () => void; save: (item: BudgetItem) => void }) {
  const options = typeOptions(data.subcategories);
  const [amount, setAmount] = useState(item.amount.toString());
  const [currency, setCurrency] = useState<Currency>(item.currency);
  const [categoryId, setCategoryId] = useState(item.categoryId);
  const [subcategoryId, setSubcategoryId] = useState(options.some((option) => option.id === item.subcategoryId) ? item.subcategoryId : "");
  const [description, setDescription] = useState(item.description);
  const [typeMissing, setTypeMissing] = useState(false);
  return <form className="form-grid" onSubmit={(event) => {
    event.preventDefault();
    if (!subcategoryId) setTypeMissing(true);
    if (!subcategoryId || Number(amount) <= 0) return;
    save({ ...item, categoryId, subcategoryId, description: description.trim(), amount: Number(amount), currency });
  }}>
    <AmountField label="Monto previsto" currency={currency} setCurrency={setCurrency} amount={amount} setAmount={setAmount} />
    {currency === "USD" && <ConversionHint amount={amount} currency={currency} rate={item.rate} />}
    <label className="span-2"><span>Detalle (opcional)</span><input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ej: revoque y pintura del living" /></label>
    <SubcategoryOptions options={options} value={subcategoryId} setValue={(value) => { setSubcategoryId(value); setTypeMissing(false); }} error={typeMissing} />
    <label className="span-2"><span>Rubro</span><select value={categoryId} onChange={(event) => { const id = event.target.value === "__new" ? addNamedItem("category") : event.target.value; if (id) setCategoryId(id); }}>{data.categories.filter((category) => !category.archived || category.id === categoryId).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}<option value="__new">+ Nuevo rubro</option></select></label>
    <div className="form-actions span-2"><button type="button" className="danger-button" onClick={remove}>Eliminar</button><button type="submit" className="primary-button">Guardar cambios</button></div>
  </form>;
}

export function LinePayments({ payments, removePayment }: { payments: Payment[]; removePayment: (payment: Payment) => void }) {
  if (!payments.length) return null;
  return <div className="expense-payments line-payments">
    <span>Pagos realizados</span>
    {payments.slice().sort((a, b) => a.date.localeCompare(b.date)).map((payment) => <div key={payment.id}>
      <small>{shortDate(payment.date)}{payment.description ? ` · ${payment.description}` : ""}</small>
      <b>{money(payment.amount, payment.currency)}{payment.currency === "ARS" && <small className="usd-note">US$ {usdPlain(payment.amount / payment.rate)} · dólar {money(payment.rate, "ARS")}</small>}</b>
      <button type="button" className="link-danger" onClick={() => removePayment(payment)}>Eliminar</button>
    </div>)}
  </div>;
}

export function BudgetModal({ categories, subcategories, addNamedItem, close, save }: { categories: Category[]; subcategories: Subcategory[]; addNamedItem: (kind: "category" | "subcategory") => string; close: () => void; save: (group: BudgetGroup) => void }) {
  const [name, setName] = useState(""); const [categoryId, setCategoryId] = useState(""); const [subcategoryId, setSubcategoryId] = useState("");
  const [typeMissing, setTypeMissing] = useState(false);
  const [categoryMissing, setCategoryMissing] = useState(false);
  return <Modal title="Nueva comparación" close={close} wide><form className="form-grid rubro-form" onSubmit={(event) => { event.preventDefault(); if (!categoryId) setCategoryMissing(true); if (!subcategoryId) setTypeMissing(true); if (!categoryId || !subcategoryId) return; save({ id: uid("budget"), name: name.trim(), categoryId, subcategoryId, offers: [] }); }}>
    <label className="area-main"><span>¿Qué querés comparar?</span><input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej: sanitarios para el baño" /></label>
    <RubroPicker categories={categories} value={categoryId} setValue={(value) => { setCategoryId(value); setCategoryMissing(false); }} onNew={() => addNamedItem("category")} error={categoryMissing} />
    <SubcategoryOptions options={typeOptions(subcategories)} value={subcategoryId} setValue={(value) => { setSubcategoryId(value); setTypeMissing(false); }} error={typeMissing} />
    <FormActions close={close} label="Crear y agregar oferta" />
  </form></Modal>;
}

export function OfferModal({ rate, group, close, save }: { rate: number; group?: BudgetGroup; close: () => void; save: (offer: BudgetOffer) => void }) {
  const [supplier, setSupplier] = useState(""); const [date, setDate] = useState(today()); const [description, setDescription] = useState(""); const [amount, setAmount] = useState(""); const [currency, setCurrency] = useState<Currency>("ARS");
  const [showMore, setShowMore] = useState(false);
  if (!group) return null;
  return <Modal title={`Agregar oferta · ${group.name}`} close={close}><form className="form-grid" onSubmit={(event) => { event.preventDefault(); if (Number(amount) <= 0) return; save({ id: uid("offer"), supplier: supplier.trim(), date, description: description.trim(), amount: Number(amount), currency, rate }); }}>
    <label className="span-2"><span>Proveedor o empresa</span><input required value={supplier} onChange={(event) => setSupplier(event.target.value)} placeholder="Nombre del proveedor" /></label>
    <AmountField label="Monto total" currency={currency} setCurrency={setCurrency} amount={amount} setAmount={setAmount} />
    {currency === "USD" && <ConversionHint amount={amount} currency={currency} rate={rate} />}
    <MoreOptions open={showMore} setOpen={setShowMore} summary={`Fecha: ${date === today() ? "hoy" : shortDate(date)} · Descripción`}>
      <label><span>Fecha</span><DateInput required value={date} setValue={setDate} /></label>
      <label><span>Descripción (opcional)</span><input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Detalle breve" /></label>
    </MoreOptions>
    <FormActions close={close} label="Guardar oferta" />
  </form></Modal>;
}

export function InvestmentPlanModal({ field, plan, close, save }: { field: PlanField; plan: InvestmentPlan; close: () => void; save: (plan: InvestmentPlan) => void }) {
  const [propertyValue, setPropertyValue] = useState(plan.propertyValueUsd ? plan.propertyValueUsd.toString() : "");
  const [propertyCommissionPercent, setPropertyCommissionPercent] = useState(plan.propertyCommissionPercent.toString());
  const [ownMoney, setOwnMoney] = useState(plan.ownCapitalUsd ? plan.ownCapitalUsd.toString() : "");
  const [remodelBudget, setRemodelBudget] = useState(plan.remodelBudgetUsd ? plan.remodelBudgetUsd.toString() : "");
  const [salePrice, setSalePrice] = useState(plan.projectedSalePriceUsd ? plan.projectedSalePriceUsd.toString() : "");
  const [purchaseDate, setPurchaseDate] = useState(plan.purchaseDate);
  const [saleDate, setSaleDate] = useState(plan.projectedSaleDate);
  const commissionPercent = Math.max(0, Number(propertyCommissionPercent) || 0);
  const propertyTotal = propertyCostWithCommission(Number(propertyValue) || 0, commissionPercent);
  const titles: Record<PlanField, string> = { property: "Valor de la propiedad", remodel: "Remodelación proyectada", sale: "Venta proyectada", own: "Plata propia" };
  return <Modal title={titles[field]} close={close}><form className="form-grid" onSubmit={(event) => {
    event.preventDefault();
    save({ ...plan, propertyValueUsd: Number(propertyValue) || 0, propertyCommissionPercent: commissionPercent, ownCapitalUsd: Number(ownMoney) || 0, ownCapitalManual: true, remodelBudgetUsd: Number(remodelBudget) || 0, projectedSalePriceUsd: Number(salePrice) || 0, purchaseDate, projectedSaleDate: saleDate });
  }}>
    {field === "property" && <>
      <label className="span-2"><span>Valor de la propiedad (US$, sin comisiones)</span><FormattedAmountInput value={propertyValue} setValue={setPropertyValue} placeholder="US$" /></label>
      <label><span>Comisiones (%)</span><input type="number" min="0" step="0.1" value={propertyCommissionPercent} onChange={(event) => setPropertyCommissionPercent(event.target.value)} /></label>
      <label><span>Fecha de compra</span><DateInput value={purchaseDate} setValue={setPurchaseDate} /></label>
      <p className="conversion-hint span-2">Precio total con comisiones: <b>{money(propertyTotal, "USD")}</b></p>
    </>}
    {field === "remodel" && <label className="span-2"><span>Cuánto estimás gastar en la remodelación (US$)</span><FormattedAmountInput value={remodelBudget} setValue={setRemodelBudget} placeholder="US$" /></label>}
    {field === "sale" && <><label><span>Precio de venta estimado (US$)</span><FormattedAmountInput value={salePrice} setValue={setSalePrice} placeholder="US$" /></label><label><span>Fecha estimada de venta</span><DateInput value={saleDate} setValue={setSaleDate} /></label></>}
    {field === "own" && <label className="span-2"><span>Cuánta plata propia pusiste (US$)</span><FormattedAmountInput value={ownMoney} setValue={setOwnMoney} placeholder="US$" /></label>}
    <FormActions close={close} label="Guardar" />
  </form></Modal>;
}

export function InvestorModal({ investor, rate, close, save }: { investor?: Investor; rate: number; close: () => void; save: (investor: Investor) => void }) {
  const savedProfit = investor?.profitAmount ?? investor?.profitUsd ?? 0;
  const [name, setName] = useState(investor?.name ?? "");
  const [profit, setProfit] = useState(savedProfit ? savedProfit.toString() : "");
  const [profitCurrency, setProfitCurrency] = useState<Currency>(investor?.profitCurrency ?? "USD");
  const [firstDate, setFirstDate] = useState(today());
  const [firstAmount, setFirstAmount] = useState("");
  const [firstCurrency, setFirstCurrency] = useState<Currency>("USD");
  const [showMore, setShowMore] = useState(false);
  const profitConversionRate = investor?.profitCurrency === profitCurrency ? investor.profitRate ?? rate : rate;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || Number(profit) < 0 || (!investor && Number(firstAmount) <= 0)) return;
    const profitRate = profitConversionRate;
    save({
      id: investor?.id ?? uid("investor"),
      name: name.trim(),
      profitUsd: toUsd(Number(profit) || 0, profitCurrency, profitRate),
      profitAmount: Number(profit) || 0,
      profitCurrency,
      profitRate,
      contributions: investor?.contributions ?? [{ id: uid("contribution"), date: firstDate, amount: Number(firstAmount), currency: firstCurrency, rate }],
    });
  };
  return <Modal title={investor ? "Editar inversor" : "Nuevo inversor"} close={close}><form className="form-grid" onSubmit={submit}>
    <label className="span-2"><span>Nombre del inversor</span><input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Nombre y apellido" /></label>
    {!investor && <AmountField label="Cuánto invirtió" currency={firstCurrency} setCurrency={setFirstCurrency} amount={firstAmount} setAmount={setFirstAmount} />}
    <AmountField label="Ganancia que le vas a dar" currency={profitCurrency} setCurrency={setProfitCurrency} amount={profit} setAmount={setProfit} />
    <p className="conversion-hint span-2">Al final se le devuelve lo que invirtió más esta ganancia.{profitCurrency === "ARS" && profit ? ` Equivale a ${money(Number(profit) / profitConversionRate, "USD")}.` : ""}</p>
    {!investor && <MoreOptions open={showMore} setOpen={setShowMore} summary={`Fecha en que invirtió: ${firstDate === today() ? "hoy" : shortDate(firstDate)}`}>
      <label className="span-2"><span>Fecha en que invirtió</span><DateInput required value={firstDate} setValue={setFirstDate} /></label>
    </MoreOptions>}
    <FormActions close={close} label={investor ? "Guardar cambios" : "Guardar inversor"} />
  </form></Modal>;
}

export function ContributionModal({ investor, contribution, rate, remove, close, save }: { investor?: Investor; contribution?: InvestorContribution; rate: number; remove?: () => void; close: () => void; save: (contribution: InvestorContribution) => void }) {
  const [date, setDate] = useState(contribution?.date ?? today());
  const [amount, setAmount] = useState(contribution?.amount ? contribution.amount.toString() : "");
  const [currency, setCurrency] = useState<Currency>(contribution?.currency ?? "USD");
  if (!investor) return null;
  return <Modal title={`${contribution ? "Editar" : "Agregar"} aporte · ${investor.name}`} close={close}><form className="form-grid" onSubmit={(event) => {
    event.preventDefault();
    if (Number(amount) <= 0) return;
    save({ id: contribution?.id ?? uid("contribution"), date, amount: Number(amount), currency, rate: contribution?.currency === currency ? contribution.rate ?? rate : rate });
  }}>
    <AmountField label="Monto recibido" currency={currency} setCurrency={setCurrency} amount={amount} setAmount={setAmount} />
    {currency === "ARS" && <ConversionHint amount={amount} currency={currency} rate={contribution?.currency === currency ? contribution.rate ?? rate : rate} />}
    <label className="span-2"><span>Fecha en que entregó el dinero</span><DateInput required value={date} setValue={setDate} /></label>
    <FormActions close={close} label="Guardar aporte" deleteLabel={contribution ? "Eliminar aporte" : undefined} onDelete={remove} />
  </form></Modal>;
}

export function RateModal({ rate, date, source, history, close, save }: { rate: number; date: string; source: string; history: ExchangeRateRecord[]; close: () => void; save: (rate: number, date: string) => void }) {
  const [nextRate, setNextRate] = useState(rate.toString()); const [nextDate, setNextDate] = useState(date);
  const [showAllHistory, setShowAllHistory] = useState(false);
  return <Modal title="Cotización del dólar" close={close}><form className="form-grid" onSubmit={(event) => { event.preventDefault(); if (Number(nextRate) < 1) return; save(Number(nextRate), nextDate); }}>
    <p className="conversion-hint span-2">Fuente: {source}. Se usa el promedio diario entre compra y venta.</p>
    <label><span>Pesos por dólar</span><FormattedAmountInput required value={nextRate} setValue={setNextRate} /></label>
    <label><span>Fecha de cotización</span><DateInput required value={nextDate} setValue={setNextDate} /></label>
    {history.length > 0 && <div className="rate-history span-2"><span>Historial de cotizaciones · {history.length} períodos</span>{history.slice(0, showAllHistory ? undefined : 8).map((item) => <div key={item.date}><time>{shortDate(item.date)}</time><b>{money(item.rate, "ARS")}</b></div>)}{history.length > 8 && <button className="text-button" type="button" onClick={() => setShowAllHistory((visible) => !visible)}>{showAllHistory ? "Ver menos" : "Ver todo el año"}</button>}</div>}
    <FormActions close={close} label="Usar esta cotización" />
  </form></Modal>;
}
