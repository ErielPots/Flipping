import { FormEvent, useMemo, useState } from "react";
import { BudgetItem, Category, Currency, defaultSubcategoryIds, formatEditableAmount, money, parseEditableAmount, Payment, shortDate, Subcategory, today, toArs, uid, usdPlain, yesterday } from "./model";
import { DateInput, SubcategoryOptions, typeOptions } from "./ui";

export type Rubro = { id: string; name: string; items: BudgetItem[]; totalArs: number; paidArs: number; remainingArs: number };
type RemainingFor = (item: BudgetItem) => number;

const bothTypes = "sub-mano-obra-materiales";
// Tipo de lo último que se cargó en el rubro; si es el primero, las dos cosas juntas.
export const usualType = (items: BudgetItem[], categoryId: string) =>
  items.filter((item) => item.categoryId === categoryId && defaultSubcategoryIds.has(item.subcategoryId)).at(-1)?.subcategoryId ?? bothTypes;

// Reparte un pago entre las líneas del rubro, en orden, hasta agotarlo. Lo que sobra es un gasto no presupuestado.
export function splitPayment(amount: number, currency: Currency, rate: number, lines: BudgetItem[], remainingFor: RemainingFor) {
  let rest = amount;
  const parts: Array<{ line: BudgetItem; amount: number }> = [];
  lines.forEach((line) => {
    const owed = remainingFor(line);
    const max = line.currency === currency ? owed : line.currency === "ARS" ? owed / rate : owed * rate;
    if (rest <= 0.01 || max <= 0) return;
    // A un centavo de diferencia se usa el valor exacto, así la línea queda saldada.
    const part = rest >= max - 0.01 ? max : rest;
    parts.push({ line, amount: part });
    rest -= part;
  });
  return { parts, extra: rest > 0.01 ? Math.round(rest * 100) / 100 : 0 };
}

