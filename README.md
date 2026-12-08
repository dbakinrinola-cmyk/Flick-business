# Flick — Every New Creator Has a Chance

**Create. Share. Discover. Connect. Grow.**

Flick is a creator-first professional social networking platform combining an immersive vertical video feed with purposeful networking, real-time messaging, career opportunities, a creator studio, and an AI Networking Assistant.

## Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Motion, Lucide React, React Router, TanStack Query, Vite PWA
- **Backend:** Node.js, Express, Socket.IO, Zod, Multer, Express Rate Limit, `@google/genai`
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore with hardened security rules (`firestore.rules`)

## Local Development
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables based on `.env.example` (set `GEMINI_API_KEY` in environment or Secrets).
3. Start the full-stack server (Express + Socket.IO + Vite middleware on port 3000):
   ```bash
   npm run dev
   ```

## Production Build & Docker Deployment
```bash
npm run build
npm start
```
Or deploy with Docker:
```bash
docker compose up --build -d
```
