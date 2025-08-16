const { fetchCityDescription } = require('./wikipedia');

const NON_CITY_KEYWORDS = [
  "district", "station", "region", "province", "county",
  "organization", "company", "river", "mount", "mountain",
  "lake", "airport", "university"
];

function normalizeWhitespace(str) {
  return str.replace(/\s+/g, ' ').trim();
}

function stripDiacritics(str) {
  return str.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function normalizeCasing(name) {
  return name
    .toLowerCase()
    .replace(/\b\p{L}/gu, (m) => m.toUpperCase());
}

function stripSuffixes(name) {
  return name.replace(/\s*\(([^)]+)\)\s*$/g, "").trim();
}

function looksLikeCityName(name) {
  if (!name) return false;
  const s = name.trim();

  if (s.length < 2 || s.length > 100) return false;
  if (/^\d+$/.test(s)) return false;

  const lower = s.toLowerCase();
  if (NON_CITY_KEYWORDS.some((kw) => lower.includes(kw))) {
    return false;
  }
  return true;
}

/**
 * Validate against Wikipedia API using fetchCityDescription
 * @param {string} city - Name of the city
 * @param {string} country - Country code
 * @returns {Promise<boolean>} True if valid city, false otherwise
 */
async function validateWithWikipedia(city, country) {
  try {
    // Use the existing fetchCityDescription function which handles caching
    const description = await fetchCityDescription(city, country);
    
    // If we get a non-empty description, consider it a valid city
    return !!description;
  } catch (err) {
    console.error("Wikipedia validation failed:", err);
    return false;
  }
}

/**
 * Normalize + validate using heuristics and Wikipedia
 */
async function normalizeAndValidateCity(raw, country) {
  if (!raw || typeof raw !== "object") return null;

  let city = raw.name || "";
  const aqi = raw.pollution;

  if (typeof city !== "string" || !city.trim()) return null;

  // normalization pipeline
  city = normalizeWhitespace(city);
  city = stripSuffixes(city);
  city = stripDiacritics(city);
  city = normalizeCasing(city);

  if (!looksLikeCityName(city)) return null;

  // external validation
  const valid = await validateWithWikipedia(city, country);
  if (!valid) return null;

  return {
    city,
    country,
    aqi: Number(aqi)
  };
}

module.exports = {
  normalizeAndValidateCity,
  validateWithWikipedia,
  looksLikeCityName
};
