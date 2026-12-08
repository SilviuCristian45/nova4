# RepLog Production Operations Runbook (VPS Nativ, 0 Docker)

Acest document este manualul complet de operare în producție al **RepLog (`nova4`)** pe un VPS Linux cu resurse limitate (1 GB RAM), rulat **nativ** (`PostgreSQL + Node.js + systemd + Caddy`, fără Docker și fără compilare pe server).

Este scris astfel încât orice administrator să poată face **deploy, rollback, backup, restore, administrare utilizatori, migrare date și depanare** fără dependență de AI.

---

## 1. Harta sistemului pe VPS

### Servicii `systemd` și porturi

| Serviciu | Rol | Port / Ascultare | Restart automat |
| --- | --- | --- | --- |
| `postgresql` | Bază de date PostgreSQL (profil low-RAM ≤ 1.5 GB) | `127.0.0.1:5432` | Da |
| `replog-api` | NestJS 11 + TypeORM + Auth + Sync + Cron Drive (`--max-old-space-size=224`) | `127.0.0.1:4000` | Da (`RestartSec=5`) |
| `replog-web` | Next.js 16 standalone (`--max-old-space-size=192`) | `127.0.0.1:3000` | Da (`RestartSec=5`) |
| `caddy` | Reverse proxy HTTPS automat (Let's Encrypt) + alte site-uri de pe VPS | `:80`, `:443` | Da |
| `replog-backup.timer` | Backup automat săptămânal (duminică ~03:30 UTC, păstrează 4 arhive) | Timer (`oneshot`) | `Persistent=true` |

### Fișiere și directoare critice

| Cale pe VPS | Ce conține | Permisiuni |
| --- | --- | --- |
| `/opt/replog/src` | Codul pre-compilat activ (`api/dist`, `web/.next/standalone`, `node_modules`) | `replog:replog` (`755` pe `/opt/replog`) |
| `/opt/replog/src.old` | Versiunea anterioară (păstrată pentru rollback rapid) | `replog:replog` |
| `/etc/replog/env` | Secrete și variabile API (`DATABASE_URL`, `JWT_ACCESS_SECRET`, `PHOTO_ENCRYPTION_KEY`, `DRIVE_TOKEN_KEY`, `SUPER_ADMIN_EMAILS`, `THROTTLE_LIMIT`) | `root:replog` (`640`) |
| `/etc/replog/install.conf` | Metadata instalării (citită de `/usr/local/bin/replog`) | `root:root` (`600`) |
| `/var/lib/replog/storage` | Poze de progres și check-in criptate AES-256-GCM (`RPLGENC1`) în `progress-photos/` și `checkin-photos/` | `replog:replog` (`750`) |
| `/var/lib/replog/backups` | Arhivele de backup (`replog-backup-YYYY-MM-DD-HHMMSS.tar.gz`) | `root:root` (`600`) |
| `/etc/postgresql/*/main/conf.d/99-replog-lowmem.conf` | Tuning memorie PostgreSQL (`shared_buffers=32MB`, `max_connections=25`) | `root:root` |
| `/etc/caddy/Caddyfile` | Configurația Caddy (bloc delimitat `# BEGIN replog` … `# END replog`) | `root:root` (`644`) |
| `/etc/caddy/Caddyfile.pre-replog.bak` | Copia Caddyfile-ului original dinaintea instalării RepLog | `root:root` |
| `/usr/local/bin/replog` | CLI de administrare (`status`, `health`, `logs`, `restart`, `backup`, `restore`) | `root:root` (`755`) |

---

## 2. Deploy & Update (de pe PC, fără build pe VPS)

### 2.1. Configurare o singură dată pe PC (`.env.deploy`)

Fișierul `.env.deploy` stă în rădăcina `nova4` și este ignorat de Git:

```dotenv
VPS_HOST=oracle                     # alias din ~/.ssh/config sau user@IP
VPS_PORT=22
VPS_SSH_KEY=                        # opțional dacă cheia e în ~/.ssh/config
VPS_PLATFORM=linux/amd64            # sau linux/arm64 pentru Oracle Ampere
VPS_NODE_IMAGE=node:22-bullseye-slim # obligatoriu pt Ubuntu 20.04 (glibc 2.31 + Node 22)
                                     # pentru Ubuntu 22.04/24.04 + Node 24: node:24-bookworm-slim
VPS_DOMAIN=sgym.duckdns.org
VPS_ADMIN_EMAIL=                    # opțional: email Super Admin pentru /admin
```

> **Important despre `VPS_NODE_IMAGE`**: Imaginea de build trebuie să aibă glibc ≤ glibc-ul VPS-ului și aceeași versiune majoră Node.js ca VPS-ul. Verifică oricând pe VPS cu `ldd --version | head -n1` și `node -v`.

### 2.2. Comandă standard de release (build + upload + swap atomic)

Pe PC (cu Docker Desktop pornit):

```bash
cd /cale/catre/nova4
npm run vps:native:release
```

Ce se întâmplă automat:
1. Compilează `@replog/shared`, `@replog/api` și `@replog/web` într-un container temporar și exportă `deploy-out/replog-native-bundle.tar.gz` (~75 MB).
2. Încarcă arhiva pe VPS prin `scp` în `/tmp/`.
3. Extrage în `/opt/replog/src.new` (aplicația veche servește trafic în continuare).
4. Face swap atomic (`src` → `src.old`, `src.new` → `src`), repornește `replog-api` (care rulează automat migrațiile TypeORM noi), așteaptă `/api/v1/health` → `200 OK` (max 45s) și repornește `replog-web`.
5. **Nu atinge** `/etc/replog/env`, PostgreSQL, pozele din `/var/lib/replog/storage`, Caddy sau alte servicii de pe VPS.

### 2.3. Verificare obligatorie după deploy

```bash
ssh oracle "sudo replog status && sudo replog health && free -h"
curl -fsS https://sgym.duckdns.org/api/v1/health
curl -sI https://sgym.duckdns.org/login | head -n 5
```

---

## 3. Rollback

### 3.1. Rollback automat (în timpul deploy-ului)

Dacă noul `replog-api` nu răspunde `200 OK` la `http://127.0.0.1:4000/api/v1/health` în 45 de secunde, scriptul `vps-native-deploy.mjs` restabilește automat `/opt/replog/src.old` → `/opt/replog/src` și repornește versiunea anterioară.

### 3.2. Rollback manual instant la versiunea anterioară (cod)

Dacă deploy-ul a pornit dar ai observat un bug funcțional imediat după:

```bash
ssh oracle '
  set -e
  sudo test -d /opt/replog/src.old
  sudo systemctl stop replog-web replog-api
  sudo rm -rf /opt/replog/src.failed
  sudo mv /opt/replog/src /opt/replog/src.failed
  sudo mv /opt/replog/src.old /opt/replog/src
  sudo systemctl start replog-api
  for i in $(seq 1 45); do curl -fsS http://127.0.0.1:4000/api/v1/health && break; sleep 1; done
  sudo systemctl start replog-web
  sudo replog health
'
```

### 3.3. Rollback la un commit Git mai vechi

Pe PC:

```bash
git log --oneline -n 10
git checkout <COMMIT_SHA>
npm run vps:native:release
git checkout main
```

### 3.4. Rollback complet de date (DB + poze + secrete)

Dacă o migrație sau o ștergere accidentală a afectat datele, restaurează ultima arhivă validă (vezi secțiunea 4.3):

```bash
ssh oracle "sudo ls -lh /var/lib/replog/backups"
ssh oracle "sudo replog restore /var/lib/replog/backups/replog-backup-YYYY-MM-DD-HHMMSS.tar.gz"
```

---

## 4. Backup & Restore

### 4.1. Backup automat săptămânal (`replog-backup.timer`)

Instalatorul configurează automat două unit-uri `systemd`:
- `/etc/systemd/system/replog-backup.timer` — rulează în fiecare **duminică la ~03:30 UTC** (+ jitter până la 15 min, `Persistent=true`).
- `/etc/systemd/system/replog-backup.service` — rulează cu prioritate redusă (`Nice=15`, `IOSchedulingClass=idle`), creează arhiva în `/var/lib/replog/backups/` și șterge automat arhivele mai vechi, păstrând **ultimele 4**.

Verificare stare timer & ultimele rulări:

```bash
ssh oracle "systemctl list-timers replog-backup.timer --no-pager"
ssh oracle "sudo journalctl -u replog-backup.service -n 30 --no-pager"
ssh oracle "sudo ls -lh /var/lib/replog/backups"
```

### 4.2. Backup manual + descărcare off-site (recomandat periodic)

```bash
# Creează backup imediat pe VPS
ssh oracle "sudo replog backup"

# Listează arhivele
ssh oracle "sudo ls -1t /var/lib/replog/backups"

# Copiază cea mai nouă arhivă pe PC (în siguranță, conține cheile de criptare!)
ssh oracle "sudo cp /var/lib/replog/backups/<FISIER>.tar.gz /tmp/ && sudo chown \$USER:\$USER /tmp/<FISIER>.tar.gz"
scp oracle:/tmp/<FISIER>.tar.gz ./
ssh oracle "rm -f /tmp/<FISIER>.tar.gz"
```

> **Securitate**: Arhiva `.tar.gz` conține dump-ul PostgreSQL (`replog.dump`), pozele criptate (`storage/`) **și** fișierul `/etc/replog/env` (cu `PHOTO_ENCRYPTION_KEY`, `JWT_ACCESS_SECRET` etc.). Păstreaz-o doar într-un loc privat/criptat, niciodată în Git.

### 4.3. Restore complet dintr-o arhivă

```bash
ssh oracle "sudo replog restore /var/lib/replog/backups/replog-backup-YYYY-MM-DD-HHMMSS.tar.gz"
```

Ce face `replog restore`:
1. Oprește `replog-web` și `replog-api`.
2. Restaurează `/etc/replog/env` (dacă există în arhivă), recreează baza `replog` + extensia `pgcrypto` și rulează `pg_restore`.
3. Înlocuiește `/var/lib/replog/storage` cu pozele din arhivă și reface permisiunile `replog:replog`.
4. Repornește `replog-api` și `replog-web` și rulează `replog health`.

---

## 5. Administrare utilizatori și autentificare

### 5.1. Creare utilizator nou

1. **Self-service (Web sau Mobil)**: `/register` pe web sau în aplicația mobilă (*Settings → Cloud Sync → Create account*).
2. **Din API (CLI / script)**:
   ```bash
   curl -X POST https://sgym.duckdns.org/api/v1/auth/register \
     -H "Content-Type: application/json" \
     -d '{"email":"user@exemplu.ro","password":"ParolaSigura123!","displayName":"Nume","role":"client"}'
   ```
   *(Pentru antrenor, setează `"role":"coach"`.)*
3. **Din panoul Super Admin (`/admin`)**: logat cu un email din `SUPER_ADMIN_EMAILS`, apasă **Create user** (`POST /api/v1/admin/users`).

### 5.2. Activare Super Admin (`/admin`)

Adaugă email-ul (sau mai multe separate prin virgulă) în `/etc/replog/env` și repornește API-ul:

```bash
ssh oracle "sudo sed -i 's/^SUPER_ADMIN_EMAILS=.*/SUPER_ADMIN_EMAILS=admin@exemplu.ro/' /etc/replog/env && sudo systemctl restart replog-api"
```

După restart, utilizatorul respectiv are acces la `/admin` și `/admin/gyms` (creare/editare/blocare/ștergere useri, resetare parole, management săli).

### 5.3. Listare utilizatori din PostgreSQL

```bash
ssh oracle "sudo -u postgres psql -d replog -c \"SELECT u.id, u.email, p.role, p.display_name, u.disabled_at, u.created_at FROM public.users u LEFT JOIN public.profiles p ON p.id = u.id ORDER BY u.created_at DESC;\""
```

### 5.4. Resetare parolă din CLI (dacă nu poți folosi `/admin`)

Generează un hash `$scrypt$` compatibil cu `PasswordService` și actualizează în PostgreSQL (revocând și sesiunile vechi):

```bash
ssh oracle '
  EMAIL="user@exemplu.ro"
  NEW_PASS="NouaParola123!"
  HASH=$(NEW_PASS="$NEW_PASS" node -e "
    const c = require(\"node:crypto\");
    const salt = c.randomBytes(16);
    const derived = c.scryptSync(process.env.NEW_PASS, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64*1024*1024 });
    const b64 = (b) => b.toString(\"base64\").replace(/=+$/, \"\");
    console.log([\"\", \"scrypt\", \"N=16384,r=8,p=1\", b64(salt), b64(derived)].join(\"$\"));
  ")
  sudo -u postgres psql -d replog -v ON_ERROR_STOP=1 \
    -v email="$EMAIL" -v hash="$HASH" \
    -c "UPDATE public.users SET password_hash = :'\''hash'\'' WHERE lower(email) = lower(:'\''email'\'');" \
    -c "UPDATE public.refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL AND user_id = (SELECT id FROM public.users WHERE lower(email) = lower(:'\''email'\''));"
'
```

### 5.5. Blocare / Deblocare cont și revocare sesiuni

```bash
# Blocare imediată (invalidare token-uri la următorul request + revocare refresh tokens)
ssh oracle "sudo -u postgres psql -d replog -c \"UPDATE public.users SET disabled_at = now() WHERE lower(email) = 'user@exemplu.ro'; UPDATE public.refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL AND user_id = (SELECT id FROM public.users WHERE lower(email) = 'user@exemplu.ro');\""

# Deblocare
ssh oracle "sudo -u postgres psql -d replog -c \"UPDATE public.users SET disabled_at = NULL WHERE lower(email) = 'user@exemplu.ro';\""

# Delogare forțată de pe toate dispozitivele (fără blocare)
ssh oracle "sudo -u postgres psql -d replog -c \"UPDATE public.refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL AND user_id = (SELECT id FROM public.users WHERE lower(email) = 'user@exemplu.ro');\""
```

### 5.6. Dezactivare înregistrări publice sau modificarea duratei sesiunilor

Editează `/etc/replog/env` și repornește `replog-api`:

| Variabilă în `/etc/replog/env` | Default | Efect |
| --- | --- | --- |
| `DISABLE_SIGNUP=true` | `false` | Blochează `/register` public (conturi noi doar din `/admin`) |
| `COACH_SELF_SERVE=false` | `true` | Blochează înregistrarea directă ca antrenor |
| `JWT_ACCESS_TTL_SECONDS=900` | `900` (15 min) | Durata access token-ului (reînnoit automat în fundal) |
| `REFRESH_TOKEN_TTL_DAYS=30` | `30` zile | Ferestra de inactivitate înainte de delogare (rolling la fiecare refresh) |
| `THROTTLE_LIMIT=600` | `600` / min | Limită rate-limit per IP (nu scădea sub `300` pentru SSR + prefetch) |

După orice modificare în `/etc/replog/env`:

```bash
ssh oracle "sudo systemctl restart replog-api"
```

---

## 6. Migrare completă din Docker + MinIO → VPS nativ

Scriptul `scripts/vps-migrate-from-docker.mjs` mută **toată baza PostgreSQL** și **toate pozele din MinIO** (re-criptate cu `PHOTO_ENCRYPTION_KEY`-ul VPS-ului țintă):

```bash
# 1. Verificare fără modificări (dry-run)
npm run vps:migrate:docker -- --dry-run

# 2. Migrare efectivă din Docker local (cere confirmarea "MIGRATE")
npm run vps:migrate:docker

# 3. Opțiuni utile:
npm run vps:migrate:docker -- --compose-project replog-local
npm run vps:migrate:docker -- --source-ssh root@vechiul-server --target-host oracle
npm run vps:migrate:docker -- --skip-photos     # doar PostgreSQL
```

Ce face în siguranță:
1. Face `sudo replog backup /var/lib/replog/backups` pe VPS înainte să atingă baza de date.
2. Sanitizează dump-ul PostgreSQL 17 pentru PostgreSQL 12+ (elimină `SET transaction_timeout`, `\restrict` etc.).
3. Decriptează pozele din MinIO cu cheia sursă și le re-criptează cu `PHOTO_ENCRYPTION_KEY`-ul VPS-ului în `/var/lib/replog/storage`.
4. Parolele `$argon2id$` venite din Docker (Node 24) funcționează direct pe VPS (Node 22) via `hash-wasm` și se re-hash-uiesc automat la `$scrypt$` la primul login.

---

## 7. Administrare Caddy (multi-site) și HTTPS

Pe un VPS cu mai multe site-uri, RepLog își gestionează exclusiv blocul dintre `# BEGIN replog` și `# END replog` din `/etc/caddy/Caddyfile`.

Dacă modifici manual `/etc/caddy/Caddyfile`, validează **întotdeauna** cu variabilele de mediu din unitul systemd al Caddy (unele site-uri importate pot folosi variabile ca `{$API_DOMAIN}`):

```bash
ssh oracle '
  CADDY_ENV=$(systemctl show -p Environment --value caddy)
  sudo env $CADDY_ENV caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
  sudo systemctl reload caddy
'
```

Dacă vrei să revii la configurația Caddy dinaintea instalării RepLog:

```bash
ssh oracle "sudo cp /etc/caddy/Caddyfile.pre-replog.bak /etc/caddy/Caddyfile && sudo systemctl reload caddy"
```

---

## 8. Monitorizare, loguri și depanare rapidă

### Comenzi zilnice de diagnostic

```bash
# Status general + healthchecks
ssh oracle "sudo replog status && sudo replog health"

# Loguri live API & Web (Ctrl+C pentru ieșire)
ssh oracle "sudo replog logs"
ssh oracle "sudo journalctl -u replog-api -n 100 --no-pager"
ssh oracle "sudo journalctl -u replog-web -n 100 --no-pager"
ssh oracle "sudo journalctl -u caddy -n 50 --no-pager"

# Resurse RAM / Swap / Disc / Procese
ssh oracle "free -h && df -h / && ps -o pid,user,rss,cmd --sort=-rss | head -n 15"

# Conexiuni PostgreSQL active
ssh oracle "sudo -u postgres psql -d replog -c \"SELECT state, count(*) FROM pg_stat_activity WHERE datname='replog' GROUP BY state;\""
```

### Playbook incidente cunoscute

| Simptom | Cauză probabilă | Soluție |
| --- | --- | --- |
| `Session expired` imediat după login pe web | `THROTTLE_LIMIT` prea mic sau SSR rate-limited (`429`) | Verifică `THROTTLE_LIMIT=600` în `/etc/replog/env`, `sudo systemctl restart replog-api` |
| `replog-api` / `replog-web` pică cu `status=200/CHDIR` | Permisiuni greșite pe `/opt/replog` | `sudo chmod 755 /opt/replog /opt/replog/src && sudo chown -R replog:replog /opt/replog/src` |
| `502 Bad Gateway` pe site | `replog-api` sau `replog-web` oprit / OOM | `sudo journalctl -u replog-api -u replog-web -n 50`, `dmesg -T \| grep -i oom`, apoi `sudo replog restart` |
| `caddy validate` dă eroare pe alt site (`unrecognized global option`) | Alt site din Caddyfile folosește variabile din systemd (`{$API_DOMAIN}`) | Validează cu `env $(systemctl show -p Environment --value caddy) caddy validate ...` |
| Pozele nu se încarcă după restore/migrare | Permisiuni sau `PHOTO_ENCRYPTION_KEY` nepotrivit | `sudo chown -R replog:replog /var/lib/replog/storage` și verifică cheia din `/etc/replog/env` |
| Eroare `pgcrypto` / `gen_random_uuid()` la migrare pe PG 12 | Extensia `pgcrypto` nu a fost creată de superuser | `sudo -u postgres psql -d replog -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;"` |
| Swap/RAM plin | Alt proces de pe VPS consumă excesiv | `ps -o pid,user,rss,cmd --sort=-rss \| head -n 15`; verifică swap `swapon --show` |
