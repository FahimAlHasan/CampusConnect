"""Helper for loading built React assets produced by Vite."""

import json
from functools import lru_cache
from pathlib import Path

from django.conf import settings


def _manifest_candidates() -> list[Path]:
    build_dir = Path(settings.VITE_BUILD_DIR)
    return [
        build_dir / ".vite" / "manifest.json",
        build_dir / "manifest.json",
    ]


def _read_manifest() -> dict | None:
    for manifest_path in _manifest_candidates():
        if manifest_path.is_file():
            with manifest_path.open("r", encoding="utf-8") as fh:
                return json.load(fh)
    return None


@lru_cache(maxsize=1)
def _cached_manifest() -> dict | None:
    return _read_manifest()


def get_vite_assets(entry: str | None = None) -> dict:
    """Return resolved static URLs for the Vite React build entry point."""
    entry_name = entry or settings.VITE_ENTRY_POINT
    manifest = _read_manifest() if settings.DEBUG else _cached_manifest()

    if not manifest or entry_name not in manifest:
        return {
            "vite_build_ready": False,
            "vite_js": [],
            "vite_css": [],
        }

    entry_data = manifest[entry_name]
    static_prefix = f"{settings.STATIC_URL.rstrip('/')}/app/"

    css_files: list[str] = []
    visited: set[str] = set()

    def collect_css(key: str) -> None:
        if key in visited or key not in manifest:
            return
        visited.add(key)
        chunk = manifest[key]
        for imported_key in chunk.get("imports", []):
            collect_css(imported_key)
        for css_file in chunk.get("css", []):
            url = f"{static_prefix}{css_file}"
            if url not in css_files:
                css_files.append(url)

    collect_css(entry_name)
    js_files = [f"{static_prefix}{entry_data['file']}"]

    return {
        "vite_build_ready": True,
        "vite_js": js_files,
        "vite_css": css_files,
    }
