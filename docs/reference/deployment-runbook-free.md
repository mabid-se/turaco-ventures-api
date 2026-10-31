# Deployment runbook (free alternative)

This runbook is a **zero-hosting-cost** alternative to Cloud Run.

- App host: **Oracle Cloud Always Free VM** (Ubuntu)
- Database: **Neon Postgres** (free tier)
- HTTPS + reverse proxy: **Caddy** (free, automatic Let's Encrypt)
- Process manager: **PM2**

> This keeps cost at 0 if you stay within Oracle/Neon free limits. You still
> need to monitor usage and account policies.

## Environment model

To stay free and simple:

| Environment | Purpose                | Where it runs             |
| ----------- | ---------------------- | ------------------------- |
| local       | day-to-day development | your machine              |
| production  | live API               | Oracle Always Free VM     |
| test        | automated tests        | CI + protected `_test` DB |

No always-on cloud **dev** environment in this setup.

## One-time setup

## 1) Create Oracle VM (Always Free)

1. Create Oracle Cloud account (Always Free).
2. Create one Ubuntu instance in a region close to your users.
3. Recommended shape: `VM.Standard.A1.Flex` with **1 OCPU / 6 GB RAM**.
4. Reserve a public IPv4 for the instance.
5. Open inbound ports in the VCN security list:
   - `22` (SSH)
   - `80` (HTTP)
   - `443` (HTTPS)

## 2) Point your domain to the VM

At your DNS provider:

- `A` record: `api.yourdomain.com` -> VM public IP

Wait for DNS to propagate.

## 3) Install runtime dependencies

SSH into the VM as `ubuntu` and run:

```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git caddy
sudo npm install -g pm2
```

## 4) Clone and prepare the app

```bash
sudo mkdir -p /opt/turaco-api
sudo chown -R $USER:$USER /opt/turaco-api
cd /opt/turaco-api
git clone https://github.com/<your-org>/<your-repo>.git .
npm ci
```

Create production env file:

```bash
cat > .env.production <<'EOF'
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://<neon-pooled-url>
DIRECT_URL=postgresql://<neon-direct-url>
CORS_ORIGINS=https://<your-web-domain>
BETTER_AUTH_SECRET=<long-random-secret>
EOF
```

> Never commit `.env.production`.

## 5) Configure Caddy (HTTPS)

```bash
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
api.yourdomain.com {
  encode zstd gzip
  reverse_proxy 127.0.0.1:3000
}
EOF

sudo systemctl reload caddy
```

Caddy automatically obtains and renews TLS certificates.

## First deploy

From `/opt/turaco-api`:

```bash
git checkout main
git pull origin main
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
set -a; source .env.production; set +a
pm2 start dist/src/main.js --name turaco-api --update-env
pm2 save
pm2 startup
```

`pm2 startup` prints a `sudo ...` command. Run that command once so PM2
auto-starts after reboot.

Health checks:

- `https://api.yourdomain.com/api/v1/health`
- `https://api.yourdomain.com/api/docs`

## Regular deploys

For each release:

```bash
cd /opt/turaco-api
git fetch origin
git checkout main
git pull origin main
npm ci
npx prisma migrate deploy
npm run build
set -a; source .env.production; set +a
pm2 restart turaco-api --update-env
```

## Seed data (manual)

Run once per database:

```bash
cd /opt/turaco-api
set -a; source .env.production; set +a
npm run db:seed
```

## Rollback

1. Find a previous good commit/tag.
2. Checkout that commit on the VM.
3. Rebuild and restart:

```bash
git checkout <previous-good-commit>
npm ci
npm run build
pm2 restart turaco-api --update-env
```

Database migrations are forward-only. If data shape changed, restore from Neon
backup/branch before redeploying old code.

## Logs and operations

- App logs: `pm2 logs turaco-api --lines 200`
- App status: `pm2 status`
- Caddy logs: `sudo journalctl -u caddy -n 200 --no-pager`
- Resource usage: `htop` (install with `sudo apt install -y htop`)

## Security checklist (minimum)

1. Disable password SSH; use SSH keys only.
2. Keep OS patched (`sudo apt update && sudo apt upgrade`).
3. Restrict SSH source IP if possible.
4. Rotate app secrets if a VM snapshot or key is exposed.
5. Never print `DATABASE_URL`, `DIRECT_URL`, or auth secrets in logs.

## Optional CI/CD (still free)

You can keep CI in GitHub Actions, then deploy via SSH:

1. Add GitHub secrets: `VM_HOST`, `VM_USER`, `VM_SSH_KEY`.
2. In deploy job: SSH to VM and run the "Regular deploys" commands.

This avoids paid managed container hosting while keeping automated releases.