// Todo el pago en un solo lugar: a quién, cuánto y guardar. No hace falta que esté presupuestado.
export function PayForm({ rubros, items, remainingFor, rateFor, initialRubro = "", lineName, newRubro, save }: {
  rubros: Rubro[]; items: BudgetItem[]; remainingFor: RemainingFor; rateFor: (date: string) => number; initialRubro?: string;
  lineName: (item: BudgetItem) => string; newRubro: () => string; save: (payments: Payment[], extra?: BudgetItem) => void;
}) {
  const [rubroId, setRubroId] = useState(initialRubro);
  const [lineId, setLineId] = useState("");
  // null = todavía no se escribió un monto: se propone todo lo que falta.
  const [typed, setTyped] = useState<string | null>(null);
  const [chosenCurrency, setChosenCurrency] = useState<Currency | null>(null);
  const [date, setDate] = useState(today());
  const [otherDate, setOtherDate] = useState(false);
  const [note, setNote] = useState("");

  const rate = rateFor(date);
  const rubro = rubros.find((item) => item.id === rubroId);
  const pending = items.filter((item) => item.categoryId === rubroId && remainingFor(item) > 0.005);
  const lines = lineId ? pending.filter((item) => item.id === lineId) : pending;
  const currency: Currency = chosenCurrency ?? (lines.length > 0 && lines.every((item) => item.currency === "USD") ? "USD" : "ARS");
  const owed = lines.reduce((sum, item) => sum + (item.currency === currency ? remainingFor(item) : item.currency === "ARS" ? remainingFor(item) / rate : remainingFor(item) * rate), 0);
  const suggested = owed > 0 ? (Math.round(owed * 100) / 100).toString() : "";
  const amountText = typed ?? suggested;
  const amount = Number(amountText) || 0;
  const { parts, extra } = splitPayment(amount, currency, rate, lines, remainingFor);
  const left = Math.max(0, owed - amount);

  const pickRubro = (id: string) => { setRubroId(id); setLineId(""); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!rubroId || amount <= 0) return;
    const payment = (expenseId: string, value: number): Payment => ({ id: uid("pay"), expenseId, date, description: note.trim(), amount: value, currency, rate });
    const payments = parts.map((part) => payment(part.line.id, part.amount));
    const extraLine: BudgetItem | undefined = extra > 0 ? { id: uid("bitem"), categoryId: rubroId, subcategoryId: "sub-adicionales", description: note.trim() || "No estaba presupuestado", amount: extra, currency, rate } : undefined;
    if (extraLine) payments.push(payment(extraLine.id, extra));
    save(payments, extraLine);
    setRubroId(""); setLineId(""); setTyped(null); setChosenCurrency(null); setNote(""); setDate(today()); setOtherDate(false);
  };

  return <form className="pay-form" onSubmit={submit}>
    <div className="pay-amount">
      <button type="button" aria-label={`Moneda: ${currency === "ARS" ? "pesos" : "dólares"}. Tocá para cambiar`} onClick={() => { setChosenCurrency(currency === "ARS" ? "USD" : "ARS"); setTyped(null); }}>{currency === "ARS" ? "$" : "US$"}</button>
      <input aria-label="Cuánto pagaste" inputMode="decimal" autoComplete="off" placeholder="0" value={formatEditableAmount(amountText)} onFocus={(event) => event.target.select()} onChange={(event) => setTyped(parseEditableAmount(event.target.value))} />
    </div>
    <p className="pay-help" aria-live="polite">{!rubro ? "Elegí a quién le pagaste."
      : extra > 0 ? <><b>{money(extra, currency)}</b> no estaban presupuestados: se suman a {rubro.name} como adicional.</>
        : amount <= 0 ? "Escribí cuánto pagaste."
          : left > 0.01 ? <>Pago parcial. Van a faltar <b>{money(left, currency)}</b>.</>
            : <>Es todo lo que falta en {lineId ? "esa parte" : rubro.name}. ¿Pagaste menos? Cambiá el número.</>}</p>

    <div className="chips" role="radiogroup" aria-label="A quién le pagaste">
      {[...rubros.filter((item) => item.remainingArs > 0.5), ...rubros.filter((item) => item.remainingArs <= 0.5)].map((item) => <button type="button" role="radio" aria-checked={item.id === rubroId} key={item.id} onClick={() => pickRubro(item.id)}>{item.name}</button>)}
      <button type="button" className="chip-new" onClick={() => { const id = newRubro(); if (id) pickRubro(id); }}>+ Otro</button>
    </div>

    {pending.length > 1 && <label className="pay-row"><span>Por</span><select value={lineId} onChange={(event) => { setLineId(event.target.value); setTyped(null); }}>
      <option value="">Todo {rubro?.name}</option>
      {pending.map((item) => <option key={item.id} value={item.id}>{lineName(item)} ({money(remainingFor(item), item.currency)})</option>)}
    </select></label>}
    <div className="pay-row"><span>Fecha</span><div className="mini-chips">
      {[["Hoy", today()], ["Ayer", yesterday()]].map(([label, value]) => <button type="button" key={label} aria-pressed={!otherDate && date === value} onClick={() => { setDate(value); setOtherDate(false); }}>{label}</button>)}
      {otherDate ? <DateInput ariaLabel="Fecha del pago" required value={date} setValue={(value) => value && setDate(value)} /> : <button type="button" onClick={() => setOtherDate(true)}>Otra</button>}
    </div></div>
    <label className="pay-row"><span>Nota</span><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Opcional" /></label>
    <button type="submit" className="sun-button" disabled={!rubroId || amount <= 0}>{amount > 0 && rubro ? `Guardar pago de ${money(amount, currency)}` : "Guardar pago"}</button>
    {currency === "ARS" && amount > 0 && <small className="pay-usd">US$ {usdPlain(amount / rate)}, con el dólar a {money(rate, "ARS")}</small>}
  </form>;
}

type PlanRow = { key: string; categoryId: string; amount: string; currency: Currency; type: string; description: string };

