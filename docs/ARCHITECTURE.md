# EDUGATE — Tizim Arxitekturasi

## 1. Umumiy Maqsad
**EDUGATE** — O'zbekiston miqyosidagi maktablar uchun mo'ljallangan ko'p qatlamli (**Edge-to-Cloud**) aqlli davomat, kirish-chiqish nazorati va monitoring tizimi.

## 2. Qatlamlar va Servislar (`apps/`)

```text
[Kameralar / Turniketlar] (apps/edge)
          │  X-Device-Token (HTTPS + Offline Buffer)
          ▼
[Nginx Gateway] (infra/nginx/gateway.conf)
     ├── /api/*    ──► [Core API] (apps/api - FastAPI + SQLAlchemy 2.0 + Alembic)
     │                      ├── PostgreSQL (asosiy ma'lumotlar bazasi)
     │                      └── Redis (anti-passback / debounce / kesh)
     ├── /         ──► [Web Portal] (apps/web - React 19 + TS + Vite + Tailwind v4)
     └── Bot API   ◄── [Telegram Bot] (apps/bot - aiogram 3.x)
```

| Servis | Vazifasi | Masshtablash |
| :--- | :--- | :--- |
| `apps/api` | Markaziy API, RBAC, davomat hodisalari, hisobotlar, audit | Stateless, gorizontal replikatsiya |
| `apps/web` | Superadmin, Vazirlik (Monitoring) va Maktab portali | Statik SPA (Nginx/CDN) |
| `apps/bot` | Ota-onalar va adminlar uchun Telegram bildirishnomalari | Mustaqil jarayon (API ga `X-Bot-Secret` bilan) |
| `apps/edge` | YuNet + SFace ONNX yuzni aniqlash, lokal SQLite offline bufer | Har bir maktab/darvozada lokal |

## 3. Xavfsizlik va RBAC
- **Rollar:** `SUPERADMIN`, `MINISTRY_VIEWER` (faqat ko'rish / read-only), `SCHOOL_ADMIN` (1 maktab = 1 login, o'z maktabi doirasida izolyatsiya).
- **Qurilma autentifikatsiyasi:** Har bir kamera/turniket alohida `X-Device-Token` bilan ishlaydi va faqat o'z maktabi o'quvchilari galereyasini oladi.
- **Bot API himoyasi:** Ixtiyoriy `X-Bot-Secret` sarlavhasi orqali himoyalanadi.
- **Production xavfsizligi:** `/docs`, `/redoc`, `/openapi.json` yopiq; parollar `bcrypt` bilan xeshlanadi; Nginx'da rate limiting (`api_limit`, `auth_limit`) va xavfsizlik sarlavhalari (`nosniff`, `SAMEORIGIN`, `Referrer-Policy`) qo'llaniladi.
- **Audit:** Muhim amallar (CSV eksport, maktab/o'quvchi/qurilma o'zgartirish, sozlamalar) `audit_logs` jadvalida saqlanadi.

## 4. Ma'lumotlar Bazasi Migratsiyasi
- Migratsiyalar `apps/api/alembic/` orqali boshqariladi:
  ```bash
  cd apps/api
  alembic revision --autogenerate -m "tavsif"
  alembic upgrade head
  ```

## 5. Tekshiruv va Deployment
- Lokal/CI tekshiruv: `scripts/check_all.ps1` (Windows) yoki `scripts/check_all.sh` (Linux/macOS).
- Production ishga tushirish:
  ```bash
  docker compose -f docker-compose.yml -f infra/docker/docker-compose.prod.yml up -d --build
  ```
