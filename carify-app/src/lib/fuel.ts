import type { Expense } from '@/data/types';

/**
 * Consumi calcolati con il metodo "da pieno a pieno": tra due pieni, i km percorsi sono la differenza
 * del contachilometri e il carburante usato è quanto si è messo dopo il primo pieno (rifornimenti parziali
 * compresi, fino al secondo pieno). Un rifornimento senza quantità rende il tratto non misurabile.
 */

export interface FuelUnit {
  /** "L", "kg", "kWh" */
  qty: string;
  /** Nome per i campi: "Litri", "Chili", "kWh" */
  label: string;
  /** true per l'elettrica: il valore principale è kWh/100 km invece di km per unità */
  per100: boolean;
}

export function fuelUnit(fuel?: string): FuelUnit {
  if (fuel === 'Elettrica') return { qty: 'kWh', label: 'kWh', per100: true };
  if (fuel === 'Metano') return { qty: 'kg', label: 'Chili', per100: false };
  return { qty: 'L', label: 'Litri', per100: false };
}

export interface FuelLeg {
  /** Data del pieno che chiude il tratto */
  date: string;
  km: number;
  qty: number;
  cost: number;
}

export interface FuelStats {
  legs: FuelLeg[];
  /** Totali sui tratti misurati */
  km: number;
  qty: number;
  cost: number;
  /** Prezzo medio per unità su tutti i rifornimenti con quantità */
  avgPrice: number | null;
  /** Rifornimenti registrati (con o senza quantità) */
  fills: number;
}

const isFuel = (e: Expense) => e.category === 'carburante';

export function fuelStats(expenses: Expense[]): FuelStats {
  const fills = expenses.filter(isFuel).sort((a, b) => a.date.localeCompare(b.date) || (a.km ?? 0) - (b.km ?? 0));
  const legs: FuelLeg[] = [];
  let start: Expense | null = null;
  let qty = 0;
  let cost = 0;
  let broken = false;
  for (const e of fills) {
    if (!start) {
      if (e.fullTank && e.km) start = e;
      continue;
    }
    if (!e.fuelQty) broken = true;
    qty += e.fuelQty ?? 0;
    cost += e.amount;
    if (!e.fullTank) continue;
    if (!e.km) {
      // pieno senza km: non si può misurare, si riparte dal prossimo pieno con i km
      start = null;
    } else {
      const km = e.km - start.km!;
      if (!broken && km > 0 && qty > 0) legs.push({ date: e.date, km, qty, cost });
      start = e;
    }
    qty = 0;
    cost = 0;
    broken = false;
  }
  const priced = fills.filter((e) => e.fuelQty && e.amount > 0);
  const pQty = priced.reduce((s, e) => s + e.fuelQty!, 0);
  return {
    legs,
    km: legs.reduce((s, l) => s + l.km, 0),
    qty: legs.reduce((s, l) => s + l.qty, 0),
    cost: legs.reduce((s, l) => s + l.cost, 0),
    avgPrice: pQty > 0 ? priced.reduce((s, e) => s + e.amount, 0) / pQty : null,
    fills: fills.length,
  };
}

/** Valore principale del consumo: km per unità, o kWh/100 km per l'elettrica */
export function efficiency(km: number, qty: number, unit: FuelUnit) {
  return unit.per100 ? (qty / km) * 100 : km / qty;
}

export function efficiencyLabel(unit: FuelUnit) {
  return unit.per100 ? `${unit.qty}/100 km` : `km/${unit.qty === 'L' ? 'l' : unit.qty}`;
}

/** Valore secondario: l/100 km (o km/kWh per l'elettrica) */
export function secondaryEfficiency(km: number, qty: number, unit: FuelUnit) {
  return unit.per100 ? `${dec(km / qty, 1)} km/${unit.qty}` : `${dec((qty / km) * 100, 1)} ${unit.qty === 'L' ? 'l' : unit.qty}/100 km`;
}

/** 12.345 -> "12,3" */
export function dec(n: number, digits = 1) {
  return n.toFixed(digits).replace('.', ',');
}
