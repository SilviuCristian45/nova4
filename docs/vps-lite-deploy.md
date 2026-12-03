# Ghid de Deploy Ultra-Lightweight pe VPS fără Docker (952 MiB RAM + Swap)

Acest ghid descrie modul **`native-lite`** — cea mai ușoară variantă de rulare RepLog în producție pe un VPS cu **~1 GiB RAM fizic + 2 GiB Swap** (de ex. Oracle Cloud Free Tier `VM.Standard.E2.1.Micro`, `952 MiB RAM`), **fără Docker, fără MinIO și fără să rulezi vreun build pe VPS**.

---

## 0. Rezumat ultra-rapid (toți pașii din cap până în coadă)

Dacă revii peste câteva luni și vrei doar comenzile exacte:

```powershell
# 1. Pe PC, în folderul proiectului (D:\nova4):
git checkout feat/vps-lightweight-no-docker
npm ci                                         # doar dacă nu ai deja node_modules
Copy-Item .env.deploy.example .env.deploy      # completează VPS_HOST=ubuntu@<IP_VPS> și VPS_SSH_KEY

# 2. O singură dată — pregătire VPS (Node 24 + PostgreSQL 17 + Caddy + tuning 1 GiB RAM):
npm run vps:lite:setup -- --domain fit.example.com
# (sau fără domeniu, doar pe IP HTTP):
# npm run vps:lite:setup -- --domain <IP_VPS> --scheme http

# 3. Primul deploy + orice update viitor (build pe PC fără Docker + upload + restart + healthcheck):
npm run vps:lite:release

# 4. Update rapid doar la UI (când ai modificat doar apps/web):
node scripts/vps-lite-build.mjs --services web
npm run vps:lite:deploy
```

După prima pornire:
1. Deschide `https://<DOMAIN>/register` (sau `http://<IP_VPS>/register`) și creează-ți contul.
2. *(Opțional)* Închide înregistrările publice pe VPS: `sudo nano /etc/replog/env` → `DISABLE_SIGNUP=true` → `sudo replog restart`.
3. Verifică RAM-ul și starea serviciilor pe VPS: `sudo replog health && sudo replog mem`.

---

## 1. De ce este mult mai ușor decât Docker sau `install.sh --mode native`?

| Componentă | Docker Compose (5 servicii) | `install.sh --mode native` | **`native-lite` (acest ghid)** |
| --- | --- | --- | --- |
| Docker Engine + containerd | ~100–150 MiB RAM | 0 MiB | **0 MiB** |
| MinIO (S3) | ~150–220 MiB RAM | 0 MiB (`STORAGE_DRIVER=local`) | **0 MiB** (`STORAGE_DRIVER=local`, AES-256-GCM pe disk) |
| Build (`npm ci` + `next build`) | pe PC (Docker) | **pe VPS** (OOM pe 1 GiB RAM!) | **pe PC fără Docker** (0 MiB build pe VPS) |
| PostgreSQL 17 | ~80–160 MiB RAM | ~120–200 MiB (netunat) | **~25–45 MiB** (`shared_buffers=24MB`, `max_connections=20`, `DB_POOL_MAX=5`) |
| RepLog API (Node 24) | ~130–220 MiB RAM | ~130–220 MiB RAM | **~85–130 MiB** (`--max-old-space-size=160 --optimize-for-size`, `HOST=127.0.0.1`) |
| RepLog Web (Next standalone) | ~110–180 MiB RAM | ~110–180 MiB RAM | **~65–110 MiB** (`--max-old-space-size=144 --optimize-for-size`, cache 16 MiB) |
| Caddy (HTTPS + static offload) | ~25–45 MiB RAM | ~25–45 MiB RAM | **~15–25 MiB** (`GOMEMLIMIT=32MiB`, servește `/_next/static/*` direct de pe disk) |
| Arhivă transferată per release | ~250–350 MiB (imagini Docker) | git pull + build pe VPS | **~45–55 MiB** (`.tar.gz` pur JS, portabil x86-64 / ARM64) |
| **Total estimat RepLog RSS** | **~580–950 MiB** | **~385–645 MiB** (+ risc OOM la build) | **~190–310 MiB RAM!** |

