# EDUGATE — Maktab Davomati va Kirish-Chiqish Nazorati Tizimi

**EDUGATE** — bu maktablar va ta'lim muassasalari uchun mo'ljallangan ko'p qatlamli (Edge-to-Cloud) aqlli davomat tizimi. Barcha asosiy servislar yagona `apps/` monorepo tuzilmasida jamlangan.

---

## Loyiha Tuzilmasi

```text
EDUGATE/
├── apps/
│   ├── api/                  # Markaziy API (FastAPI, SQLAlchemy 2.0, PostgreSQL/SQLite, Redis)
│   │   ├── alembic/          # Ma'lumotlar bazasi migratsiyalari (Alembic)
│   │   ├── app/
│   │   │   ├── api/v1/endpoints/  # API marshrutlari (admin/ paketi domenlar bo'yicha)
│   │   │   ├── core/         # Config, database, redis, security
│   │   │   ├── models/       # SQLAlchemy 2.0 modellari
│   │   │   ├── schemas/      # Pydantic sxemalari
│   │   │   ├── services/     # Biznes mantiq
│   │   │   ├── static/landing/ # Public landing sahifa
│   │   │   └── main.py       # FastAPI kirish nuqtasi (/admin, /edu, /school -> apps/web/dist)
│   │   ├── Dockerfile
│   │   └── requirements.txt
│   │
│   ├── web/                  # Admin Panel (React 19, TypeScript, Vite, Tailwind v4)
│   │   ├── src/
│   │   │   ├── components/   # Umumiy UI komponentlar
│   │   │   ├── lib/api.ts    # Backend API mijozi
│   │   │   └── views/        # Sahifalar (Dashboard, Schools, Students, Devices, ...)
│   │   ├── Dockerfile
│   │   ├── nginx.conf
│   │   └── package.json
│   │
│   ├── bot/                  # Telegram Bot (aiogram 3.x)
│   │   ├── handlers/         # Admin, buyurtma va ota-ona handlerlari
│   │   ├── keyboards/        # Telegram tugmalari
│   │   ├── services/api.py   # Core API mijozi
│   │   ├── config.py
│   │   ├── main.py
│   │   └── Dockerfile
│   │
│   └── edge/                 # Kameralar va Mini-PC (Jetson/Raspberry Pi) SDK & Simulyator
│       ├── models/           # YuNet va SFace ONNX modellari
│       ├── camera_client.py  # Offline buffer bilan kamera mijozi
│       ├── vision_worker.py  # RTSP/Face ID worker
│       └── simulator.py      # Sinov simulyatori
│
├── tests/                    # Avtomatlashtirilgan testlar (pytest)
│   ├── conftest.py
│   ├── test_core_and_auth.py
│   ├── test_flows.py
│   └── test_edge_and_face.py
│
├── docker-compose.yml        # Postgres, Redis, API, Bot va Web konteynerlari
├── pyproject.toml            # Pyright va pytest sozlamalari
└── .env.example              # Muhit o'zgaruvchilari namunasi
```

---

## Tezkor Boshlash (Quickstart)

### 1. Muhitni sozlash
```bash
cp .env.example .env
```

### 2. Web Admin Panelni yig'ish (`apps/web`)
```bash
cd apps/web
npm install
npm run build
```
*(API serveri `/admin`, `/edu`, `/school` marshrutlarida aynan `apps/web/dist/` ni uzatadi.)*

### 3. API serverni ishga tushirish (`apps/api`)
```bash
cd apps/api
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 4. Telegram Botni ishga tushirish (`apps/bot`)
```bash
cd apps/bot
pip install -r requirements.txt
python main.py
```

### 5. Docker orqali to'liq ishga tushirish
```bash
docker compose up --build -d
```

### 6. Testlarni ishga tushirish
```bash
pytest
```
