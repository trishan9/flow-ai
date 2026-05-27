from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # App
    app_name: str = "FlowAI API"
    app_version: str = "0.1.0"
    environment: str = "development"
    debug: bool = False
    api_prefix: str = "/api"

    # Database
    db_url: str

    # CORS
    cors_origins: list[str] = ["http://localhost:3000"]

    # Security - override in production with a long random string
    secret_key: str = "secret"

    # AI - OpenAI is preferred when its key is set; Gemini is the fallback.
    # gpt-4o-mini: best quality-per-dollar ($0.15/M in · $0.60/M out) - a whole
    # app generation costs ~$0.002, so a small credit lasts thousands of calls.
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    # Anthropic (Claude) - used by the Automation "Claude" node.
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-5"
    gemini_api_key: str = ""
    # Default Gemini model. Override if your key has quota on a different model
    # (e.g. gemini-2.5-flash, gemini-1.5-flash).
    gemini_model: str = "gemini-2.0-flash"

    # ElevenLabs (AI Content Studio → Voice). Text-to-speech generation with
    # selectable voices. Leave blank to disable voice generation (the UI shows a
    # "not configured" state, same as LiveKit/Cloudinary).
    elevenlabs_api_key: str = ""
    elevenlabs_model: str = "eleven_multilingual_v2"

    # E2B (AI Code → live Next.js sandbox). The agent writes files straight into
    # a running Next.js + shadcn sandbox and the preview iframe hot-reloads.
    # Leave the key blank to disable (the UI shows a "not configured" state).
    e2b_api_key: str = ""
    e2b_template: str = "trikode-test"
    # Model that drives the code agent's tool loop (terminal/createOrUpdateFiles/readFiles).
    openai_code_model: str = "gpt-4.1"

    # Auth / JWT
    jwt_secret_key: str = "change-me-must-be-32-chars-minimum"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7

    # OAuth
    google_client_id: str = ""
    google_client_secret: str = ""
    github_client_id: str = ""
    github_client_secret: str = ""

    # Email (Resend)
    resend_api_key: str = ""
    email_from: str = "noreply@flowai.dev"

    # Cloudinary (avatar / workspace image uploads). The browser uploads directly
    # to Cloudinary using a short-lived signature minted by the backend, so the
    # api_secret never leaves the server. Leave blank to disable image uploads.
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    # LiveKit (real-time video meetings). Create a free project at livekit.io
    # (or self-host) and paste the URL + key/secret. The backend mints per-meeting
    # access tokens; leave blank to disable live video.
    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""

    # URLs
    frontend_url: str = "http://localhost:3000"
    api_base_url: str = "http://localhost:8000"

    # ── Billing ──────────────────────────────────────────────────────────
    # eSewa (NPR). Sandbox defaults below work out of the box; override with
    # live merchant credentials in production.
    esewa_product_code: str = "EPAYTEST"
    # Official ePay-v2 UAT secret - exactly 15 chars, no trailing bracket.
    # VERIFIED against the live UAT endpoint (rc-epay): with this key eSewa
    # accepts the payload; longer variants return "ES104 Invalid payload
    # signature". Don't "correct" it to a longer string, and never let it pick up
    # stray whitespace - that alone breaks the HMAC.
    esewa_secret_key: str = "8gBm/:&EnhH.1/q"
    esewa_form_url: str = "https://rc-epay.esewa.com.np/api/epay/main/v2/form"
    esewa_status_url: str = "https://rc.esewa.com.np/api/epay/transaction/status/"

    # Khalti (NPR). Needs a test/live secret key from the Khalti merchant
    # dashboard; sandbox base is dev.khalti.com.
    khalti_secret_key: str = ""
    khalti_base_url: str = "https://dev.khalti.com/api/v2"

    # Stripe (international, USD). Needs a test/live secret key.
    stripe_secret_key: str = ""

    # Lemon Squeezy (international, USD, Merchant of Record). Needs an API key,
    # store id, per-plan variant ids, and a webhook signing secret.
    lemonsqueezy_api_key: str = ""
    lemonsqueezy_store_id: str = ""
    lemonsqueezy_variant_pro: str = ""
    lemonsqueezy_variant_business: str = ""
    lemonsqueezy_webhook_secret: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )


settings = Settings()
