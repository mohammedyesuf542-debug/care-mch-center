# Deploy Care MCH Center on a Windows VPS

The Windows deployment requires x64 Windows Server 2022 or newer and Node.js 24 LTS. Windows Server 2012 and 2012 R2 cannot run this app's supported Node/Prisma stack. Upgrade or replace the operating system before running this installer. [Node.js 24 platform requirements](https://github.com/nodejs/node/blob/v24.x/BUILDING.md) and [Prisma 7 requirements](https://www.prisma.io/docs/orm/v7/reference/system-requirements).

Use public-IP HTTP for a temporary demo with sample data. HTTP exposes login credentials, bearer tokens and booking details on the network. Keep staff administration and real clinic data on HTTPS.

## Install

In elevated Windows PowerShell, clone the repository into an administrator-managed folder readable by the local service account. Use an existing Neon PostgreSQL database intended for this deployment. Supply its URL with TLS enabled in the current shell without putting it in command history.

```powershell
git clone --branch main https://github.com/mohammedyesuf542-debug/care-mch-center.git C:\CareMCH
Set-Location C:\CareMCH
$secret = Read-Host 'Neon DATABASE_URL' -AsSecureString
$env:DATABASE_URL = [System.Net.NetworkCredential]::new('', $secret).Password
& .\deploy\windows\deploy.ps1 -PublicOrigin 'http://YOUR_PUBLIC_IPV4'
```

Supply a matching `DIRECT_DATABASE_URL` in the same way before the first deploy if you use a direct Neon connection for migrations. For port 3000, use `-Port 3000 -PublicOrigin 'http://YOUR_PUBLIC_IPV4:3000'`. Allow the selected inbound TCP port in the VPS provider firewall. The script installs signed Node.js 24 if needed, stores configuration in `%ProgramData%\CareMCH\production.env` with restricted ACLs, generates the PostgreSQL client, applies migrations, runs the production seed, builds React, and starts a boot-triggered Local Service scheduled task. Subsequent deploys reuse the stored database URL and secrets.

From a separate network, open `/api/health` on the chosen HTTP origin and expect `{"status":"ok"}`. The public demo is at `/` and the staff page is at `/admin`. Use an HTTPS connection for staff setup and sign-in. For task troubleshooting, run `Get-ScheduledTaskInfo -TaskName 'Care MCH Center'` and inspect Task Scheduler history.
