<div align="center">

# 🏭 SUNSEA ERP — Enterprise Resource Planning System

**A Full-Stack Industrial Manufacturing Execution, Supply Chain, Financial Accounting & Field Sales Management Platform**

---

[![Node.js](https://img.shields.io/badge/Node.js-20.x_LTS-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-5.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![React](https://img.shields.io/badge/React-19.x-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Prisma ORM](https://img.shields.io/badge/Prisma-6.x-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

</div>

---

## 📖 Table of Contents

1. [📌 Project Overview](#-project-overview)
2. [🏗️ System Architecture & Workflow](#️-system-architecture--workflow)
3. [💻 Technology Stack Matrix](#-technology-stack-matrix)
4. [📦 Complete ERP Modules Breakdown](#-complete-erp-modules-breakdown)
   - [1. Production & Manufacturing](#1-production--manufacturing)
   - [2. Warehouse & Inventory Control](#2-warehouse--inventory-control)
   - [3. Procurement & Supply Chain](#3-procurement--supply-chain)
   - [4. Sales, CRM & Field Operations](#4-sales-crm--field-operations)
   - [5. Financial Accounting & Double-Entry Ledgers](#5-financial-accounting--double-entry-ledgers)
   - [6. Human Resources & Payroll](#6-human-resources--payroll)
   - [7. Analytics, Reporting & Communication](#7-analytics-reporting--communication)
5. [📁 Directory Structure](#-directory-structure)
6. [🚀 Local Setup & Installation Guide](#-local-setup--installation-guide)
7. [🐳 Docker Container Setup](#-docker-container-setup)
8. [🔑 Default Login Credentials](#-default-login-credentials)
9. [⚙️ Environment Variables Reference](#️-environment-variables-reference)
10. [🛡️ Security, Encryption & RBAC](#️-security-encryption--rbac)
11. [📱 Sales Representative Mobile App](#-sales-representative-mobile-app)
12. [🛠️ Useful CLI Commands](#️-useful-cli-commands)

---

## 📌 Project Overview

**SUNSEA ERP** is an end-to-end industrial software suite built for manufacturing plants and distributors. It orchestrates real-time factory floor production, raw material replenishment, automated double-entry bookkeeping, GST compliance, payroll calculation, and field collection tracking.

### Core Value Highlights:
* ⚡ **End-to-End Traceability:** Raw material gate entry (GRN) ➔ Production batch ➔ Finished goods stock ➔ Sales order ➔ Delivery challan ➔ Accounting ledger.
* 🔒 **Field-Level Encryption:** Sensitive employee payroll and banking data encrypted with **AES-256-GCM**.
* 📊 **Live Manufacturing Metrics:** Overall Equipment Effectiveness (OEE), hourly line output, and automated scrap reconciliation.
* 📱 **Mobile Sales App Ready:** Dedicated field sales rep APIs for route planning, collections, follow-up reminders, and cash handovers.

---

## 🏗️ System Architecture & Workflow

```
                                  ┌─────────────────────────────────────────┐
                                  │           SUNSEA ERP FRONTEND           │
                                  │      React 19 + Vite + Redux Toolkit    │
                                  │        Tailwind CSS 4 + Lucide Icons    │
                                  └────────────────────┬────────────────────┘
                                                       │
                                            HTTP REST / Socket.IO
                                                       │
                                  ┌────────────────────▼────────────────────┐
                                  │           EXPRESS 5 API GATEWAY         │
                                  │   JWT Auth ➔ RBAC ➔ Zod Validation Stack│
                                  └────────────────────┬────────────────────┘
                                                       │
                  ┌────────────────────────────────────┼────────────────────────────────────┐
                  │                                    │                                    │
       ┌──────────▼──────────┐              ┌──────────▼──────────┐              ┌──────────▼──────────┐
       │     CORE BUSINESS   │              │   COMMUNICATION &   │              │  SECURITY & CRYPTO  │
       │        SERVICES     │              │     BACKGROUND      │              │       SERVICES      │
       │ ─────────────────── │              │ ─────────────────── │              │ ─────────────────── │
       │ • Production & BOM  │              │ • Socket.IO Server  │              │ • AES-256-GCM Crypto│
       │ • Inventory & Stores│              │ • Nodemailer SMTP   │              │ • bcrypt Hasher     │
       │ • Sales & Purchases │              │ • WhatsApp Webhooks │              │ • Dynamic RBAC      │
       │ • Double-Entry Acc. │              │ • node-cron Jobs    │              │ • Audit Trail Logger│
       │ • HR & Payroll Calc │              │ • Puppeteer PDF Gen │              │                     │
       └──────────┬──────────┘              └─────────────────────┘              └─────────────────────┘
                  │
       ┌──────────▼─────────────────────────────────────────────────────────┐
       │                           PRISMA 6 ORM                             │
       │         Type-safe queries, database migrations & ACID transactions │
       └──────────────────────────────────┬─────────────────────────────────┘
                                          │
       ┌──────────────────────────────────▼─────────────────────────────────┐
       │                       POSTGRESQL 16 DATABASE                       │
       │              80+ Relational Schemas & Foreign Key Constraints       │
       └────────────────────────────────────────────────────────────────────┘
```

---

## 💻 Technology Stack Matrix

### 1. Frontend Web Client
| Technology | Version | Purpose in Project |
| :--- | :--- | :--- |
| **React** | `v19.x` | Core component UI framework with hooks and concurrency |
| **TypeScript** | `v5.x` | Strict compile-time type validation across components and state |
| **Vite** | `v6.x` | Ultra-fast development server and production bundler |
| **Tailwind CSS** | `v4.x` | Modern utility styling engine with custom dark theme design system |
| **React Bootstrap** | `v2.x` | Grid layouts, modal components, and responsive dropdowns |
| **Redux Toolkit (RTK)** | `v2.x` | Centralized state management across 20+ business feature slices |
| **React Hook Form + Zod** | `v7.x` | High-performance form state control with schema validation |
| **React Router DOM** | `v7.x` | Client-side routing with role-based `<ProtectedRoute>` wrappers |
| **Socket.IO Client** | `v4.x` | Real-time event subscriptions (production, cash handovers) |
| **Recharts** | `v2.x` | Visual analytics dashboards, hourly production graphs, and KPIs |
| **jsPDF & html2canvas-pro** | Latest | Client-side export for invoices, vouchers, and salary slips |

### 2. Backend API Server
| Technology | Version | Purpose in Project |
| :--- | :--- | :--- |
| **Node.js** | `v20.x LTS` | Server-side JavaScript runtime |
| **Express.js** | `v5.x` | High-performance asynchronous REST API framework |
| **TypeScript** | `v5.x` | Strict type enforcement for services, controllers, and schemas |
| **Prisma ORM** | `v6.x` | Type-safe database queries, atomic transactions, and migrations |
| **PostgreSQL** | `v16.x` | Enterprise ACID-compliant relational SQL database |
| **JSON Web Token (JWT)** | `v9.x` | Stateless bearer token authentication |
| **bcrypt** | `v5.x` | Salted password hashing |
| **AES-256-GCM** | Native Crypto | Field-level symmetric encryption for sensitive employee data |
| **Multer + ImageKit** | Latest | Multipart file handling and secure cloud image storage |
| **Puppeteer** | `v24.x` | Headless Chrome engine for automated server-side PDF generation |
| **Nodemailer** | `v6.x` | Transactional email delivery via Gmail SMTP for OTPs and invoices |
| **node-cron** | `v3.x` | Automated scheduled jobs for inventory reconciliation |

---

## 📦 Complete ERP Modules Breakdown

### 1. Production & Manufacturing
| Module | Description & Capabilities | Key Endpoints |
| :--- | :--- | :--- |
| **Bill of Materials (BOM)** | Defines multi-level raw material compositions, machine routing, cycle times, and scrap ratios. | `/api/bill-of-material` |
| **Production Orders** | Tracks manufacturing lifecycle: `Draft` ➔ `Scheduled` ➔ `In Production` ➔ `Quality Check` ➔ `Completed`. | `/api/production-orders` |
| **Hourly Production Entry** | Real-time shift output logging with machine-wise operator counts, actual units, and defect counts. | `/api/hourly-production` |
| **Daily Production Plans** | Allocates daily target volumes across shifts, lines, and production machines. | `/api/daily-production-plans` |
| **OEE & Machine Metrics** | Measures Overall Equipment Effectiveness (Availability, Performance, Quality) and logs maintenance downtime. | `/api/oee`, `/api/machines` |
| **Production Wastage** | Logs defective or scrap outputs tied to specific batches and shifts. | `/api/production-wastage` |

---

### 2. Warehouse & Inventory Control
| Module | Description & Capabilities | Key Endpoints |
| :--- | :--- | :--- |
| **Raw Material Master** | Master catalog of materials with UOM conversions, minimum safety thresholds, and reorder alerts. | `/api/raw-materials` |
| **Raw Material Stocks** | Live stock balances, warehouse bin allocations, valuation, and transaction history. | `/api/raw-material-stocks` |
| **Finished Goods Stocks** | Stock management for completed goods, batch numbers, pallet storage, and reservations. | `/api/finished-goods-stocks` |
| **Stock Adjustments** | Manual physical audit corrections with approval workflows and reason logging. | `/api/stock-adjustments` |
| **Multi-Store Management** | Organizes central warehouses, sub-stores, floor staging areas, and wastage yards. | `/api/stores` |

---

### 3. Procurement & Supply Chain
| Module | Description & Capabilities | Key Endpoints |
| :--- | :--- | :--- |
| **Supplier Directory** | Vendor profiles, GSTIN verification, payment terms, and vendor grade ratings. | `/api/suppliers` |
| **Supplier Price Matrix** | Historical price tracking for raw materials supplied by different vendors. | `/api/supplier-material-prices` |
| **Purchase Orders (PO)** | Multi-line procurement orders with automated GST tax calculation and approval workflows. | `/api/purchase-orders` |
| **Goods Receipt Notes (GRN)** | Gate-entry quality verification, automatic stock intake, and supplier invoice generation. | `/api/grn-invoices` |

---

### 4. Sales, CRM & Field Operations
| Module | Description & Capabilities | Key Endpoints |
| :--- | :--- | :--- |
| **Customer Master & Grades** | Customer database categorized by territory, type (Wholesale/Retail), and grades (A/B/C). | `/api/customers`, `/api/customer-grades` |
| **Sales Orders (SO)** | Order booking, stock reservation checks, discount approvals, and dispatch scheduling. | `/api/sales-orders` |
| **Goods Dispatch** | Delivery challans, gate passes, vehicle tracking, and dispatch confirmation. | `/api/goods-dispatch` |
| **Sales Invoicing** | GST e-invoicing (Intra-state CGST+SGST vs Inter-state IGST automatic calculation). | `/api/sales-invoices` |
| **Sales Rep Field Route App** | Daily route visits, shop-by-shop collections, promise dates, and reminder tracking. | `/api/sales-reps` |
| **Cash Handover & Settlement**| Real-time in-hand cash tracking, money transfers to company bank accounts, and route expense logging. | `/api/sales-reps/:id/handovers` |

---

### 5. Financial Accounting & Double-Entry Ledgers
| Module | Description & Capabilities | Key Endpoints |
| :--- | :--- | :--- |
| **Chart of Accounts** | Automatically created and custom ledgers for customers, suppliers, sales reps, and expense heads. | `/api/accounts` |
| **Voucher Engine** | Automatic double-entry posting (`RECEIPT`, `PAYMENT`, `JOURNAL`, `CONTRA`) on sales, purchases, and settlements. | `/api/vouchers` |
| **Petty Cash Funds** | Departmental petty cash allocation, voucher approvals, and fund disbursements. | `/api/petty-cash` |
| **Customer & Supplier Balances**| Real-time outstanding ledger statements, payment history, and aging reports. | `/api/accounts/ledger-statements` |

---

### 6. Human Resources & Payroll
| Module | Description & Capabilities | Key Endpoints |
| :--- | :--- | :--- |
| **Employee Directory** | Full employee records with photo, addresses, family details, emergency contacts, and statutory IDs. | `/api/employees` |
| **Departments & Roles** | Organizational structure with dynamic Role-Based Access Control (RBAC). | `/api/departments`, `/api/roles` |
| **Shift Management** | Shift timings, break intervals, and operator assignment rosters. | `/api/shifts` |
| **Payroll Processing** | Automated salary calculation: Basic + DA + HRA + Allowances minus PF, ESI, TDS, and Professional Tax. | `/api/payroll` |

---

### 7. Analytics, Reporting & Communication
| Module | Description & Capabilities | Key Endpoints |
| :--- | :--- | :--- |
| **Executive Dashboard** | Real-time KPIs: daily production volume, sales revenue, pending dispatches, and in-hand collections. | `/api/dashboard` |
| **Audit Trail Logs** | Complete immutable logging of every write/update/delete action across the entire ERP. | `/api/audit-logs` |
| **WhatsApp Integration** | Automated order confirmations and delivery alerts via WhatsApp Webhooks. | `/api/whatsapp` |
| **Email Service** | Automated OTP verification emails and PDF invoice delivery via Nodemailer SMTP. | `/api/email-config` |

---

## 📁 Directory Structure

```
sunsea/
├── app/
│   └── app.md                     # Complete Mobile App API specification & real test payloads
│
├── backend/
│   ├── src/
│   │   ├── server.ts              # Server startup, socket init, and cron jobs
│   │   ├── app.ts                 # Express setup, security headers, CORS, body parsers
│   │   ├── config/                # Environment schema (Zod), Prisma client, permission registry
│   │   ├── routes/                # Route aggregation (index.routes.ts)
│   │   ├── modules/               # 60+ MVC feature modules (Controller, Service, Repo, Validation)
│   │   ├── middleware/            # Auth JWT, RBAC permissions, Multer upload, Error handling
│   │   ├── socket/                # Socket.IO handlers for real-time broadcasts
│   │   └── utils/                 # AES-256-GCM encryption, Mailer, Puppeteer PDF generator
│   ├── prisma/
│   │   ├── schema.prisma          # 80+ Prisma database models (~113KB)
│   │   ├── migrations/            # Versioned SQL migration history
│   │   └── seed.ts                # Database seeder (Admin, default roles, departments)
│   ├── Dockerfile                 # Backend Node.js production image build
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── api/                   # Axios client with JWT interceptors (apiClient.ts)
│   │   ├── app/                   # Redux store configuration (store.ts)
│   │   ├── routes/                # AppRoutes, ProtectedRoute, PublicRoute
│   │   ├── features/              # Redux slices and thunks (auth, sales, inventory, etc.)
│   │   ├── components/            # Reusable UI component library (Forms, Tables, Modals, Buttons)
│   │   ├── modules/               # Page views for all ERP business modules
│   │   ├── services/              # Client-side API service wrappers
│   │   └── hooks/                 # Custom React utility hooks
│   ├── Dockerfile                 # Multi-stage Nginx production build
│   ├── nginx.conf                 # Production Nginx reverse proxy configuration
│   └── package.json
│
├── compose.yaml                   # Production Docker Compose multi-container file
├── CLAUDE.md                      # AI Assistant project guidelines & conventions
└── README.md                      # Master project documentation
```

---

## 🚀 Local Setup & Installation Guide

### 1. Prerequisites
Ensure you have the following installed on your machine:
* **Node.js**: `v20.x LTS` or higher
* **PostgreSQL**: `v16.x` (Local server or cloud PostgreSQL instance)
* **npm**: `v10.x` or higher
* **Git**

---

### 2. Backend Setup & Run

```bash
# 1. Navigate to backend directory
cd backend

# 2. Install dependencies
npm install

# 3. Create .env file
# (Copy the template below or create backend/.env)
```

#### `backend/.env` Configuration:
```env
PORT=5000
NODE_ENV=development

# PostgreSQL Connection String
DATABASE_URL="postgresql://postgres:123456@localhost:5432/sunsea_erp?schema=public"

# JWT Secret (Must be 32+ characters)
JWT_ACCESS_SECRET="your-super-secret-jwt-key-minimum-32-characters-long"

# Super Admin Account (Auto-created on first run)
ADMIN_USERNAME="admin"
ADMIN_PASSWORD="Admin@123"
ADMIN_EMAIL="admin@sunsea.in"

# Application URLs
FRONTEND_URL="http://localhost:5173"
BACKEND_URL="http://localhost:5000"

# Field-Level Encryption Key (64 Hex characters = 32 bytes)
FIELD_ENCRYPT_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

# ImageKit Cloud Storage (Optional for local testing)
IMAGEKIT_PUBLIC_KEY=""
IMAGEKIT_PRIVATE_KEY=""
IMAGEKIT_URL_ENDPOINT=""

# Gmail SMTP for Email / OTPs (Optional)
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=587
SMTP_USER=""
SMTP_PASS=""
SMTP_FROM="notifications@sunsea.in"
FROM_NAME="Sunsea ERP"
```

```bash
# 4. Run Prisma Database Migrations
npx prisma migrate dev --name init

# 5. Generate Prisma Client Types
npx prisma generate

# 6. Seed Database with Initial Admin & Roles
npx prisma db seed

# 7. Start Backend Development Server
npm run dev
```

> 🚀 **Backend Server Live at:** `http://localhost:5000`  
> 📊 **Prisma Studio Database GUI:** `npx prisma studio` (runs at `http://localhost:5555`)

---

### 3. Frontend Setup & Run

```bash
# 1. Open a new terminal and navigate to frontend directory
cd frontend

# 2. Install dependencies
npm install

# 3. Create .env file in frontend/.env
```

#### `frontend/.env` Configuration:
```env
VITE_API_URL=http://localhost:5000/api
VITE_IMAGE_URL=http://localhost:5000
VITE_API_BASE_URL=http://localhost:5000/api
```

```bash
# 4. Start Frontend Development Server
npm run dev
```

> 💻 **Frontend Web App Live at:** `http://localhost:5173`

---

## 🐳 Docker Container Setup

You can run the entire SUNSEA ERP infrastructure (PostgreSQL Database + Express Backend API + React Frontend Nginx) with a single command using Docker Compose:

```bash
# Build and launch all containers in detached mode
docker compose up --build -d

# View live container logs
docker compose logs -f

# Stop and remove containers
docker compose down
```

### Container Port Mappings:
| Service | Container Name | Host Port | Internal Port | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Database** | `sunsea-db` | `5434` | `5432` | PostgreSQL 16 Alpine container |
| **Backend API** | `sunsea-backend` | `5000` | `5000` | Node.js Express 5 API server |
| **Frontend Web** | `sunsea-frontend` | `5173` | `80` | React 19 production Nginx server |

---

## 🔑 Default Login Credentials

| Role | Username | Email | Password | Scope of Access |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin** | `admin` | `admin@sunsea.in` | `Admin@123` | Full unrestricted access across all ERP modules |
| **Sales Representative** | `sanjay` | `sanjay@sunsea.in` | `Sanjay@123` | Sales Rep Portal, Route Collection Sheet, Cash Handover (`SR-001`) |

---

## ⚙️ Environment Variables Reference

### Backend (`backend/.env`)
| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | Yes | `5000` | API server listen port |
| `NODE_ENV` | Yes | `development` | Runtime environment (`development` / `production`) |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string with credentials |
| `JWT_ACCESS_SECRET` | Yes | — | Cryptographic secret for signing JWT access tokens |
| `ADMIN_USERNAME` | Yes | `admin` | Username for bootstrapped super admin |
| `ADMIN_PASSWORD` | Yes | `Admin@123` | Initial password for bootstrapped super admin |
| `ADMIN_EMAIL` | Yes | `admin@sunsea.in` | Email for bootstrapped super admin |
| `FRONTEND_URL` | Yes | `http://localhost:5173` | Allowed CORS frontend origin |
| `FIELD_ENCRYPT_KEY` | Yes | — | 64 hex characters (32 bytes) for AES-256-GCM encryption |
| `SMTP_HOST` | No | `smtp.gmail.com` | SMTP server for OTP and transactional emails |
| `SMTP_PORT` | No | `587` | SMTP port |
| `SMTP_USER` | No | — | SMTP account username / email |
| `SMTP_PASS` | No | — | SMTP App Password (16-character Gmail App Password) |

### Frontend (`frontend/.env`)
| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `VITE_API_URL` | Yes | `http://localhost:5000/api` | Primary base URL for backend API requests |
| `VITE_IMAGE_URL` | Yes | `http://localhost:5000` | Base URL for static uploaded image files |
| `VITE_API_BASE_URL` | Yes | `http://localhost:5000/api` | API client root route |

---

## 🛡️ Security, Encryption & RBAC

### 1. Dynamic Role-Based Access Control (RBAC)
* Permissions are evaluated dynamically on every protected route via `requirePermission("module.action")` (e.g. `inventory.view`, `sales-orders.create`, `payroll.edit`).
* Role permissions can be modified in real-time by administrators without restarting the server.

### 2. AES-256-GCM Sensitive Data Encryption
* Employee Bank Account Numbers, IFSC Codes, Aadhaar Numbers, PAN Cards, and Salary figures are encrypted before being written to PostgreSQL.
* Encrypted ciphertext contains authentication tags (`authTag`) preventing tampering.

### 3. ACID-Compliant Financial Transactions
* All multi-table accounting updates (e.g., deducting customer outstanding balance while creating a receipt voucher) are wrapped in atomic **`prisma.$transaction`** blocks.

---

## 📱 Sales Representative Mobile App

The complete API specification for developing the **Field Sales Representative Mobile App** is documented in **[`app/app.md`](file:///d:/gokul/main%20project/sunsea/app/app.md)**.

### Features Included in [`app/app.md`](file:///d:/gokul/main%20project/sunsea/app/app.md):
- 🔐 **Authentication & Sessions:** Login, Single Device Logout, and Logout All Sessions.
- 🔑 **OTP Password Recovery:** 3-step email OTP verification flow and forced password reset.
- 👤 **Sales Rep Profile:** Complete employee identity, addresses, emergency contacts, and payroll cards.
- 👥 **Assigned Route Customers:** Territory shops directory with real-time outstanding balances.
- 📝 **Daily Route Sheet:** Batch recording of customer collections, payment modes, and follow-up promises.
- ⏰ **Follow-up Reminders:** Promised date alerts and reminder resolution tracking.
- 💵 **Cash Handover & Expenses:** Live in-hand balance check, money transfer to Sunsea Main Account via UPI/Cash, route petrol/toll expenses, and real-time double-entry voucher generation (`RST-XXXXX`, `RSE-XXXXX`).

---

## 🛠️ Useful CLI Commands

### Database & Prisma
```bash
# Open Prisma Studio Visual GUI
cd backend && npx prisma studio

# Create and apply a new migration
cd backend && npx prisma migrate dev --name <migration_name>

# Regenerate TypeScript Prisma Client
cd backend && npx prisma generate

# Seed Database
cd backend && npx prisma db seed
```

### Builds & Quality Checks
```bash
# Build Backend TypeScript to JavaScript
cd backend && npm run build

# Build Frontend Production Bundle (Vite)
cd frontend && npm run build

# Run Frontend Linter
cd frontend && npm run lint

# Preview Production Frontend Build Locally
cd frontend && npm run preview
```

---

## 📄 License & Attribution

Developed with precision by **Kaizen Infinities** for **SUNSEA ERP**.  
All rights reserved © 2026 SUNSEA ERP.
