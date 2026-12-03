# Ghid de Deploy pe VPS cu Imagini Pre-Built (Build pe PC → `docker load`)

> **Vrei varianta fără Docker, și mai ușoară (~190–310 MiB RAM total, fără MinIO și fără Docker daemon)?** Vezi **[docs/vps-lite-deploy.md](./vps-lite-deploy.md)** (`npm run vps:lite:setup` + `npm run vps:lite:release`).

Acest ghid descrie fluxul complet de build local pe PC și deploy pe un VPS cu resurse limitate (de ex. **1 GiB RAM + 2–4 GiB Swap**, cum este Oracle Cloud Free Tier `VM.Standard.E2.1.Micro`), **fără să rulezi `docker compose build` pe VPS** și **fără să clonezi codul sursă pe VPS**.

---

## 1. De ce acest flux?

- Build-ul de producție Next.js (`next build --webpack` + PWA) + NestJS consumă **1.5–2.5 GiB RAM**, ceea ce provoacă OOM (Out of Memory) pe un VPS de 1 GiB RAM.
- Construind imaginile (`replog-api:latest`, `replog-web:latest`) pe PC și transferându-le comprimate (`.tar.gz`) prin `scp`, pe VPS se rulează doar `docker load` și `docker compose up -d --no-build`.
- Fișierul **[docker-compose.override.yml](../docker-compose.override.yml)** este încărcat automat de `docker compose` și aplică limite de memorie (`mem_limit`, `memswap_limit`, `NODE_OPTIONS`, `GOMEMLIMIT`, tuning PostgreSQL) plus rotație de loguri.
- Nu afectează rularea locală (`npm run docker:local`), deoarece [scripts/local-docker.mjs](../scripts/local-docker.mjs) specifică explicit `-f docker-compose.yml`.

---

## 2. Cerințe preliminare

### Pe PC (Windows / macOS / Linux)
- **Node.js 24+**
- **Docker Desktop** (pornit)
- **OpenSSH client** (`ssh` și `scp` în `PATH` — incluse implicit în Windows 10/11)

### Pe VPS (Ubuntu x86-64 / ARM64)
- **Docker Engine + Docker Compose v2** (`docker compose version`)
- User-ul SSH adăugat în grupul `docker` (ca să poată rula `docker` fără `sudo`):
  ```bash
  sudo usermod -aG docker $USER
  # reconectează-te pe SSH ca să se aplice grupul
  ```
