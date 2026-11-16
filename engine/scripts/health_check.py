"""Check a running local service and fail if any installed engine failed to load."""
import json
import os
from urllib.request import urlopen


def main():
    with urlopen("http://127.0.0.1:" + os.environ.get("PORT", "8000") + "/v1/health", timeout=3) as response:
        state = json.load(response)
    return 0 if state.get("ok") is True and not state.get("engine_errors") else 1


if __name__ == "__main__":
    raise SystemExit(main())
