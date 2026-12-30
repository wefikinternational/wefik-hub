.PHONY: help db-start db-stop db-wait setup-local api-dev fe-dev dev-full migrate seed clean logs

help:
	@echo ""
	@echo "╔═══════════════════════════════════════════════════════╗"
	@echo "║             WefikHR — Make Commands                  ║"
	@echo "╠═══════════════════════════════════════════════════════╣"
	@echo "║  FIRST TIME SETUP:                                    ║"
	@echo "║    make setup-local  (does everything)               ║"
	@echo "║                                                       ║"
	@echo "║  DAILY DEV:                                           ║"
	@echo "║    make db-start     Start Postgres in Docker        ║"
	@echo "║    make api-dev      API  → http://localhost:3000    ║"
	@echo "║    make fe-dev       UI   → http://localhost:3001    ║"
	@echo "║    make migrate      Create + run new migration      ║"
	@echo "║                                                       ║"
	@echo "║  PRODUCTION:                                          ║"
	@echo "║    bash deploy.sh    Full deploy (pull+migrate+pm2)  ║"
	@echo "║    make migrate-prod Run pending migrations + restart║"
	@echo "║    make pm2-status   Show PM2 process status         ║"
	@echo "║    make pm2-logs     Tail PM2 logs                   ║"
	@echo "║    make restart      Restart all PM2 processes       ║"
	@echo "║                                                       ║"
	@echo "║  OTHER:                                               ║"
	@echo "║    make db-stop      Stop Postgres                   ║"
	@echo "║    make seed         Re-run the starter data seeder  ║"
	@echo "║    make clean        Wipe Docker volumes             ║"
	@echo "╚═══════════════════════════════════════════════════════╝"
	@echo ""

# ─── POSTGRES ─────────────────────────────────────────────────────────────────

db-start:
	@echo "🐘 Starting PostgreSQL..."
	docker compose up -d postgres
	@$(MAKE) --no-print-directory db-wait

db-stop:
	docker compose stop postgres

db-wait:
	@echo "⏳  Waiting for Postgres..."
	@i=0; \
	while [ $$i -lt 30 ]; do \
		docker compose exec postgres pg_isready -U wefikhr -d wefikhr -q 2>/dev/null && echo "✅  Postgres is ready!" && exit 0; \
		i=$$((i+1)); \
		echo "   waiting... ($$i/30)"; \
		sleep 2; \
	done; \
	echo "❌  Postgres failed to start. Check: docker ps"; \
	exit 1

# ─── FULL LOCAL SETUP ─────────────────────────────────────────────────────────

setup-local:
	@echo ""
	@echo "╔══════════════════════════════════════════╗"
	@echo "║      WefikHR — Local Setup               ║"
	@echo "╚══════════════════════════════════════════╝"
	@echo ""
	@echo "🐘 Starting PostgreSQL in Docker..."
	docker compose up -d postgres
	@$(MAKE) --no-print-directory db-wait
	@echo ""
	@echo "📦 Installing backend dependencies..."
	cd backend && npm install
	@echo ""
	@echo "⚙️  Generating Prisma client..."
	cd backend && npx prisma generate --config prisma.config.ts
	@echo ""
	@echo "🗄️  Running database migrations..."
	cd backend && npx prisma migrate dev --name init --config prisma.config.ts
	@echo ""
	@echo "🌱 Adding starter data (no logins)..."
	cd backend && npx ts-node --transpile-only -r tsconfig-paths/register prisma/seed.ts
	@echo ""
	@echo "📦 Installing frontend dependencies..."
	cd frontend && npm install
	@echo ""
	@echo "╔══════════════════════════════════════════╗"
	@echo "║  ✅  Setup complete!                     ║"
	@echo "║                                          ║"
	@echo "║  Terminal 1:  make api-dev               ║"
	@echo "║  Terminal 2:  make fe-dev                ║"
	@echo "║  Browser:     http://localhost:3001      ║"
	@echo "╚══════════════════════════════════════════╝"

# ─── DEV SERVERS ──────────────────────────────────────────────────────────────

api-dev:
	cd backend && npm run start:dev

fe-dev:
	cd frontend && npm run dev

# ─── UTILS ────────────────────────────────────────────────────────────────────

seed:
	cd backend && npx ts-node --transpile-only -r tsconfig-paths/register prisma/seed.ts

migrate:
	cd backend && npx prisma migrate dev --config prisma.config.ts
	@echo "🔄 Regenerating Prisma client..."
	cd backend && npx prisma generate --config prisma.config.ts

migrate-prod:
	@echo "🗄️  Applying migrations (production)..."
	cd backend && npx prisma migrate deploy --config prisma.config.ts
	@echo "🔄 Regenerating Prisma client..."
	cd backend && npx prisma generate --config prisma.config.ts
	@echo "🔄 Restarting API to pick up new Prisma client..."
	-pm2 restart wefikhr-api 2>/dev/null || echo "  (PM2 not running — restart manually)"
	@echo "✅  Done"

deploy:
	@bash deploy.sh

pm2-status:
	@pm2 status 2>/dev/null || echo "PM2 not running. Run: bash deploy.sh"

pm2-logs:
	@pm2 logs --lines 50

pm2-stop:
	@pm2 stop all

restart:
	@pm2 restart all

clean:
	docker compose down -v --remove-orphans

logs:
	docker compose logs -f postgres

dev-full:
	docker compose -f docker-compose.full.yml up -d
	@echo "✅  Full stack → http://localhost:3001"
