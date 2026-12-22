import { ReactNode } from "react";
import { Category, Currency, defaultSubcategoryIds, formatEditableAmount, money, parseEditableAmount, Subcategory, today } from "./model";

export function FormattedAmountInput({ value, setValue, ariaLabel, placeholder = "0", required = false, invalid = false, selectOnFocus = false }: { value: string; setValue: (value: string) => void; ariaLabel?: string; placeholder?: string; required?: boolean; invalid?: boolean; selectOnFocus?: boolean }) {
  return <input
    aria-label={ariaLabel}
    aria-invalid={invalid || undefined}
    required={required}
    type="text"
    inputMode="decimal"
    value={formatEditableAmount(value)}
    onChange={(event) => setValue(parseEditableAmount(event.target.value))}
    onFocus={selectOnFocus ? (event) => event.target.select() : undefined}
    placeholder={placeholder}
  />;
}

export function DateInput({ value, setValue, required = false, ariaLabel }: { value: string; setValue: (value: string) => void; required?: boolean; ariaLabel?: string }) {
  const isToday = value === today();
  return <span className={`date-input ${isToday ? "is-today" : ""}`}><input aria-label={ariaLabel} required={required} type="date" value={value} onChange={(event) => setValue(event.target.value)} />{isToday && <span className="date-today-label">Hoy</span>}</span>;
}

export function Modal({ title, close, children, wide = false }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className={`modal-card ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Cerrar">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function CurrencyFields({ currency, setCurrency }: { currency: Currency; setCurrency: (value: Currency) => void }) {
  return (
    <div className="currency-toggle" aria-label="Moneda">
      <button type="button" className={`currency-ars ${currency === "ARS" ? "active" : ""}`} onClick={() => setCurrency("ARS")}>ARS</button>
      <button type="button" className={`currency-usd ${currency === "USD" ? "active" : ""}`} onClick={() => setCurrency("USD")}>USD</button>
    </div>
  );
}

// Todo lo presupuestado es Mano de obra, Materiales, las dos cosas juntas o Adicionales.
export const typeOptions = (subcategories: Subcategory[]) => subcategories.filter((item) => !item.archived && defaultSubcategoryIds.has(item.id));

export function SubcategoryOptions({ options, value, setValue, error = false, hint }: { options: Subcategory[]; value: string; setValue: (value: string) => void; error?: boolean; hint?: string }) {
  return <div className="field span-2 area-type"><span>Tipo</span><div className={`choice-toggle types ${error ? "invalid" : ""}`} role="radiogroup" aria-label="Tipo">
    {options.map((item) => <button type="button" role="radio" aria-checked={value === item.id} key={item.id} className={value === item.id ? "active" : ""} onClick={() => setValue(item.id)}>{item.name}</button>)}
  </div>{error && <small className="field-error">Elegí si es mano de obra, materiales, las dos cosas juntas o adicionales.</small>}{hint && <small className="field-hint">{hint}</small>}</div>;
}

export function RubroPicker({ categories, value, setValue, onNew, error = false }: { categories: Category[]; value: string; setValue: (value: string) => void; onNew: () => string; error?: boolean }) {
  return <div className="field span-2 area-rubro"><span>Rubro</span><div className={`pick-grid rubros ${error ? "invalid" : ""}`} role="radiogroup" aria-label="Rubro">
    {categories.filter((item) => !item.archived).map((item) => <button type="button" role="radio" aria-checked={value === item.id} key={item.id} className={`pick-option ${value === item.id ? "active" : ""}`} onClick={() => setValue(item.id)}>{item.name}</button>)}
    <button type="button" className="pick-option add" onClick={() => { const id = onNew(); if (id) setValue(id); }}>＋ Nuevo rubro</button>
  </div>{error && <small className="field-error">Elegí un rubro.</small>}</div>;
}

export function AmountField({ label, currency, setCurrency, amount, setAmount, invalid = false, className = "span-2", selectOnFocus = false }: { label: string; currency: Currency; setCurrency: (value: Currency) => void; amount: string; setAmount: (value: string) => void; invalid?: boolean; className?: string; selectOnFocus?: boolean }) {
  return <div className={`amount-field ${className}`}><span>{label}</span><div className="amount-control"><CurrencyFields currency={currency} setCurrency={setCurrency} /><label className="amount-input"><span>{currency === "USD" ? "US$" : "$"}</span><FormattedAmountInput ariaLabel={`${label} en ${currency}`} required invalid={invalid} value={amount} setValue={setAmount} selectOnFocus={selectOnFocus} placeholder="0" /></label></div></div>;
}

export function ConversionHint({ amount, currency, rate }: { amount: string; currency: Currency; rate: number }) {
  if (!amount || Number(amount) <= 0) return null;
  return <p className="conversion-hint span-2">≈ {currency === "ARS" ? money(Number(amount) / rate, "USD") : money(Number(amount) * rate, "ARS")} (dólar {money(rate, "ARS")})</p>;
}

export function MoreOptions({ open, setOpen, title = "Más opciones", summary, children }: { open: boolean; setOpen: (value: boolean) => void; title?: string; summary: string; children: ReactNode }) {
  if (open) return <>{children}</>;
  return <button type="button" className="more-options span-2" onClick={() => setOpen(true)}><span>＋ {title}</span><small>{summary}</small></button>;
}

export function FormActions({ close, label, deleteLabel, onDelete }: { close: () => void; label: string; deleteLabel?: string; onDelete?: () => void }) {
  return <div className="form-actions span-2">{deleteLabel && onDelete && <button type="button" className="danger-button" onClick={onDelete}>{deleteLabel}</button>}<button type="button" className="secondary-button" onClick={close}>Cancelar</button><button type="submit" className="primary-button">{label}</button></div>;
}
