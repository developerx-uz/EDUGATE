# EDUGATE — Maktab Davomati va Kirish-Chiqish Nazorati Tizimi

**EDUGATE** — O'zbekiston miqyosidagi maktablar uchun mo'ljallangan ko'p qatlamli (**Edge-to-Cloud**) aqlli davomat va xavfsizlik tizimi. Har bir servis mustaqil masshtablanadi va deploy qilinadi.

---

## Loyiha Tuzilmasi

```text
EDUGATE/
├── apps/                     # Mustaqil servislar
│   ├── api/                  # Core API (FastAPI, SQLAlchemy 2.0, Alembic, Redis)
│   ├── web/                  # Admin / Monitoring / Maktab portali (React 19 + TS + Vite)
│   ├── bot/                  # Telegram bot (aiogram 3.x)
│   └── edge/                 # Kameralar va Mini-PC SDK (YuNet/SFace ONNX + offline buffer)
│
├── infra/                    # Production infratuzilma
│   ├── docker/               # docker-compose.prod.yml overlay
│   └── nginx/                # Reverse proxy, rate-limit va xavfsizlik sarlavhalari
│
├── docs/                     # Texnik hujjatlar
│   └── ARCHITECTURE.md       # Arxitektura, RBAC, xavfsizlik va masshtablash
│
├── scripts/                  # Operatsion skriptlar
│   ├── check_all.ps1         # Windows uchun to'liq tekshiruv
│   └── check_all.sh          # Linux/CI uchun to'liq tekshiruv
│
├── tests/                    # Avtomatlashtirilgan testlar (pytest)
│   ├── conftest.py
│   ├── test_core_and_auth.py
│   ├── test_flows.py
│   └── test_edge_and_face.py
│
├── docker-compose.yml        # Lokal/dev muhit uchun Compose
├── pyproject.toml            # Pyright va pytest sozlamalari
└── .env.example              # Muhit o'zgaruvchilari namunasi
```

---

## Tezkor Boshlash

### 1. Muhitni sozlash
```bash
cp .env.example .env
```

### 2. To'liq tekshiruv (syntax + web build + pytest)
```powershell
# Windows:
.\scripts\check_all.ps1
```
```bash
# Linux / macOS:
bash scripts/check_all.sh
```

### 3. Docker orqali ishga tushirish
```bash
# Dev:
docker compose up --build -d

# Production (Nginx gateway + 4 API workers + log rotation):
docker compose -f docker-compose.yml -f infra/docker/docker-compose.prod.yml up --build -d
```

Batafsil arxitektura hujjati: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
