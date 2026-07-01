"""
Twinergy FastAPI backend — entry point.

Startup sequence:
  1. Add twinergy_backend/ to sys.path
  2. Load ML models (energy + solar)
  3. Init SQLite DB
  4. Seed initial data from dataset
  5. Run first 24h forecast (today)
  6. Run MILP optimization (today)
  7. Start APScheduler
"""
import sys
import os
import logging
from datetime import datetime, date

from fastapi import FastAPI, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

# ── Path setup — must happen before any local imports ─────────────────────────
_BASE = os.path.dirname(os.path.abspath(__file__))
if _BASE not in sys.path:
    sys.path.insert(0, _BASE)

from auth import get_current_user

# ── Logging ───────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("twinergy")

# ── Application ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="Twinergy API",
    description="Digital twin energy management for University Constantine 2 Amphitheater",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def no_cache(request: Request, call_next) -> Response:
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"]        = "no-cache"
    response.headers["Expires"]       = "0"
    return response

# ── Routers ───────────────────────────────────────────────────────────────────
from routers import dashboard, forecast, history, optimization, alerts, sensors, demo
from routers import auth as auth_router

# Auth endpoints (/auth/login, /auth/me) are public — no dependency here.
app.include_router(auth_router.router)

# All data endpoints require a valid JWT.
# Applying Depends at the include_router level means zero changes to the
# individual router files — auth is handled entirely at the app layer.
_auth = [Depends(get_current_user)]
app.include_router(dashboard.router,    dependencies=_auth)
app.include_router(forecast.router,     dependencies=_auth)
app.include_router(history.router,      dependencies=_auth)
app.include_router(optimization.router, dependencies=_auth)
app.include_router(alerts.router,       dependencies=_auth)
app.include_router(sensors.router,      dependencies=_auth)
app.include_router(demo.router,         dependencies=_auth)


# ── Health ────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {
        "status": "ok",
        "time":   datetime.now().isoformat(),
        "models": "loaded" if _models_ready else "loading",
    }


# ── Startup ───────────────────────────────────────────────────────────────────
_models_ready = False


@app.on_event("startup")
async def startup_event():
    global _models_ready

    # 1 — Load models
    logger.info("=== Twinergy startup ===")
    from models_loader import models
    models.load_all()
    _models_ready = True

    # 2 — Init DB
    import database as db
    db.init_db()

    # 3 — Load simulator dataset
    from sensor_simulator import simulator
    simulator.load()

    # 4 — Seed initial data
    db.seed_initial_data()
    logger.info("DB seeded.")

    # 5 — First 24h forecast (if not already computed today)
    today_str = date.today().strftime("%Y-%m-%d")
    existing  = db.get_predictions_for_date(today_str)
    if len(existing) < 24:
        logger.info("Generating initial 24h forecast for %s...", today_str)
        import prediction_service as ps
        ps.run_24h_forecast(date.today())
    else:
        logger.info("Today's forecast already in DB (%d rows).", len(existing))

    # 6 — Run MILP optimization
    if db.get_optimization_for_date(today_str) is None:
        logger.info("Running MILP optimization for %s...", today_str)
        try:
            import optimization_service as opt_svc
            opt_svc.run_and_store(date.today())
        except Exception:
            logger.exception("MILP optimization failed at startup — continuing without it")

    # 7 — Alert engine
    import alert_engine as ae
    ae.run(date.today())

    # 8 — Start scheduler
    from scheduler import start_scheduler
    start_scheduler()

    logger.info("=== Twinergy ready — listening on http://0.0.0.0:8000 ===")


@app.on_event("shutdown")
async def shutdown_event():
    logger.info("Twinergy shutting down.")
