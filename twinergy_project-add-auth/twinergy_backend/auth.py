"""
JWT authentication helpers.

Exports:
  hash_password(plain)        → bcrypt hash
  verify_password(plain, hash) → bool
  create_access_token(data)   → signed JWT string
  get_current_user            → FastAPI dependency, returns user dict or raises 401
"""
import os
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from dotenv import load_dotenv
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

# Load .env from the same directory as this file (twinergy_backend/)
_BASE = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(_BASE, ".env"))

SECRET_KEY               = os.environ.get("SECRET_KEY", "CHANGE_ME_IN_DOT_ENV")
ALGORITHM                = os.environ.get("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", "480"))

logger = logging.getLogger(__name__)

# ── Password hashing ──────────────────────────────────────────────────────────
# CryptContext handles bcrypt automatically: it picks the right cost factor,
# stores the salt inside the hash string, and can verify old hashes if you
# ever upgrade the algorithm. "deprecated='auto'" means old schemes are
# re-hashed transparently on the next login — safe to ignore for single-user.
_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(plain: str) -> str:
    return _pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return _pwd_context.verify(plain, hashed)


# ── JWT creation ──────────────────────────────────────────────────────────────
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """
    Sign a JWT containing `data` plus an expiry claim.
    The `sub` key in data should be the username (standard JWT convention).
    """
    payload = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta if expires_delta else timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload["exp"] = expire
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


# ── OAuth2 bearer scheme ──────────────────────────────────────────────────────
# This tells FastAPI: "tokens come from the Authorization: Bearer header".
# tokenUrl points at our login endpoint for the /docs interactive UI.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


# ── FastAPI dependency ────────────────────────────────────────────────────────
def get_current_user(token: str = Depends(oauth2_scheme)) -> dict:
    """
    Validate the JWT from the Authorization: Bearer header.
    Returns the user row dict from the DB, or raises HTTP 401.

    Used as `Depends(get_current_user)` on protected routes.
    """
    import database as db  # local import avoids circular import at module load

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: Optional[str] = payload.get("sub")
        if not username:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.get_user_by_username(username)
    if not user:
        raise credentials_exception
    return user
