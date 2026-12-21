"""Shared JSON request helpers."""

import json

from django.http import JsonResponse


def parse_json_body(request):
    """Parse a JSON request body safely.

    Returns (data_dict, None) on success, or (None, JsonResponse_400) on failure.
    """
    try:
        raw = request.body.decode("utf-8") if request.body else "{}"
        data = json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None, JsonResponse({"error": "Invalid JSON payload."}, status=400)

    if not isinstance(data, dict):
        return None, JsonResponse({"error": "JSON body must be an object."}, status=400)

    return data, None
