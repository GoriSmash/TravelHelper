// Two-currency support. A trip has a local currency (what you pay in on the
// trip) and an optional home currency. `fx` is how many local units one home
// unit buys (e.g. 1 USD = 1390 KRW → fx = 1390). The budget is tracked in
// `budgetCurrency`, which is one of the two.

import { fmtMoney } from './util.js';

export const hasFx = (t) => !!t.homeCurrency && t.homeCurrency !== t.currency && t.fx > 0;

export const budgetCur = (t) => t.budgetCurrency || t.currency;

/** Currencies an amount on this trip can be entered in. */
export const tripCurrencies = (t) => (hasFx(t) ? [t.currency, t.homeCurrency] : [t.currency]);

export function convert(t, amount, from, to) {
  const n = Number(amount) || 0;
  if (!from || !to || from === to || !hasFx(t)) return n;
  if (from === t.currency && to === t.homeCurrency) return n / t.fx;
  if (from === t.homeCurrency && to === t.currency) return n * t.fx;
  return n;
}

export const toBudget = (t, amount, from) => convert(t, amount, from, budgetCur(t));

/** The trip's other currency, if conversion is possible. */
export function otherCur(t, cur) {
  if (!hasFx(t)) return null;
  if (cur === t.currency) return t.homeCurrency;
  if (cur === t.homeCurrency) return t.currency;
  return null;
}

/** "≈ $8.63" for an amount in `cur`, or '' when there is nothing to convert to. */
export function approx(t, amount, cur) {
  const o = otherCur(t, cur);
  return o ? `≈ ${fmtMoney(convert(t, amount, cur, o), o)}` : '';
}

/** Like approx(), but only when `cur` is not already the budget currency. */
export function approxBudget(t, amount, cur) {
  const bc = budgetCur(t);
  return cur === bc ? '' : `≈ ${fmtMoney(toBudget(t, amount, cur), bc)}`;
}

/** Live mid-market rate: local units per 1 home unit. */
export async function fetchRate(home, local) {
  const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(home)}`);
  if (!res.ok) throw new Error(`Rate service error (${res.status})`);
  const data = await res.json();
  const rate = data && data.rates && Number(data.rates[local]);
  if (!(rate > 0)) throw new Error(`No rate for ${home} → ${local}`);
  return rate;
}

/** Round a rate to something readable without losing precision that matters. */
export const roundRate = (r) => (r >= 100 ? Math.round(r * 100) / 100 : r >= 1 ? Math.round(r * 10000) / 10000 : Number(r.toPrecision(5)));
