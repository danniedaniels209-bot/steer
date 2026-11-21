"""Explicit metadata allowlist for both new audit writes and legacy audit reads."""

def audit_detail(detail: dict | None) -> dict:
    if not isinstance(detail, dict):
        return {}
    counts = {"days", "rollout_percent", "sessions", "api_keys", "device_keys", "nearby_devices", "sessions_revoked"}
    labels = {"platform", "runtime_version", "channel", "kind", "status", "user_id", "key",
              "min_supported_version", "latest_version", "updated_at"}
    result = {}
    for key, value in detail.items():
        if key in counts and type(value) is int:
            result[key] = value
        elif key in labels and isinstance(value, str):
            result[key] = value[:80]
        elif key in {"enabled", "previous_enabled"} and (value is None or type(value) is bool):
            result[key] = value
    return result
