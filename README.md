# Rust Web Admin Panel

A modern, production-ready web administration panel for a **Rust Dedicated Server** using **uMod/Oxide** and **React**.

---

## 🏗️ Architecture Overview

- **Backend (`Backend/`):** Pure C# uMod/Oxide plugin running an embedded high-performance `HttpListener` REST API (Port `8080`) and native TCP WebSocket server (Port `8081`).
- **Frontend (`frontend/`):** React + TypeScript + Vite + Mantine UI + Tabler Icons + React Query.

---

## ⚡ Features

1. **Authentication:** Password hashing (SHA-256) & JWT session validation.
2. **Dashboard:** Live server FPS, TPS, RAM usage, Uptime, Seed, World Size, Player counts.
3. **Interactive Map:** Real-time player radar coordinates rendered on world grid.
4. **Player Manager:** Kick, Ban, Mute, Freeze, Godmode, Heal, Kill.
5. **Inventory Browser:** Quick item spawner & container inspector.
6. **World Manager:** Real-time Time of Day slider & Event triggers (Patrol Heli, Bradley APC, Cargo Ship).
7. **Entity Manager:** Inspect and delete combat entities, NPCs, and vehicles.
8. **Permissions:** uMod user and group permission node manager.
9. **Live Console:** Streaming server terminal output and interactive command executor.
10. **Live Chat:** Real-time chat feed & global announcement broadcaster.
11. **Audit Logs:** Security action logs with JSON export support.

---

## 🚀 Getting Started

### 1. Backend Setup (Rust Server)
1. Copy the C# files inside `Backend/` into your server's `oxide/plugins/` directory.
2. Load the plugin on your server: `o.load RustWebAdmin`.
3. Configuration will be auto-generated in `oxide/config/RustWebAdmin.json`.

### 2. Frontend Setup (Web UI)
1. Navigate to `frontend/`:
   ```bash
   cd frontend
   ```
2. Start development dev server:
   ```bash
   npm run dev
   ```
3. Open browser at `http://localhost:5173`.
4. Sign in with username `admin` and password `admin123` (or configured password).

---

## 📦 Production Build

To build the static production bundle for the frontend UI:
```bash
cd frontend
npm run build
```
The optimized production bundle will be generated in `frontend/dist/`.
