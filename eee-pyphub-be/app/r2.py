"""Cloudflare R2 presigned URL helpers.

R2 speaks the S3 API, so we use boto3 pointed at the R2 endpoint. We never
stream file bytes through Lambda — the browser talks to R2 directly using these
short-lived presigned URLs.
"""

import boto3
from botocore.config import Config

from app.config import get_settings

settings = get_settings()

# Client is created on first use so the app starts cleanly even when R2
# credentials are not yet configured (e.g. during local auth-only testing).
_s3 = None


def _client():
    global _s3
    if _s3 is None:
        _s3 = boto3.client(
            "s3",
            endpoint_url=settings.r2_endpoint_url,
            aws_access_key_id=settings.r2_access_key_id,
            aws_secret_access_key=settings.r2_secret_access_key,
            region_name="auto",
            config=Config(signature_version="s3v4"),
        )
    return _s3


def presign_put(key: str, content_type: str = "application/pdf") -> str:
    """URL the browser PUTs a file to. Enforces content-type (PDF by default)."""
    return _client().generate_presigned_url(
        "put_object",
        Params={
            "Bucket": settings.r2_bucket,
            "Key": key,
            "ContentType": content_type,
        },
        ExpiresIn=settings.presigned_put_ttl,
    )


def r2_delete(key: str) -> None:
    """Hard-delete an object from R2. Called when a paper record is removed."""
    _client().delete_object(Bucket=settings.r2_bucket, Key=key)


def presign_get(key: str, filename: str | None = None) -> str:
    """Short-lived URL the student's browser opens. Renders inline in-browser."""
    disposition = "inline"
    if filename:
        disposition = f'inline; filename="{filename}"'
    return _client().generate_presigned_url(
        "get_object",
        Params={
            "Bucket": settings.r2_bucket,
            "Key": key,
            "ResponseContentType": "application/pdf",
            "ResponseContentDisposition": disposition,
        },
        ExpiresIn=settings.presigned_get_ttl,
    )


def presign_get_attachment(key: str) -> str:
    """Short-lived URL for a correction photo. Content-Type is whatever was uploaded."""
    return _client().generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.r2_bucket, "Key": key, "ResponseContentDisposition": "inline"},
        ExpiresIn=settings.presigned_get_ttl,
    )
