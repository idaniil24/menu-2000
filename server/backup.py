#!/usr/bin/env python3
"""Ежедневная копия базы общего плана (запускает menu-sync-backup.timer). Хранит 14 последних копий."""
import contextlib
import glob
import os
import sqlite3
import time

SRC = os.environ.get("SYNC_DB", "/var/lib/menu-sync/rooms.db")
DST = os.environ.get("BACKUP_DIR", "/var/lib/menu-sync-backup")
KEEP = int(os.environ.get("BACKUP_KEEP", "14"))

os.makedirs(DST, exist_ok=True)
out = os.path.join(DST, time.strftime("rooms-%Y%m%d.db"))
tmp = out + ".tmp"
with contextlib.closing(sqlite3.connect(SRC, timeout=30)) as src, contextlib.closing(sqlite3.connect(tmp)) as dst:
    src.backup(dst)  # согласованная копия даже во время записи
os.replace(tmp, out)
for old in sorted(glob.glob(os.path.join(DST, "rooms-*.db")))[:-KEEP]:
    os.remove(old)
