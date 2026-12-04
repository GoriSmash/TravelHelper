import * as store from './store.js';
import { CATEGORIES, catOf, PAYMENT_METHODS, CURRENCIES, dayColor } from './constants.js';
import {
  esc, dateRange, daysBetween, addDays, todayISO, nowHHMM, fmtDay, fmtRange, fmtTime, fmtMoney, sum, slug, debounce,
} from './util.js';
import {
  searchPlaces, hasCoords, inKorea, googleMapsUrl, naverMapUrl, directionsUrl, distanceKm, fmtDistance, legIcon, boundsOf,
} from './geo.js';
import { mountMap, unmountMap, focusMarker } from './map.js';
import { tripLink, decodeTrip } from './transfer.js';
import { buildIcs, zonesUsed } from './ics.js';
import {
  hasFx, budgetCur, tripCurrencies, toBudget, approx, approxBudget, fetchRate, roundRate,
} from './money.js';

const $ = (s, root = document) => root.querySelector(s);
const topbar = $('#topbar');
const view = $('#view');
const tabbar = $('#tabbar');
const sheet = $('#sheet');
const toastEl = $('#toast');

// ---------------------------------------------------------------- icons

const svg = (d, size = 22) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  calendar: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  map: svg('<path d="M9 4 3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4z"/><path d="M9 4v13.5M15 6.5V20"/>'),
  mapSm: svg('<path d="M9 4 3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4z"/><path d="M9 4v13.5M15 6.5V20"/>', 16),
  wallet: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H19v2.5"/><rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><path d="M16.5 13.75h.01"/>'),
  timeline: svg('<path d="M6 3v18"/><circle cx="6" cy="7" r="2" fill="currentColor"/><circle cx="6" cy="17" r="2" fill="currentColor"/><path d="M11 7h9M11 17h6"/>'),
  kit: svg('<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5"/>'),
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  chevL: svg('<path d="M15 18l-6-6 6-6"/>', 20),
  chevR: svg('<path d="M9 18l6-6-6-6"/>', 20),
  dots: svg('<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>', 20),
  phone: svg('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>', 18),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', 18),
  calPlus: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M12 12.5v5M9.5 15h5"/>', 18),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', 16),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>', 20),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>', 20),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', 18),
  download: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>', 18),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 18),
};
const GOOGLE_MARK = '<span class="gm-mark" aria-hidden="true"></span>';
const NAVER_MARK = '<span class="nv-mark" aria-hidden="true">N</span>';

// ---------------------------------------------------------------- routing

let route = { parts: [], q: new URLSearchParams() };

function parseRoute() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  return { parts: path.split('/').filter(Boolean), q: new URLSearchParams(qs || '') };
}

const currentTrip = () => (route.parts[0] === 'trip' ? store.getTrip(route.parts[1]) : null);
const currentTab = () => (route.parts[0] === 'trip' ? route.parts[2] || 'itinerary' : 'home');

function render(keepScroll = false) {
  const y = window.scrollY;
  unmountMap();
  route = parseRoute();
  if (route.parts[0] === 'trip') {
    const trip = currentTrip();
    if (!trip) {
      location.replace('#/');
      return;
    }
    const tab = currentTab();
    renderTripChrome(trip, tab);
    const views = { itinerary: renderItinerary, calendar: renderCalendar, map: renderMapView, budget: renderBudget, more: renderKit };
    (views[tab] || renderItinerary)(trip, route.q);
    document.title = `${trip.name} · Travel Helper`;
  } else {
    renderHome();
    document.title = 'Travel Helper';
    if (route.parts[0] === 'import' && route.parts[1]) openImportLink(route.parts[1]);
  }
  window.scrollTo(0, keepScroll ? y : 0);
}

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

// ---------------------------------------------------------------- trip helpers

function tripDays(trip) {
  const set = new Set(dateRange(trip.startDate, trip.endDate));
  for (const e of trip.events) set.add(e.date);
  return [...set].sort();
}

const inRange = (trip, d) => d >= trip.startDate && d <= trip.endDate;
const dayIndex = (trip, d) => daysBetween(trip.startDate, d);
const dayLabel = (trip, d) => (inRange(trip, d) ? `Day ${dayIndex(trip, d) + 1}` : d < trip.startDate ? 'Before' : 'After');

function sortEvents(list) {
  return [...list].sort(
    (a, b) =>
      (a.startTime ? 0 : 1) - (b.startTime ? 0 : 1) ||
      a.startTime.localeCompare(b.startTime) ||
      a.title.localeCompare(b.title),
  );
}

function tripStatus(t) {
  const today = todayISO();
  if (today < t.startDate) {
    const n = daysBetween(today, t.startDate);
    return { kind: 'upcoming', text: n === 1 ? 'Starts tomorrow' : `Starts in ${n} days` };
  }
  if (today > t.endDate) return { kind: 'past', text: 'Completed' };
  const k = daysBetween(t.startDate, today) + 1;
  const n = daysBetween(t.startDate, t.endDate) + 1;
  return { kind: 'now', text: `Day ${k} of ${n}` };
}

const tripLength = (t) => daysBetween(t.startDate, t.endDate) + 1;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function mapLinks(loc) {
  if (!loc) return '';
  const google = `<a class="maplink google" href="${esc(googleMapsUrl(loc))}" target="_blank" rel="noopener">${GOOGLE_MARK}Google Maps</a>`;
  const naver = inKorea(loc)
    ? `<a class="maplink naver" href="${esc(naverMapUrl(loc))}" target="_blank" rel="noopener">${NAVER_MARK}Naver Map</a>`
    : '';
  return `<div class="maplinks">${google}${naver}</div>`;
}

// ---------------------------------------------------------------- home

function renderHome() {
  document.body.classList.remove('in-trip');
  topbar.innerHTML = `<div class="bar"><div class="brand"><span class="brand-mark" aria-hidden="true">✈</span>Travel Helper</div></div>`;
  tabbar.hidden = true;
  tabbar.innerHTML = '';

  const today = todayISO();
  const trips = store.getTrips();
  const active = trips.filter((t) => t.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = trips.filter((t) => t.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));

  const card = (t) => {
    const st = tripStatus(t);
    return `<div class="trip-item">
      <a class="trip-card" href="#/trip/${t.id}">
        <span class="pill ${st.kind}">${esc(st.text)}</span>
        <h2>${esc(t.name)}</h2>
        <p class="muted">${esc(t.destination)}${t.destination ? ' · ' : ''}${fmtRange(t.startDate, t.endDate)}</p>
        <p class="trip-meta">${plural(tripLength(t), 'day')} · ${plural(t.events.length, 'stop')}${t.budget ? ` · ${fmtMoney(t.budget, budgetCur(t))} budget` : ''}</p>
      </a>
      <button type="button" class="icon-btn trip-menu" data-action="trip-menu" data-id="${t.id}" aria-label="Options for ${esc(t.name)}">${ICON.dots}</button>
    </div>`;
  };

  view.innerHTML = `<section class="home">
    ${trips.length ? '' : `<div class="hero">
      <div class="hero-art" aria-hidden="true">🧳</div>
      <h1>Plan it, map it, track it.</h1>
      <p class="muted">Build a day-by-day itinerary, see every stop on a map, open places in Google Maps or Naver Map, and keep an eye on your budget. Everything is saved on this device.</p>
    </div>`}
    ${active.length ? `<h2 class="section-title">Upcoming &amp; current</h2><div class="trip-list">${active.map(card).join('')}</div>` : ''}
    ${past.length ? `<h2 class="section-title">Past trips</h2><div class="trip-list">${past.map(card).join('')}</div>` : ''}
    <div class="home-actions">
      <button type="button" class="btn primary" data-action="new-trip">${ICON.plus}New trip</button>
      <button type="button" class="btn" data-action="sample-trip">Try a sample trip (Korea)</button>
      <label class="btn ghost">Import trip file<input type="file" accept="application/json,.json" data-action="import-trip" hidden></label>
    </div>
  </section>`;
}

// ---------------------------------------------------------------- trip chrome

function renderTripChrome(trip, tab) {
  document.body.classList.add('in-trip');
  topbar.innerHTML = `<div class="bar">
    <a class="icon-btn" href="#/" aria-label="All trips">${ICON.back}</a>
    <div class="bar-title"><strong>${esc(trip.name)}</strong><span>${esc(trip.destination)}${trip.destination ? ' · ' : ''}${fmtRange(trip.startDate, trip.endDate)}</span></div>
    <button type="button" class="icon-btn" data-action="edit-trip" aria-label="Edit trip details">${ICON.edit}</button>
  </div>`;
  const tabs = [
    ['itinerary', 'Itinerary', ICON.timeline, ''],
    ['calendar', 'Calendar', ICON.calendar, '/calendar'],
    ['map', 'Map', ICON.map, '/map'],
    ['budget', 'Budget', ICON.wallet, '/budget'],
    ['more', 'Trip kit', ICON.kit, '/more'],
  ];
  tabbar.hidden = false;
  tabbar.innerHTML = tabs
    .map(([k, label, icon, path]) =>
      `<a href="#/trip/${trip.id}${path}" class="${k === tab ? 'active' : ''}"${k === tab ? ' aria-current="page"' : ''}>${icon}<span>${label}</span></a>`)
    .join('');
}

// ---------------------------------------------------------------- itinerary

function pickDay(trip, days, q) {
  const asked = q.get('day');
  if (asked && days.includes(asked)) return asked;
  const today = todayISO();
  return days.includes(today) ? today : days[0];
}

let currentDay = null;

function renderItinerary(trip, q) {
  const days = tripDays(trip);
  const day = pickDay(trip, days, q);
  currentDay = day;
  const today = todayISO();
  const chips = days.map((d) => dayChip(trip, d, d === day, today)).join('');
  view.innerHTML = `
    ${scroller('day-strip', 'Trip days', chips)}
    ${daySection(trip, day, days)}
    <button type="button" class="fab" data-action="new-event" data-date="${day}" aria-label="Add a stop">${ICON.plus}</button>`;
  setupScrollers();
  centerActive('.day-strip', '.day-chip.active', false);
}