**Beneficii cheie:**
- **Zero Docker** pe VPS *și* zero Docker pe PC (ai nevoie doar de Node.js 24 și `ssh`/`scp`).
- **Zero `git clone`, zero `npm install`, zero webpack build pe VPS** — serverul doar extrage `.tar.gz` (~2 secunde, ~5 MiB RAM).
- **Deploy atomic cu rollback automat**: fiecare release ajunge în `/opt/replog/releases/<timestamp>` cu symlink `/opt/replog/current`. Dacă healthcheck-ul API sau Web eșuează, revine automat la versiunea anterioară.
- **Limitate strict prin systemd + sysctl + journald**: `MemoryHigh`/`MemoryMax` per serviciu, `journald` plafonat la 50 MB disk / 16 MB RAM, `vm.swappiness=20`.

---

## 2. Cerințe preliminare

### Pe PC (Windows / macOS / Linux)
- **Node.js 24+** (`node -v`)
- **OpenSSH client** (`ssh` și `scp` în `PATH` — incluse implicit în Windows 10/11)
- **NU ai nevoie de Docker Desktop.**

### Pe VPS (Ubuntu 20.04 / 22.04 / 24.04 sau Debian)
- Acces SSH cu un user care are `sudo` (ex. `ubuntu@<IP_VPS>`).
- **Opțional — eliberare RAM pe imaginile Ubuntu Oracle Cloud:**
  Dacă `snap list` arată `lxd` și nu folosești containere LXD, dezinstalarea lui eliberează instant **~80–120 MiB RAM**:
  ```bash
  sudo snap remove lxd
  free -h
  ```
- **DNS & Firewall (pentru HTTPS automat):**
  - Record DNS `A` pentru `DOMAIN` (ex. `fit.example.com` sau un subdomeniu gratuit DuckDNS) spre IP-ul public al VPS-ului.
  - Porturile TCP `80` și `443` deschise în **Oracle Cloud Security List / Ingress Rules** *și* în `iptables` local:
    ```bash
    sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
    sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
    sudo netfilter-persistent save
    ```
  *(Dacă vrei să testezi rapid doar pe IP fără domeniu, poți rula setup-ul cu `--domain <IP_VPS> --scheme http` — vezi pasul 4.)*

---

## 3. Configurare unică pe PC (`.env.deploy`)

Copiază șablonul [.env.deploy.example](../.env.deploy.example) în `.env.deploy` (ignorat de Git):

```powershell
Copy-Item .env.deploy.example .env.deploy
```

Completează în `.env.deploy`:

```dotenv
VPS_HOST=ubuntu@<IP_VPS>
VPS_PORT=22
VPS_SSH_KEY=C:/Users/silvi/.ssh/oracle-vps.key
```

*(Lasă `VPS_SSH_KEY` gol dacă folosești cheia implicită din `~/.ssh/` sau `ssh-agent`.)*

---

## 4. Pasul 1 — Setup unic pe VPS (instalează & tunează runtime-ul)

Rulează o singură dată de pe PC:

```powershell
# Cu domeniu propriu (HTTPS automat prin Let's Encrypt):
npm run vps:lite:setup -- --domain fit.example.com

# SAU cu email de Super Admin pentru /admin:
npm run vps:lite:setup -- --domain fit.example.com --admin-email tu@example.com

# SAU temporar doar pe IP (HTTP simplu pe portul 80, fără domeniu):
npm run vps:lite:setup -- --domain <IP_VPS> --scheme http
```

*(Poți rula scriptul și direct pe VPS dacă preferi: `sudo bash scripts/vps-lite-setup.sh --domain fit.example.com --yes`.)*

Ce face `scripts/vps-lite-setup.sh` pe VPS:
1. Instalează **doar** `Node.js 24`, `PostgreSQL 17` și `Caddy` (fără Docker, fără MinIO, fără Git/build tools).
2. Aplică profilul low-RAM:
   - PostgreSQL (`/etc/postgresql/*/main/conf.d/99-replog-lite.conf`): `shared_buffers=24MB`, `effective_cache_size=96MB`, `work_mem=2MB`, `max_connections=20`, `max_parallel_workers=0`, `listen_addresses='127.0.0.1'`.
   - `replog-api.service`: `NODE_OPTIONS=--max-old-space-size=160 --optimize-for-size`, `MemoryHigh=192M`, `MemoryMax=288M`, `HOST=127.0.0.1`, `DB_POOL_MAX=5`.
   - `replog-web.service`: `NODE_OPTIONS=--max-old-space-size=144 --optimize-for-size`, `MemoryHigh=176M`, `MemoryMax=256M`, `HOSTNAME=127.0.0.1`.
   - `caddy` drop-in: `GOMEMLIMIT=32MiB`, `GOGC=50`, `MemoryHigh=48M`, `MemoryMax=96M` + servire directă de pe disk pentru `/_next/static/*`.
   - `journald` (50 MB disk / 16 MB RAM) + `sysctl` (`vm.swappiness=20`).
