# Sonexa — Decentralized Music Streaming Platform

Sonexa is a full-stack web music streaming application powered by the **Audius Music Protocol**. It pairs a **React 19 + Vite** frontend with a **Spring Boot 3** API gateway, using **Redis** for low-latency response caching and healthy Audius node pooling, and **MySQL / TiDB Cloud** for persistent user libraries.

---

## Core Features

* **User Authentication:** Registration, sign-in, silent token refresh, and logout use Spring Security, BCrypt, and two Secure HttpOnly cookies. The access cookie lasts 15 minutes and targets `/api/library`. The refresh cookie lasts 7 days and targets `/api/auth`.

  Deploy the client and API together over HTTPS. Prefer a same-site API with the public `/api` prefix so browser third-party cookie restrictions do not interrupt sign-in. Allow only trusted client origins in `CORS_ALLOWED_ORIGINS`. Login and registration use `Content-Type: application/json` without custom headers. Other writes require `X-Sonexa: 1`. Library requests also send the signed-in account ID in `X-Sonexa-Account`. Proxies must forward these headers and all Set-Cookie headers. Keep request bodies, Cookie and Set-Cookie headers out of logs. Logout clears cookies on the current browser. It does not revoke previously copied tokens before expiry.
* **Audius Node Failover & Pooling:** `AudiusNodeScheduler` refreshes healthy HTTPS Audius discovery nodes in Redis every 30 minutes and falls back across candidate nodes if a node is unreachable.
* **Redis Caching:** Caches search results (10 min), trending tracks (15 min), and track metadata (60 min) in Redis while degrading gracefully to live Audius queries if Redis is unavailable.
* **Persistent Audio Player:** Route-independent playback, expandable Now Playing view, queue management, media session controls, and keyboard shortcuts powered by Zustand and Framer Motion.
* **Personal Library:** Liked songs, custom playlists with track reordering, recently played history, and selectable profile mascots.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React, Zustand, Axios, React Router DOM v7 |
| **Backend** | Java 17, Spring Boot 3.5.16, Spring Security 6, JJWT 0.13.0, Spring Data JPA, Hibernate, Spring Data Redis, Maven |
| **Databases** | MySQL 8.0 / TiDB Cloud (relational persistence), Redis 7 / Upstash Redis (caching & discovery node pool) |
| **Music Network** | Audius Music Protocol |

---

## Project Structure

```text
Sonexa/
├── backend/             # Spring Boot 3 REST API, security, Redis caching, & Audius client
├── frontend/            # React 19 + Vite SPA
├── docker-compose.yml   # Local full-stack container orchestration (MySQL, Redis, backend, frontend)
└── render.yaml          # Render Blueprint deployment definition
```

---

## Quick Start

### Prerequisites

* **JDK 17+**
* **Node.js 24+** and **npm**
* **MySQL 8.0** (or TiDB Cloud) and **Redis 7** (or Upstash Redis)
* *Or* **Docker** & **Docker Compose** for containerized startup

---

### Option 1: Docker Compose

1. Create a root `.env` file (or export the variables in your shell) with at least `DB_PASS` and `JWT_SECRET`:
   ```ini
   DB_PASS=your_mysql_password
   JWT_SECRET=your_base64_48_byte_secret
   ```
   Generate a strong `JWT_SECRET` with:
   ```bash
   openssl rand -base64 48
   ```
2. Build and start all services (`mysql`, `redis`, `backend`, `frontend`):
   ```bash
   docker compose up --build
   ```
3. Access the application at `http://localhost` (backend API on `http://localhost:8080`, proxied through Nginx at `/api`).

---

### Option 2: Local Development

#### 1. Database Initialization

Create a local MySQL database (or use TiDB Cloud):

```sql
CREATE DATABASE music_player;
```

#### 2. Backend (`backend/`)

1. Copy the environment template:
   ```bash
   cd backend
   cp .env.example .env
   ```
