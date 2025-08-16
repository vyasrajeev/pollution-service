const NodeCache = require('node-cache');
const axios = require('axios');

// Cache for 1 hour (3600 seconds)
const cache = new NodeCache({ stdTTL: 3600 });

/**
 * Fetches city description from Wikipedia using MediaWiki Action API
 * @param {string} cityName - Name of the city
 * @param {string} country - Country of the city
 * @returns {Promise<string>} City description or empty string if not found
 */
async function fetchCityDescription(cityName, country) {
  const cacheKey = `city:${cityName}:${country}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  try {
    const searchTerm = `${cityName}, ${country}`;
    const searchUrl = 'https://en.wikipedia.org/w/api.php';
    
    // First, search for the page
    const searchParams = new URLSearchParams({
      action: 'query',
      list: 'search',
      srsearch: searchTerm,
      format: 'json',
      origin: '*',
      utf8: 1,
      formatversion: 2
    });

    const searchResponse = await axios.get(`${searchUrl}?${searchParams.toString()}`, { 
      timeout: 5000,
      headers: { 'User-Agent': 'PollutionService/1.0' }
    });

    const searchResults = searchResponse.data?.query?.search;
    if (!searchResults || searchResults.length === 0) {
      console.log(`No Wikipedia page found for ${searchTerm}`);
      return '';
    }

    // Get the first result's page ID
    const pageId = searchResults[0].pageid;
    
    // Now fetch the extract for this page
    const extractParams = new URLSearchParams({
      action: 'query',
      prop: 'extracts',
      exintro: true,
      explaintext: true,
      pageids: pageId,
      format: 'json',
      origin: '*',
      formatversion: 2
    });

    const extractResponse = await axios.get(`${searchUrl}?${extractParams.toString()}`, {
      timeout: 5000,
      headers: { 'User-Agent': 'PollutionService/1.0' }
    });

    const page = extractResponse.data?.query?.pages?.[0];
    const description = page?.extract?.trim() || '';
    
    // Cache the result if we got a description
    if (description) {
      cache.set(cacheKey, description);
    }
    
    return description;
  } catch (error) {
    console.error(`Error fetching Wikipedia data for ${cityName}, ${country}:`, error.message);
    return '';
  }
}

module.exports = {
  fetchCityDescription
};
