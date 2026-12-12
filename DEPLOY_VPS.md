# Deploy Care MCH Center to a VPS

This runbook uses Ubuntu 24.04 LTS, Docker Compose, PostgreSQL 16, and Caddy. PostgreSQL stores clinic data and uploaded photos in a durable Docker volume. The app and database are reachable inside Docker only. Caddy is the public reverse proxy and renews TLS certificates automatically.

## 1. Publish the deployment files from Windows

Run in PowerShell 7.

```powershell
Set-Location 'C:\Users\Yesuf\Documents\Projects\care-mch-center'
git status --short --branch
git add . && git commit -m "Prepare persistent Care MCH Center VPS deployment" && git push origin main
```

## 2. Point both names at the VPS

Use the public IPv4 address shown by the VPS provider.

| Record name | Type | Target |
| --- | --- | --- |
| `@` | A | VPS public IPv4 address |
| `www` | CNAME | `caremch.com` |

Replace conflicting web records for these two names. Keep any mail and verification records. Publish AAAA records only if the VPS serves IPv6 on the same ports. If the DNS provider offers proxying, use DNS-only for these records so Caddy can handle TLS. Allow inbound TCP 80 and 443 in the VPS firewall and any provider firewall. UDP 443 is optional for HTTP/3. Keep the existing SSH access rule. The VPS must be able to bind TCP 80 and 443. [Caddy HTTPS requirements](https://caddyserver.com/docs/automatic-https)

## 3. Connect and deploy

From PowerShell, SSH to the VPS using its public IP and Ubuntu login.

```powershell
ssh ubuntu@YOUR_VPS_PUBLIC_IP
```

Then paste this block **inside the Ubuntu SSH session**.

```bash
sudo apt-get update &&
sudo apt-get install -y git &&
if [ -d /opt/care-mch-center/.git ]; then
  git -C /opt/care-mch-center pull --ff-only origin main
else
  sudo install -d -o "$(id -un)" -g "$(id -gn)" /opt/care-mch-center &&
  git clone --branch main https://github.com/mohammedyesuf542-debug/care-mch-center.git /opt/care-mch-center
fi &&
cd /opt/care-mch-center &&
sudo bash deploy/vps/install-docker.sh &&
sudo bash deploy/vps/vps.sh up
```

The installer uses the official Docker apt repository and enables Docker at boot. The deploy command generates private credentials once at `/etc/care-mch-center/production.env` with mode `0600`, then builds and starts the stack. Future deploys keep `DATABASE_URL`, `JWT_SECRET`, `ADMIN_SETUP_TOKEN`, and the volumes. The container sets `NODE_ENV=production`, runs PostgreSQL migrations, seeds defaults, and starts Express. Caddy redirects `caremch.com` to `www.caremch.com` while preserving paths and query strings. Startup verifies the health endpoint over HTTPS for both names. [Docker installation reference](https://docs.docker.com/engine/install/ubuntu/)

The app uses the built-in PostgreSQL container. The deployment initializes a separate VPS database, so the local SQLite database and Render PostgreSQL data stay where they are.

## 4. Create the first administrator and share the website

1. Confirm the deploy command reports `{"status":"ok"}` for both names.
2. Open `https://www.caremch.com/admin`. If it shows **Set up staff access**, retrieve the setup code in the private SSH session with `sudo bash deploy/vps/vps.sh setup-code`. Enter it with a display name, username, email and a unique password of at least 12 characters. Select **Create administrator**. If you see **Staff sign-in**, use the existing account.
3. Share only `https://www.caremch.com/` with Ruth. `https://caremch.com/` also works and redirects to the same public site. Use sample booking details during testing.

## Update, check status, and back up

```bash
cd /opt/care-mch-center
git pull --ff-only origin main
sudo bash deploy/vps/vps.sh up
```

Run the following diagnostics from `/opt/care-mch-center` if public HTTPS verification is unsuccessful.

```bash
sudo bash deploy/vps/vps.sh status
sudo bash deploy/vps/vps.sh logs
sudo bash deploy/vps/vps.sh verify
```

Create a timestamped database backup with private file permissions, then copy it to private off-host storage.

```bash
cd /opt/care-mch-center
umask 077
sudo bash deploy/vps/vps.sh backup > "$HOME/caremch-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

The three containers restart when Docker starts. Keep the PostgreSQL and Caddy volumes during updates. PostgreSQL uploads are included in database backups. The VPS container workflow in GitHub runs a Docker build, the PostgreSQL startup and seed, and HTTP smoke tests when the changes are pushed.
