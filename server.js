/**
 * Pincode Serviceability Middleware — v0 (Node.js)
 * Aggregates Delhivery, EKart, and ShadowFax into one API for GoKwik.
 *
 * Optimizations:
 * - EKart token pre-fetched at startup
 * - 5-minute in-memory cache
 * - Early exit: returns as soon as any carrier confirms serviceable
 */

require("dotenv").config();
const express    = require("express");
const path       = require("path");
const { checkDelhivery }              = require("./carriers/delhivery");
const { checkEkart, initEkartToken }  = require("./carriers/ekart");
const shadowfaxModule = require("./carriers/shadowfax");
const { checkShadowfax, loadShadowfaxPincodes } = require("./carriers/shadowfax");

const app  = express();
const PORT = process.env.PORT || 8000;

app.use(express.json());

// ── In-memory cache ──────────────────────────────────────────────────────────
const cache     = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes in ms

function getCache(pincode) {
  const entry = cache.get(pincode);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > CACHE_TTL) {
    cache.delete(pincode);
    return null;
  }
  return entry.serviceable;
}

function setCache(pincode, serviceable) {
  cache.set(pincode, { serviceable, cachedAt: Date.now() });
}

// ── Race carriers — early exit on first serviceable ──────────────────────────
async function raceCarriers(pincode) {
  return new Promise((resolve) => {
    let settled   = false;
    let completed = 0;
    const total   = 3;

    function finish(result, carrierName) {
      completed++;
      if (!settled && result.serviceable) {
        settled = true;
        console.log(`  Early exit on ${carrierName} — serviceable`);
        resolve(true);
      } else if (completed === total && !settled) {
        resolve(false);
      }
    }

    const start = Date.now();

    checkDelhivery(pincode).then((r) => {
      console.log(`  Delhivery: ${Date.now() - start}ms →`, r);
      finish(r, "Delhivery");
    }).catch(() => finish({ serviceable: false }, "Delhivery"));

    checkEkart(pincode).then((r) => {
      console.log(`  EKart: ${Date.now() - start}ms →`, r);
      finish(r, "EKart");
    }).catch(() => finish({ serviceable: false }, "EKart"));

    checkShadowfax(pincode).then((r) => {
      console.log(`  ShadowFax: ${Date.now() - start}ms →`, r);
      finish(r, "ShadowFax");
    }).catch(() => finish({ serviceable: false }, "ShadowFax"));
  });
}

// ── Routes ───────────────────────────────────────────────────────────────────

app.post("/check", async (req, res) => {
  const { pincode } = req.body;

  if (!pincode || !/^\d{6}$/.test(String(pincode).trim())) {
    return res.status(400).json({ error: "Pincode must be a 6-digit number" });
  }

  const pin = String(pincode).trim();

  // Cache hit
  const cached = getCache(pin);
  if (cached !== null) {
    console.log(`${pin} → cache hit → serviceable=${cached}`);
    return res.json({ pincode: pin, serviceable: cached });
  }

  const start = Date.now();
  console.log(`Checking pincode: ${pin}`);

  const serviceable = await raceCarriers(pin);
  const totalMs     = Date.now() - start;

  console.log(`${pin} → serviceable=${serviceable} | total=${totalMs}ms`);

  setCache(pin, serviceable);
  return res.json({ pincode: pin, serviceable });
});

app.get("/health", (req, res) => {
  res.json({
    status:                    "ok",
    shadowfax_pincodes_loaded: 0,
    cached_pincodes:           cache.size,
  });
});

// ── Startup ──────────────────────────────────────────────────────────────────
async function start() {
  // Load ShadowFax Excel
  const excelPath = process.env.SHADOWFAX_EXCEL_PATH || "shadowfax_pincodes.xlsx";
  loadShadowfaxPincodes(path.resolve(excelPath));

  // Pre-fetch EKart token
  await initEkartToken();

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Swagger-like docs: http://localhost:${PORT}/health`);
  });
}

start();
