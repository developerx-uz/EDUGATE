from fastapi import APIRouter

from app.api.v1.endpoints.admin import entities, schools, stats, system

router = APIRouter()
router.include_router(stats.router)
router.include_router(schools.router)
router.include_router(entities.router)
router.include_router(system.router)
