// Persistent app state, kept in this browser's localStorage.

import { uid, addDays, todayISO, isISODate } from './util.js';

const KEY = 'travelhelper.v1';

// Loaded at the bottom of this module, once every helper below is defined.
let state;

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.trips)) return { ...s, trips: s.trips.map(normalizeTrip) };
    }
  } catch (e) {
    console.warn('Could not read saved trips', e);
  }
  if (raw) {
    // Never silently lose data: keep the unreadable copy before anything overwrites it.
    try {
      localStorage.setItem(`${KEY}.backup-${Date.now()}`, raw);
    } catch {
      /* storage full or blocked */
    }
  }
  return { trips: [] };
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.warn('Could not save', e);
    return false;
  }
}

const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? 0 : Number(v));

function normalizeLocation(loc) {
  if (!loc || typeof loc !== 'object') return null;
  const out = {
    name: String(loc.name || '').trim(),
    localName: String(loc.localName || ''),
    address: String(loc.address || ''),
    countryCode: String(loc.countryCode || '').toLowerCase(),
  };
  const lat = Number(loc.lat);
  const lng = Number(loc.lng);
  if (loc.lat != null && loc.lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
    out.lat = lat;
    out.lng = lng;
  }
  return out.name || out.address || out.lat != null ? out : null;
}

export function normalizeTrip(t) {
  const start = isISODate(t.startDate) ? t.startDate : todayISO();
  const end = isISODate(t.endDate) && t.endDate >= start ? t.endDate : start;
  const currency = String(t.currency || 'USD').toUpperCase();
  let homeCurrency = String(t.homeCurrency || '').toUpperCase();
  if (homeCurrency === currency) homeCurrency = '';
  // `fx` = local units per 1 home unit. Older saves stored the inverse as `rate`.
  let fx = num(t.fx);
  if (!fx && num(t.rate) > 0) fx = 1 / num(t.rate);
  if (!homeCurrency) fx = 0;
  const codes = [currency, homeCurrency].filter(Boolean);
  const pick = (c) => {
    const code = String(c || '').toUpperCase();
    return codes.includes(code) ? code : currency;
  };
  return {
    id: t.id || uid(),
    name: String(t.name || 'Untitled trip'),
    destination: String(t.destination || ''),
    startDate: start,
    endDate: end,
    currency,
    homeCurrency,
    fx,
    fxDate: String(t.fxDate || ''),
    budgetCurrency: pick(t.budgetCurrency),
    budget: num(t.budget),
    notes: String(t.notes || ''),
    events: (Array.isArray(t.events) ? t.events : []).map((e) => ({
      id: e.id || uid(),
      title: String(e.title || 'Untitled'),
      date: isISODate(e.date) ? e.date : start,
      startTime: String(e.startTime || ''),
      endTime: String(e.endTime || ''),
      category: String(e.category || 'other'),
      location: normalizeLocation(e.location),
      cost: num(e.cost),
      costCurrency: pick(e.costCurrency),
      notes: String(e.notes || ''),
      done: !!e.done,
    })),
    expenses: (Array.isArray(t.expenses) ? t.expenses : []).map((x) => ({
      id: x.id || uid(),
      description: String(x.description || 'Expense'),
      amount: num(x.amount),
      currency: pick(x.currency),
      category: String(x.category || 'other'),
      date: isISODate(x.date) ? x.date : start,
      method: String(x.method || 'card'),
    })),
    checklist: (Array.isArray(t.checklist) ? t.checklist : []).map((c) => ({
      id: c.id || uid(),
      text: String(c.text || ''),
      done: !!c.done,
    })),
  };
}

export const getTrips = () => state.trips;
export const getTrip = (id) => state.trips.find((t) => t.id === id);

export function addTrip(data) {
  const trip = normalizeTrip({ ...data, id: uid() });
  state.trips.push(trip);
  save();
  return trip;
}

export function updateTrip(id, patch) {
  const i = state.trips.findIndex((t) => t.id === id);
  if (i < 0) return null;
  state.trips[i] = normalizeTrip({ ...state.trips[i], ...patch, id });
  save();
  return state.trips[i];
}

/** Remove a trip. Returns what's needed to undo it with restoreTrip(). */
export function deleteTrip(id) {
  const index = state.trips.findIndex((t) => t.id === id);
  if (index < 0) return null;
  const [trip] = state.trips.splice(index, 1);
  save();
  return { trip, index };
}

export function restoreTrip({ trip, index }) {
  if (getTrip(trip.id)) return;
  state.trips.splice(Math.min(index, state.trips.length), 0, trip);
  save();
}

/** Insert or update an item in one of a trip's lists (events, expenses, checklist). */
export function upsert(tripId, list, item) {
  const trip = getTrip(tripId);
  if (!trip) return null;
  const items = [...trip[list]];
  const i = item.id ? items.findIndex((x) => x.id === item.id) : -1;
  if (i >= 0) items[i] = { ...items[i], ...item };
  else items.push({ ...item, id: item.id || uid() });
  return updateTrip(tripId, { [list]: items });
}

