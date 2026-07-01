"""
POST /auth/login  — exchange credentials for a JWT access token
GET  /auth/me     — return the currently-authenticated user (token validation check)
"""
import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm

import database as db
from auth import (
    verify_password,
    create_access_token,
    get_current_user,
    ACCESS_TOKEN_EXPIRE_MINUTES,
)

router = APIRouter(tags=["auth"])
logger = logging.getLogger(__name__)


@router.post("/auth/login")
def login(form_data: OAuth2PasswordRequestForm = Depends()):
    """
    OAuth2 password flow.  Expects application/x-www-form-urlencoded with
    fields `username` and `password` (standard form, NOT JSON).

    Returns: {"access_token": "...", "token_type": "bearer"}
    """
    user = db.get_user_by_username(form_data.username)
    if not user or not verify_password(form_data.password, user["hashed_password"]):
        logger.warning("Failed login attempt for username '%s'", form_data.username)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(
        data={"sub": user["username"]},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    logger.info("Login successful for '%s'", user["username"])
    return {"access_token": access_token, "token_type": "bearer"}


@router.get("/auth/me")
def get_me(current_user: dict = Depends(get_current_user)):
    """
    Returns the username of the authenticated user.
    The frontend calls this on startup to check if a stored token is still valid.
    """
    return {"username": current_user["username"], "id": current_user["id"]}