- **DNS**: record `A` pentru `DOMAIN` îndreptat spre IP-ul public al VPS-ului.
- **Firewall / porturi deschise**: `22` (SSH), `80` (HTTP — necesar pentru Let's Encrypt) și `443` (HTTPS).

> **Notă Oracle Cloud (OCI):** pe lângă **Security List / Ingress Rules** din consola Oracle Cloud (TCP `80` și `443` din `0.0.0.0/0`), imaginile Ubuntu din OCI au reguli `iptables` locale care blochează implicit `80`/`443`. Dacă traficul HTTPS nu ajunge la Caddy, deschide porturile și în `iptables`:
> ```bash
> sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
> sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
> sudo netfilter-persistent save
> ```

---

## 3. Pregătire unică pe VPS (recomandat pentru 1 GiB RAM)

1. **Verifică ce consumă RAM** și elimină serviciile nefolosite (de ex. `lxd` pe imaginile Ubuntu Cloud):
   ```bash
   free -h
   snap list
   # Dacă nu folosești LXD:
   sudo snap remove lxd
   ```
2. **Verifică sau mărește Swap-ul** (recomandat **3–4 GiB** dacă ai 1 GiB RAM fizic și spațiu suficient pe disk):
   ```bash
   swapon --show
   ```
   Exemplu pentru adăugarea unui swapfile de 4 GiB (dacă ai doar 2 GiB):
   ```bash
   sudo swapoff /swapfile 2>/dev/null || true
   sudo fallocate -l 4G /swapfile
   sudo chmod 600 /swapfile
   sudo mkswap /swapfile
   sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```
   *(Dacă VPS-ul are deja o partiție/fișier de swap activ, verifică calea cu `swapon --show` înainte să o modifici.)*

---

## 4. Configurare unică pe PC (`.env.deploy`)

Copiază șablonul [.env.deploy.example](../.env.deploy.example) în `.env.deploy` (fișierul `.env.deploy` este ignorat de Git):

```powershell
Copy-Item .env.deploy.example .env.deploy
```

Editează `.env.deploy` cu datele VPS-ului tău:

```dotenv
VPS_HOST=ubuntu@<IP_VPS>
VPS_DIR=~/replog
VPS_PORT=22
VPS_SSH_KEY=C:/Users/silvi/.ssh/oracle-vps.key
VPS_PLATFORM=linux/amd64
```

- Lasă `VPS_SSH_KEY` gol dacă folosești cheia implicită din `~/.ssh/` sau `ssh-agent`.
- Pentru VPS-uri ARM64 (ex. Oracle Ampere `A1.Flex`), schimbă `VPS_PLATFORM=linux/arm64`.

---

## 5. Primul Deploy (Bootstrap inițial)

### Pasul 1 — Build & export imagini pe PC
```powershell
npm run vps:build
```
Ce face [scripts/vps-build.mjs](../scripts/vps-build.mjs):
1. Rulează `docker compose -f docker-compose.yml -f docker-compose.override.yml build api web` pentru platforma țintă (`linux/amd64`).
2. Exportă `replog-api:latest` și `replog-web:latest` într-o singură arhivă comprimată `deploy-out/replog-images.tar.gz` (ignorată de Git).

### Pasul 2 — Încărcare pe VPS
```powershell
npm run vps:deploy
```
*(Poți verifica înainte comenzile exacte cu `node scripts/vps-deploy.mjs --dry-run`.)*

Ce face [scripts/vps-deploy.mjs](../scripts/vps-deploy.mjs) la primul deploy:
1. Creează folderul `~/replog` pe VPS.
2. Copiază prin `scp`: `docker-compose.yml`, `docker-compose.override.yml`, `Caddyfile`, `.env.example` și `deploy-out/replog-images.tar.gz`.
3. Rulează `docker load -i replog-images.tar.gz` și șterge arhiva de pe VPS.
4. Detectează că `.env` nu există încă pe VPS și se oprește în siguranță fără să pornească containerele cu valori lipsă.

### Pasul 3 — Crearea `.env` pe VPS și prima pornire
Pe PC, generează secretele (NU le commite în Git):
```powershell
node scripts/gen-secrets.mjs
```

Pe VPS, creează `.env` și pornește stack-ul:
```bash
cd ~/replog
cp .env.example .env
nano .env          # setează DOMAIN și lipește secretele generate mai sus
chmod 600 .env

docker compose pull postgres minio caddy
docker compose up -d --no-build
docker compose ps
```

La prima pornire:
- `api` aplică automat toate migrațiile TypeORM (`TYPEORM_MIGRATIONS_RUN=true`) și creează bucket-urile private `progress-photos` și `checkin-photos` în MinIO (`S3_AUTO_CREATE_BUCKETS=true`).
- `caddy` obține automat certificatul HTTPS Let's Encrypt pentru `DOMAIN`.
- Deschide `https://<DOMAIN>/register` și creează-ți contul. Dacă instanța e privată, setează ulterior `DISABLE_SIGNUP=true` în `.env` și rulează `docker compose up -d --no-build api`.

---

## 6. Update-uri ulterioare (1 singură comandă)

După ce `.env` există pe VPS, fiecare release nou se face dintr-o singură comandă de pe PC:

```powershell
npm run vps:release
```

Aceasta execută automat:
1. Build local `api` + `web` și export în `deploy-out/replog-images.tar.gz`.
2. Upload prin `scp` pe VPS (`docker-compose.yml`, `docker-compose.override.yml`, `Caddyfile`, `.env.example`, arhiva de imagini).
3. Pe VPS: `docker load`, ștergerea arhivei, `docker compose pull postgres minio caddy`, `docker compose up -d --no-build`, curățarea imaginilor vechi (`docker image prune -f`) și afișarea `docker compose ps` + `free -h`.

### Opțiuni utile ale scripturilor

| Comandă | Efect |
| --- | --- |
| `npm run vps:build` | Doar build + export `deploy-out/replog-images.tar.gz` |
| `npm run vps:deploy` | Doar upload + `docker load` + restart (folosește arhiva existentă) |
| `npm run vps:release` | Build + upload + `docker load` + restart (cap-coadă) |
| `node scripts/vps-build.mjs --services web` | Reconstruiește și exportă doar `web` (mai rapid când ai schimbat doar UI-ul) |
| `node scripts/vps-build.mjs --no-cache` | Build complet fără cache Docker |
| `node scripts/vps-build.mjs --no-gzip` | Export `.tar` necomprimat |
| `node scripts/vps-deploy.mjs --dry-run` | Afișează comenzile `ssh`/`scp` fără să modifice VPS-ul |
| `node scripts/vps-deploy.mjs --skip-config` | Nu suprascrie `docker-compose*.yml` / `Caddyfile` de pe VPS |
| `node scripts/vps-deploy.mjs --skip-pull` | Nu face `docker compose pull` pentru `postgres`/`minio`/`caddy` |
| `node scripts/vps-deploy.mjs --host ubuntu@1.2.3.4 --key ~/.ssh/oci.key --build` | Suprascrie configurarea din `.env.deploy` direct din CLI |

---

## 7. Flux manual (fără scripturi)

Dacă preferi să rulezi comenzile manual:

**Pe PC (PowerShell):**
```powershell
docker compose build api web
docker save -o replog-images.tar replog-api:latest replog-web:latest
scp -C docker-compose.yml docker-compose.override.yml Caddyfile .env.example replog-images.tar ubuntu@<IP_VPS>:~/replog/
```
*(Folosește mereu `docker save -o ...`, nu redirecționarea `>` din PowerShell, care corupe fișierele binare.)*

**Pe VPS:**
```bash
cd ~/replog
docker load -i replog-images.tar
rm -f replog-images.tar
docker compose pull postgres minio caddy
docker compose up -d --no-build
docker image prune -f
docker compose ps
```

---

## 8. Monitorizare & Tuning RAM pe VPS

Comenzi utile pe VPS după deploy:

```bash
cd ~/replog
docker compose ps                   # status + healthcheck pentru fiecare serviciu
docker stats --no-stream            # consum real RAM/CPU per container
free -h                             # RAM + Swap pe host
docker compose logs -f --tail=100 api web
```

### Limite implicite în [docker-compose.override.yml](../docker-compose.override.yml)

| Serviciu | Tuning runtime | `mem_limit` | `memswap_limit` |
| --- | --- | --- | --- |
| `postgres` | `shared_buffers=32MB`, `work_mem=2MB`, `max_connections=25` | `160m` | `384m` |
| `minio` | `GOMEMLIMIT=140MiB`, `GOGC=50` | `220m` | `512m` |
| `api` | `NODE_OPTIONS=--max-old-space-size=224` | `320m` | `768m` |
| `web` | `NODE_OPTIONS=--max-old-space-size=192` | `256m` | `512m` |
| `caddy` | `GOMEMLIMIT=48MiB` | `80m` | `192m` |

---

## 9. Depanare rapidă

- **`OOMKilled` (`Exit Code 137`) pe `api` sau `web`**:
  - Verifică cu `docker inspect <container> --format '{{.State.OOMKilled}}'`.
  - Crește ușor `mem_limit` / `memswap_limit` pentru serviciul respectiv în [docker-compose.override.yml](../docker-compose.override.yml) și rulează `docker compose up -d --no-build`.
- **Warning `Your kernel does not support swap limit capabilities`**:
  - Normal pe Ubuntu 20.04 fără `swapaccount=1` în GRUB; Docker aplică `mem_limit` și ignoră `memswap_limit` fără să oprească pornirea containerelor.
- **`exec format error` la pornirea containerului**:
  - Ai construit pentru altă arhitectură decât VPS-ul. Verifică `uname -m` pe VPS (`x86_64` → `--platform linux/amd64`, `aarch64` → `--platform linux/arm64`).
- **Caddy nu obține certificat HTTPS**:
  - Verifică DNS (`dig +short <DOMAIN>`), porturile `80`/`443` în firewall-ul cloud + `iptables` și logurile cu `docker compose logs caddy`.
- **Backup & Restore baza de date / poze**:
  - Vezi secțiunile *Backups* și *Restore from backup* din [docs/self-hosting.md](./self-hosting.md).