3. Generează automat secretele persistente în `/etc/replog/env` (`chmod 640`, `root:replog`), inclusiv `PHOTO_ENCRYPTION_KEY` (AES-256-GCM pentru pozele stocate în `/var/lib/replog/storage`).
4. Instalează CLI-ul de administrare `/usr/local/bin/replog`.

---

## 5. Pasul 2 — Build local & Deploy (1 singură comandă)

De pe PC (zero Docker):

```powershell
npm run vps:lite:release
```

Ce se întâmplă automat:
1. **Build local pe PC** (`scripts/vps-lite-build.mjs`):
   - Compilează `@replog/shared`, `@replog/api`, `@replog/web` (`NEXT_CACHE_MAX_MEMORY_MB=16`).
   - Colectează strict pachetele de producție ale API-ului (fără `devDependencies`, fără Next/React/Jest) + Next.js standalone curățat de binarele Windows (`sharp`) și normalizat POSIX.
   - Creează `deploy-out/replog-lite-bundle.tar.gz` (~45–55 MiB).
2. **Upload + Switch atomic pe VPS** (`scripts/vps-lite-deploy.mjs`):
   - Copiază arhiva prin `scp` pe VPS.
   - Extrage în `/opt/replog/releases/<timestamp>` și comută atomic `/opt/replog/current`.
   - Repornește `replog-api` (aplică automat migrațiile TypeORM) și verifică `http://127.0.0.1:4000/api/v1/health`.
   - Repornește `replog-web` și verifică `http://127.0.0.1:3000/offline`.
   - Dacă orice check pică, **face rollback automat** la release-ul anterior și afișează ultimele loguri.
   - Păstrează ultimele 2 release-uri pe disk și afișează consumul real de RAM per serviciu!

### Opțiuni utile pe PC

| Comandă | Efect |
| --- | --- |
| `npm run vps:lite:release` | Build local complet + upload + deploy atomic + healthcheck |
| `npm run vps:lite:build` | Doar build local + generare `deploy-out/replog-lite-bundle.tar.gz` |
| `npm run vps:lite:deploy` | Urcă și activează arhiva deja construită |
| `node scripts/vps-lite-build.mjs --services web` | Reconstruiește doar frontend-ul (`web`), mult mai rapid; deploy-ul păstrează `api` existent |
| `node scripts/vps-lite-deploy.mjs --dry-run` | Afișează comenzile SSH/SCP fără să modifice VPS-ul |
| `node scripts/vps-lite-deploy.mjs --keep-releases 3` | Păstrează ultimele 3 release-uri pentru rollback |

---

## 6. Administrare pe VPS (`replog` CLI)

După setup, pe VPS ai comanda globală `replog`:

```bash
sudo replog status       # status servicii + release activ
sudo replog health       # verificare PostgreSQL + API + Web + Caddy
sudo replog mem          # consum real RAM (cgroup + RSS) pe fiecare serviciu + free -h
sudo replog logs         # loguri live (sau: replog logs api / web / caddy)
sudo replog restart      # repornire API + Web + reload Caddy
sudo replog rollback     # revine instant la release-ul anterior
sudo replog backup       # creează arhivă completă (pg_dump + poze criptate + /etc/replog/env)
sudo replog restore <arhiva.tar.gz>
```

### Modificarea setărilor (ex. închiderea înregistrărilor)
După ce ți-ai creat contul pe `/register`, poți dezactiva înregistrările noi editând `/etc/replog/env`:

```bash
sudo nano /etc/replog/env    # setează DISABLE_SIGNUP=true
sudo replog restart
```

