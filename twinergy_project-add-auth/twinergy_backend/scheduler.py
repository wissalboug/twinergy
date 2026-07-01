"""
Background scheduler using APScheduler.
  - Every hour :00  → run_hourly_prediction + alert_engine
  - Every day  06:00 → run_24h_forecast + optimization + clear old alerts
"""
import logging
from datetime import datetime, date

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

logger = logging.getLogger(__name__)


def _hourly_job() -> None:
    try:
        import prediction_service as ps
        import alert_engine as ae
        result = ps.run_hourly_prediction()
        ae.run()
        logger.info("Hourly job OK: %s h%02d", result["date"], result["hour"])
    except Exception:
        logger.exception("Hourly job failed")


def _daily_job() -> None:
    try:
        import prediction_service as ps
        import optimization_service as opt_svc
        import alert_engine as ae
        import database as db

        forecast = ps.run_24h_forecast(date.today())
        opt_svc.run_and_store(date.today())
        ae.run(date.today())
        db.clear_old_alerts()
        logger.info("Daily job OK: %s", forecast["date"])
    except Exception:
        logger.exception("Daily job failed")


def start_scheduler() -> BackgroundScheduler:
    scheduler = BackgroundScheduler(timezone="Africa/Algiers")
    scheduler.add_job(
        _hourly_job,
        "interval",
        minutes=2,
        id="hourly_prediction",
        replace_existing=True,
        misfire_grace_time=60,
    )
    scheduler.add_job(
        _daily_job,
        CronTrigger(hour=6, minute=0),
        id="daily_forecast",
        replace_existing=True,
        misfire_grace_time=600,
    )
    scheduler.start()
    logger.info("Scheduler started (every 2 min + daily@06:00).")
    return scheduler
