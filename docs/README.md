# Documentație RepLog (`nova4`)

Acest folder conține documentația tehnică completă a proiectului **RepLog** (monorepo NestJS 11 + TypeORM + PostgreSQL 17 + MinIO + Next.js 16 + Caddy), scrisă astfel încât orice dezvoltator să poată înțelege, rula, depana, extinde și opera aplicația în producție **independent, fără asistență AI**.

## Hartă de navigare

| Document | Când îl citești | Conținut principal |
| --- | --- | --- |
| **[architecture.md](./architecture.md)** | Primul document la onboarding sau înainte de o decizie de design | Diagramă sistem, structura monorepo, flux Auth (JWT + refresh rotativ), RBAC/Guards, modelul celor 32 de tabele, Storage S3/MinIO (AWS SigV4), Offline PWA, Design System & i18n |
| **[development.md](./development.md)** | Setup pe un PC nou, rulare zilnică, teste, migrații DB | Setup local în 2 moduri (Hot-Reload dev vs. Full Docker local cu Adminer), variabile de mediu, comenzi de testare (`shared`/`web`/`api`/E2E), flux TypeORM migrations, testare PWA |
| **[feature-development.md](./feature-development.md)** | De fiecare dată când implementezi un feature nou sau modifici schema | Playbook pas-cu-pas cap-coadă (`shared` → entitate & migrație → NestJS → GDPR checklist → Next.js SSR/Client → Offline → Teste), reguli obligatorii și Definition of Done |
| **[self-hosting.md](./self-hosting.md)** | Deploy self-hosted (1-container Docker, fără Docker pe Linux, sau 5 servicii), backup & restore | Single-container Docker AIO (`Dockerfile.aio`), installer Linux `scripts/install.sh` (Docker AIO sau nativ `systemd` fără Docker) + CLI `replog`, stack 5 servicii + Caddy HTTPS, backup/restore, checklist producție |
| **[ops-runbook.md](./ops-runbook.md)** | **Manual complet de operare în producție (fără AI)** | Deploy, rollback (automat/manual/DB), backup săptămânal `systemd` & restore, creare/blocare/resetare useri, Super Admin `/admin`, durata sesiunilor, migrare Docker→VPS, Caddy multi-site, incident playbook |
| **[vps-native-deploy.md](./vps-native-deploy.md)** | Deploy nativ pe VPS 1 GB RAM (0 Docker, 0 build pe server) | Build local pe PC (`node:22-bullseye-slim` / `node:24-bookworm-slim`), upload `scp`, `systemd` + PostgreSQL + Caddy multi-site, migrare Docker/MinIO (`npm run vps:migrate:docker`) |
| **[vps-deploy.md](./vps-deploy.md)** | Deploy cu Docker pe VPS cu RAM limitat (1 GiB) fără build pe server | Build local pe PC (`npm run vps:build`) → arhivă `.tar.gz` → upload SSH + `docker load` (`npm run vps:deploy` / `npm run vps:release`), configurare `.env.deploy`, tuning `docker-compose.override.yml`, pregătire swap & firewall OCI |
| **[troubleshooting.md](./troubleshooting.md)** | Când apare o eroare în dev, build, Docker, migrare sau producție | Catalog de probleme reale întâlnite în proiect și soluțiile exacte (Node 24 Argon2, workspaces Docker, MinIO SigV4, cookies/CORS, IPv6 Supabase, Tailwind 4, PWA/SW, Google Drive) |

## Documente auxiliare / istorice

- **[../README.md](../README.md)** — prezentare generală și quick-start pentru repository.
- **[nestjs-migration-plan.md](./nestjs-migration-plan.md)** — planul istoric al migrării din Supabase în NestJS (Fazele 0–5, finalizate).
- **[idei/poze-criptate-e2ee.md](./idei/poze-criptate-e2ee.md)** — analiză de design amânată pentru criptare E2E a pozelor de progres.
- **[idei/gym-management-qr-checkins.md](./idei/gym-management-qr-checkins.md)** — specificație & arhitectură pentru management sală de fitness, QR check-in (poster printat + live feed SSE + alertă sonoră) și abonamente.
- **[../AGENTS.md](../AGENTS.md)** & **[../CLAUDE.md](../CLAUDE.md)** — ghiduri concise de reguli și invarianți de domeniu.
