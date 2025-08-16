# Pollution Service API

A backend service that fetches and processes pollution data for cities worldwide, enriched with descriptions from Wikipedia.

## Features

- Fetches pollution data from a mock API
- Validates and filters city data
- Enriches city information with descriptions from Wikipedia using MediaWiki Action API
- Implements in-memory caching to reduce API calls (1-hour TTL)
- Provides a clean RESTful API endpoint
- Handles pagination and sorting

## How City Determination Works

The service determines whether something is a valid city through the following process:

1. **Data Validation**:
   - Checks if the entry is a valid object with required fields
   - Validates that the city name and country code are non-empty strings
   - Ensures the AQI (Air Quality Index) is a valid number

2. **Normalization**:
   - Normalizes city and country names for consistent comparison
   - Handles common variations in city/country names
   - Removes any special characters or extra whitespace

3. **Wikipedia Verification**:
   - Uses Wikipedia's search API to verify the existence of the city
   - Requires a valid Wikipedia page to exist for the city/country combination
   - Falls back gracefully if no Wikipedia page is found

## Limitations and Assumptions

1. **Data Source Limitations**:
   - Relies on the accuracy and completeness of the upstream pollution data API
   - Only includes cities that are present in the pollution data source

2. **Wikipedia Integration**:
   - Requires an internet connection to fetch city descriptions
   - Rate limited by Wikipedia's API policies
   - May not find descriptions for very small or newly established cities
   - Uses English Wikipedia, which might have less content for non-English cities

3. **Performance Considerations**:
   - Uses in-memory caching with a 1-hour TTL for Wikipedia responses
   - API responses include pagination to handle large result sets
   - No persistent storage - all data is fetched on-demand

4. **Geographical Coverage**:
   - Coverage depends on the upstream pollution data source
   - Some regions might have more comprehensive data than others

## Prerequisites

- Node.js (v14 or higher)
- npm (comes with Node.js)

## Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` and configure if needed:
   ```bash
   cp .env.example .env
   ```

## Running the Service

Start the development server:

```bash
npm start
```

The service will be available at `http://localhost:3000`

## API Endpoints

### GET /cities

Returns a paginated list of cities with pollution data and Wikipedia descriptions.

**Query Parameters:**
- `country`: (Optional) Filter by country code (default: 'DE')
- `page`: (Optional) Page number (default: 1)
- `limit`: (Optional) Items per page (default: 10, max: 100)

**Response:**
```json
{
  "page": 1,
  "limit": 10,
  "total": 100,
  "cities": [
    {
      "name": "Berlin",
      "country": "DE",
      "pollution": 45.2,
      "description": "Berlin is the capital and largest city of Germany..."
    }
  ]
}
```

## Error Handling

The API returns appropriate HTTP status codes and error messages in JSON format when something goes wrong.

## Caching

- Wikipedia responses are cached in memory for 1 hour
- This helps reduce API calls and improve response times
- The cache is automatically cleared when the service restarts

## Environment Variables

- `PORT`: Port to run the server on (default: 3000)
- `MOCK_API_BASE_URL`: Base URL for the mock API
- `MOCK_API_USERNAME`: Username for the mock API
- `MOCK_API_PASSWORD`: Password for the mock API
- `WIKIPEDIA_API_URL`: Wikipedia API endpoint
- `CACHE_TTL`: Cache TTL in seconds (default: 3600)

## Testing

To run tests (if available):

```bash
npm test
```

## License

This project is open source and available under the [MIT License](LICENSE).
