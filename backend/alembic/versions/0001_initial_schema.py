"""initial schema (schools, addresses, enrollment_zones, poi_cache, geocode_failed) + views

Revision ID: 0001
Revises:
Create Date: 2026-05-03

"""
from alembic import op


revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE schools (
          id              BIGINT AUTO_INCREMENT PRIMARY KEY,
          name            VARCHAR(255) NOT NULL,
          level           TINYINT NOT NULL COMMENT '1=primary, 6=middle',
          township        VARCHAR(64),
          name_pinyin     VARCHAR(255),
          lat             DECIMAL(10,7) NULL,
          lng             DECIMAL(10,7) NULL,
          created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uk_name_level (name, level),
          KEY idx_level_township (level, township),
          KEY idx_name (name)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        """
    )

    op.execute(
        """
        CREATE TABLE addresses (
          id                BIGINT AUTO_INCREMENT PRIMARY KEY,
          raw_text          VARCHAR(512) NOT NULL,
          normalized_text   VARCHAR(512) NOT NULL,
          township          VARCHAR(64),
          location          POINT SRID 4326 NULL,
          geocode_status    ENUM('pending','ok','failed') NOT NULL DEFAULT 'pending',
          geocode_at        TIMESTAMP NULL,
          geocode_provider  VARCHAR(32) DEFAULT 'amap',
          geocode_response  JSON NULL,
          name_pinyin       VARCHAR(512),
          created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uk_normalized (normalized_text),
          KEY idx_township (township),
          KEY idx_geocode_status (geocode_status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        """
    )
    # Spatial index intentionally OMITTED. MySQL 8 requires SPATIAL INDEX columns to be
    # NOT NULL, but we want pre-geocoded rows to have NULL location. None of F1–F14 needs
    # DB-side spatial range queries (POI is AMap-side), so a SPATIAL INDEX is not on the
    # critical path. If a future feature needs it, add a separate migration that backfills
    # POINT(0,0) for un-geocoded rows AND creates the index AND filters them out at query time.

    op.execute(
        """
        CREATE TABLE enrollment_zones (
          id              BIGINT AUTO_INCREMENT PRIMARY KEY,
          address_id      BIGINT NOT NULL,
          school_id       BIGINT NOT NULL,
          level           TINYINT NOT NULL,
          community_name  VARCHAR(255),
          notes           TEXT,
          source_row      INT,
          created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          KEY idx_address_level (address_id, level),
          KEY idx_school (school_id),
          UNIQUE KEY uk_addr_school_level (address_id, school_id, level),
          CONSTRAINT fk_ez_addr   FOREIGN KEY (address_id) REFERENCES addresses(id) ON DELETE CASCADE,
          CONSTRAINT fk_ez_school FOREIGN KEY (school_id)  REFERENCES schools(id)   ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        """
    )

    op.execute(
        """
        CREATE TABLE poi_cache (
          address_id    BIGINT NOT NULL,
          poi_type      VARCHAR(32) NOT NULL,
          payload       JSON NOT NULL,
          fetched_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (address_id, poi_type),
          CONSTRAINT fk_poi_addr FOREIGN KEY (address_id) REFERENCES addresses(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """
    )

    op.execute(
        """
        CREATE TABLE geocode_failed (
          id              BIGINT AUTO_INCREMENT PRIMARY KEY,
          address_id      BIGINT NOT NULL,
          attempt         INT DEFAULT 0,
          last_error      TEXT,
          last_attempt_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_addr (address_id),
          CONSTRAINT fk_gf_addr FOREIGN KEY (address_id) REFERENCES addresses(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """
    )

    op.execute(
        """
        CREATE OR REPLACE VIEW v_nine_year_schools AS
        SELECT s1.name AS school_name, s1.id AS primary_id, s2.id AS middle_id
        FROM schools s1
        JOIN schools s2 ON s1.name = s2.name AND s1.level = 1 AND s2.level = 6
        """
    )

    op.execute(
        """
        CREATE OR REPLACE VIEW v_master AS
        SELECT
          a.id                                          AS address_id,
          a.raw_text                                    AS address,
          a.township,
          -- SRID 4326 is lat-first; ST_X returns lat, ST_Y returns lng.
          ST_Y(a.location)                              AS lng,
          ST_X(a.location)                              AS lat,
          ez1.school_id                                 AS primary_school_id,
          s1.name                                       AS primary_school_name,
          ez1.community_name                            AS primary_community_name,
          ez1.notes                                     AS primary_notes,
          ez6.school_id                                 AS middle_school_id,
          s6.name                                       AS middle_school_name,
          ez6.community_name                            AS middle_community_name,
          ez6.notes                                     AS middle_notes,
          CASE WHEN s1.name = s6.name THEN 1 ELSE 0 END AS is_nine_year,
          CASE WHEN ez1.community_name <> ez6.community_name
                    AND ez1.community_name IS NOT NULL
                    AND ez6.community_name IS NOT NULL
               THEN 1 ELSE 0 END                        AS name_conflict
        FROM addresses a
        LEFT JOIN enrollment_zones ez1 ON ez1.address_id = a.id AND ez1.level = 1
        LEFT JOIN schools s1            ON s1.id = ez1.school_id
        LEFT JOIN enrollment_zones ez6 ON ez6.address_id = a.id AND ez6.level = 6
        LEFT JOIN schools s6            ON s6.id = ez6.school_id
        WHERE a.geocode_status = 'ok'
        """
    )


def downgrade() -> None:
    op.execute("DROP VIEW IF EXISTS v_master")
    op.execute("DROP VIEW IF EXISTS v_nine_year_schools")
    op.execute("DROP TABLE IF EXISTS geocode_failed")
    op.execute("DROP TABLE IF EXISTS poi_cache")
    op.execute("DROP TABLE IF EXISTS enrollment_zones")
    op.execute("DROP TABLE IF EXISTS addresses")
    op.execute("DROP TABLE IF EXISTS schools")
