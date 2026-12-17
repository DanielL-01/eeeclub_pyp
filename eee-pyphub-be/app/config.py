from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database (Neon — use the POOLED connection string, host contains "-pooler")
    database_url: str

    # Email domain gate — only this domain is allowed to sign in
    allowed_email_domain: str = "e.ntu.edu.sg"

    # Our own session token (HS256, signed with this secret)
    app_jwt_secret: str          # backend-only secret; generate with: python -c "import secrets;print(secrets.token_hex(32))"
    app_jwt_ttl: int = 30 * 24 * 3600   # 30 days

    # OTP settings
    otp_ttl: int = 600           # seconds until an OTP expires (default 10 min)
    registration_token_ttl: int = 900   # seconds until a registration token expires (default 15 min)

    # Resend — email delivery for OTP codes
    resend_api_key: str
    resend_from_email: str       # e.g. "noreply@yourdomain.com"

    # Cloudflare R2 (S3-compatible)
    r2_account_id: str
    r2_access_key_id: str
    r2_secret_access_key: str
    r2_bucket: str

    # Upload / view policy
    max_upload_bytes: int = 7 * 1024 * 1024   # 7 MB
    presigned_get_ttl: int = 900              # 15 min
    presigned_put_ttl: int = 300              # 5 min

    # CORS — the deployed Next.js origin(s), comma-separated
    frontend_origins: str = "http://localhost:3000"

    @property
    def r2_endpoint_url(self) -> str:
        return f"https://{self.r2_account_id}.r2.cloudflarestorage.com"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.frontend_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