export function remove(tripId, list, itemId) {
  const trip = getTrip(tripId);
  if (!trip) return null;
  return updateTrip(tripId, { [list]: trip[list].filter((x) => x.id !== itemId) });
}

/** Import a trip from exported JSON. Always gets a fresh id so it never overwrites. */
export function importTrip(obj) {
  const data = obj && obj.trip ? obj.trip : obj;
  if (!data || typeof data !== 'object' || !('name' in data || 'events' in data)) {
    throw new Error('That file does not look like a Travel Helper trip.');
  }
  return addTrip({ ...data, id: undefined });
}

export function exportTrip(id) {
  return { app: 'travel-helper', version: 1, exportedAt: new Date().toISOString(), trip: getTrip(id) };
}

/** A demo trip to Seoul and Busan, starting two weeks from today. */
export function addSampleTrip() {
  const s = addDays(todayISO(), 14);
  const d = (n) => addDays(s, n);
  const kr = (name, localName, lat, lng, address = '') => ({ name, localName, lat, lng, address, countryCode: 'kr' });
  const ev = (date, startTime, endTime, category, title, location, cost = 0, notes = '') =>
    ({ date, startTime, endTime, category, title, location, cost, notes });

  return addTrip({
    name: 'Seoul & Busan',
    destination: 'South Korea',
    startDate: s,
    endDate: d(3),
    currency: 'KRW',
    homeCurrency: 'USD',
    fx: 1390,
    fxDate: todayISO(),
    budgetCurrency: 'USD',
    budget: 1800,
    notes: 'Emergency: 112 (police), 119 (fire/ambulance), 1330 (tourist helpline, English).',
    events: [
      ev(d(0), '14:00', '15:30', 'transport', 'Land at Incheon Airport', kr('Incheon International Airport', '인천국제공항', 37.4602, 126.4407), 0, 'Pick up T-money card and eSIM at arrivals.'),
      ev(d(0), '16:30', '', 'lodging', 'Check in — Myeongdong hotel', kr('Myeongdong', '명동', 37.5636, 126.9826)),
      ev(d(0), '19:00', '21:00', 'food', 'Dinner at Gwangjang Market', kr('Gwangjang Market', '광장시장', 37.57, 126.9996), 30000, 'Try bindaetteok and mayak gimbap.'),
      ev(d(1), '09:30', '12:00', 'sight', 'Gyeongbokgung Palace', kr('Gyeongbokgung Palace', '경복궁', 37.5796, 126.977), 3000, 'Guard changing ceremony at 10:00. Free entry in hanbok.'),
      ev(d(1), '12:30', '13:30', 'food', 'Lunch in Insadong', kr('Insadong', '인사동', 37.574, 126.9849), 15000),
      ev(d(1), '14:00', '16:00', 'sight', 'Bukchon Hanok Village', kr('Bukchon Hanok Village', '북촌한옥마을', 37.5826, 126.983)),
      ev(d(1), '18:00', '20:00', 'sight', 'N Seoul Tower at sunset', kr('N Seoul Tower', 'N서울타워', 37.5512, 126.9882), 21000),
      ev(d(2), '08:00', '10:40', 'transport', 'KTX Seoul → Busan', kr('Seoul Station', '서울역', 37.5547, 126.9707), 59800, 'Car 5, seat 12A.'),
      ev(d(2), '11:30', '13:30', 'sight', 'Haeundae Beach', kr('Haeundae Beach', '해운대해수욕장', 35.1587, 129.1604)),
      ev(d(2), '15:00', '17:00', 'sight', 'Gamcheon Culture Village', kr('Gamcheon Culture Village', '감천문화마을', 35.0975, 129.0106), 2000),
      ev(d(2), '18:30', '', 'food', 'Seafood at Jagalchi Market', kr('Jagalchi Fish Market', '자갈치시장', 35.0966, 129.0306), 50000),
      ev(d(3), '10:00', '11:30', 'sight', 'Haedong Yonggungsa Temple', kr('Haedong Yonggungsa', '해동용궁사', 35.1884, 129.2233)),
      ev(d(3), '15:00', '', 'transport', 'Fly home from Gimhae Airport', kr('Gimhae International Airport', '김해국제공항', 35.1795, 128.9382)),
    ],
    expenses: [
      { description: 'Flights', amount: 790, currency: 'USD', category: 'transport', date: s, method: 'card' },
      { description: 'Hotels (3 nights)', amount: 480000, category: 'lodging', date: s, method: 'card' },
      { description: 'T-money card top-up', amount: 30000, category: 'transport', date: s, method: 'cash' },
    ],
    checklist: [
      { text: 'Passport', done: true },
      { text: 'K-ETA / visa checked', done: true },
      { text: 'Power adapter (Type C/F)', done: false },
      { text: 'Install Naver Map & KakaoT', done: false },
      { text: 'eSIM or pocket Wi-Fi', done: false },
    ],
  });
}

state = load();
