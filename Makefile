.PHONY: help up down logs build migrate import geocode geocode-status quota-check reset shell test fmt

help:
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

up:                  ## Start mysql + redis + backend
	docker compose up -d mysql redis backend

up-all:              ## Start everything including frontend
	docker compose up -d --build mysql redis backend frontend

down:                ## Stop all services
	docker compose down

logs:                ## Tail backend logs
	docker compose logs -f backend

build:               ## Rebuild backend image
	docker compose build backend

migrate:             ## Apply Alembic migrations
	docker compose run --rm --entrypoint "alembic upgrade head" backend

import:              ## Parse Excel files into MySQL (no geocoding)
	docker compose --profile tools run --rm etl import

geocode:             ## Batch geocode pending addresses (resumable). Optional: TOWNSHIP="..."
	docker compose --profile tools run --rm etl geocode --resume $(if $(TOWNSHIP),--township "$(TOWNSHIP)",)

geocode-status:      ## Show geocoding progress
	docker compose --profile tools run --rm etl geocode-status

quota-check:         ## Check today's AMap geocode usage; exit 1 if above alert threshold
	docker compose --profile tools run --rm etl quota-check

reset:               ## DANGER: truncate all ETL tables
	docker compose --profile tools run --rm etl reset --yes

shell:               ## Open a bash inside the backend container
	docker compose run --rm --entrypoint bash backend

test:                ## Run unit tests
	docker compose run --rm --entrypoint "pytest -q" backend

fmt:                 ## Format Python code with ruff
	docker compose run --rm --entrypoint "ruff format ." backend
