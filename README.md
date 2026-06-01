# Pincode Serviceability API — v0

Custom middleware that checks pincode serviceability across **Delhivery**, **EKart**, and **ShadowFax** and returns a single response to GoKwik.

---

## How it works

GoKwik sends one pincode → our API checks all 3 carriers in parallel → returns `serviceable: true/false`.

- Returns `true` as soon as **any one carrier** confirms serviceable (early exit)
- Filters out embargoed pincodes automatically
- ShadowFax uses a two-step check: Excel list → live API
- Results cached for 5 minutes to reduce carrier API calls

---

## Setup

**Requirements:** Node.js 18+

```bash
npm install
cp .env.example .env    # fill in your API credentials
```

Place `shadowfax_pincodes.xlsx` in the project root (single column of 6-digit pincodes).

---

## Environment Variables

| Variable               | Description                  |
| ---------------------- | ---------------------------- |
| `DELHIVERY_TOKEN`      | Delhivery API token          |
| `EKART_BASE_URL`       | EKart base URL               |
| `EKART_USERNAME`       | EKart username               |
| `EKART_PASSWORD`       | EKart password               |
| `EKART_CLIENT_ID`      | EKart client ID              |
| `SHADOWFAX_BASE_URL`   | ShadowFax base URL           |
| `SHADOWFAX_TOKEN`      | ShadowFax API token          |
| `SHADOWFAX_EXCEL_PATH` | Path to ShadowFax Excel file |
| `PORT`                 | Server port (default: 8000)  |

---

## Run

```bash
# Development (auto-reload)
npx nodemon server.js

# Production
node server.js

# Production with PM2
pm2 start server.js --name pincode-api
```

---

## API

### `POST /check`

Check serviceability for a pincode.

**Request:**

```json
{ "pincode": "560016" }
```

**Response:**

```json
{ "pincode": "560016", "serviceable": true }
```

**Error (invalid pincode):**

```json
{ "error": "Pincode must be a 6-digit number" }
```

### `GET /health`

```json
{
  "status": "ok",
  "shadowfax_pincodes_loaded": 10195,
  "cached_pincodes": 4
}
```

---

## Carrier Logic

| Carrier   | Serviceable                                 | Embargo                      |
| --------- | ------------------------------------------- | ---------------------------- |
| Delhivery | `pre_paid=Y` or `cod=Y`                     | `remarks` contains "Embargo" |
| EKart     | `status=true` + `forward_pickup=true`       | `forward_pickup=false`       |
| ShadowFax | In Excel + API returns non-empty `services` | Not applicable               |

---

## Project Structure

```
pincode-api-node/
  server.js              # Express server, /check and /health endpoints
  package.json
  .env.example           # Environment variable template
  shadowfax_pincodes.xlsx  # ShadowFax serviceable pincode list (not committed)
  carriers/
    delhivery.js         # Delhivery API integration
    ekart.js             # EKart API integration + token management
    shadowfax.js         # Excel lookup + ShadowFax API integration
```
