"""In-memory demo mode flag. Resets to off whenever the backend restarts."""
from datetime import date, datetime, time as dt_time

_enabled:   bool      = False
_demo_date: str | None = None

# Fixed hour shown during demo — 12 PM (solar noon) is peak demand, gives realistic energy load
DEMO_HOUR = 12


def is_enabled() -> bool:
    return _enabled


def get_date() -> str | None:
    return _demo_date


def set_demo(enabled: bool, demo_date: str | None = None) -> None:
    global _enabled, _demo_date
    print(f"[demo_state] set_demo called: enabled={enabled}, date={demo_date}")
    _enabled   = enabled
    _demo_date = demo_date if enabled else None
    print(f"[demo_state] state after: _enabled={_enabled}, _demo_date={_demo_date}")


def get_effective_date() -> date:
    """Return the demo date when active, otherwise today."""
    if _enabled and _demo_date:
        return datetime.strptime(_demo_date, "%Y-%m-%d").date()
    return date.today()


def get_effective_datetime() -> datetime:
    """Return the demo datetime (fixed at DEMO_HOUR) when active, otherwise now."""
    if _enabled and _demo_date:
        d = datetime.strptime(_demo_date, "%Y-%m-%d").date()
        return datetime.combine(d, dt_time(hour=DEMO_HOUR))
    return datetime.now()
