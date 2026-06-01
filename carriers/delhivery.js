/**
 * Delhivery — Pincode serviceability check
 *
 * Confirmed response format (tested):
 * Serviceable:   { delivery_codes: [{ postal_code: { pre_paid: "Y", cod: "Y", remarks: "" } }] }
 * Non-serviceable: { delivery_codes: [] }
 * Embargo:       remarks contains "Embargo"
 */

const axios = require("axios");

const BASE_URL = "https://track.delhivery.com/c/api/pin-codes/json/";

async function checkDelhivery(pincode) {
  const token = process.env.DELHIVERY_TOKEN;
  if (!token) {
    console.error("DELHIVERY_TOKEN not set in .env");
    return { serviceable: false, embargo: false };
  }

  try {
    const { data } = await axios.get(BASE_URL, {
      headers: { Authorization: `Token ${token}` },
      params: { filter_codes: pincode },
      timeout: 10000,
    });

    const codes = data.delivery_codes || [];
    if (!codes.length) return { serviceable: false, embargo: false };

    const pc      = codes[0].postal_code || {};
    const remarks = (pc.remarks || "").toLowerCase();

    // Embargo check
    if (remarks.includes("embargo")) {
      return { serviceable: false, embargo: true };
    }

    const serviceable = pc.pre_paid === "Y" || pc.cod === "Y";
    return { serviceable, embargo: false };

  } catch (err) {
    console.error(`Delhivery error for ${pincode}:`, err.message);
    return { serviceable: false, embargo: false };
  }
}

module.exports = { checkDelhivery };
