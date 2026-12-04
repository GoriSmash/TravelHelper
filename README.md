# TravelHelper

A mobile-friendly itinerary tracker for your trips. Plan each day on a timeline, see every stop on a map, jump to Google Maps or Naver Map, and keep your budget in check.

It is a static web app: no server, no account, no build step. Your trips are saved in the browser on your device.

## Features

**Itinerary**
- Day-by-day timeline. The day picker stays pinned at the top, and you can change day by tapping a day, using the ‹ › buttons, swiping left/right, or pressing the arrow keys. It opens on today while you're travelling.
- Each stop has a time range, a type, a location, an estimated cost and notes.
- Travel distance between stops, with a one-tap **Directions** link.
- A red **Now** line on today's timeline. Past stops fade, and you can tick stops off as done.

**Calendar**
- The whole trip on one screen: one row per day, from early morning to night, with each stop as a block coloured by type (blue transport, amber food, green sightseeing…). No sideways scrolling, even on a phone.
- Tap a day to list its stops underneath; tap a stop to edit it, or **Open day** for the full timeline. A red line marks the current time while you're travelling, and on a wider screen the blocks show their titles.

**Map**
- An OpenStreetMap map with numbered, colour-coded pins for each day and a dashed route connecting them.
- Filter by day, tap a stop in the list to fly to its pin, or tap ◎ to see where you are.

**Map links**
- Every stop with a location gets a **Google Maps** link.
- Stops in **South Korea** also get a **Naver Map** link. Naver searches the Korean place name when one is known (for example 경복궁), which works much better in Naver.

**Budget**
- Track the budget in your home currency (e.g. USD) while paying in the local one (e.g. KRW). Each expense or stop cost can be entered in either currency and is converted for the totals.
- **Get today's rate** fetches a live exchange rate, or you can type your own.
- Total budget against spending, how much is left, and a suggested daily allowance for the days remaining.
- Spending by category and by day, plus how much you've paid in cash.
- Log expenses yourself, or turn a stop's estimated cost into an expense with one tap.

**Trip kit**
- Packing/prep checklist and free-form trip notes.
- **Add to calendar:** download an `.ics` file for Google Calendar, Apple Calendar or Outlook. Times are set in each stop's own time zone, with notes and map links in every event.
- Share the itinerary as text (KakaoTalk, messages, email).
- **Send to another device:** creates a link that adds a copy of the trip on your phone or another computer. The trip rides inside the link (after the `#`), which browsers never send to a server, so it isn't uploaded anywhere.
- Export or import a trip as a JSON file for backups.
- Delete a trip from its **⋯** menu on the home screen or from Trip kit, with a few seconds to **Undo**.

**Also**
- Installable on your phone's home screen, and the itinerary works offline.
- Dark mode, and a clean print layout.

## Use it

### On GitHub Pages (recommended)

1. In the repository, go to **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, pick `main` and `/ (root)`, then **Save**.
3. After a minute the app is live at `https://gorismash.github.io/TravelHelper/`.
4. On your phone, open that link and use **Add to Home Screen** to install it like an app.

### Locally

Serve the folder with any static file server, for example:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly as a file won't work, because browsers block JavaScript modules from `file://` URLs.

## Good to know

- **Data lives on your device.** Clearing your browser's site data deletes your trips, so use **Trip kit → Export file** to back them up. Different devices and browsers don't sync.
- **Place search** uses OpenStreetMap's Nominatim service. Searching in Korean or adding the city ("Haeundae Busan") helps. If a place can't be found, you can still save its name as text: it will get map links but no pin.
- **Exchange rates** are only fetched when you tap **Get today's rate** or **Update rate**, from open.er-api.com. Every amount is converted at the trip's current rate.

## Project layout

```
index.html              App shell
css/app.css             Styles (mobile-first, light/dark)
js/app.js               Views, forms and actions
js/store.js             Saving/loading trips (localStorage), sample trip
js/geo.js               Place search, distances, Google/Naver links
js/money.js             Currency conversion and live exchange rates
js/transfer.js          Trip links for moving a trip between devices
js/ics.js               Calendar (.ics) export with per-stop time zones
js/map.js               Leaflet map
js/constants.js         Categories, currencies, day colours
js/util.js              Date and money helpers
sw.js                   Offline support
vendor/leaflet/         Leaflet 1.9.4 (BSD-2-Clause), bundled
```

## License

MIT. Map data © OpenStreetMap contributors.
