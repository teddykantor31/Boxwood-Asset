# Boxwood Learning Center — Asset Management System

A zero-build, AssetTiger / Asetavo-inspired asset management web application branded for **Boxwood Learning Center**, supporting **unlimited assets** and **unlimited users**.

## Key Features
- **Unlimited Assets & Unlimited Users**: Powered by Supabase Postgres + Auth (with Row-Level Security), plus an instant **Local Demo Mode** in the browser.
- **Asset Register**: Search, filter by status/category/location, switch between Table and Grid views, bulk-select for label printing, and export to CSV.
- **Check-In / Check-Out & Custody**: Assign assets to teachers, staff, students, or classrooms with due dates, overdue alerts, and full audit history.
- **Maintenance & Warranties**: Track preventive maintenance, repairs, inspections, costs, vendors, and warranty expiration countdowns.
- **QR Code & Barcode Labels + Live Scanner**: Offline SVG QR Code & Code-39 barcode generation, print-ready label sheets, and live webcam / USB barcode scanner lookup.
- **Depreciation & Reports**: Automated Straight-Line and Double-Declining Balance depreciation schedules with one-click CSV exports.
- **Role-Based Access Control**: `Admin`, `Staff`, and `Viewer` roles.

## Quick Start (Local Demo Mode)
Open `index.html` via any local static server (or deploy the folder directly to Vercel, Netlify, Cloudflare Pages, or GitHub Pages). Note: Because the app uses ES Modules (`type="module"`), serve the folder over HTTP (e.g. VS Code Live Server, `npx serve`, or static hosting) rather than `file://`.

## Connecting Supabase Cloud (Unlimited Multi-User Mode)
1. In your Supabase project (`Boxwood Learning Center`), open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
2. Copy your **Project URL** and **Publishable Key** from **Project Settings → API**.
3. Open **Settings & Cloud Sync** in the app, paste the URL and key, and click **Save & Connect Cloud** (or hardcode them in [`js/config.js`](js/config.js) before deploying).
4. The first user to sign up automatically receives the `admin` role.