// Presupuesto en forma de lista: un renglón por rubro, se escriben los montos y se guarda todo junto.
export function PlanBudget({ rubros, items, subcategories, rate, focusRubro, newRubro, save, close }: {
  rubros: Rubro[]; items: BudgetItem[]; subcategories: Subcategory[]; rate: number; focusRubro: string;
  newRubro: () => string; save: (items: BudgetItem[]) => void; close: () => void;
}) {
  const [edited, setEdited] = useState<PlanRow[]>([]);
  const options = typeOptions(subcategories);
  const blank = (categoryId: string, key: string): PlanRow => ({ key, categoryId, amount: "", currency: "ARS", type: usualType(items, categoryId), description: "" });
  const rowsFor = (categoryId: string) => {
    const own = edited.filter((row) => row.categoryId === categoryId);
    return own.some((row) => row.key === categoryId) ? own : [blank(categoryId, categoryId), ...own];
  };
  const change = (row: PlanRow, patch: Partial<PlanRow>) => setEdited((current) => {
    const next = { ...row, ...patch };
    return current.some((item) => item.key === row.key) ? current.map((item) => item.key === row.key ? next : item) : [...current, next];
  });
  const ready = edited.filter((row) => Number(row.amount) > 0);
  const total = ready.reduce((sum, row) => sum + toArs(Number(row.amount), row.currency, rate), 0);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready.length) return;
    save(ready.map((row) => ({ id: uid("bitem"), categoryId: row.categoryId, subcategoryId: row.type, description: row.description.trim(), amount: Number(row.amount), currency: row.currency, rate })));
  };
  return <form className="plan" onSubmit={submit}>
    <header><button type="button" className="text-button" onClick={close}>← Volver a la obra</button><h1>¿Cuánto vas a gastar?</h1><p>Escribí el monto al lado de cada rubro. Completá solo los que tengas y guardá todo junto.</p></header>
    <ul>{rubros.map((rubro) => <li key={rubro.id}>
      {rowsFor(rubro.id).map((row, index) => {
        const filled = Number(row.amount) > 0;
        return <div className={`plan-row ${filled ? "filled" : ""}`} key={row.key}>
          <label htmlFor={`plan-${row.key}`}>{index === 0 ? <><b>{rubro.name}</b>{rubro.totalArs > 0 && <small>Ya tiene {money(rubro.totalArs, "ARS")}</small>}</> : <small>Otro ítem de {rubro.name}</small>}</label>
          <div className="plan-amount">
            <button type="button" aria-label={`Moneda de ${rubro.name}: ${row.currency === "ARS" ? "pesos" : "dólares"}. Tocá para cambiar`} onClick={() => change(row, { currency: row.currency === "ARS" ? "USD" : "ARS" })}>{row.currency === "ARS" ? "$" : "US$"}</button>
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- se llegó acá para cargar justo este rubro */}
            <input id={`plan-${row.key}`} autoFocus={focusRubro === rubro.id && index === 0} inputMode="decimal" autoComplete="off" placeholder="0" value={formatEditableAmount(row.amount)} onChange={(event) => change(row, { amount: parseEditableAmount(event.target.value) })} />
          </div>
          {filled && <div className="plan-more">
            <SubcategoryOptions options={options} value={row.type} setValue={(type) => change(row, { type })} />
            <input aria-label={`Detalle de ${rubro.name}`} value={row.description} onChange={(event) => change(row, { description: event.target.value })} placeholder="Detalle (opcional), ej: revoque del living" />
          </div>}
        </div>;
      })}
      {rowsFor(rubro.id).every((row) => Number(row.amount) > 0) && <button type="button" className="text-button" onClick={() => { const row = blank(rubro.id, uid("row")); setEdited((current) => [...current, row]); }}>+ Otro ítem de {rubro.name}</button>}
    </li>)}</ul>
    <button type="button" className="text-button" onClick={newRubro}>+ Agregar un rubro que no está</button>
    <div className="plan-save"><span>{ready.length ? <>Vas a sumar <b>{money(total, "ARS")}</b></> : "Todavía no escribiste ningún monto"}</span><button type="submit" className="sun-button" disabled={!ready.length}>Guardar</button></div>
  </form>;
}

