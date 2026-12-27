#!/usr/bin/env python3
"""Download and validate the free DB-IP Country Lite MMDB database.

Intended to run monthly from cron on the metaserver droplet and once on first deploy.
Writes atomically to the destination path (mode 0640) only after verifying the file
contains valid MMDB v2 metadata and resolves known public test IPs. If the download
or validation fails, any existing database is left untouched.
"""
from __future__ import annotations

import datetime as dt
import gzip
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

METADATA_MARKER = b"\xab\xcd\xefMaxMind.com"
URL_TEMPLATE = "https://download.db-ip.com/free/dbip-country-lite-{year:04d}-{month:02d}.mmdb.gz"
USER_AGENT = "DuneLegacy-Metaserver-GeoIP/1.0"
MIN_MMDB_BYTES = 1_000_000
MAX_GZIP_BYTES = 32 * 1024 * 1024
MAX_MMDB_BYTES = 64 * 1024 * 1024


def candidate_months(today: dt.date | None = None) -> list[tuple[int, int]]:
    now = today or dt.datetime.now(dt.timezone.utc).date()
    prev_year, prev_month = (now.year - 1, 12) if now.month == 1 else (now.year, now.month - 1)
    return [(now.year, now.month), (prev_year, prev_month)]


def download_mmdb(dest_gz: Path, today: dt.date | None = None) -> str:
    last_error: Exception | None = None
    for year, month in candidate_months(today):
        url = URL_TEMPLATE.format(year=year, month=month)
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                written = 0
                with dest_gz.open("wb") as out:
                    while True:
                        chunk = response.read(65536)
                        if not chunk:
                            break
                        written += len(chunk)
                        if written > MAX_GZIP_BYTES:
                            raise ValueError("GeoIP archive exceeds maximum allowed size")
                        out.write(chunk)
                return url
        except urllib.error.HTTPError as error:
            last_error = error
            if error.code == 404:
                continue
            raise
    raise RuntimeError(f"Unable to download DB-IP Country Lite database: {last_error}")


def decompress_mmdb(src_gz: Path, dest_mmdb: Path) -> int:
    total = 0
    with gzip.open(src_gz, "rb") as gz, dest_mmdb.open("wb") as out:
        while True:
            chunk = gz.read(65536)
            if not chunk:
                break
            total += len(chunk)
            if total > MAX_MMDB_BYTES:
                raise ValueError("Decompressed MMDB exceeds maximum allowed size")
            out.write(chunk)
    return total


def verify_mmdb(mmdb_path: Path) -> None:
    size = mmdb_path.stat().st_size
    if size < MIN_MMDB_BYTES:
        raise ValueError(f"MMDB file too small ({size} bytes)")
    with mmdb_path.open("rb") as fh:
        fh.seek(max(0, size - 128 * 1024))
        if METADATA_MARKER not in fh.read():
            raise ValueError("MMDB metadata marker missing")
    php = shutil.which("php")
    reader = Path(__file__).with_name("geoip_country.php")
    if php and reader.is_file():
        probe = (
            "require $argv[1];"
            "$db = $argv[2];"
            "$v4 = geoipCountryCode('8.8.8.8', $db);"
            "$v6 = geoipCountryCode('2001:4860:4860::8888', $db);"
            "$priv = geoipCountryCode('127.0.0.1', $db);"
            "if ($v4 !== 'US' || !is_string($v6) || !preg_match('/^[A-Z]{2}$/D', $v6) || $priv !== null) {"
            "  fwrite(STDERR, 'Unexpected lookup: ' . json_encode([$v4, $v6, $priv]) . PHP_EOL);"
            "  exit(1);"
            "}"
        )
        subprocess.run([php, "-r", probe, str(reader), str(mmdb_path)], check=True)


def update(destination: Path) -> str:
    os.umask(0o007)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent, prefix=".geoip-update-") as tmp_dir:
        tmp = Path(tmp_dir)
        gz_path = tmp / "dbip-country.mmdb.gz"
        mmdb_path = tmp / "geoip-country.mmdb"
        source_url = download_mmdb(gz_path)
        decompress_mmdb(gz_path, mmdb_path)
        verify_mmdb(mmdb_path)
        os.chmod(mmdb_path, 0o640)
        os.replace(mmdb_path, destination)
    return source_url


def main(argv: list[str]) -> int:
    target = Path(argv[0]) if argv else Path("/var/www/data/geoip-country.mmdb")
    if len(argv) > 1 or str(target).startswith("-"):
        print("usage: update_geoip.py [destination.mmdb]", file=sys.stderr)
        return 2
    source_url = update(target)
    print(f"Updated {target} from {source_url}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