function dayChip(trip, d, on, today) {
  const n = trip.events.filter((e) => e.date === d).length;
  return `<a class="day-chip${on ? ' active' : ''}${d === today ? ' today' : ''}" href="#/trip/${trip.id}?day=${d}" data-day="${d}" style="--c:${dayColor(dayIndex(trip, d))}"${on ? ' aria-current="date"' : ''}>
    <span class="dc-label">${dayLabel(trip, d)}</span>
    <span class="dc-date">${fmtDay(d, { weekday: 'short', day: 'numeric' })}</span>
    <span class="dc-count">${n ? plural(n, 'stop') : 'free'}</span>
  </a>`;
}

/** A horizontally scrolling row with fading edges and (on desktop) arrow buttons. */
function scroller(cls, label, inner) {
  return `<div class="scroll-wrap">
    <button type="button" class="strip-arrow prev" data-action="scroll-strip" data-dir="-1" aria-label="Scroll left" tabindex="-1">${ICON.chevL}</button>
    <nav class="scroller ${cls}" aria-label="${label}">${inner}</nav>
    <button type="button" class="strip-arrow next" data-action="scroll-strip" data-dir="1" aria-label="Scroll right" tabindex="-1">${ICON.chevR}</button>
  </div>`;
}

function setupScrollers() {
  for (const wrap of view.querySelectorAll('.scroll-wrap')) {
    const s = $('.scroller', wrap);
    const update = () => {
      const max = s.scrollWidth - s.clientWidth;
      wrap.classList.toggle('can-left', s.scrollLeft > 2);
      wrap.classList.toggle('can-right', s.scrollLeft < max - 2);
    };
    s.addEventListener('scroll', update, { passive: true });
    // A normal mouse wheel scrolls the row sideways.
    s.addEventListener('wheel', (e) => {
      if (s.scrollWidth <= s.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      s.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });
    update();
  }
}

function centerActive(stripSel, activeSel, smooth) {
  const s = $(stripSel);
  const c = s && $(activeSel, s);
  if (!c) return;
  const sr = s.getBoundingClientRect();
  const cr = c.getBoundingClientRect();
  s.scrollTo({ left: s.scrollLeft + (cr.left - sr.left) - (sr.width - cr.width) / 2, behavior: smooth ? 'smooth' : 'auto' });
}

/** Switch the itinerary to another day in place, with a slide in the direction of travel. */
function switchDay(day) {
  const trip = currentTrip();
  if (!trip || currentTab() !== 'itinerary') return;
  const days = tripDays(trip);
  if (!days.includes(day) || day === currentDay) return;
  const dir = day > currentDay ? 'next' : 'prev';
  currentDay = day;
  history.replaceState(null, '', `#/trip/${trip.id}?day=${day}`);
  route = parseRoute();
  for (const c of view.querySelectorAll('.day-chip')) {
    const on = c.dataset.day === day;
    c.classList.toggle('active', on);
    if (on) c.setAttribute('aria-current', 'date');
    else c.removeAttribute('aria-current');
  }
  const old = $('.day');
  old.insertAdjacentHTML('afterend', daySection(trip, day, days));
  old.remove();
  $('.day').classList.add(`enter-${dir}`);
  const fab = $('.fab');
  if (fab) fab.dataset.date = day;
  centerActive('.day-strip', '.day-chip.active', true);
  if (window.scrollY > 0) window.scrollTo({ top: 0 });
}

function stepDay(delta) {
  const trip = currentTrip();
  if (!trip) return;
  const days = tripDays(trip);
  const target = days[days.indexOf(currentDay) + delta];
  if (target) switchDay(target);
}

function daySection(trip, day, days) {
  const today = todayISO();
  const color = dayColor(dayIndex(trip, day));
  const i = days.indexOf(day);
  const prevDay = days[i - 1];
  const nextDay = days[i + 1];

  const events = sortEvents(trip.events.filter((e) => e.date === day));
  const located = events.filter((e) => hasCoords(e.location));
  let dist = 0;
  for (let k = 1; k < located.length; k++) dist += distanceKm(located[k - 1].location, located[k].location);
  const dayCost = sum(events, (e) => toBudget(trip, e.cost, e.costCurrency));

  // Timeline, with a travel leg between consecutive located stops and a "now" line on today.
  const isToday = day === today;
  const now = nowHHMM();
  let nowPlaced = !isToday || !events.some((e) => e.startTime);
  let prev = null;
  const items = [];
  for (const e of events) {
    if (!nowPlaced && (!e.startTime || e.startTime > now)) {
      items.push(nowLine(now));
      nowPlaced = true;
    }
    if (prev && hasCoords(e.location)) {
      const km = distanceKm(prev.location, e.location);
      if (km >= 0.05) {
        items.push(`<li class="leg"><span class="leg-text">${legIcon(km)} ≈ ${fmtDistance(km)}</span>
          <a href="${esc(directionsUrl(prev.location, e.location, km))}" target="_blank" rel="noopener">Directions</a></li>`);
      }
    }
    const end = e.endTime || e.startTime;
    const past = day < today || (isToday && !!end && end < now);
    items.push(eventItem(trip, e, past));
    if (hasCoords(e.location)) prev = e;
  }
  if (!nowPlaced) items.push(nowLine(now));

  const stats = [
    plural(events.length, 'stop'),
    dist ? `≈ ${fmtDistance(dist)} of travel` : '',
    dayCost ? `${fmtMoney(dayCost, budgetCur(trip))} planned` : '',
  ].filter(Boolean).join(' · ');

  const jumpToday = days.includes(today) && day !== today
    ? `<button type="button" class="btn small today-jump" data-action="go-day" data-day="${today}">Jump to today</button>` : '';

  return `<section class="day" style="--c:${color}" data-day="${day}">
    <header class="day-head">
      <div class="day-head-main">
        <h1>${dayLabel(trip, day)}${isToday ? ' <span class="pill now">Today</span>' : ''}</h1>
        <p class="day-date">${fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <p class="muted small">${stats}</p>
      </div>
      <div class="day-tools">
        <div class="stepper">
          <button type="button" class="icon-btn" data-action="go-day" data-day="${prevDay || ''}"${prevDay ? '' : ' disabled'} aria-label="Previous day">${ICON.chevL}</button>
          <button type="button" class="icon-btn" data-action="go-day" data-day="${nextDay || ''}"${nextDay ? '' : ' disabled'} aria-label="Next day">${ICON.chevR}</button>
        </div>
        ${located.length ? `<a class="btn small" href="#/trip/${trip.id}/map?day=${day}">${ICON.mapSm}Map</a>` : ''}
      </div>
    </header>
    ${jumpToday}
    ${events.length
      ? `<ol class="timeline">${items.join('')}</ol>`
      : `<div class="empty"><p>Nothing planned for this day yet.</p><button type="button" class="btn primary" data-action="new-event" data-date="${day}">${ICON.plus}Add a stop</button></div>`}
  </section>`;
}

const nowLine = (now) => `<li class="now-line" aria-label="Current time"><span>Now · ${fmtTime(now)}</span></li>`;

function eventItem(trip, e, past) {
  const c = catOf(e.category);
  const loc = e.location;
  const showLocal = loc && loc.localName && loc.localName !== loc.name;
  return `<li class="ev${e.done ? ' done' : ''}${past ? ' past' : ''}" data-cat="${esc(e.category)}">
    <div class="ev-time">${e.startTime
      ? `<strong>${fmtTime(e.startTime)}</strong>${e.endTime ? `<span>${fmtTime(e.endTime)}</span>` : ''}`
      : '<span>Anytime</span>'}</div>
    <div class="ev-dot" aria-hidden="true">${c.icon}</div>
    <article class="ev-card" data-action="edit-event" data-id="${e.id}">
      <div class="ev-head">
        <button type="button" class="ev-title" data-action="edit-event" data-id="${e.id}">
          <span class="ev-cat">${c.label}</span>
          <h3>${esc(e.title)}</h3>
        </button>
        <button type="button" class="check${e.done ? ' on' : ''}" data-action="toggle-event" data-id="${e.id}" aria-pressed="${e.done}" aria-label="${e.done ? 'Mark as not done' : 'Mark as done'}">${svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 16)}</button>
      </div>
      ${loc ? `<p class="ev-loc">${esc(loc.name || loc.address)}${showLocal ? ` <span lang="ko">${esc(loc.localName)}</span>` : ''}${hasCoords(loc) ? '' : ' <span class="tag">not on map</span>'}</p>` : ''}
      ${e.notes ? `<p class="ev-notes">${esc(e.notes)}</p>` : ''}
      ${loc || e.cost ? `<div class="ev-foot">${mapLinks(loc)}${e.cost ? `<span class="ev-cost">${fmtMoney(e.cost, e.costCurrency)}${approx(trip, e.cost, e.costCurrency) ? `<small>${approx(trip, e.cost, e.costCurrency)}</small>` : ''}</span>` : ''}</div>` : ''}
    </article>
  </li>`;
}

// ---------------------------------------------------------------- calendar

const toMin = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const hourLabel = (h) => (h % 24 === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);

/** Timed stops of a day as minute spans, with a lane for overlapping ones. */
function daySpans(events) {
  const timed = sortEvents(events).filter((e) => e.startTime);
  const spans = timed.map((e, i) => {
    const start = toMin(e.startTime);
    let end;
    if (e.endTime) end = e.endTime > e.startTime ? toMin(e.endTime) : 1440; // runs past midnight
    else {
      const next = timed[i + 1];
      const gap = next ? toMin(next.startTime) - start : 0;
      end = start + (gap > 0 && gap <= 120 ? gap : 60);
    }
    return { e, start, end: Math.min(Math.max(end, start + 15), 1440) };
  });
  const lanes = [];
  for (const sp of spans) {
    let k = lanes.findIndex((endAt) => endAt <= sp.start);
    if (k === -1) k = lanes.length < 3 ? lanes.length : lanes.indexOf(Math.min(...lanes));
    lanes[k] = sp.end;
    sp.lane = k;
  }
  return { spans, lanes: Math.max(lanes.length, 1) };
}

let calDay = null;

function renderCalendar(trip, q) {
  const days = tripDays(trip);
  const day = pickDay(trip, days, q);
  calDay = day;
  const today = todayISO();
  const now = nowHHMM();
  const byDay = new Map(days.map((d) => [d, trip.events.filter((e) => e.date === d)]));
  const plans = new Map(days.map((d) => [d, daySpans(byDay.get(d))]));

  // Hour range: from the earliest start to the latest end across the trip.
  const all = [...plans.values()].flatMap((p) => p.spans);
  let lo = all.length ? Math.floor(Math.min(...all.map((x) => x.start)) / 60) : 8;
  let hi = all.length ? Math.ceil(Math.max(...all.map((x) => x.end)) / 60) : 22;
  if (hi - lo < 6) hi = Math.min(24, lo + 6);
  if (hi - lo < 6) lo = hi - 6;
  const pct = (min) => ((min - lo * 60) / ((hi - lo) * 60)) * 100;
  const step = hi - lo > 15 ? 3 : 2;
  const ticks = [];
  for (let h = Math.ceil(lo / step) * step; h <= hi; h += step) ticks.push(h);

  const used = Object.keys(CATEGORIES).filter((k) => trip.events.some((e) => e.category === k));
  const legend = used.map((k) => `<span class="cal-key" style="--k:${CATEGORIES[k].color}">${CATEGORIES[k].label}</span>`).join('');

  let month = '';
  const rows = days.map((d) => {
    const { spans, lanes } = plans.get(d);
    const anytime = byDay.get(d).filter((e) => !e.startTime).length;
    const m = fmtDay(d, { month: 'short' });
    const monthRow = m !== month ? `<div class="cal-month">${esc(m)}</div>` : '';
    month = m;
    const blocks = spans.map(({ e, start, end, lane }) => {
      const c = catOf(e.category);
      const tip = `${fmtTime(e.startTime)}${e.endTime ? `–${fmtTime(e.endTime)}` : ''} · ${e.title}`;
      return `<span class="cal-ev${e.done ? ' done' : ''}" title="${esc(tip)}" style="left:${pct(start).toFixed(2)}%;width:${(pct(end) - pct(start)).toFixed(2)}%;top:${(lane / lanes) * 100}%;height:${100 / lanes}%;--k:${c.color}"><span>${esc(e.title)}</span></span>`;
    }).join('');
    const nowMark = d === today && toMin(now) >= lo * 60 && toMin(now) <= hi * 60
      ? `<span class="cal-now" style="left:${pct(toMin(now)).toFixed(2)}%" aria-label="Now"></span>` : '';
    const n = byDay.get(d).length;
    const cls = [d === day && 'sel', d === today && 'today', d < today && 'past'].filter(Boolean).join(' ');
    return `${monthRow}<button type="button" class="cal-row ${cls}" data-action="cal-day" data-day="${d}" aria-pressed="${d === day}" style="--c:${dayColor(dayIndex(trip, d))}" aria-label="${esc(`${dayLabel(trip, d)}, ${fmtDay(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${plural(n, 'stop')}`)}">
      <span class="cal-label"><span class="cal-wd">${fmtDay(d, { weekday: 'short' })}</span><span class="cal-dn">${fmtDay(d, { day: 'numeric' })}</span></span>
      <span class="cal-track">${blocks}${nowMark}</span>
      <span class="cal-any">${anytime ? `+${anytime}` : ''}</span>
    </button>`;
  }).join('');

  const total = trip.events.length;
  view.innerHTML = `
    <section class="cal">
      <header class="cal-head">
        <h1>Trip at a glance</h1>
        <p class="muted small">${plural(days.length, 'day')} · ${plural(total, 'stop')}${trip.events.some((e) => !e.startTime) ? ' · +N = anytime stops' : ''}</p>
        ${legend ? `<div class="cal-legend">${legend}</div>` : ''}
      </header>
      <div class="cal-grid card">
        <div class="cal-axis" aria-hidden="true"><span></span><span class="cal-ticks">${ticks.map((h) => `<span style="left:${pct(h * 60).toFixed(2)}%">${hourLabel(h)}</span>`).join('')}</span><span></span></div>
        <div class="cal-body">
          <div class="cal-lines" aria-hidden="true">${ticks.map((h) => `<i style="left:${pct(h * 60).toFixed(2)}%"></i>`).join('')}</div>
          ${rows}
        </div>
      </div>
      <div id="cal-agenda">${calAgenda(trip, day)}</div>
    </section>
    <button type="button" class="fab" data-action="new-event" data-date="${day}" aria-label="Add a stop">${ICON.plus}</button>`;
}

function calAgenda(trip, day) {
  const events = sortEvents(trip.events.filter((e) => e.date === day));
  const items = events.map((e) => {
    const c = catOf(e.category);
    return `<li><button type="button" class="cal-item${e.done ? ' done' : ''}" data-action="edit-event" data-id="${e.id}" style="--k:${c.color}">
      <span class="cal-time">${e.startTime ? fmtTime(e.startTime) : 'Anytime'}</span>
      <i aria-hidden="true"></i>
      <span class="cal-title">${esc(e.title)}</span>
    </button></li>`;
  }).join('');
  return `<article class="card cal-day" style="--c:${dayColor(dayIndex(trip, day))}">
    <div class="card-head">
      <div><h2 class="card-title">${dayLabel(trip, day)}${day === todayISO() ? ' <span class="pill now">Today</span>' : ''}</h2>
      <p class="muted small">${fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
      <a class="btn small" href="#/trip/${trip.id}?day=${day}">Open day ›</a>
    </div>
    ${events.length ? `<ul class="cal-list">${items}</ul>` : `<p class="muted small">Nothing planned yet. Tap + to add a stop.</p>`}
  </article>`;
}

/** Select a day on the calendar in place. */
function selectCalDay(day) {
  const trip = currentTrip();
  if (!trip || !day) return;
  calDay = day;
  history.replaceState(null, '', `#/trip/${trip.id}/calendar?day=${day}`);
  route = parseRoute();
  for (const r of view.querySelectorAll('.cal-row')) {
    const on = r.dataset.day === day;
    r.classList.toggle('sel', on);
    r.setAttribute('aria-pressed', on);
  }
  const box = $('#cal-agenda');
  box.innerHTML = calAgenda(trip, day);
  const fab = $('.fab');
  if (fab) fab.dataset.date = day;
  const r = box.getBoundingClientRect();
  const bottom = window.innerHeight - (tabbar.offsetHeight || 0);
  if (r.top > bottom - 120) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------------------------------------------------------------- map

function renderMapView(trip, q) {
  const days = tripDays(trip);
  const asked = q.get('day');
  const day = asked && days.includes(asked) ? asked : null;
  const shownDays = day ? [day] : days;

  const filters = [`<a class="filter-chip${day ? '' : ' active'}" href="#/trip/${trip.id}/map">All days</a>`]
    .concat(days.map((d) =>
      `<a class="filter-chip${d === day ? ' active' : ''}" style="--c:${dayColor(dayIndex(trip, d))}" href="#/trip/${trip.id}/map?day=${d}"><i class="swatch"></i>${dayLabel(trip, d)}</a>`))
    .join('');

  const points = [];
  const routes = [];
  const groups = [];
  let unlocated = 0;
  for (const d of shownDays) {
    const color = dayColor(dayIndex(trip, d));
    const all = sortEvents(trip.events.filter((e) => e.date === d));
    const evs = all.filter((e) => hasCoords(e.location));
    unlocated += all.length - evs.length;
    if (!evs.length) continue;
    routes.push({ color, coords: evs.map((e) => [e.location.lat, e.location.lng]) });
    evs.forEach((e, i) => {
      const time = e.startTime ? fmtTime(e.startTime) : 'Anytime';
      points.push({
        id: e.id,
        lat: e.location.lat,
        lng: e.location.lng,
        label: i + 1,
        color,
        title: e.title,
        popup: `<div class="pop"><strong>${esc(e.title)}</strong>
          <span class="muted">${dayLabel(trip, d)} · ${fmtDay(d)} · ${time}</span>
          ${e.location.name && e.location.name !== e.title ? `<span>${esc(e.location.name)}</span>` : ''}
          ${mapLinks(e.location)}</div>`,
      });
    });
    groups.push(`<div class="stop-group" style="--c:${color}">
      <h3><i class="swatch"></i>${dayLabel(trip, d)} · ${fmtDay(d)}</h3>
      <ol>${evs.map((e, i) => `<li><button type="button" data-action="focus-pin" data-id="${e.id}">
        <span class="num">${i + 1}</span><span class="stop-main"><strong>${esc(e.title)}</strong><small>${e.startTime ? fmtTime(e.startTime) : 'Anytime'}${e.location.name && e.location.name !== e.title ? ` · ${esc(e.location.name)}` : ''}</small></span>
      </button></li>`).join('')}</ol>
    </div>`);
  }

  view.innerHTML = `
    ${scroller('filter-strip', 'Filter by day', filters)}
    <div id="map" class="map" role="region" aria-label="Map of itinerary stops"></div>
    ${!points.length ? `<p class="map-empty">No stops with a map location ${day ? 'on this day' : 'yet'}. Add a location to a stop by searching for a place when you edit it.</p>` : ''}
    ${unlocated ? `<p class="muted small map-note">${plural(unlocated, 'stop')} ${unlocated === 1 ? 'has' : 'have'} no map location. Edit ${unlocated === 1 ? 'it' : 'them'} and search for the place to pin ${unlocated === 1 ? 'it' : 'them'}.</p>` : ''}
    <section class="stop-list">${groups.join('')}</section>`;

  setupScrollers();
  centerActive('.filter-strip', '.filter-chip.active', false);
  mountMap($('#map'), { points, routes });
}

// ---------------------------------------------------------------- budget

function renderBudget(trip) {
  const bc = budgetCur(trip);
  const fmt = (n) => fmtMoney(n, bc);
  const conv = (n) => {
    const a = approx(trip, n, bc);
    return a ? `<span class="conv">${a}</span>` : '';
  };
  const inBudget = (x) => toBudget(trip, x.amount, x.currency);

  const spent = sum(trip.expenses, inBudget);
  const planned = sum(trip.events, (e) => toBudget(trip, e.cost, e.costCurrency));
  const cash = sum(trip.expenses.filter((x) => x.method === 'cash'), inBudget);
  const budget = trip.budget;
  const remaining = budget - spent;
  const over = budget > 0 && spent > budget;
  const today = todayISO();
  const daysLeft = today < trip.startDate ? tripLength(trip) : today > trip.endDate ? 0 : daysBetween(today, trip.endDate) + 1;
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;

  const rateLine = hasFx(trip)
    ? `<div class="rate-line">
        <span>1 ${esc(trip.homeCurrency)} = <strong>${fmtMoney(trip.fx, trip.currency)}</strong>${trip.fxDate ? ` <span class="muted">· ${trip.fxDate === today ? 'today' : `set ${fmtDay(trip.fxDate, { month: 'short', day: 'numeric' })}`}</span>` : ''}</span>
        <button type="button" class="btn small ghost" data-action="refresh-rate">${ICON.refresh}Update rate</button>
      </div>`
    : `<div class="rate-line"><span class="muted">Spending in another currency? Add your home currency to track the budget in it.</span>
        <button type="button" class="btn small ghost" data-action="edit-trip">Set up</button></div>`;

  const summary = `<section class="card budget-summary">
    <div class="bs-row">
      <div><span class="label">Spent</span><strong class="big">${fmt(spent)}</strong>${conv(spent)}</div>
      <div class="right"><span class="label">Budget</span><strong>${budget ? fmt(budget) : 'Not set'}</strong>${budget ? conv(budget) : ''}</div>
    </div>
    ${budget
      ? `<div class="meter${over ? ' over' : ''}" role="meter" aria-label="Budget used" aria-valuemin="0" aria-valuemax="${budget}" aria-valuenow="${spent}"><span style="width:${pct}%"></span></div>
        <div class="bs-row small"><span>${Math.round((spent / budget) * 100)}% used</span>
        <span class="${over ? 'neg' : 'pos'}">${over ? `${fmt(-remaining)} over budget` : `${fmt(remaining)} left`}</span></div>
        ${daysLeft && remaining > 0 ? `<p class="tip">You can spend about <strong>${fmt(remaining / daysLeft)}</strong> a day for the ${plural(daysLeft, 'day')} left. ${conv(remaining / daysLeft)}</p>` : ''}`
      : `<button type="button" class="btn small" data-action="edit-trip">Set a budget</button>`}
    ${rateLine}
  </section>`;

  const tiles = `<section class="tiles">
    <div class="tile"><span class="label">Planned in itinerary</span><strong>${fmt(planned)}</strong><small>Estimated costs on stops</small></div>
    <div class="tile"><span class="label">Paid in cash</span><strong>${fmt(cash)}</strong><small>${spent ? Math.round((cash / spent) * 100) : 0}% of spending</small></div>
  </section>`;

  // Spending by category.
  const byCat = Object.entries(CATEGORIES)
    .map(([k, c]) => ({ ...c, key: k, total: sum(trip.expenses.filter((x) => catOf(x.category) === c), inBudget) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
  const catSection = byCat.length
    ? `<section class="card"><h2 class="card-title">By category</h2><ul class="cat-bars">${byCat.map((c) => `<li>
        <span class="cb-label">${c.icon} ${c.label}</span><span class="cb-amt">${fmt(c.total)}</span>
        <span class="cb-bar"><span style="width:${(c.total / byCat[0].total) * 100}%"></span></span></li>`).join('')}</ul></section>`
    : '';

  // Spending by day, with buckets for expenses dated before or after the trip.
  const range = dateRange(trip.startDate, trip.endDate);
  const buckets = [];
  const before = sum(trip.expenses.filter((x) => x.date < trip.startDate), inBudget);
  if (before) buckets.push({ label: 'Pre', title: 'Before the trip', total: before, color: 'var(--muted)' });
  for (const d of range) {
    buckets.push({
      label: `D${dayIndex(trip, d) + 1}`,
      title: fmtDay(d),
      total: sum(trip.expenses.filter((x) => x.date === d), inBudget),
      color: dayColor(dayIndex(trip, d)),
      today: d === today,
    });
  }
  const after = sum(trip.expenses.filter((x) => x.date > trip.endDate), inBudget);
  if (after) buckets.push({ label: 'Post', title: 'After the trip', total: after, color: 'var(--muted)' });
  const maxDay = Math.max(...buckets.map((b) => b.total), 0);
  const daySection = spent
    ? `<section class="card"><h2 class="card-title">By day <span class="muted small">(${bc})</span></h2>
        <div class="day-bars" role="list">${buckets.map((b) => `<div class="db${b.today ? ' today' : ''}" role="listitem" title="${esc(b.title)}: ${esc(fmt(b.total))}">
          <span class="db-val">${b.total ? compact(b.total) : ''}</span>
          <span class="db-bar" style="height:${maxDay ? Math.max(2, (b.total / maxDay) * 100) : 2}%;--c:${b.color}"></span>
          <span class="db-label">${b.label}</span></div>`).join('')}</div></section>`
    : '';

  // Expense list, newest day first. Each shows what was paid, plus the budget-currency value.
  const byDate = new Map();
  for (const x of [...trip.expenses].sort((a, b) => b.date.localeCompare(a.date))) {
    if (!byDate.has(x.date)) byDate.set(x.date, []);
    byDate.get(x.date).push(x);
  }
  const list = trip.expenses.length
    ? [...byDate].map(([d, xs]) => `<div class="exp-group">
        <h3>${inRange(trip, d) ? `${dayLabel(trip, d)} · ` : ''}${fmtDay(d)}<span>${fmt(sum(xs, inBudget))}</span></h3>
        <ul class="exp-list">${xs.map((x) => {
          const alt = approxBudget(trip, x.amount, x.currency);
          return `<li><button type="button" class="exp-row" data-action="edit-expense" data-id="${x.id}">
          <span class="exp-icon" aria-hidden="true">${catOf(x.category).icon}</span>
          <span class="exp-main"><span>${esc(x.description)}</span><small>${catOf(x.category).label} · ${PAYMENT_METHODS[x.method] || 'Other'}</small></span>
          <span class="exp-amt">${fmtMoney(x.amount, x.currency)}${alt ? `<small>${alt}</small>` : ''}</span></button></li>`;
        }).join('')}</ul></div>`).join('')
    : `<div class="empty"><p>No expenses logged yet.</p></div>`;

  view.innerHTML = `<div class="stack">
    ${summary}${tiles}${catSection}${daySection}
    <section class="card">
      <div class="card-head"><h2 class="card-title">Expenses</h2><button type="button" class="btn small primary" data-action="new-expense">${ICON.plus}Add</button></div>
      ${list}
    </section>
  </div>
  <button type="button" class="fab" data-action="new-expense" aria-label="Add an expense">${ICON.plus}</button>`;
}

function compact(n) {
  try {
    return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  } catch {
    return String(Math.round(n));
  }
}

// ---------------------------------------------------------------- trip kit

function renderKit(trip) {
  const done = trip.checklist.filter((c) => c.done).length;
  const total = trip.checklist.length;
  view.innerHTML = `<div class="stack">
    <section class="card">
      <div class="card-head"><h2 class="card-title">Packing &amp; prep</h2><span class="muted small">${total ? `${done}/${total} done` : ''}</span></div>
      ${total ? `<div class="meter thin"><span style="width:${(done / total) * 100}%"></span></div>` : ''}
      <ul class="checklist">${trip.checklist.map((c) => `<li class="${c.done ? 'done' : ''}">
        <label><input type="checkbox" data-action="toggle-check" data-id="${c.id}"${c.done ? ' checked' : ''}><span>${esc(c.text)}</span></label>
        <button type="button" class="icon-btn small" data-action="delete-check" data-id="${c.id}" aria-label="Remove ${esc(c.text)}">${ICON.close}</button>
      </li>`).join('')}</ul>
      <form class="inline-form" data-form="add-check">
        <input name="text" placeholder="Add an item, e.g. Power adapter" maxlength="120" autocomplete="off" aria-label="New checklist item">
        <button type="submit" class="btn">Add</button>
      </form>
    </section>

    <section class="card">
      <div class="card-head"><h2 class="card-title">Notes</h2><span class="muted small" id="notes-status"></span></div>
      <textarea id="trip-notes" rows="6" placeholder="Addresses, booking numbers, emergency contacts, phrases…" aria-label="Trip notes">${esc(trip.notes)}</textarea>
    </section>

    <section class="card">
      <h2 class="card-title">Share &amp; back up</h2>
      <p class="muted small">Your trips live in this browser only. Send a trip to your phone or another computer with a link, or export a file as a backup.</p>
      <div class="btn-row">
        <button type="button" class="btn" data-action="calendar-trip">${ICON.calPlus}Add to calendar</button>
        <button type="button" class="btn" data-action="send-trip">${ICON.phone}Send to another device</button>
        <button type="button" class="btn" data-action="share-text">${ICON.share}Share itinerary</button>
        <button type="button" class="btn" data-action="export-trip">${ICON.download}Export file</button>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">Trip</h2>
      <div class="btn-row">
        <button type="button" class="btn" data-action="edit-trip">${ICON.edit}Edit details</button>
        <button type="button" class="btn danger" data-action="delete-trip">${ICON.trash}Delete trip</button>
      </div>
    </section>
  </div>`;
}

function itineraryText(trip) {
  const lines = [`${trip.name}${trip.destination ? ` — ${trip.destination}` : ''}`, fmtRange(trip.startDate, trip.endDate), ''];
  for (const d of tripDays(trip)) {
    const evs = sortEvents(trip.events.filter((e) => e.date === d));
    lines.push(`${dayLabel(trip, d)} · ${fmtDay(d, { weekday: 'long', month: 'short', day: 'numeric' })}`);
    if (!evs.length) lines.push('  Free day');
    for (const e of evs) {
      const time = e.startTime ? `${fmtTime(e.startTime)}${e.endTime ? `–${fmtTime(e.endTime)}` : ''}` : 'Anytime';
      const where = e.location && e.location.name && e.location.name !== e.title ? ` @ ${e.location.name}` : '';
      lines.push(`  ${time}  ${e.title}${where}`);
      if (e.location) lines.push(`    ${googleMapsUrl(e.location)}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

// ---------------------------------------------------------------- sheets (dialogs)

function openSheet(html, { onSubmit, onAction, onOpen } = {}) {
  sheet.innerHTML = `<form class="sheet-form">${html}</form>`;
  const form = $('form', sheet);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (onSubmit && onSubmit(data, form) === false) return;
    closeSheet();
  });
  form.addEventListener('click', (e) => {
    const el = e.target.closest('[data-close], [data-sheet]');
    if (!el) return;
    if (el.hasAttribute('data-close')) closeSheet();
    else if (onAction) onAction(el.dataset.sheet, el, form);
  });
  if (!sheet.open) sheet.showModal(); // a sheet can replace another in place
  if (onOpen) onOpen(form);
}

function closeSheet() {
  if (sheet.open) sheet.close();
}

sheet.addEventListener('click', (e) => {
  if (e.target === sheet) closeSheet(); // backdrop tap
});
sheet.addEventListener('close', () => {
  // 'close' fires a moment after close(). If another sheet has opened since
  // (e.g. a menu item that opens a new panel), leave its contents alone.
  if (!sheet.open) sheet.innerHTML = '';
});

const sheetHead = (title) =>
  `<header class="sheet-head"><h2>${title}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${ICON.close}</button></header>`;

function formError(form, msg) {
  const el = $('.form-error', form);
  el.textContent = msg;
  el.hidden = !msg;
  if (msg) el.scrollIntoView({ block: 'nearest' });
}

function validCurrency(c) {
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency: c });
    return /^[A-Z]{3}$/.test(c);
  } catch {
    return false;
  }
}

function catPicker(selected) {
  return `<div class="seg" role="radiogroup">${Object.entries(CATEGORIES)
    .map(([k, c]) => `<label class="seg-item"><input type="radio" name="category" value="${k}"${k === selected ? ' checked' : ''}><span>${c.icon} ${c.label}</span></label>`)
    .join('')}</div>`;
}

const currencyList = `<datalist id="currencies">${CURRENCIES.map((c) => `<option value="${c}">`).join('')}</datalist>`;

/** Amount input plus a currency switch (only when the trip has two currencies). */
function moneyInput(trip, name, value, currency, required = false) {
  const codes = tripCurrencies(trip);
  const cur = codes.includes(currency) ? currency : codes[0];
  const switcher = codes.length > 1
    ? `<div class="seg cur-seg">${codes.map((c) => `<label class="seg-item"><input type="radio" name="${name}Currency" value="${c}"${c === cur ? ' checked' : ''}><span>${c}</span></label>`).join('')}</div>`
    : `<input type="hidden" name="${name}Currency" value="${cur}"><span class="cur-fixed">${cur}</span>`;
  return `<div class="money-row">
    <input type="number" name="${name}" min="0" step="any" inputmode="decimal" value="${value || ''}" placeholder="0"${required ? ' required' : ''}>
    ${switcher}
  </div>`;
}

const lastHomeCurrency = () => {
  const withHome = store.getTrips().filter((t) => t.homeCurrency);
  return withHome.length ? withHome[withHome.length - 1].homeCurrency : 'USD';
};

function openTripSheet(trip) {
  const today = todayISO();
  const home = lastHomeCurrency();
  const t = trip || {
    name: '', destination: '', startDate: today, endDate: addDays(today, 2),
    currency: '', homeCurrency: home, fx: 0, fxDate: '', budgetCurrency: home, budget: '',
  };
  let fxDate = t.fxDate || '';

  openSheet(
    `${sheetHead(trip ? 'Edit trip' : 'New trip')}
    <div class="sheet-body">
      <label class="field"><span>Trip name</span><input name="name" required maxlength="80" value="${esc(t.name)}" placeholder="e.g. Spring in Seoul"></label>
      <label class="field"><span>Destination</span><input name="destination" maxlength="80" value="${esc(t.destination)}" placeholder="e.g. South Korea"></label>
      <div class="row2">
        <label class="field"><span>Start</span><input type="date" name="startDate" required value="${t.startDate}"></label>
        <label class="field"><span>End</span><input type="date" name="endDate" required value="${t.endDate}"></label>
      </div>
      ${trip ? `<label class="check-field"><input type="checkbox" name="shiftStops" checked><span>Move stops with the trip if the start date changes</span></label>` : ''}

      <fieldset class="group">
        <legend>Money</legend>
        <div class="row2">
          <label class="field"><span>Local currency</span><input name="currency" list="currencies" required maxlength="3" value="${esc(t.currency)}" autocapitalize="characters" placeholder="KRW"><small class="hint">What you pay in on the trip</small></label>
          <label class="field"><span>Home currency</span><input name="homeCurrency" list="currencies" maxlength="3" value="${esc(t.homeCurrency)}" autocapitalize="characters" placeholder="USD"><small class="hint">Optional</small></label>
        </div>
        <div class="field" id="fx-field">
          <span>Exchange rate</span>
          <div class="fx-row">
            <span id="fx-pre">1 USD =</span>
            <input type="number" name="fx" min="0" step="any" inputmode="decimal" value="${t.fx || ''}" placeholder="e.g. 1390" aria-label="Exchange rate">
            <span id="fx-post">KRW</span>
          </div>
          <div class="fx-actions"><button type="button" class="btn small" data-sheet="fetch-rate">${ICON.refresh}Get today's rate</button><small class="hint" id="fx-hint"></small></div>
        </div>
        <div class="field" id="bc-field"><span>Track budget in</span><div class="seg" id="bc-seg"></div></div>
        <label class="field"><span id="budget-label">Total budget</span><input type="number" name="budget" min="0" step="any" inputmode="decimal" value="${t.budget || ''}" placeholder="Optional"></label>
      </fieldset>
      ${currencyList}
      <p class="form-error" role="alert" hidden></p>
    </div>
    <footer class="sheet-foot"><span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">${trip ? 'Save' : 'Create trip'}</button></footer>`,
    {
      onOpen(form) {
        let budgetIn = t.budgetCurrency || t.currency;
        let hadHome = !!(t.homeCurrency && t.homeCurrency !== t.currency);
        const codes = () => {
          const local = form.currency.value.trim().toUpperCase();
          const homeC = form.homeCurrency.value.trim().toUpperCase();
          return { local, homeC: homeC && homeC !== local ? homeC : '' };
        };
        const sync = () => {
          const { local, homeC } = codes();
          $('#fx-field', form).hidden = !homeC;
          $('#fx-pre', form).textContent = `1 ${homeC || '…'} =`;
          $('#fx-post', form).textContent = local || '…';
          $('#fx-hint', form).textContent = fxDate ? `Rate from ${fxDate === todayISO() ? 'today' : fmtDay(fxDate)}` : '';
          const options = [local, homeC].filter(Boolean);
          // Adding a home currency switches budget tracking to it; that's almost always the point.
          if (homeC && !hadHome) budgetIn = homeC;
          hadHome = !!homeC;
          if (!options.includes(budgetIn)) budgetIn = homeC || local;
          $('#bc-field', form).hidden = options.length < 2;
          $('#bc-seg', form).innerHTML = options
            .map((c) => `<label class="seg-item"><input type="radio" name="budgetCurrency" value="${c}"${c === budgetIn ? ' checked' : ''}><span>${c}${c === homeC ? ' (home)' : ' (local)'}</span></label>`)
            .join('');
          $('#budget-label', form).textContent = `Total budget${budgetIn ? ` (${budgetIn})` : ''}`;
        };
        sync();
        form.currency.addEventListener('input', sync);
        form.homeCurrency.addEventListener('input', sync);
        form.fx.addEventListener('input', () => {
          fxDate = todayISO();
          $('#fx-hint', form).textContent = '';
        });
        // Switching the budget currency converts the amount already typed in.
        $('#bc-seg', form).addEventListener('change', (e) => {
          const next = e.target.value;
          const { local, homeC } = codes();
          const rate = Number(form.fx.value);
          const amount = Number(form.budget.value);
          if (amount > 0 && rate > 0 && next !== budgetIn) {
            const v = next === homeC ? amount / rate : amount * rate;
            form.budget.value = next === local && local === 'KRW' ? Math.round(v / 1000) * 1000 : Math.round(v);
          }
          budgetIn = next;
          $('#budget-label', form).textContent = `Total budget (${budgetIn})`;
        });
        form.startDate.addEventListener('change', () => {
          if (form.endDate.value < form.startDate.value) form.endDate.value = form.startDate.value;
        });
      },
      async onAction(action, el, form) {
        if (action !== 'fetch-rate') return;
        const local = form.currency.value.trim().toUpperCase();
        const homeC = form.homeCurrency.value.trim().toUpperCase();
        if (!validCurrency(local) || !validCurrency(homeC)) return formError(form, 'Enter both currency codes first, like KRW and USD.');
        formError(form, '');
        el.disabled = true;
        el.classList.add('busy');
        try {
          form.fx.value = roundRate(await fetchRate(homeC, local));
          fxDate = todayISO();
          $('#fx-hint', form).textContent = 'Rate from today';
        } catch {
          formError(form, "Couldn't get a live rate (are you offline?). You can type the rate in yourself.");
        } finally {
          el.disabled = false;
          el.classList.remove('busy');
        }
      },
      onSubmit(data, form) {
        const currency = data.currency.trim().toUpperCase();
        let homeCurrency = (data.homeCurrency || '').trim().toUpperCase();
        if (homeCurrency === currency) homeCurrency = '';
        const fx = Number(data.fx) || 0;
        if (data.endDate < data.startDate) return formError(form, 'The end date must be on or after the start date.'), false;
        if (daysBetween(data.startDate, data.endDate) > 365) return formError(form, 'Trips can be at most a year long.'), false;
        if (!validCurrency(currency)) return formError(form, `“${currency}” is not a currency code. Use a 3-letter code like KRW or USD.`), false;
        if (homeCurrency && !validCurrency(homeCurrency)) return formError(form, `“${homeCurrency}” is not a currency code.`), false;
        if (homeCurrency && !(fx > 0)) return formError(form, `Enter how many ${currency} one ${homeCurrency} buys, or tap “Get today's rate”.`), false;
        const patch = {
          name: data.name.trim(),
          destination: data.destination.trim(),
          startDate: data.startDate,
          endDate: data.endDate,
          currency,
          homeCurrency,
          fx: homeCurrency ? fx : 0,
          fxDate: homeCurrency ? fxDate || todayISO() : '',
          budgetCurrency: data.budgetCurrency || currency,
          budget: data.budget,
        };
        if (trip) {
          if (data.shiftStops && trip.startDate !== data.startDate) {
            const delta = daysBetween(trip.startDate, data.startDate);
            patch.events = trip.events.map((e) => ({ ...e, date: addDays(e.date, delta) }));
          }
          store.updateTrip(trip.id, patch);
          render(true);
          toast('Trip updated');
        } else {
          const nt = store.addTrip(patch);
          go(`#/trip/${nt.id}`);
        }
      },
    },
  );
}

function openEventSheet(trip, ev, defaults = {}) {
  const days = tripDays(trip);
  const e = ev || {
    title: '', date: defaults.date && days.includes(defaults.date) ? defaults.date : days[0],
    startTime: '', endTime: '', category: 'sight', location: null, cost: 0, notes: '',
  };
  let picked = e.location ? { ...e.location } : null;
  let results = [];
  let searchCtl = null;

  openSheet(
    `${sheetHead(ev ? 'Edit stop' : 'Add a stop')}
    <div class="sheet-body">
      <label class="field"><span>What</span><input name="title" required maxlength="120" value="${esc(e.title)}" placeholder="e.g. Visit Gyeongbokgung Palace"></label>
      <label class="field"><span>Day</span><select name="date">${days.map((d) => `<option value="${d}"${d === e.date ? ' selected' : ''}>${dayLabel(trip, d)} · ${fmtDay(d)}</option>`).join('')}</select></label>
      <div class="row2">
        <label class="field"><span>Start time</span><input type="time" name="startTime" value="${esc(e.startTime)}"></label>
        <label class="field"><span>End time</span><input type="time" name="endTime" value="${esc(e.endTime)}"></label>
      </div>
      <div class="field"><span>Type</span>${catPicker(e.category)}</div>
      <div class="field">
        <span>Location</span>
        <div id="loc-picked"></div>
        <div class="loc-search">
          <input id="loc-q" name="locQuery" type="search" placeholder="Search for a place or address" autocomplete="off" enterkeyhint="search" aria-label="Search for a place">
          <button type="button" class="btn" data-sheet="loc-search">Search</button>
        </div>
        <ul id="loc-results" class="loc-results" aria-live="polite"></ul>
      </div>
      <div class="field"><span>Estimated cost</span>${moneyInput(trip, 'cost', e.cost, e.costCurrency || trip.currency)}</div>
      <label class="field"><span>Notes</span><textarea name="notes" rows="3" placeholder="Booking numbers, opening hours, tips…">${esc(e.notes)}</textarea></label>
      <p class="form-error" role="alert" hidden></p>
    </div>
    <footer class="sheet-foot">
      ${ev ? `<button type="button" class="btn danger ghost" data-sheet="delete">Delete</button><button type="button" class="btn ghost" data-sheet="log-expense">Log as expense</button>` : ''}
      <span class="spacer"></span>
      <button type="submit" class="btn primary">Save</button>
    </footer>`,
    {
      onOpen(form) {
        renderPicked(form);
        form.locQuery.addEventListener('keydown', (k) => {
          if (k.key === 'Enter') {
            k.preventDefault();
            search(form);
          }
        });
      },
      onAction(action, el, form) {
        if (action === 'loc-search') search(form);
        else if (action === 'loc-pick') {
          picked = results[Number(el.dataset.i)];
          if (!form.title.value.trim()) form.title.value = picked.name;
          clearSearch(form);
        } else if (action === 'loc-text') {
          const q = form.locQuery.value.trim();
          if (q) picked = { name: q };
          clearSearch(form);
        } else if (action === 'loc-clear') {
          picked = null;
          renderPicked(form);
        } else if (action === 'delete') {
          if (confirm(`Delete “${ev.title}”?`)) {
            store.remove(trip.id, 'events', ev.id);
            closeSheet();
            render(true);
            toast('Stop deleted');
          }
        } else if (action === 'log-expense') {
          const amount = Number(form.cost.value);
          if (!(amount > 0)) return formError(form, 'Enter an estimated cost first, then log it as an expense.');
          store.upsert(trip.id, 'expenses', {
            description: form.title.value.trim() || ev.title,
            amount,
            currency: form.costCurrency.value,
            category: form.category.value || ev.category,
            date: form.date.value,
            method: 'card',
          });
          toast('Added to your expenses');
        }
      },
      onSubmit(data) {
        let location = picked;
        const typed = (data.locQuery || '').trim();
        if (!location && typed) location = { name: typed };
        store.upsert(trip.id, 'events', {
          ...(ev ? { id: ev.id } : {}),
          title: data.title.trim(),
          date: data.date,
          startTime: data.startTime,
          endTime: data.endTime,
          category: data.category || 'other',
          location,
          cost: data.cost,
          costCurrency: data.costCurrency,
          notes: data.notes.trim(),
        });
        // Stay on the calendar when editing from it; otherwise follow the stop to its day.
        const dayPath = `#/trip/${trip.id}${currentTab() === 'calendar' ? '/calendar' : ''}?day=${data.date}`;
        if (ev && data.date !== ev.date) go(dayPath);
        else if (['itinerary', 'calendar'].includes(currentTab()) && route.q.get('day') !== data.date && !ev) go(dayPath);
        else render(true);
        toast(ev ? 'Stop updated' : 'Stop added');
      },
    },
  );

  function renderPicked(form) {
    const box = $('#loc-picked', form);
    if (!picked) {
      box.innerHTML = '';
      return;
    }
    const sub = picked.address && picked.address !== picked.name ? picked.address : '';
    box.innerHTML = `<div class="picked">
      <div><strong>${esc(picked.name || picked.address)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}
      <small class="${hasCoords(picked) ? 'ok' : 'warn'}">${hasCoords(picked) ? `Pinned on the map${inKorea(picked) ? ' · Naver Map link on' : ''}` : 'Not on the map. Search to pin it.'}</small></div>
      <button type="button" class="icon-btn small" data-sheet="loc-clear" aria-label="Remove location">${ICON.close}</button>
    </div>`;
  }

  function clearSearch(form) {
    form.locQuery.value = '';
    $('#loc-results', form).innerHTML = '';
    renderPicked(form);
  }

  async function search(form) {
    const q = form.locQuery.value.trim();
    const ul = $('#loc-results', form);
    if (!q) return;
    if (searchCtl) searchCtl.abort();
    searchCtl = new AbortController();
    ul.innerHTML = '<li class="muted small">Searching…</li>';
    const useText = `<li><button type="button" class="loc-text" data-sheet="loc-text">Use “${esc(q)}” without a map pin</button></li>`;
    try {
      const near = boundsOf(trip.events.map((x) => x.location).filter(Boolean), 1);
      results = await searchPlaces(q, { near, signal: searchCtl.signal });
      ul.innerHTML = results.length
        ? results.map((r, i) => `<li><button type="button" data-sheet="loc-pick" data-i="${i}"><strong>${esc(r.name)}</strong><small>${esc(r.address)}</small></button></li>`).join('') + useText
        : `<li class="muted small">No places found. Try a different spelling or add the city.</li>${useText}`;
    } catch (err) {
      if (err.name === 'AbortError') return;
      ul.innerHTML = `<li class="muted small">Place search isn't available right now (are you offline?).</li>${useText}`;
    }
  }
}

let lastExpenseCurrency = null;

function openExpenseSheet(trip, x) {
  const today = todayISO();
  const e = x || {
    description: '', amount: '', category: 'food',
    date: inRange(trip, today) ? today : today < trip.startDate ? today : trip.endDate, method: 'card',
    currency: lastExpenseCurrency && tripCurrencies(trip).includes(lastExpenseCurrency) ? lastExpenseCurrency : trip.currency,
  };
  openSheet(
    `${sheetHead(x ? 'Edit expense' : 'Add an expense')}
    <div class="sheet-body">
      <div class="field"><span>Amount</span>${moneyInput(trip, 'amount', e.amount, e.currency, true)}</div>
      <label class="field"><span>Date</span><input type="date" name="date" required value="${e.date}"></label>
      <label class="field"><span>What for</span><input name="description" required maxlength="100" value="${esc(e.description)}" placeholder="e.g. Bibimbap lunch"></label>
      <div class="field"><span>Category</span>${catPicker(e.category)}</div>
      <div class="field"><span>Paid with</span><div class="seg">${Object.entries(PAYMENT_METHODS)
        .map(([k, l]) => `<label class="seg-item"><input type="radio" name="method" value="${k}"${k === e.method ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
      <p class="form-error" role="alert" hidden></p>
    </div>
    <footer class="sheet-foot">
      ${x ? '<button type="button" class="btn danger ghost" data-sheet="delete">Delete</button>' : ''}
      <span class="spacer"></span>
      <button type="submit" class="btn primary">Save</button>
    </footer>`,
    {
      onAction(action) {
        if (action === 'delete' && confirm(`Delete “${x.description}”?`)) {
          store.remove(trip.id, 'expenses', x.id);
          closeSheet();
          render(true);
          toast('Expense deleted');
        }
      },
      onSubmit(data, form) {
        if (!(Number(data.amount) > 0)) return formError(form, 'Enter an amount greater than zero.'), false;
        store.upsert(trip.id, 'expenses', {
          ...(x ? { id: x.id } : {}),
          description: data.description.trim(),
          amount: data.amount,
          currency: data.amountCurrency,
          category: data.category || 'other',
          date: data.date,
          method: data.method || 'card',
        });
        lastExpenseCurrency = data.amountCurrency;
        render(true);
        toast(x ? 'Expense updated' : 'Expense added');
      },
    },
  );
}

function openTextSheet(title, text) {
  openSheet(`${sheetHead(title)}<div class="sheet-body"><p class="muted small">Copy the text below.</p><textarea class="mono" rows="14" readonly>${esc(text)}</textarea></div>`, {
    onOpen(form) {
      const ta = $('textarea', form);
      ta.focus();
      ta.select();
    },
  });
}

// ---------------------------------------------------------------- actions

document.addEventListener('click', async (e) => {
  if (sheet.contains(e.target)) return;
  const chip = e.target.closest('.day-chip');
  if (chip && currentTab() === 'itinerary' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    e.preventDefault();
    switchDay(chip.dataset.day);
    return;
  }
  const el = e.target.closest('a[href], [data-action]');
  if (!el || !el.dataset.action) return;
  const action = el.dataset.action;
  const trip = currentTrip();
  const id = el.dataset.id;

  switch (action) {
    case 'new-trip':
      openTripSheet(null);
      break;
    case 'sample-trip': {
      const t = store.addSampleTrip();
      go(`#/trip/${t.id}`);
      toast('Sample trip added — explore, then edit or delete it');
      break;
    }
    case 'edit-trip':
      openTripSheet(trip);
      break;
    case 'new-event':
      openEventSheet(trip, null, { date: el.dataset.date });
      break;
    case 'edit-event': {
      const ev = trip.events.find((x) => x.id === id);
      if (ev) openEventSheet(trip, ev);
      break;
    }
    case 'toggle-event': {
      const ev = trip.events.find((x) => x.id === id);
      if (ev) {
        store.upsert(trip.id, 'events', { id, done: !ev.done });
        render(true);
      }
      break;
    }
    case 'cal-day':
      selectCalDay(el.dataset.day);
      break;
    case 'go-day':
      if (el.dataset.day) switchDay(el.dataset.day);
      break;
    case 'scroll-strip': {
      const s = $('.scroller', el.parentElement);
      s.scrollBy({ left: Number(el.dataset.dir) * s.clientWidth * 0.75, behavior: 'smooth' });
      break;
    }
    case 'refresh-rate':
      await refreshRate(trip, el);
      break;
    case 'focus-pin':
      window.scrollTo({ top: 0, behavior: 'smooth' });
      focusMarker(id);
      break;
    case 'new-expense':
      openExpenseSheet(trip, null);
      break;
    case 'edit-expense': {
      const x = trip.expenses.find((y) => y.id === id);
      if (x) openExpenseSheet(trip, x);
      break;
    }
    case 'delete-check':
      store.remove(trip.id, 'checklist', id);
      render(true);
      break;
    case 'share-text':
      await shareItinerary(trip);
      break;
    case 'export-trip':
      exportTrip(trip);
      break;
    case 'delete-trip':
      deleteTripWithUndo(trip);
      break;
    case 'trip-menu': {
      const t = store.getTrip(id);
      if (t) openTripMenu(t);
      break;
    }
    case 'send-trip':
      openSendSheet(trip);
      break;
    case 'calendar-trip':
      openCalendarSheet(trip);
      break;
    default:
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.matches('[data-action="toggle-check"]')) {
    const trip = currentTrip();
    store.upsert(trip.id, 'checklist', { id: el.dataset.id, done: el.checked });
    render(true);
  } else if (el.matches('[data-action="import-trip"]') && el.files[0]) {
    try {
      const t = store.importTrip(JSON.parse(await el.files[0].text()));
      go(`#/trip/${t.id}`);
      toast(`Imported “${t.name}”`);
    } catch (err) {
      alert(err instanceof SyntaxError ? 'That file is not valid JSON.' : err.message);
    }
    el.value = '';
  }
});

document.addEventListener('submit', (e) => {
  const f = e.target;
  if (f.dataset.form !== 'add-check') return;
  e.preventDefault();
  const text = f.text.value.trim();
  if (!text) return;
  store.upsert(currentTrip().id, 'checklist', { text, done: false });
  render(true);
  $('[data-form="add-check"] input')?.focus();
});

const saveNotes = debounce((tripId, value) => {
  store.updateTrip(tripId, { notes: value });
  const s = $('#notes-status');
  if (s) s.textContent = 'Saved';
}, 500);

document.addEventListener('input', (e) => {
  if (e.target.id !== 'trip-notes') return;
  const s = $('#notes-status');
  if (s) s.textContent = 'Saving…';
  saveNotes(currentTrip().id, e.target.value);
});

async function shareItinerary(trip) {
  const text = itineraryText(trip);
  if (navigator.share) {
    try {
      await navigator.share({ title: trip.name, text });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Itinerary copied to the clipboard');
  } catch {
    openTextSheet('Itinerary', text);
  }
}

function exportTrip(trip) {
  const blob = new Blob([JSON.stringify(store.exportTrip(trip.id), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${slug(trip.name)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Trip file downloaded');
}

let toastTimer;
function toast(msg, { action, onAction, duration } = {}) {
  toastEl.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" class="toast-action">${esc(action)}</button>` : ''}`;
  toastEl.classList.toggle('has-action', !!action);
  toastEl.classList.add('show');
  if (action) {
    $('.toast-action', toastEl).addEventListener('click', () => {
      toastEl.classList.remove('show');
      onAction();
    }, { once: true });
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), duration || (action ? 7000 : 2600));
}

function deleteTripWithUndo(trip) {
  const removed = store.deleteTrip(trip.id);
  if (!removed) return;
  closeSheet();
  go('#/');
  toast(`Deleted “${trip.name}”`, {
    action: 'Undo',
    onAction() {
      store.restoreTrip(removed);
      render(true);
      toast('Trip restored');
    },
  });
}

function openTripMenu(trip) {
  openSheet(
    `${sheetHead(esc(trip.name))}
    <div class="sheet-body menu-list">
      <button type="button" class="menu-item" data-sheet="open">${ICON.calendar}<span>Open trip</span></button>
      <button type="button" class="menu-item" data-sheet="calendar">${ICON.calPlus}<span>Add to calendar</span></button>
      <button type="button" class="menu-item" data-sheet="send">${ICON.phone}<span>Send to another device</span></button>
      <button type="button" class="menu-item" data-sheet="export">${ICON.download}<span>Export file (backup)</span></button>
      <button type="button" class="menu-item danger" data-sheet="delete">${ICON.trash}<span>Delete trip</span></button>
    </div>`,
    {
      onAction(action) {
        if (action === 'open') {
          closeSheet();
          go(`#/trip/${trip.id}`);
        } else if (action === 'calendar') {
          closeSheet();
          openCalendarSheet(trip);
        } else if (action === 'send') {
          closeSheet();
          openSendSheet(trip);
        } else if (action === 'export') {
          closeSheet();
          exportTrip(trip);
        } else if (action === 'delete') {
          deleteTripWithUndo(trip);
        }
      },
    },
  );
}

async function openSendSheet(trip) {
  let link;
  try {
    link = await tripLink(store.getTrip(trip.id));
  } catch {
    toast("Couldn't create a link. Use Export file instead.");
    return;
  }
  const canShare = !!navigator.share;
  openSheet(
    `${sheetHead('Send to another device')}
    <div class="sheet-body">
      <ol class="steps">
        <li>${canShare ? 'Tap <strong>Share link</strong> and send it to yourself' : 'Copy the link and send it to yourself'}, for example by email, text or KakaoTalk.</li>
        <li>Open the link on your phone or other computer.</li>
        <li>Tap <strong>Add trip</strong>. A copy is saved on that device.</li>
      </ol>
      <p class="note">The link contains the whole trip, notes included, so only send it to yourself or people you trust. The trip goes straight from link to device and isn't uploaded anywhere. Copies don't stay in sync, so send it again after big changes.</p>
      <input class="link-box" value="${esc(link)}" readonly aria-label="Trip link">
    </div>
    <footer class="sheet-foot">
      <button type="button" class="btn ghost" data-sheet="file">${ICON.download}File instead</button>
      <span class="spacer"></span>
      <button type="button" class="btn${canShare ? '' : ' primary'}" data-sheet="copy">${ICON.link}Copy</button>
      ${canShare ? `<button type="button" class="btn primary" data-sheet="share">${ICON.share}Share link</button>` : ''}
    </footer>`,
    {
      async onAction(action, el, form) {
        if (action === 'copy') {
          try {
            await navigator.clipboard.writeText(link);
            toast('Link copied');
          } catch {
            const box = $('.link-box', form);
            box.focus();
            box.select();
          }
        } else if (action === 'share') {
          try {
            await navigator.share({ title: `${trip.name} · Travel Helper`, url: link });
          } catch {
            /* cancelled */
          }
        } else if (action === 'file') {
          exportTrip(trip);
        }
      },
    },
  );
}

const TZ_NAMES = { 'Asia/Seoul': 'Seoul', 'America/New_York': 'US Eastern', 'America/Chicago': 'US Central', 'America/Denver': 'US Mountain', 'America/Los_Angeles': 'US Pacific', 'Asia/Tokyo': 'Tokyo' };

const platform = () => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
};

const GOOGLE_IMPORT_URL = 'https://calendar.google.com/calendar/r/settings/export';

function openCalendarSheet(trip) {
  const timed = trip.events.filter((e) => e.startTime).length;
  const anytime = trip.events.length - timed;
  const zones = zonesUsed(trip).map((z) => TZ_NAMES[z] || z.split('/').pop().replace(/_/g, ' '));
  openSheet(
    `${sheetHead('Add to calendar')}
    <div class="sheet-body">
      <ol class="flow">
        <li class="on"><span>1</span>Choose options</li>
        <li><span>2</span>Download file</li>
        <li><span>3</span>Import into your calendar</li>
      </ol>
      <p>This creates a calendar file with your ${plural(trip.events.length, 'stop')} (${fmtRange(trip.startDate, trip.endDate)}), each with its notes and map links. You then import that file into Google, Apple or Outlook calendar; the next screen shows you how.</p>
      ${zones.length ? `<p class="note">Times are set in each stop's local time (${zones.map(esc).join(', ')}), so they show up correctly wherever you are. Stops without an end time last until the next one starts (up to 2 hours), or 1 hour otherwise.</p>` : ''}
      <label class="field"><span>Reminder before each stop</span>
        <select name="reminder">
          <option value="0">None</option>
          <option value="10">10 minutes before</option>
          <option value="30">30 minutes before</option>
          <option value="60">1 hour before</option>
        </select>
        <small class="hint">Apple Calendar uses these. Google Calendar ignores them and applies your calendar's default notifications.</small>
      </label>
      ${anytime ? `<label class="check-field"><input type="checkbox" name="includeAnytime" checked><span>Include ${plural(anytime, 'stop')} without a time as all-day items</span></label>` : ''}
      <label class="check-field"><input type="checkbox" name="tripBanner" checked><span>Add an all-day “${esc(trip.name)}” banner across the trip</span></label>
      <label class="check-field"><input type="checkbox" name="emoji" checked><span>Start titles with an icon (🍜 🏛️ 🚆) so types stand out</span></label>
      <p class="form-error" role="alert" hidden></p>
    </div>
    <footer class="sheet-foot"><span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary" id="cal-go">${ICON.download}Create calendar file</button></footer>`,
    {
      onSubmit(data, form) {
        const opts = {
          reminder: Number(data.reminder) || 0,
          includeAnytime: !anytime || data.includeAnytime === 'on',
          tripBanner: data.tripBanner === 'on',
          emoji: data.emoji === 'on',
        };
        const btn = $('#cal-go', form);
        btn.disabled = true;
        btn.classList.add('busy');
        btn.innerHTML = `<span class="spinner" aria-hidden="true"></span>Creating your calendar file…`;
        for (const el of form.querySelectorAll('input, select')) el.disabled = true;
        $('.flow li:nth-child(2)', form).classList.add('on');
        // A short pause so the progress state is visible; building the file itself is instant.
        setTimeout(() => {
          try {
            const result = downloadIcs(store.getTrip(trip.id), opts);
            showCalendarDone(trip, opts, result);
          } catch (err) {
            console.error(err);
            btn.disabled = false;
            btn.classList.remove('busy');
            btn.innerHTML = `${ICON.download}Try again`;
            for (const el of form.querySelectorAll('input, select')) el.disabled = false;
            formError(form, "Something went wrong creating the file. Please try again.");
          }
        }, 450);
        return false; // keep the sheet open; it turns into the "done" screen
      },
    },
  );
}

function downloadIcs(trip, opts) {
  const { ics, count } = buildIcs(trip, opts);
  const filename = `${slug(trip.name)}.ics`;
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return { count, filename };
}

function showCalendarDone(trip, opts, { count, filename }) {
  const p = platform();
  const steps = {
    desktop: `<ol class="steps">
        <li>Open Google Calendar's import page (button below).</li>
        <li>Optional but recommended: first create a calendar just for this trip. In the left sidebar, click <strong>+</strong> next to <strong>Other calendars</strong> → <strong>Create new calendar</strong>, and name it “${esc(trip.name)}”. It appears under <strong>My calendars</strong>.</li>
        <li>Under <strong>Import</strong>, click <strong>Select file from your computer</strong> and choose <strong>${esc(filename)}</strong> from your Downloads folder.</li>
        <li>In <strong>Add to calendar</strong>, pick the trip's calendar, then click <strong>Import</strong>. Google says how many events it added.</li>
      </ol>
      <p class="note">Using Apple Calendar or Outlook? Just double-click the downloaded file.</p>`,
    ios: `<ol class="steps">
        <li>Safari shows the file's events. If it doesn't, tap the download icon in the address bar, then the file.</li>
        <li>Tap <strong>Add All</strong> and choose a calendar. If you use Google Calendar, pick your Google calendar.</li>
      </ol>`,
    android: `<ol class="steps">
        <li>The file is in your <strong>Downloads</strong>.</li>
        <li>Google Calendar's phone app can't import files. Import it on a computer at calendar.google.com (<strong>Settings → Import &amp; export</strong>), and it syncs to your phone. Or open the file with Samsung Calendar if you have it.</li>
      </ol>`,
  }[p];
  openSheet(
    `${sheetHead('Calendar file ready')}
    <div class="sheet-body">
      <ol class="flow">
        <li class="on"><span>✓</span>Choose options</li>
        <li class="on"><span>✓</span>Download file</li>
        <li class="on now"><span>3</span>Import into your calendar</li>
      </ol>
      <div class="done-card" role="status">
        <div class="done-icon" aria-hidden="true">✓</div>
        <div><strong>${esc(filename)}</strong><span class="muted">${plural(count, 'event')}${opts.tripBanner ? ' + trip banner' : ''} · saved to ${p === 'ios' ? 'your downloads' : 'your Downloads folder'}</span></div>
      </div>
      <p><strong>Nothing has been added to your calendar yet.</strong> Finish with these steps:</p>
      ${steps}
    </div>
    <footer class="sheet-foot">
      <button type="button" class="btn ghost" data-sheet="again">${ICON.download}Download again</button>
      <span class="spacer"></span>
      ${p === 'ios' ? '<button type="button" class="btn primary" data-close>Done</button>' : `<a class="btn primary" href="${GOOGLE_IMPORT_URL}" target="_blank" rel="noopener">Open Google Calendar import</a>`}
    </footer>`,
    {
      onAction(action) {
        if (action === 'again') {
          downloadIcs(store.getTrip(trip.id), opts);
          toast('Downloaded again');
        }
      },
    },
  );
}

async function openImportLink(code) {
  history.replaceState(null, '', '#/'); // don't keep the trip data in the address bar or re-import on reload
  route = parseRoute();
  let data;
  try {
    data = await decodeTrip(code);
  } catch (err) {
    // Our own messages start with "This"; anything else means the link got cut off or garbled.
    alert(/^This /.test(err.message || '') ? err.message : 'This trip link is incomplete or damaged. Try sending it again, or use an exported file instead.');
    return;
  }
  const name = String(data.name || 'Untitled trip');
  const events = Array.isArray(data.events) ? data.events.length : 0;
  const twin = store.getTrips().find((t) => t.name === name && t.startDate === data.startDate);
  openSheet(
    `${sheetHead('Add this trip?')}
    <div class="sheet-body">
      <div class="import-card">
        <strong>${esc(name)}</strong>
        <span class="muted">${esc(data.destination || '')}${data.destination ? ' · ' : ''}${fmtRange(data.startDate, data.endDate)}</span>
        <span class="muted small">${plural(events, 'stop')}</span>
      </div>
      ${twin ? `<p class="note">You already have a trip called “${esc(name)}” on this device. Adding this creates a second copy; you can delete the old one afterwards.</p>` : ''}
    </div>
    <footer class="sheet-foot"><span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">Add trip</button></footer>`,
    {
      onSubmit() {
        const t = store.importTrip(data);
        go(`#/trip/${t.id}`);
        toast(`Added “${t.name}”`);
      },
    },
  );
}

// Swipe left/right on the itinerary to change day.
let touch = null;
view.addEventListener('touchstart', (e) => {
  if (currentTab() !== 'itinerary' || e.touches.length !== 1 || e.target.closest('.scroll-wrap')) {
    touch = null;
    return;
  }
  const t = e.touches[0];
  touch = { x: t.clientX, y: t.clientY, at: Date.now() };
}, { passive: true });
view.addEventListener('touchend', (e) => {
  if (!touch) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touch.x;
  const dy = t.clientY - touch.y;
  const quick = Date.now() - touch.at < 700;
  touch = null;
  if (quick && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) stepDay(dx < 0 ? 1 : -1);
}, { passive: true });

// ← / → change day on a keyboard.
document.addEventListener('keydown', (e) => {
  if (currentTab() !== 'itinerary' || sheet.open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest('input, textarea, select, [contenteditable]')) return;
  if (e.key === 'ArrowLeft') stepDay(-1);
  else if (e.key === 'ArrowRight') stepDay(1);
});

window.addEventListener('resize', () => {
  for (const s of view.querySelectorAll('.scroller')) s.dispatchEvent(new Event('scroll'));
});

async function refreshRate(trip, btn) {
  if (!trip.homeCurrency) return;
  if (btn) {
    btn.disabled = true;
    btn.classList.add('busy');
  }
  try {
    const fx = roundRate(await fetchRate(trip.homeCurrency, trip.currency));
    store.updateTrip(trip.id, { fx, fxDate: todayISO() });
    render(true);
    toast(`Rate updated: 1 ${trip.homeCurrency} = ${fx.toLocaleString()} ${trip.currency}`);
  } catch {
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('busy');
    }
    toast("Couldn't get a live rate. Are you offline?");
  }
}

// ---------------------------------------------------------------- boot

window.addEventListener('hashchange', () => render());
window.addEventListener('storage', (e) => {
  // Another tab changed the data: reload it so the two don't overwrite each other.
  if (e.key === 'travelhelper.v1') location.reload();
});

// Keep the "now" line and past/upcoming styling current on today's itinerary.
setInterval(() => {
  const trip = currentTrip();
  if (trip && currentTab() === 'itinerary' && !sheet.open && inRange(trip, todayISO())) render(true);
}, 60000);

if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // When a new version takes over, reload once so you're not left on the old one.
  // If a form is open, wait until it's closed so nothing typed is lost.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    if (sheet.open) sheet.addEventListener('close', () => location.reload(), { once: true });
    else location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then((reg) => reg.update())
    .catch(() => {});
}

render();
