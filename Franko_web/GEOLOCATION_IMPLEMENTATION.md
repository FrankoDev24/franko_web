# GPS Delivery-Address Detection — BigDataCloud Implementation Notes

Status: **implemented** in this repo. No backend work and no API key are
required: reverse geocoding uses BigDataCloud's **free client-side** API
directly from the customer's browser.

## How it works

1. Customer taps **Use My Current Location** (directly below the existing
   delivery-address card on checkout; the same button inside the address
   picker modal fills the manual-entry field for review/editing).
2. `navigator.geolocation.getCurrentPosition()` requests permission and
   returns latitude/longitude (high accuracy, 10 s timeout, 60 s cache).
3. The browser calls BigDataCloud's free, keyless endpoint with those
   coordinates — the browser-originated usage the free endpoint is designed
   for (see BigDataCloud's fair-use policy; do **not** proxy these calls
   through a server, which returns HTTP 402):

   ```
   GET https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=5.603716&longitude=-0.187061&localityLanguage=en
   ```

4. The parsed locality populates the existing delivery-address field.

Code: `src/utils/deliveryLocation.mjs` (URL builder, parser, geolocation
wrapper, error mapping) wired into `src/Component/CheckoutForm.jsx`.
No new dependencies; no Google Maps or paid service anywhere.

## Actual response shape (verified against the live endpoint)

```json
{
  "latitude": 5.603716,
  "lookupSource": "coordinates",
  "longitude": -0.187061,
  "localityLanguageRequested": "en",
  "continent": "Africa", "continentCode": "AF",
  "countryName": "Ghana", "countryCode": "GH",
  "principalSubdivision": "Greater Accra", "principalSubdivisionCode": "GH-AA",
  "city": "Accra",
  "locality": "Dzorwulu Residential Area",
  "postcode": "",
  "plusCode": "6CQXJR37+F5",
  "localityInfo": { "administrative": [ { "name": "Ghana", "isoCode": "GH", "...": "..." }, ... ] }
}
```

Field mapping used by the parser (every field optional — nothing is invented):

| Our component | BigDataCloud field |
|---|---|
| Country | `countryName` (fallback: administrative entry matching `countryCode`) |
| Region | `principalSubdivision` (fallback: entry matching `principalSubdivisionCode`) — for Ghana this matches the checkout town-list names exactly (`Greater Accra`, `Ashanti`, …) |
| City | `city` (fallback: administrative entry described as a city) |
| Suburb / neighbourhood | `locality`, unless it merely repeats the city (e.g. Kumasi) |
| Postal code | `postcode` when non-empty (retained in components; empty in Ghana) |
| Street / house number | *(not provided by this API — stays empty for the customer to add)* |

The populated address is composed from available parts only, deduplicated,
e.g. `Dzorwulu Residential Area, Accra, Greater Accra, Ghana` or
`Kumasi, Ashanti, Ghana`. `plusCode` is ignored (not a customer-facing
address part). The field stays fully editable — customers add house
numbers, streets and landmarks; a manually entered address is never
overwritten except by a new explicit tap on the GPS button.

## User feedback states

- **Detecting location…** while GPS is requested, then *Finding your address…*
  while BigDataCloud responds (button disabled; simultaneous requests are
  prevented by the busy guard).
- **Location detected successfully.** — address filled in, with a hint to
  tap the address to edit it.
- **Location permission denied.** / **Unable to retrieve location.** (GPS
  unavailable, unsupported browser, or insecure non-HTTPS context) /
  **Location request timed out.** (GPS timeout) / **Reverse geocoding
  failed.** (network/HTTP error — BigDataCloud errors are 400/401/402/500)
  / **Reverse geocoding timed out.** (10 s abort).
  Every error keeps manual address entry available and never shows raw
  API/error bodies to the customer.

## Checkout data handling (unchanged contracts)

- GPS addresses use the same `deliveryInfo` shape as manual entry
  (fee “to be confirmed”, exactly like typing the same address); town-picker
  pricing/free-delivery behaviour is unchanged.
- Detection metadata (`source: 'gps'`, `latitude`, `longitude`, `region`,
  parsed `locationComponents`) is retained in checkout state and in the
  optionally saved default address, including through manual edits.
- Order payload: **no fields added/removed/renamed.** The pre-existing
  `geoLocation` string now carries `"lat,lng"` for GPS orders and remains
  `'N/A'` otherwise (see `src/utils/checkoutFlow.mjs`). Backend: confirm
  `OrderDeliveryUpdate` accepts/stores that string.
- Agents keep their existing manual address field (an agent device's GPS
  is not the walk-in customer's address).
- Geolocation requires HTTPS (or localhost) and works on mobile/desktop.

## Region-based delivery & payment rules

All region policy lives in `src/utils/regionDelivery.mjs`. The region is
identified from BigDataCloud's `principalSubdivision` (normalized —
`Greater Accra` / `Greater Accra Region` compare equal); the city is
never used as a region substitute. Rules apply to manual/GPS addresses:

- Greater Accra — Free delivery + Cash on Delivery + Mobile Money
- Ashanti — Free delivery + Mobile Money only (COD hidden; a COD
  selection auto-switches to Mobile Money)

All other regions keep the previous behaviour (listed-town fees or
"Delivery fee to be confirmed"). In the picker modal's manual tab the
detected region is prefilled in an editable Region select, so editing
the address text never silently keeps a stale region — changing it
recalculates fee/payment on save. The checkout summary shows a
"Delivery Region" row when a region is known. Free delivery is labelled
explicitly and excluded from the total.

## Dedicated search results page (`/search?q=…`)

Enter/search-icon submits navigate to `/search?q=<term>` (navbar live
suggestions while typing are unchanged). Matching is client-side over
the existing Redux catalogue (`src/utils/productSearch.mjs`): every
query token must appear in the product name/brand/category, so partial
and multi-word queries ("samsung", "Samsung Galaxy", "hp laptop",
"smart tv") work. There is still **no server-side search endpoint** —
`Product-Get-Paginated` accepts no query parameter, so none was
invented. The page (`src/Pages/SearchResults.jsx`) reuses the category
pages' product card, add-to-cart, skeleton/empty/error states and
`useIncrementalList` chunked reveal; the query lives in the URL, so
refresh/back/forward all restore the same results.

## Notes / checklist

- No environment variables are needed for this feature; no key exists to
  leak (the endpoint is keyless by design).
- BigDataCloud free-endpoint fair use: calls must come directly from the
  client with the device's current location — which is exactly this flow.
  Do not batch, proxy, or call it server-side.
- Manual verification on a real HTTPS device: grant/deny permission, GPS
  off, Accra + a non-Accra region (e.g. Kumasi), edit the populated
  address, place a test order and confirm address + `geoLocation` on the
  backend order. Automated coverage: `src/utils/deliveryLocation.test.mjs`
  (fixtures are real BigDataCloud responses for Accra/Kumasi).
