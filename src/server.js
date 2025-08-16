require('dotenv').config();
const express = require('express');
const cors = require('cors');
const NodeCache = require('node-cache');
const axios = require('axios');
const { normalizeAndValidateCity } = require('./util/normalizeCity');
const { fetchCityDescription } = require('./util/wikipedia');

// Initialize Express app
const app = express();
const port = process.env.PORT || 3000;

// Initialize cache with a 1-hour TTL
const cache = new NodeCache({ stdTTL: 3600 });

// Middleware
app.use(cors());
app.use(express.json());

// Initialize axios instance for the mock API
const mockApi = axios.create({
  baseURL: process.env.MOCK_API_BASE_URL,
  auth: {
    username: process.env.MOCK_API_USERNAME,
    password: process.env.MOCK_API_PASSWORD
  },
  timeout: 10000
});

/**
 * Fetches pollution data from the mock API
 * @returns {Promise<Array>} Array of city pollution data
 */
let authToken = null;
let currentRefreshToken = null;
let tokenExpiry = null;

/**
 * Authenticates with the API and stores the token
 */
async function authenticate() {
  try {
    const response = await mockApi.post('/auth/login', {
      username: process.env.MOCK_API_USERNAME,
      password: process.env.MOCK_API_PASSWORD
    });
    
    const { token, expiresIn, refreshToken: newRefreshToken } = response.data;
    authToken = token;
    refreshToken = newRefreshToken;
    
    // Set token expiry based on the API response (in seconds)
    tokenExpiry = new Date();
    tokenExpiry.setSeconds(tokenExpiry.getSeconds() + expiresIn);
    
    console.log('Authentication successful, token expires at:', tokenExpiry);
    return authToken;
  } catch (error) {
    console.error('Authentication failed:', error.message);
    throw new Error('Authentication failed');
  }
}

/**
 * Refreshes the authentication token
 */
async function refreshToken() {
  try {
    if (!authToken) {
      return await authenticate();
    }
    
    const response = await mockApi.post('/auth/refresh', {
      refreshToken: currentRefreshToken
    }, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    
    const { token, expiresIn, refreshToken } = response.data;
    authToken = token;
    currentRefreshToken = refreshToken;
    
    // Update token expiry based on the API response
    tokenExpiry = new Date();
    tokenExpiry.setSeconds(tokenExpiry.getSeconds() + expiresIn);
    
    console.log('Token refreshed, new expiry:', tokenExpiry);
    return authToken;
  } catch (error) {
    console.error('Token refresh failed, re-authenticating:', error.message);
    // If refresh fails, try to re-authenticate
    return await authenticate();
  }
}

/**
 * Gets a valid token, refreshing if necessary
 */
async function getValidToken() {
  // If no token or token expired, authenticate
  if (!authToken || (tokenExpiry && new Date() >= tokenExpiry)) {
    console.log('Token expired or not available, authenticating...');
    await authenticate();
  }
  return authToken;
}

async function fetchPollutionData(country = 'PL', page = 1, limit = 100) {
  try {
    // First authenticate to get the token
    const authResponse = await axios.post(`${process.env.MOCK_API_BASE_URL}/auth/login`, {
      username: process.env.MOCK_API_USERNAME,
      password: process.env.MOCK_API_PASSWORD
    });
    
    const { token } = authResponse.data;
    
    // Fetch pollution data with Bearer token
    const response = await axios.get(`${process.env.MOCK_API_BASE_URL}/pollution`, {
      params: {
        country,
        page,
        limit
      },
      headers: {
        'accept': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    });
    
    // Return the results array from the response
    return response.data.results || [];
  } catch (error) {
    console.error('Error in fetchPollutionData:');
    if (error.response) {
      // The request was made and the server responded with a status code
      // that falls out of the range of 2xx
      console.error('Response status:', error.response.status);
      console.error('Response headers:', error.response.headers);
      console.error('Response data:', error.response.data);
      
      if (error.response.status === 401) {
        throw new Error('Authentication failed. Please check your API credentials.');
      } else if (error.response.status >= 500) {
        throw new Error('Server error. Please try again later.');
      }
      
      throw new Error(`API request failed with status ${error.response.status}: ${error.response.data?.message || 'Unknown error'}`);
    } else if (error.request) {
      // The request was made but no response was received
      console.error('No response received:', error.request);
      throw new Error('No response received from the server. Please check your network connection.');
    } else {
      // Something happened in setting up the request that triggered an Error
      console.error('Request setup error:', error.message);
      throw new Error(`Failed to make request: ${error.message}`);
    }
  }
}

// fetchCityDescription has been moved to util/wikipedia.js

/**
 * Validates if an entry is a valid city and enriches with additional data
 * @param {Object} entry - City data entry
 * @returns {Promise<Object|null>} Enriched city data or null if invalid
 */
async function processCity(entry) {
  if (!entry || typeof entry !== 'object') return null;
  
  // Use the new normalization and validation function
  console.log('entry');
  console.log(entry);
  const normalized = await normalizeAndValidateCity(entry, entry.country || 'DE');
  console.log('normalized '+normalized);
  if (!normalized) return null;
  
  // Add Wikipedia description
  const description = await fetchCityDescription(normalized.city, normalized.country);
  console.log('description '+description);
  return {
    name: normalized.city,
    country: normalized.country,
    aqi: normalized.aqi,
    description: description || ''
  };
}

// Main endpoint
app.get('/cities', async (req, res) => {
  try {
    const { country = 'DE', page: pageStr = '1', limit: limitStr = '10' } = req.query;
    const page = parseInt(pageStr);
    const limit = parseInt(limitStr);
    
    // Fetch pollution data with pagination
    const pollutionData = await fetchPollutionData(country, page, limit);
    
    if (!pollutionData || !Array.isArray(pollutionData)) {
      throw new Error('Invalid data received from pollution API');
    }
    
    // Process and validate cities in parallel
    const cityPromises = pollutionData.map(entry => processCity(entry));
    const cities = (await Promise.all(cityPromises)).filter(city => city !== null);
    
    // Sort by pollution level (descending)
    cities.sort((a, b) => b.aqi - a.aqi);
    
    // Format the response according to the requested structure
    res.json({
      page: page,
      limit: limit,
      total: cities.length, // Note: This is the total in the current page, not overall
      cities: cities.map(city => ({
        name: city.name,
        Country: city.country, // Note: Capital 'C' as per requirement
        pollution: parseFloat(city.aqi.toFixed(1)), // Format to 1 decimal place
        description: city.description || ''
      }))
    });
  } catch (error) {
    console.error('Error processing request:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message
    });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start the server
app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});

module.exports = app; // For testing
