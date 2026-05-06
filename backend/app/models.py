from datetime import datetime
from typing import Optional

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.mysql import DECIMAL, ENUM, JSON, TINYINT
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class School(Base):
    __tablename__ = "schools"
    __table_args__ = (UniqueConstraint("name", "level", name="uk_name_level"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255))
    level: Mapped[int] = mapped_column(TINYINT)
    township: Mapped[Optional[str]] = mapped_column(String(64))
    name_pinyin: Mapped[Optional[str]] = mapped_column(String(255))
    lat: Mapped[Optional[float]] = mapped_column(DECIMAL(10, 7))
    lng: Mapped[Optional[float]] = mapped_column(DECIMAL(10, 7))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )


class Address(Base):
    __tablename__ = "addresses"
    __table_args__ = (UniqueConstraint("normalized_text", name="uk_normalized"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    raw_text: Mapped[str] = mapped_column(String(512))
    normalized_text: Mapped[str] = mapped_column(String(512))
    township: Mapped[Optional[str]] = mapped_column(String(64))
    # location is POINT SRID 4326; SQLAlchemy doesn't have a native MySQL spatial type,
    # so it's managed via raw SQL in queries (ST_X / ST_Y / ST_GeomFromText).
    geocode_status: Mapped[str] = mapped_column(
        ENUM("pending", "ok", "failed", name="geocode_status"), default="pending"
    )
    geocode_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    geocode_provider: Mapped[Optional[str]] = mapped_column(String(32), default="amap")
    geocode_response: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    name_pinyin: Mapped[Optional[str]] = mapped_column(String(512))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )


class EnrollmentZone(Base):
    __tablename__ = "enrollment_zones"
    __table_args__ = (
        UniqueConstraint("address_id", "school_id", "level", name="uk_addr_school_level"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    address_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("addresses.id", ondelete="CASCADE"))
    school_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("schools.id", ondelete="CASCADE"))
    level: Mapped[int] = mapped_column(TINYINT)
    community_name: Mapped[Optional[str]] = mapped_column(String(255))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    source_row: Mapped[Optional[int]] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    address: Mapped["Address"] = relationship(lazy="joined", backref="zones")
    school: Mapped["School"] = relationship(lazy="joined")


class PoiCache(Base):
    __tablename__ = "poi_cache"

    address_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("addresses.id", ondelete="CASCADE"), primary_key=True
    )
    poi_type: Mapped[str] = mapped_column(String(32), primary_key=True)
    payload: Mapped[dict] = mapped_column(JSON)
    fetched_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class GeocodeFailed(Base):
    __tablename__ = "geocode_failed"
    __table_args__ = (UniqueConstraint("address_id", name="uk_addr"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    address_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("addresses.id", ondelete="CASCADE")
    )
    attempt: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[Optional[str]] = mapped_column(Text)
    last_attempt_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Share(Base):
    """F12: server-stored share state. Token is content-addressed (blake2b digest)."""

    __tablename__ = "shares"

    token: Mapped[str] = mapped_column(String(16), primary_key=True)
    payload: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
