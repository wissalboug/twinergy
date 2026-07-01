"""
GET  /api/alerts          → list of active alerts
POST /api/alerts/{id}/resolve → mark alert as resolved
"""
from fastapi import APIRouter, HTTPException
import database as db

router = APIRouter()


@router.get("/api/alerts")
def get_alerts():
    alerts = db.get_active_alerts()
    return [
        {
            "id":         a["id"],
            "type":       a["type"],
            "message":    a["message"],
            "created_at": a["created_at"],
        }
        for a in alerts
    ]


@router.post("/api/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: int):
    resolved = db.resolve_alert(alert_id)
    if not resolved:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
    return {"status": "resolved", "id": alert_id}
