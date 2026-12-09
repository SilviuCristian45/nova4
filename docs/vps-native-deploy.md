# Ghid de Deploy Nativ pe VPS 1 GB RAM (Fără Docker & Fără Build pe VPS)

Acest ghid folosește **Varianta 3**: construiești totul pe PC (într-un container Debian temporar, compatibil glibc cu Ubuntu/Debian), încarci o singură arhivă pre-compilată prin `scp` pe VPS și rulezi aplicația **nativ** pe Linux (**PostgreSQL 17 + Node.js 24 + Caddy + `systemd`**, cu poze criptate pe disc în `/var/lib/replog/storage`).

- **0 Docker pe VPS** (economisești ~100 MB RAM)
- **0 MinIO pe VPS** (economisești ~150 MB RAM)
- **0 compilare pe VPS** (nu faci `npm ci` sau `next build` pe 1 GB RAM)
- **Consum real RAM**: ~400–550 MB total cu tot cu OS

---

## 1. Cerințe

### Pe PC (Windows / macOS / Linux)
- **Node.js 24+**
- **Docker Desktop** (pornit doar pe PC, pentru compilarea binarelor Linux glibc)
- **OpenSSH client** (`ssh` și `scp` în `PATH`)

### Pe VPS (Ubuntu 20.04/22.04/24.04 sau Debian 11/12+, x86-64 sau ARM64)
- Acces SSH cu user care are `sudo`
- **DNS**: record `A` pentru `DOMAIN` îndreptat spre IP-ul VPS-ului
- **Porturi deschise**: `22`, `80`, `443` *(pe Oracle Cloud OCI, deschide 80/443 atât în Security List, cât și în `iptables`)*
- *(Recomandat)* 1–2 GB Swap ca plasă de siguranță

> Pentru manualul complet de operare zilnică (rollback, backup/restore, creare/blocare/resetare useri, Caddy multi-site și depanare incidente), vezi **[ops-runbook.md](./ops-runbook.md)**.

---

## 2. Configurare unică pe PC (`.env.deploy`)

```powershell
Copy-Item .env.deploy.example .env.deploy
```

Completează `.env.deploy` (fișierul este ignorat de Git):
```dotenv
VPS_HOST=oracle
VPS_PORT=22
VPS_SSH_KEY=
VPS_PLATFORM=linux/amd64
VPS_NODE_IMAGE=node:22-bullseye-slim
VPS_DOMAIN=sgym.duckdns.org
VPS_ADMIN_EMAIL=tu@exemplu.ro
```

- Pentru **Ubuntu 20.04 (glibc 2.31) + Node 22**, păstrează `VPS_NODE_IMAGE=node:22-bullseye-slim`.
- Pentru **Ubuntu 22.04/24.04 + Node 24**, folosește `VPS_NODE_IMAGE=node:24-bookworm-slim` (sau lasă gol).
- Pentru **VPS ARM64** (de ex. Oracle Ampere `A1.Flex`), setează `VPS_PLATFORM=linux/arm64`.

---

## 3. Primul Deploy (Bootstrap complet dintr-o singură comandă)

```powershell
npm run vps:native:release
```

Ce face automat:
1. Pe PC: compilează `shared` + `api` + `web` (standalone + toate GIF-urile) într-un container Debian (`node:24-bookworm-slim`) și generează `deploy-out/replog-native-bundle.tar.gz`.
2. Urcă prin `scp` arhiva și `scripts/install.sh` în `/tmp/` pe VPS.
3. Pe VPS (prima oară):
   - Păstrează Node.js existent dacă este `≥ 22` (altfel instalează Node.js 24); instalează PostgreSQL (distro PG 12 pe Ubuntu 20.04/Debian 11 cu `pgcrypto`, sau PG 17 din PGDG pe Ubuntu 22.04+/Debian 12+) și Caddy.
   - Detectează automat RAM ≤ 1.5 GB și aplică tuning low-memory pentru PostgreSQL (`shared_buffers=32MB`, `max_connections=25`) + limite Node (`224 MB` API, `192 MB` Web).
   - Generează secretele persistente în `/etc/replog/env` (`STORAGE_DRIVER=local`, `PHOTO_ENCRYPTION_KEY`, `JWT_ACCESS_SECRET`, `THROTTLE_LIMIT=600`).
   - Extrage bundle-ul pre-compilat în `/opt/replog/src` (**fără `npm ci`, fără `npm run build`**).
   - Configurează și pornește `replog-api.service` (aplică automat migrațiile TypeORM), `replog-web.service`, adaugă blocul `# BEGIN replog ... # END replog` în `/etc/caddy/Caddyfile` (fără să atingă alte site-uri existente) și activează backup-ul automat săptămânal (`replog-backup.timer`, păstrează ultimele 4 arhive).

---

## 4. Update-uri ulterioare (swap atomic + rollback automat)

