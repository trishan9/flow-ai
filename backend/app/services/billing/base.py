from __future__ import annotations


class BillingError(Exception):
    """Raised when a payment provider call fails or is not configured."""

    def __init__(self, message: str, status: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status = status
