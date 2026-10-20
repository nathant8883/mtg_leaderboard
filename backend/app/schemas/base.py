"""Base for API response models.

Response models document the API for client codegen. In tests and contract
snapshots (STRICT_RESPONSE_MODELS=1) undeclared fields fail validation, so a
model that misses a field is caught. In production extra fields pass through
untouched, so a gap in a model can never drop data a client relies on.
"""
import os

from pydantic import BaseModel, ConfigDict

STRICT = os.environ.get("STRICT_RESPONSE_MODELS") == "1"


class ApiModel(BaseModel):
    model_config = ConfigDict(extra="forbid" if STRICT else "allow")