De fiecare dată când ai modificări noi, rulezi pe PC aceeași singură comandă:

```powershell
npm run vps:native:release
```

La update:
1. Reconstruiește `deploy-out/replog-native-bundle.tar.gz` pe PC.
2. Încarcă pe VPS și extrage în `/opt/replog/src.new` cât timp aplicația încă servește trafic.
3. Face swap atomic (`src` → `src.old`, `src.new` → `src`), pornește `replog-api`, verifică `/api/v1/health` (cu **rollback automat** la `src.old` dacă API-ul nu devine sănătos) și repornește `replog-web`.
4. Nu atinge `/etc/replog/env`, baza de date PostgreSQL sau pozele din `/var/lib/replog/storage`.

### Comenzi utile
| Comandă (PC) | Efect |
| --- | --- |
| `npm run vps:native:build` | Doar build + export `deploy-out/replog-native-bundle.tar.gz` |
| `npm run vps:native:deploy` | Doar upload + deploy (folosește arhiva deja construită) |
| `npm run vps:native:release` | Build + upload + deploy/bootstrap complet |
| `npm run vps:migrate:docker -- --dry-run` | Verifică migrarea completă Docker/MinIO → VPS fără să modifice VPS-ul |
| `npm run vps:migrate:docker` | Migrează complet PostgreSQL + pozele MinIO (re-criptate) pe VPS nativ |
| `node scripts/vps-native-deploy.mjs --dry-run` | Afișează comenzile exacte `ssh`/`scp` fără să atingă VPS-ul |

## Migrare completă din Docker (PostgreSQL + MinIO) spre VPS nativ

Scriptul `scripts/vps-migrate-from-docker.mjs` mută **toată baza PostgreSQL** (toți userii, antrenamentele, mesele, check-in-urile, coaching, planuri, săli) + **toate pozele din MinIO** (`progress-photos` și `checkin-photos`):

- Sanitizează automat dump-ul PostgreSQL 17 pentru PostgreSQL 12+ (Ubuntu 20.04).
- Decriptează pozele din MinIO cu `PHOTO_ENCRYPTION_KEY`-ul sursă și le re-criptează cu cheia VPS-ului țintă (`/var/lib/replog/storage`).
- Face automat `sudo replog backup /var/lib/replog/backups` pe VPS **înainte** de restaurare.
- Parolele `$argon2id$` din Docker (Node 24) funcționează direct pe VPS (Node 22) via fallback `hash-wasm` și se actualizează transparent la `$scrypt$` la primul login.
- Nu atinge Caddy sau celelalte servicii de pe VPS.

```bash
# 1. Dry-run (inspectează Docker-ul local și VPS-ul din .env.deploy fără modificări)
npm run vps:migrate:docker -- --dry-run

# 2. Migrare efectivă din Docker local (ex. replog-local) spre VPS-ul din .env.deploy
npm run vps:migrate:docker -- --compose-project replog-local

# 3. Migrare din Docker care rulează pe un ALT server via SSH
npm run vps:migrate:docker -- --source-ssh root@vechiul-server --target-host oracle
```

| Comandă (pe VPS) | Efect |
| --- | --- |
| `sudo replog status` | Status servicii + resurse |
| `sudo replog health` | Verificare PostgreSQL + API + Web + Caddy |
| `sudo replog logs [api\|web\|caddy]` | Loguri live `journalctl` |
| `sudo replog env` | Afișează configurarea non-secretă + nr. poze criptate |
| `sudo replog user list` | Listează toți utilizatorii (rol, status, dată) |
| `sudo replog user add [email] [parola] [client\|coach] [nume]` | Creează un cont nou (merge și cu `DISABLE_SIGNUP=true`) |
| `sudo replog user passwd [email]` | Resetează parola și revocă sesiunile active |
| `sudo replog user disable <email>` / `enable <email>` | Blochează / deblochează contul |
| `sudo replog admin list` / `add <email>` / `remove <email>` | Gestionează `SUPER_ADMIN_EMAILS` și repornește API-ul |
| `sudo replog backup` | Backup complet PostgreSQL + poze criptate (`/var/lib/replog/storage`) + `/etc/replog/env` |
| `sudo replog restore <arhiva.tar.gz>` | Restore complet (DB + poze criptate + secrete) |

### Unde stau pozele criptate pe VPS
- **Folder**: `/var/lib/replog/storage` (`progress-photos/` și `checkin-photos/`, permisiuni `750`, owner `replog:replog`).
- **Criptare**: AES-256-GCM per fișier (format `RPLGENC1`), cheia `PHOTO_ENCRYPTION_KEY` se află în `/etc/replog/env`.
- **Important**: backup-ul (`sudo replog backup`) arhivează împreună PostgreSQL, `/var/lib/replog/storage` și `/etc/replog/env` — nu șterge `/etc/replog/env` fără backup, altfel pozele nu mai pot fi decriptate.
