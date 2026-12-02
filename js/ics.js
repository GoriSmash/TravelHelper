// Build an iCalendar (.ics) file from a trip, for Google Calendar, Apple
// Calendar or Outlook. Times are written in UTC, converted from each stop's
// own local time zone, so they land correctly wherever the calendar is.

import { catOf } from './constants.js';
import { googleMapsUrl, naverMapUrl, inKorea, hasCoords } from './geo.js';
import { addDays } from './util.js';

// Country → time zone, for countries with a single zone.
const COUNTRY_TZ = {
  kr: 'Asia/Seoul', jp: 'Asia/Tokyo', cn: 'Asia/Shanghai', tw: 'Asia/Taipei', hk: 'Asia/Hong_Kong',
  mo: 'Asia/Macau', sg: 'Asia/Singapore', th: 'Asia/Bangkok', vn: 'Asia/Ho_Chi_Minh', ph: 'Asia/Manila',
  my: 'Asia/Kuala_Lumpur', kh: 'Asia/Phnom_Penh', la: 'Asia/Vientiane', in: 'Asia/Kolkata', ae: 'Asia/Dubai',
  tr: 'Europe/Istanbul', gb: 'Europe/London', ie: 'Europe/Dublin', fr: 'Europe/Paris', de: 'Europe/Berlin',
  it: 'Europe/Rome', es: 'Europe/Madrid', pt: 'Europe/Lisbon', nl: 'Europe/Amsterdam', be: 'Europe/Brussels',
  ch: 'Europe/Zurich', at: 'Europe/Vienna', cz: 'Europe/Prague', pl: 'Europe/Warsaw', gr: 'Europe/Athens',
  dk: 'Europe/Copenhagen', se: 'Europe/Stockholm', no: 'Europe/Oslo', fi: 'Europe/Helsinki', is: 'Atlantic/Reykjavik',
  nz: 'Pacific/Auckland', mx: 'America/Mexico_City', pe: 'America/Lima', co: 'America/Bogota', ar: 'America/Argentina/Buenos_Aires',
};

/** Best-guess IANA time zone for a location, or null. */
export function tzForLocation(loc) {
  if (!loc) return null;
  const cc = loc.countryCode;
  if (cc && COUNTRY_TZ[cc]) return COUNTRY_TZ[cc];
  if (!hasCoords(loc)) return null;
  const { lat, lng } = loc;
  if (cc === 'us' || cc === 'ca' || (!cc && lat > 24 && lat < 60 && lng < -52 && lng > -170)) {
    if (lng < -150) return 'Pacific/Honolulu';
    if (lng < -141 && lat > 51) return 'America/Anchorage';
    if (lng < -114.5) return 'America/Los_Angeles';
    if (lng < -102) return lat < 37 && lng > -115 && lng < -109 ? 'America/Phoenix' : 'America/Denver';
    if (lng < -87.5) return 'America/Chicago';
    return 'America/New_York';
  }
  if (cc === 'au') return lng < 129 ? 'Australia/Perth' : lng < 141 ? 'Australia/Adelaide' : lat > -29 ? 'Australia/Brisbane' : 'Australia/Sydney';
  if (cc === 'id') return lng < 115 ? 'Asia/Jakarta' : lng < 125 ? 'Asia/Makassar' : 'Asia/Jayapura';
  // Korea, by coordinates, for stops saved without a country code.
  if (inKorea(loc)) return 'Asia/Seoul';
  return null;
}

const deviceTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** The time zone most stops are in, used for stops that give no clue of their own. */
export function tripTz(trip) {
  const counts = new Map();
  for (const e of trip.events) {
    const tz = tzForLocation(e.location);
    if (tz) counts.set(tz, (counts.get(tz) || 0) + 1);
  }
  let best = null;
  for (const [tz, n] of counts) if (!best || n > counts.get(best)) best = tz;
  return best || deviceTz();
}

function tzOffsetMs(utcMs, tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'), g('second')) - utcMs;
}

/** UTC milliseconds for a wall-clock date and time in `tz`. */
export function zonedToUtc(date, time, tz) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const first = wall - tzOffsetMs(wall, tz);
  return wall - tzOffsetMs(first, tz); // second pass settles DST edges
}

const utcStamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const dateStamp = (iso) => iso.replace(/-/g, '');
const text = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const toMin = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

// Lines longer than 75 bytes are folded, as the format requires.
function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = '';
  let len = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (len + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      len = 0;
    }
    cur += ch;
    len += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/**
 * Work out start/end and time zone for every stop. A stop without a usable
 * location borrows the zone of the stop before it that day (e.g. in-flight
 * meals after leaving Atlanta), then the one after, then the trip's.
 */