// La obra entera en una lista. El largo de cada barra es lo que pesa el rubro; la parte llena, lo pagado.
export function RubroList({ rubros, openId, toggle, pay, add, editLine, lineName, lineStatus }: {
  rubros: Rubro[]; openId: string; toggle: (id: string) => void; pay: (id: string) => void; add: (id: string) => void;
  editLine: (item: BudgetItem) => void; lineName: (item: BudgetItem) => string; lineStatus: (item: BudgetItem) => string;
}) {
  const biggest = Math.max(...rubros.map((rubro) => rubro.totalArs), 1);
  return <ul className="rubros">{rubros.map((rubro) => {
    const open = openId === rubro.id;
    const done = rubro.remainingArs < 0.5;
    const paidPercent = rubro.totalArs ? Math.min(100, (rubro.paidArs / rubro.totalArs) * 100) : 0;
    return <li key={rubro.id} className={open ? "open" : ""}>
      <button type="button" className="rubro-row" aria-expanded={open} onClick={() => toggle(rubro.id)}>
        <span className="rubro-name">{rubro.name}</span>
        <span className={`rubro-left ${done ? "done" : ""}`}>{done ? "✓ Pagado" : <><small>Falta</small> {money(rubro.remainingArs, "ARS")}</>}</span>
        <span className="rubro-bar" style={{ width: `${Math.max(8, (rubro.totalArs / biggest) * 100)}%` }}><span style={{ width: `${paidPercent}%` }} /></span>
        <small className="rubro-note">Pagaste {money(rubro.paidArs, "ARS")} de {money(rubro.totalArs, "ARS")}</small>
      </button>
      {open && <div className="rubro-detail">
        {rubro.items.map((item) => <button type="button" className="rubro-line" key={item.id} onClick={() => editLine(item)}>
          <span>{lineName(item)}<small>{lineStatus(item)}</small></span><b>{money(item.amount, item.currency)}</b><i aria-hidden="true">›</i>
        </button>)}
        <div className="rubro-actions"><button type="button" className="sun-button" onClick={() => pay(rubro.id)}>Pagar {rubro.name}</button><button type="button" className="text-button" onClick={() => add(rubro.id)}>+ Agregar gasto previsto</button></div>
      </div>}
    </li>;
  })}</ul>;
}

const monthName = (month: string) => { const label = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" }).format(new Date(`${month}-15T12:00:00`)); return label.charAt(0).toUpperCase() + label.slice(1); };

// Pagos hechos, por mes. Se filtran por rubro y se eliminan al tocarlos.
export function PaymentHistory({ payments, items, categories, lineName, remove }: { payments: Payment[]; items: BudgetItem[]; categories: Category[]; lineName: (item: BudgetItem) => string; remove: (payment: Payment) => void }) {
  const [filter, setFilter] = useState("");
  const [openId, setOpenId] = useState("");
  const lineOf = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const used = categories.filter((category) => payments.some((payment) => lineOf.get(payment.expenseId)?.categoryId === category.id));
  const visible = payments.filter((payment) => !filter || lineOf.get(payment.expenseId)?.categoryId === filter).slice().sort((a, b) => b.date.localeCompare(a.date));
  const months = [...new Set(visible.map((payment) => payment.date.slice(0, 7)))];
  const sum = (list: Payment[]) => list.reduce((total, payment) => total + toArs(payment.amount, payment.currency, payment.rate), 0);
  if (!payments.length) return <p className="nothing">Todavía no cargaste ningún pago.</p>;
  return <>
    {used.length > 1 && <label className="history-filter"><span>Ver</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">Todos los rubros</option>{used.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>}
    {months.map((month) => {
      const list = visible.filter((payment) => payment.date.startsWith(month));
      return <section className="month" key={month}>
        <h2>{monthName(month)}<span>{money(sum(list), "ARS")}</span></h2>
        <ul>{list.map((payment) => {
          const line = lineOf.get(payment.expenseId);
          const open = openId === payment.id;
          return <li key={payment.id}>
            <button type="button" className="history-row" aria-expanded={open} onClick={() => setOpenId(open ? "" : payment.id)}>
              <time dateTime={payment.date}>{Number(payment.date.slice(8, 10))}</time>
              <span><b>{categories.find((category) => category.id === line?.categoryId)?.name ?? "Sin rubro"}</b><small>{[line && lineName(line), payment.description].filter(Boolean).join(" · ")}</small></span>
              <strong>{money(payment.amount, payment.currency)}</strong>
            </button>
            {open && <div className="history-detail"><span>{shortDate(payment.date)}. {payment.currency === "ARS" ? <>Fueron US$ {usdPlain(payment.amount / payment.rate)}, con el dólar a {money(payment.rate, "ARS")}.</> : <>Fueron {money(payment.amount * payment.rate, "ARS")}, con el dólar a {money(payment.rate, "ARS")}.</>}</span><button type="button" className="danger-button" onClick={() => remove(payment)}>Eliminar pago</button></div>}
          </li>;
        })}</ul>
      </section>;
    })}
  </>;
}