2. Update `backend/.env`:
   ```ini
   DB_HOST=localhost
   DB_PORT=3306
   DB_NAME=music_player
   DB_USER=root
   DB_PASS=your_password
   DB_USE_SSL=false
   JPA_DDL_AUTO=update

   REDIS_HOST=localhost
   REDIS_PORT=6379
   REDIS_PASS=
   REDIS_SSL_ENABLED=false

   # Generate with: openssl rand -base64 48
   JWT_SECRET=your_generated_secret

   AUDIUS_APP_NAME=Sonexa
   CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
   ```
   > **Note:** Keep `JPA_DDL_AUTO=none` in production once your schema is provisioned.
3. Run the Spring Boot server:
   * **Windows (PowerShell):**
     ```powershell
     .\mvnw.cmd spring-boot:run
     ```
   * **macOS / Linux:**
     ```bash
     ./mvnw spring-boot:run
     ```
   * Backend runs on `http://localhost:8080`.

#### 3. Frontend (`frontend/`)

1. Copy the environment template:
   ```bash
   cd frontend
   cp .env.example .env
   ```
2. Install dependencies and start the Vite dev server:
   ```bash
   npm install
   npm run dev
   ```
   * Frontend runs on `http://localhost:5173` (pointing to `VITE_API_URL=http://localhost:8080/api`).

---

## Environment Variables Reference

### Backend (`backend/src/main/resources/application.yml`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` / `SERVER_PORT` | No | `8080` | HTTP server port (`10000` in Render) |
| `DB_HOST` | No | `localhost` | MySQL / TiDB host |
| `DB_PORT` | No | `3306` | Database port (`4000` for TiDB Cloud) |
| `DB_NAME` | No | `music_player` | Database schema name |
| `DB_USER` | No | `root` | Database username |
| `DB_PASS` | Yes (prod) | *(empty)* | Database password |
| `DB_USE_SSL` | No | `true` | Enable TLS for MySQL/TiDB (`false` for local MySQL) |
| `JPA_DDL_AUTO` | No | `none` | Hibernate DDL mode (`update` for initial local setup, `none` in prod) |
| `REDIS_HOST` | No | `localhost` | Redis / Upstash host |
| `REDIS_PORT` | No | `6379` | Redis port |
| `REDIS_PASS` | No | *(empty)* | Redis password (required for Upstash) |
| `REDIS_SSL_ENABLED` | No | `true` | Enable TLS for Redis (`false` for local Redis) |
| `JWT_SECRET` | **Yes** | *(none)* | 256-bit+ HMAC signing secret (`openssl rand -base64 48`) |
| `AUDIUS_APP_NAME` | No | `MyWebMusicPlayer` | App identifier sent to Audius API |
| `CORS_ALLOWED_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins (no trailing slash or `*`) |

### Frontend (`frontend/.env.example`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | No | Local development uses `http://localhost:8080/api`. Docker Compose and remote production builds default to `/api`. | Set the HTTPS backend URL including `/api` before building when the frontend host has no API proxy. Never place secrets in Vite variables. |

---

## Deployment

### Render Blueprint (`render.yaml`)

1. In the Render Dashboard, select **New +** → **Blueprint** and connect your repository.
2. Render provisions:
   * **`sonexa-backend`**: Docker Web Service (`backend/Dockerfile`, Java 17 JRE, port `10000`, health check at `/health`, `keepalive.sh` entrypoint).
   * **`sonexa-frontend`**: Static Site (`npm ci && npm run build`, publishes `frontend/dist`, SPA rewrite `/*` → `/index.html`).
3. Configure the `sync: false` environment variables in Render:
   * Backend: `DB_HOST`, `DB_USER`, `DB_PASS`, `REDIS_HOST`, `REDIS_PASS`, `CORS_ALLOWED_ORIGINS` (`JWT_SECRET` is auto-generated).
   * Frontend: `VITE_API_URL` set to your backend URL (e.g. `https://sonexa-backend.onrender.com/api`).

### Vercel (Alternative Frontend Hosting)

1. Import the repository in Vercel with **Root Directory** set to `frontend`.
2. Build Command: `npm run build` | Output Directory: `dist`.
3. Set `VITE_API_URL` to your deployed backend API URL (e.g. `https://sonexa-backend.onrender.com/api`).
4. [`frontend/vercel.json`](frontend/vercel.json) handles SPA client-side routing rewrites.
