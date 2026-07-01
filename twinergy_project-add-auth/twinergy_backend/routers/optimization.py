"""GET /api/optimization → OptimizationResponse"""
import logging
from datetime import date, datetime

from fastapi import APIRouter, Query, HTTPException

import database as db
import optimization_service as opt_svc
import demo_state

router = APIRouter()
logger = logging.getLogger(__name__)


def _parse_date(date_str: str | None) -> date:
    if date_str is None:
        return demo_state.get_effective_date()
    try:
        parsed = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=422, detail="date must be YYYY-MM-DD")
    if demo_state.is_enabled():
        return demo_state.get_effective_date()
    return parsed


@router.get("/api/optimization")
def get_optimization(date: str | None = Query(default=None, description="YYYY-MM-DD")):
    target   = _parse_date(date)
    date_str = target.strftime("%Y-%m-%d")

    cached = db.get_optimization_for_date(date_str)
    if cached:
        return cached

    # Not in cache — run now
    try:
        return opt_svc.run_and_store(target)
    except Exception as exc:
        logger.exception("Optimization failed for %s", date_str)
        raise HTTPException(status_code=500, detail=str(exc))
