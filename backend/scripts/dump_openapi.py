"""Print the API's OpenAPI schema (input for packages/api-client codegen)"""
import json
import os

os.environ["LOGFIRE_TOKEN"] = ""

from app.main import app  # noqa: E402

print(json.dumps(app.openapi(), indent=2, sort_keys=True))
