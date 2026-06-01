/**
 * ShadowFax — Two-step pincode serviceability check
 *
 * Step 1: Pincode must be in Excel list (loaded at startup)
 * Step 2: Call ShadowFax API to confirm live serviceability
 *
 * Confirmed response format (tested):
 * Serviceable:     [{ code: 560016, services: ["Large", "Regular", "Surface"] }]
 * Non-serviceable: []
 * No embargo concept for ShadowFax.
 */

const axios = require("axios");
const XLSX  = require("xlsx");
const path  = require("path");

const BASE_URL = process.env.SHADOWFAX_BASE_URL || "https://dale.shadowfax.in";

let _pincodeSet = new Set();

function loadShadowfaxPincodes(excelPath) {
  try {
    const workbook  = XLSX.readFile(excelPath);
    const sheet     = workbook.Sheets[workbook.SheetNames[0]];
    const rows      = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    const pincodes = rows
      .map((row) => String(row[0] || "").trim().replace(/\.0$/, ""))
      .filter((p) => p.length === 6 && /^\d+$/.test(p));

    _pincodeSet = new Set(pincodes);
    console.log(`ShadowFax Excel: loaded ${_pincodeSet.size} pincodes from ${excelPath}`);
  } catch (err) {
    if (err.code === "ENOENT") {
      console.warn(`ShadowFax Excel not found: ${excelPath} — all pincodes will fail Step 1`);
    } else {
      console.error("ShadowFax Excel load error:", err.message);
    }
    _pincodeSet = new Set();
  }
}

async function checkShadowfax(pincode) {
  // Step 1 — Excel gate
  if (!_pincodeSet.has(pincode)) {
    console.log(`ShadowFax: ${pincode} not in Excel list`);
    return { serviceable: false, embargo: false };
  }

  // Step 2 — Live API check
  const token = process.env.SHADOWFAX_TOKEN;
  if (!token) {
    console.error("SHADOWFAX_TOKEN not set in .env");
    return { serviceable: false, embargo: false };
  }

  try {
    const { data } = await axios.get(
      `${BASE_URL}/api/v1/clients/serviceability/`,
      {
        headers: { Authorization: `Token ${token}` },
        params: {
          service:  "customer_delivery",
          page:     1,
          count:    10,
          pincodes: pincode,
        },
        timeout: 10000,
      }
    );

    if (!Array.isArray(data) || data.length === 0) {
      return { serviceable: false, embargo: false };
    }

    const entry       = data.find((e) => String(e.code) === String(pincode));
    const serviceable = !!(entry && entry.services && entry.services.length > 0);
    return { serviceable, embargo: false };

  } catch (err) {
    console.error(`ShadowFax API error for ${pincode}:`, err.message);
    return { serviceable: false, embargo: false };
  }
}

module.exports = { checkShadowfax, loadShadowfaxPincodes };

function getPincodeCount() { return _pincodeSet.size; }
module.exports = { checkShadowfax, loadShadowfaxPincodes, getPincodeCount };