export function planEntries(trip) {
  const fallback = tripTz(trip);
  const byDay = new Map();
  for (const e of trip.events) {
    if (!byDay.has(e.date)) byDay.set(e.date, []);
    byDay.get(e.date).push(e);
  }
  const entries = [];
  for (const [date, list] of byDay) {
    const timed = list.filter((e) => e.startTime).sort((a, b) => a.startTime.localeCompare(b.startTime));
    const zones = timed.map((e) => tzForLocation(e.location));
    for (let i = 0; i < timed.length; i++) {
      if (!zones[i]) zones[i] = zones.slice(0, i).reverse().find(Boolean) || zones.slice(i + 1).find(Boolean) || fallback;
    }
    timed.forEach((e, i) => {
      const tz = zones[i];
      const start = zonedToUtc(date, e.startTime, tz);
      let end;
      if (e.endTime) {
        const endDate = e.endTime > e.startTime ? date : addDays(date, 1); // e.g. 23:00–01:00
        end = zonedToUtc(endDate, e.endTime, tz);
      } else {
        const next = timed[i + 1];
        const gap = next ? toMin(next.startTime) - toMin(e.startTime) : 0;
        end = start + (gap > 0 && gap <= 120 ? gap : 60) * 60000;
      }
      entries.push({ event: e, allDay: false, start, end, tz });
    });
    for (const e of list.filter((x) => !x.startTime)) entries.push({ event: e, allDay: true, date, tz: fallback });
  }
  return entries.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
}

/**
 * @param {object} trip
 * @param {{reminder?: number, includeAnytime?: boolean, tripBanner?: boolean, emoji?: boolean}} opts
 *   reminder: minutes before each stop (0 = none)
 */
export function buildIcs(trip, { reminder = 0, includeAnytime = true, tripBanner = true, emoji = true } = {}) {
  const now = utcStamp(Date.now());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Travel Helper//Itinerary//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${text(trip.name)}`,
    `X-WR-TIMEZONE:${tripTz(trip)}`,
  ];

  if (tripBanner) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:trip-${trip.id}@travel-helper`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${dateStamp(trip.startDate)}`,
      `DTEND;VALUE=DATE:${dateStamp(addDays(trip.endDate, 1))}`,
      `SUMMARY:${text(`${emoji ? '✈️ ' : ''}${trip.name}`)}`,
      ...(trip.destination ? [`LOCATION:${text(trip.destination)}`] : []),
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }

  let count = 0;
  for (const entry of planEntries(trip)) {
    const e = entry.event;
    if (entry.allDay && !includeAnytime) continue;
    const cat = catOf(e.category);
    const loc = e.location;
    const desc = [];
    if (e.notes) desc.push(e.notes);
    if (loc) {
      desc.push(`Google Maps: ${googleMapsUrl(loc)}`);
      if (inKorea(loc)) desc.push(`Naver Map: ${naverMapUrl(loc)}`);
    }
    if (e.cost) desc.push(`Estimated cost: ${e.cost.toLocaleString()} ${e.costCurrency}`);
    desc.push(`${cat.label} · ${trip.name}`);

    lines.push('BEGIN:VEVENT', `UID:${e.id}@travel-helper`, `DTSTAMP:${now}`);
    if (entry.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${dateStamp(entry.date)}`, `DTEND;VALUE=DATE:${dateStamp(addDays(entry.date, 1))}`, 'TRANSP:TRANSPARENT');
    } else {
      lines.push(`DTSTART:${utcStamp(entry.start)}`, `DTEND:${utcStamp(entry.end)}`);
    }
    lines.push(`SUMMARY:${text(`${emoji ? `${cat.icon} ` : ''}${e.title}`)}`);
    if (loc) {
      const name = loc.localName && loc.localName !== loc.name ? `${loc.name} (${loc.localName})` : loc.name;
      const where = loc.address && !loc.address.startsWith(loc.name) ? `${name}, ${loc.address}` : loc.address || name;
      lines.push(`LOCATION:${text(where)}`);
      if (hasCoords(loc)) lines.push(`GEO:${loc.lat};${loc.lng}`);
    }
    lines.push(`DESCRIPTION:${text(desc.join('\n\n'))}`, `CATEGORIES:${text(cat.label)}`);
    if (reminder > 0 && !entry.allDay) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(e.title)}`, `TRIGGER:-PT${reminder}M`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
    count++;
  }
  lines.push('END:VCALENDAR');
  return { ics: lines.map(fold).join('\r\n') + '\r\n', count };
}

/** Time zones the calendar will use, for showing the user. */
export function zonesUsed(trip) {
  return [...new Set(planEntries(trip).filter((x) => !x.allDay).map((x) => x.tz))];
}
