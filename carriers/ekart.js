/**
 * EKart — Pincode serviceability check
 *
 * Confirmed response format (tested):
 * Serviceable:     { status: true, details: { forward_pickup: true, forward_drop: true } }
 * Non-serviceable: { status: false }
 * Embargo:         { status: true, details: { forward_pickup: false } }
 *
 * Auth: Bearer token from POST /integrations/v2/auth/token/{clientId}
 * Token cached in memory, auto-refreshed on 401.
 */

const axios = require("axios");

const BASE_URL = process.env.EKART_BASE_URL || "https://app.elite.ekartlogistics.in";

let _token = "";

async function fetchToken() {
  const { data } = await axios.post(
    `${BASE_URL}/integrations/v2/auth/token/${process.env.EKART_CLIENT_ID}`,
    {
      username: process.env.EKART_USERNAME,
      password: process.env.EKART_PASSWORD,
    },
    { headers: { "Content-Type": "application/json" }, timeout: 10000 }
  );

  const token = data.access_token || data.token || data.accessToken || "";
  if (!token) throw new Error(`Token not found in EKart response: ${JSON.stringify(data)}`);
  return token;
}

async function initEkartToken() {
  try {
    _token = await fetchToken();
    console.log("EKart token fetched at startup");
  } catch (err) {
    console.error("EKart token fetch at startup failed:", err.message);
  }
}

async function callServiceability(pincode) {
  const resp = await axios.get(
    `${BASE_URL}/api/v2/serviceability/${pincode}`,
    {
      headers: { Authorization: `Bearer ${_token}` },
      timeout: 10000,
      validateStatus: (s) => s < 500, // don't throw on 401
    }
  );

  if (resp.status === 401) return null; // signal to refresh token

  const data           = resp.data;
  if (!data.status)    return { serviceable: false, embargo: false };

  const forwardPickup  = data.details?.forward_pickup ?? true;
  if (!forwardPickup)  return { serviceable: false, embargo: true };

  return { serviceable: true, embargo: false };
}

async function checkEkart(pincode) {
  if (!process.env.EKART_USERNAME || !process.env.EKART_PASSWORD || !process.env.EKART_CLIENT_ID) {
    console.error("EKart credentials not set in .env");
    return { serviceable: false, embargo: false };
  }

  try {
    if (!_token) _token = await fetchToken();

    let result = await callServiceability(pincode);

    // 401 = token expired, refresh once and retry
    if (result === null) {
      console.log("EKart token expired, refreshing...");
      _token = await fetchToken();
      result = await callServiceability(pincode);
    }

    return result || { serviceable: false, embargo: false };

  } catch (err) {
    console.error(`EKart error for ${pincode}:`, err.message);
    return { serviceable: false, embargo: false };
  }
}

module.exports = { checkEkart, initEkartToken };
