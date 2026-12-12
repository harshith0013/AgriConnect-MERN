# AgriConnect

Farmers can list produce with a quantity, pickup location and asking price. Buyers can propose a price and quantity. Both parties can check the agreed terms in their order history.

![AgriConnect landing page](docs/home.png)

## Try the marketplace

Use Node.js 24 and npm. From the project root run

```bash
npm ci
npm run demo
```

Open http://127.0.0.1:4000 in two separate browser profiles. The demo downloads a MongoDB binary on first use and starts a temporary single-node replica set. Ctrl+C discards demo data. The temporary demo and tests disable Gemini even if a local key exists. Sign out or clear the saved session before starting a fresh demo.

1. Register a farmer and list 20 kg of chilli at ₹50/kg in Guntur.
2. Register a buyer in the other window. Search for chilli and offer ₹48/kg for 20 kg.
3. Refresh the farmer dashboard and reject the offer. The listing becomes available again.
4. Submit another offer and accept it as the farmer. Open Orders in each account to see the same agreement.

## Marketplace walkthrough

These screens use sample accounts and produce from an isolated MongoDB replica set.

| Farmer dashboard | Buyer search |
| --- | --- |
| [![Farmer dashboard with listings and tools](docs/farmer.png)](docs/farmer.png) | [![Buyer marketplace with available crops](docs/buyer.png)](docs/buyer.png) |

The farmer reviews the buyer’s name, crop, quantity and bid before accepting or rejecting the offer. Only the farmer sees these controls.

![Farmer reviewing a pending chilli offer](docs/offer.png)

## Architecture

The React and TypeScript PWA calls Express 5 on Node.js through `/api`. Express verifies JWTs, roles and ownership. Prisma stores documents in MongoDB with string IDs mapped to `_id`. Offer creation and resolution run in transactions, so a replica set is required. A partial unique index permits multiple accounts without an email while enforcing uniqueness for supplied emails.

## Persistent development setup

Use a fresh MongoDB Atlas database or a local replica set. The example URL expects a replica set named rs0. Existing SQLite records are not imported.

```bash
npm ci
cp .env.example .env
# Set DATABASE_URL and a private JWT_SECRET in .env
npm run db:generate
npm run db:push
npm run dev:all
```

Open http://localhost:5173. Vite proxies API calls to port 4000. Keep credentials out of Git. Optional provider settings appear below.

## Verification

```bash
npm run db:generate
npm test
npm run lint
npm run build:api
npm run build
```

The marketplace test uses an isolated MongoDB replica set. It checks registration, login, role enforcement, quantity limits, rejection, relisting, duplicate acceptance and order persistence. Other suites cover voice and Gemini provider behavior.

## Deployment

The [Render blueprint](render.yaml) builds the React client and Express API together. Both use the same origin. The service generates a JWT secret and starts in production mode.

1. Use a dedicated MongoDB Atlas database and a database user scoped to that database. Allow the service’s outbound addresses in Atlas Network Access.
2. Create a Render Blueprint from this repository’s main branch. Supply the Atlas driver URI as the secret `DATABASE_URL`. Include the database name before the query string, for example `mongodb+srv://USER:PASSWORD@HOST/agriconnect?retryWrites=true&w=majority`. URL-encode credentials and never commit the real URI.
3. Startup applies Prisma indexes and the partial email index. The health check at `/api/health` pings MongoDB and returns HTTP 503 if the database is unavailable.
4. For optional image review, configure `GEMINI_API_KEY` separately. Private image files need persistent storage to survive redeploys.

## AI development experience

Codex assisted with the MongoDB conversion, transaction handling and integration tests. The following three activities used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) through its Functions view. Codex operated the extension and implemented the follow-up changes.

| Activity | How Code0 helped | Independent check and outcome |
| --- | --- | --- |
| Buyer search | The frontend trace connected the React entry point to `App.tsx` and the marketplace components. | Following `Browse` through `src/api.ts` to Express revealed case-sensitive crop matching and a separate API bug where the maximum price replaced the minimum. Search now ignores case. Tests match “chilli” to “Chilli”, include a lot priced exactly at both bounds, exclude lots below the minimum and reject invalid ranges. |
| Optional crop analysis | The backend trace grouped `server.ts`, `cropInference.ts` and `geminiProvider.ts`. | Checking those imports confirmed the provider is optional. A new integration assertion verifies HTTP 503 without a key and continues through a successful marketplace order in the same process. |
| Demo and test database setup | The scripts trace showed the demo loading the Express server. | Comparing the demo and integration test revealed duplicated startup logic. Both now call `scripts/temporary-app.mjs` to configure an isolated database and apply indexes before loading Prisma. The integration suite passed and the demo returned a healthy API response. |

