# Bimba - Backend

Node.js + Express 5 + TypeScript + MongoDB (Mongoose) API for Bimba, a Nepali movie discovery platform with content-based recommendations.

## Architecture
Each feature follows one chain: `types -> model -> dto -> repository -> service -> controller -> route`.
Cross-cutting pieces: `middlewares/` (auth, validation, errors, rate limit), `exceptions/`, `utils/`, `configs/` (validated env, genres, languages), `scripts/` (seed).

## Run
```
npm install --legacy-peer-deps
cp .env.example .env     # fill in MONGODB_URL and JWT_SECRET
npm run dev
npm run seed -- data/movies.sample.json
```

## Endpoints
| Method | Route | Auth |
|---|---|---|
| GET | /api/health | - |
| POST | /api/auth/register | - |
| POST | /api/auth/login | - |
| GET | /api/auth/whoami | user |
| PUT | /api/auth/onboarding | user |
| PUT | /api/auth/update | user |
| PUT | /api/auth/change-password | user |
| GET | /api/movie | optional (adds userState) |
| GET | /api/movie/genres | - |
| GET | /api/movie/:id | optional (adds userState) |
| PUT | /api/interaction/:movieId | user |
| GET | /api/interaction/movie/:movieId | user |
| GET | /api/interaction/mine?type=watchlist\|liked\|rated | user |
| POST | /api/admin/movie/create | admin |
| PUT | /api/admin/movie/update/:id | admin |
| DELETE | /api/admin/movie/delete/:id | admin |
