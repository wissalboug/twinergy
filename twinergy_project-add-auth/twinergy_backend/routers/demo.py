"""GET /api/demo/status — POST /api/demo/set"""
import logging
from datetime import datetime
from fastapi import APIRouter
from pydantic import BaseModel

import demo_state

router = APIRouter()
logger = logging.getLogger(__name__)


class DemoRequest(BaseModel):
    enabled: bool
    date: str | None = None


@router.post("/api/demo/set")
def set_demo(req: DemoRequest):
    demo_state.set_demo(req.enabled, req.date)

    if req.enabled and req.date:
        # Delete any stale/zero predictions cached from a previous run, then
        # regenerate the full 24h forecast immediately using independent per-hour
        # windows so the charts show a realistic curve the moment demo activates.
        import prediction_service as ps
        import database as db_mod
        try:
            # Use demo_state as the source of truth for the target date so this
            # code stays in sync with run_24h_forecast regardless of what req.date
            # was sent (avoids mismatch if callers pass different strings).
            target = demo_state.get_effective_datetime().date()
            target_str = target.strftime("%Y-%m-%d")
            db_mod.delete_predictions_for_date(target_str)
            ps.run_24h_forecast(target)   # dispatches to _run_demo_forecast
            logger.info("Demo forecast pre-generated for %s", target_str)
        except Exception:
            logger.exception("Failed to pre-generate demo forecast for %s", req.date)

    return {
        "status":    "ok",
        "demo_mode": demo_state.is_enabled(),
        "date":      demo_state.get_date(),
    }


@router.get("/api/demo/status")
def get_demo_status():
    return {
        "enabled": demo_state.is_enabled(),
        "date":    demo_state.get_date(),
    }
