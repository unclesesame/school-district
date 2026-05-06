from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url_async: str = "mysql+asyncmy://app:app@mysql:3306/school_district?charset=utf8mb4"
    database_url_sync: str = "mysql+pymysql://app:app@mysql:3306/school_district?charset=utf8mb4"
    redis_url: str = "redis://redis:6379/0"

    amap_key_server: str = ""
    amap_key_server_sk: str = ""

    # AMap quota guard (used by `python -m etl quota-check`).
    # AMap enforces a monthly quota, not daily: 150,000/mo for personal-certified
    # developers, 3,000,000/mo for enterprise (乘风计划). Bump once certification
    # tier changes (design.md §5.6).
    amap_monthly_quota: int = 150_000
    amap_quota_alert_threshold: float = 0.7  # alert at 70%

    public_domain: str = "localhost"
    data_dir: str = "/data"

    primary_excel: str = "2026小学招生地段公示.xlsx"
    middle_excel: str = "2026浦东初中招生地段公示.xlsx"


settings = Settings()
