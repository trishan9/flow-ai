from google import genai

from app.core.config import settings

_client: genai.Client | None = None


def get_ai_client() -> genai.Client:
    """Returns a singleton Gemini client. Use client.aio.* for async calls."""
    global _client
    if _client is None:
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client