The Functions view showed 25 backend routes at review time. A direct count of Express GET, POST, PATCH and DELETE declarations found 34, so the traces served as navigation aids and each relevant handler was checked in source.

### Fourth activity — integration test review with CodeZero Chat

CodeZero Chat used a free OpenRouter model to review the Express routes, MongoDB index setup and marketplace tests. It suggested checking combined filters, optional email uniqueness and the state after rejecting an offer. The existing test already covered invalid price ranges and relisting. Codex expanded [the integration suite](scripts/marketplace.test.mjs) to check the remaining behavior against a temporary MongoDB replica set.

- Search and category must both match. A listing priced at ₹50 matches an inclusive ₹50–₹50 range and falls outside ranges ending at ₹49 or starting at ₹51.
- Two buyers can omit email. With different mobile numbers and the same supplied email, the second registration returns HTTP 409 and leaves no extra user document.
- After rejection, the listing detail returns `AVAILABLE`, the stored offer is `REJECTED` and the database contains zero orders. A later acceptance creates exactly one order.

All nine tests passed, including the three marketplace subtests. [Review the test changes made after the CodeZero session](https://github.com/harshith0013/AgriConnect-MERN/commit/222a4ab).

<details>
<summary>CodeZero Chat review prompt</summary>

> Read-only review. Inspect only backend/src/server.ts, scripts/marketplace.test.mjs and scripts/indexes.mjs. Suggest three specific missing integration test cases for listing filters, optional user email uniqueness and offer rejection. Give expected HTTP results and database checks in under 160 words. No edits or secrets.

</details>

## Features

- Separate Farmer and Buyer registration and login paths
- Role-aware farmer and buyer dashboards
- English and Telugu language support for the new marketplace screens
- Farmer produce listing creation and management
- Listing fields for crop, category, quantity, unit, quality, price, availability, location, and description
- Buyer browsing and crop search over active listings
- Buyer offer submission with quantity validation
- Farmer offer review, acceptance, and rejection
- Transactional accepted-offer to order creation
- Buyer and farmer order views
- Server-side ownership and role authorization
- MongoDB persistence through Prisma
- Market Prices section in the farmer dashboard
- Crop and market/district search
- Side-by-side mandi price comparison
- Explicit sample-data source and retrieval timestamp labels
- Historical price table
- Buyer offer versus mandi reference comparison
- Estimated gross and net proceeds calculator
- Cold-storage directory with location, crop, and district filtering
- Cold-storage facility details and pending storage requests
- Storage request history and farmer-owned cancellation
- Transport-provider directory with service-area filtering
- Pending transport requests with pickup and destination details
- Transport request history and farmer-owned cancellation
- Development-only logistics status update endpoint (unauthenticated in development)
- Farmer-only Crop Assistance upload and diagnosis history
- JPEG, PNG, and WebP validation with a 5 MB limit
- Private local image storage outside the public web directory
- Modular Gemini inference provider with low-confidence handling
- KVK/agricultural-expert escalation guidance
- PWA shell and offline indicator

## Project structure

```text
backend/src/server.ts       Express API, auth, marketplace routes
prisma/schema.prisma        MongoDB data model and relationships
prisma/migrations/          Archived SQLite migrations (unused)
src/App.tsx                 Role-aware screens and marketplace workflows
src/api.ts                  Frontend API client and domain types
src/i18n.ts                 English and Telugu translations
src/phase2Translations.ts   English and Telugu marketplace translations
src/phase3Translations.ts   English and Telugu market-price translations
src/marketPrices.tsx        Market comparison and proceeds calculator
src/index.css               Shared responsive visual system
src/marketplace.css         Marketplace-specific responsive styles
src/marketPrices.css        Market-price responsive styles
src/logistics.tsx           Storage and transport screens
src/logistics.css           Logistics responsive styles
src/phase4Translations.ts   English and Telugu logistics translations
src/cropAssistance.tsx      Crop upload, demo result, and diagnosis history UI
src/cropAssistance.css      Crop Assistance responsive styles
src/phase5Translations.ts   English and Telugu crop-assistance translations
backend/src/cropInference.ts Modular inference-provider interface and Gemini provider
vite.config.ts              Vite, Tailwind, and PWA configuration
```

## API overview

- `POST /api/auth/register/farmer`
- `POST /api/auth/register/buyer`
- `POST /api/auth/login`
- `GET /api/me`
- `GET /api/listings`
- `GET /api/listings/mine`
- `POST /api/listings`
- `PATCH /api/listings/:id`
- `DELETE /api/listings/:id`
- `GET /api/listings/:id/offers`
- `POST /api/listings/:id/offers`
- `GET /api/offers/mine`
- `PATCH /api/offers/:id/status`
- `GET /api/orders/mine`
- `GET /api/market-prices`
- `GET /api/market-prices/compare?crop=Paddy`
- `GET /api/market-prices/history?crop=Paddy`
- `GET /api/market-prices/offer-comparison?offerId=<id>`
- `GET /api/cold-storage`
- `GET /api/cold-storage/:id`
- `POST /api/storage-requests`
- `GET /api/storage-requests/mine`
- `PATCH /api/storage-requests/:id/cancel`
- `GET /api/transport-providers`
- `GET /api/transport-providers/:id`
- `POST /api/transport-requests`
- `GET /api/transport-requests/mine`
- `PATCH /api/transport-requests/:id/cancel`
- `POST /api/crop-diagnoses`
- `GET /api/crop-diagnoses/mine`

Use `Authorization: Bearer <token>` for protected endpoints. The backend validates role, ownership, quantities, listing availability, and accepted-offer order creation.

## Crop Assistance configuration

Crop analysis is optional. Without a server-side `GEMINI_API_KEY`, the analysis endpoint returns HTTP 503. When enabled, the server sends uploaded images to Gemini. Only use images you have permission to share. Results require expert review.

Uploads are stored under a private server directory and are never exposed through a public static route. Diagnosis history is filtered by the authenticated farmer ID. Production deployment should replace local storage with private object storage and signed access controls.

## Provider and logistics data configuration

The demo uses clearly labeled sample facility and transport-provider data:

```env
LOGISTICS_DATA_MODE=sample
```

Sample facilities and providers are not verified real-world records. The UI identifies them as development sample information, does not claim availability, does not invent contact details or charges, and does not calculate distance without verified coordinates. Device location permission is not required to browse.

Storage and transport submissions remain `PENDING`. They are not bookings, assignments, or confirmations.

For development review only, request status can be updated by an administrator/database operator through:

```text
PATCH /api/dev/logistics/storage/:id/status
PATCH /api/dev/logistics/transport/:id/status
```

Example body:

```json
{ "status": "ACCEPTED" }
```

This endpoint is disabled when `NODE_ENV=production`. It is not a provider portal and does not introduce a provider account role. A future phase could add provider users, provider authentication, response permissions, verified facility/provider feeds, and an operator dashboard.

## Market data configuration

The current approved development mode is sample data. It is visibly labeled **Development sample data** in the UI and API responses. No market values are presented as live information.

Configuration is kept backend-only:

```env
MARKET_DATA_MODE=sample
DATA_GOV_API_KEY=
DATA_GOV_RESOURCE_ID=
MARKET_DATA_CACHE_MINUTES=30
```

The intended live provider is Agmarknet through data.gov.in. The repository does not currently contain a verified resource ID or API credential, and the referenced data.gov.in help URL returned a 404 during planning. Live provider integration is therefore intentionally not enabled. The provider boundary is in `backend/src/marketPrices.ts`; a verified adapter can be added without exposing credentials to the frontend.

## MVP limitations

This is a local development MVP. Authentication uses JWTs and bcrypt password hashes, but the default secret in `.env` is development-only and must be replaced for deployment. There is no OTP verification, email verification, production secret management, payments, transport booking, live mandi pricing, or full offline synchronization. Sample price records are not a substitute for official market data.

The service worker caches the application shell. Marketplace mutations require the API to be available and are not queued offline.

## Review flow

1. Open the landing page and register or log in as a farmer.
2. Open **Cold Storage** and search the sample directory.
3. Submit a storage request and confirm it appears as `PENDING`.
4. Open **Transport Services** and search the sample provider directory.
5. Submit a transport request and confirm it appears as `PENDING`.
6. Cancel an eligible request and confirm it becomes `CANCELLED`.
7. Open **Market Prices** and check the sample price history.
8. Switch to Telugu and repeat the logistics navigation.
9. Verify the existing buyer, listing, offer, and order workflows remain available.
