"""
One-time script: create the single admin user in the database.

Usage (from the twinergy_backend/ folder):
    python seed_admin.py

Run it once after installing the new dependencies.
Re-running is safe — it checks if the user already exists before inserting.

To change the password later:
  1. Edit the PASSWORD constant below
  2. Delete the old user manually:
       python -c "import database; database.delete_user('admin')"
  3. Re-run: python seed_admin.py
"""
import sys
import os

_BASE = os.path.dirname(os.path.abspath(__file__))
if _BASE not in sys.path:
    sys.path.insert(0, _BASE)

# Load .env so auth.py picks up SECRET_KEY etc.
from dotenv import load_dotenv
load_dotenv(os.path.join(_BASE, ".env"))

from database import init_db, get_user_by_username, create_user
from auth import hash_password

# ── Admin credentials — change PASSWORD before running ───────────────────────
USERNAME = "admin"
PASSWORD = "twinergy2025"
# ─────────────────────────────────────────────────────────────────────────────

def main() -> None:
    init_db()

    if get_user_by_username(USERNAME):
        print(f"User '{USERNAME}' already exists. Nothing changed.")
        print("To reset the password, edit this file and re-run after deleting the user.")
        return

    hashed = hash_password(PASSWORD)
    user_id = create_user(USERNAME, hashed)
    print(f"Admin user created:")
    print(f"  ID       : {user_id}")
    print(f"  Username : {USERNAME}")
    print(f"  Password : {PASSWORD}")
    print()
    print("Keep this password private. You can change it by editing PASSWORD in this file,")
    print("then deleting the old user and re-running the script.")


if __name__ == "__main__":
    main()