La fel poți activa acolo opțional `USDA_API_KEY`, `SUPER_ADMIN_EMAILS` sau backup-ul automat Google Drive (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`).

### Trecerea ulterioară de la IP (`http`) la domeniu cu HTTPS
Dacă ai pornit inițial doar pe IP (`--scheme http`) și adaugi ulterior un domeniu (ex. `fit.example.com` sau un subdomeniu gratuit DuckDNS):
1. Setează record-ul DNS `A` spre IP-ul VPS-ului și deschide porturile `80` și `443`.
2. Pe VPS, actualizează în `/etc/replog/env`:
   - `COOKIE_SECURE=true`
   - `CORS_ORIGINS=https://fit.example.com`
3. Rulează din nou setup-ul (păstrează baza de date și secretele existente, actualizează doar Caddy):
   ```powershell
   npm run vps:lite:setup -- --domain fit.example.com --scheme https
   ```
4. Repornește serviciile pe VPS: `sudo replog restart`.

### Conectarea aplicației Android (`nova3`)
1. Testează din browserul telefonului că `https://<DOMAIN>/api/v1/health` (sau `http://<IP_VPS>/api/v1/health`) răspunde cu `{"status":"ok",...}`.
2. În aplicația Android, introdu URL-ul de bază (`https://<DOMAIN>`, fără `/api/v1` la final) și autentifică-te.

### Backup pe PC & mutare pe alt VPS
1. Creează backup complet pe VPS (baza PostgreSQL + pozele criptate + `/etc/replog/env`):
   ```bash
   sudo replog backup
   ls -lh /var/lib/replog/backups/
   ```
2. Copiază backup-ul pe PC prin `scp` (într-un loc sigur — conține și cheile de criptare):
   ```powershell
   scp -i C:/Users/silvi/.ssh/oracle-vps.key ubuntu@<IP_VPS>:/var/lib/replog/backups/replog-backup-*.tar.gz ./
   ```
3. Pentru restaurare pe același VPS sau pe un VPS nou (după `vps:lite:setup` + `vps:lite:release`):
   ```bash
   sudo replog restore /cale/spre/replog-backup-YYYY-MM-DD-HHMMSS.tar.gz
   ```

### Unde sunt fișierele importante pe VPS (hartă rapidă)

| Cale pe VPS | Ce conține |
| --- | --- |
| `/opt/replog/current` | Symlink către release-ul activ (`/opt/replog/releases/<timestamp>`) |
| `/etc/replog/env` | Secrete și variabile de mediu API (`DATABASE_URL`, `JWT_ACCESS_SECRET`, `PHOTO_ENCRYPTION_KEY`, `DISABLE_SIGNUP`) |
| `/etc/replog/install.conf` | Configurația citită de comanda `replog` |
| `/var/lib/replog/storage` | Pozele de progres și check-in criptate AES-256-GCM |
| `/var/lib/replog/backups` | Arhivele create de `sudo replog backup` |
| `/etc/caddy/Caddyfile` | Configurația Caddy (HTTPS automat + `/_next/static/*` de pe disk) |
| `/etc/postgresql/*/main/conf.d/99-replog-lite.conf` | Tuning low-RAM pentru PostgreSQL |
| `/etc/systemd/system/replog-{api,web}.service` | Serviciile systemd cu limite `MemoryHigh`/`MemoryMax` |

### Dacă vrei ulterior să aduci acest branch în `main`
```powershell
git checkout main
git merge feat/vps-lightweight-no-docker
```

---

## 7. Depanare rapidă

- **Verifică RAM-ul real per serviciu**:
  ```bash
  sudo replog mem
  ```
- **API sau Web nu pornește după un update**:
  Scriptul face rollback automat și afișează logurile. Poți inspecta manual oricând cu:
  ```bash
  sudo journalctl -u replog-api -n 50 --no-pager
  sudo journalctl -u replog-web -n 50 --no-pager
  ```
- **Caddy nu obține certificat HTTPS**:
  - Verifică DNS (`dig +short <DOMAIN>`).
  - Verifică firewall-ul cloud + `iptables` local (`sudo iptables -L INPUT -n --line-numbers`).
  - Vezi logurile Caddy: `sudo replog logs caddy`.
- **Backup automat zilnic pe VPS (cron opțional)**:
  ```bash
  # Exemplu: rulează backup la 03:30 și păstrează ultimele 7 arhive
  echo '30 3 * * * root /usr/local/bin/replog backup /var/lib/replog/backups >/dev/null 2>&1 && find /var/lib/replog/backups -name "replog-backup-*.tar.gz" -mtime +7 -delete' | sudo tee /etc/cron.d/replog-backup
  ```
