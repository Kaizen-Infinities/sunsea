# SUNSEA ERP - server installer and operations guide

Turns a fresh **Debian 12/13** server (amd64/arm64, >= 2 GB free disk, 2 GB+ RAM recommended) into a
complete SUNSEA host: Node 22, PostgreSQL, nginx, Chromium (PDFs), systemd services, backups,
firewall, remote-support access. Re-running it upgrades in place and never touches secrets or data.

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/Kaizen-Infinities/sunsea/main/deploy/install.sh \
  | sudo bash -s -- --domain erp.client.com --email ops@you.com --ssh-key-url https://github.com/<you>.keys -y
```

From a checkout: `sudo bash deploy/install.sh [flags]` (add `--source local` to deploy that tree).
With a terminal and no `--yes`, a **whiptail wizard** guides you (installs `whiptail` first; `--plain` or no
terminal falls back to simple prompts). Screens: welcome + preflight, public address (HTTP on IP / domain +
Let's Encrypt / self-signed / custom URL), ERP admin (username, email, name, password entered twice or random;
on a re-run it offers to update the existing admin), additional users, SMTP, image storage (local by default,
ImageKit as an advanced option), timezone, remote access (support user, SSH key paste or GitHub username, harden
SSH, Tailscale key), backup retention, and a summary (passwords masked) that must be confirmed before anything
changes. Cancel/Esc on a screen keeps the default. Piped through curl, prompts are read from `/dev/tty`; with no
tty the defaults are used. Every flag pre-fills/skips its screen; `--yes` is fully non-interactive.
Secrets never go in argv: use env vars `SUNSEA_ADMIN_PASSWORD`, `SUNSEA_SMTP_PASS`, `SUNSEA_IMAGEKIT_PRIVATE_KEY`.

At the end it runs `sunsea doctor` and prints the URL and the **initial admin password** (first install
only). Credentials are also saved in `/root/sunsea-credentials.txt` (mode 600).

### Flags

| Flag | Meaning |
|---|---|
| `--domain NAME` / `--email ADDR` | With both: Let's Encrypt via certbot, HTTP->HTTPS redirect, auto-renew. Domain alone: HTTP with that server_name |
| `--public-url URL` | Override public URL (`http(s)://host[:port]`, no path). Default `https://<domain>` or `http://<server IPv4>` |
| `--self-signed` | LAN-only HTTPS with a self-signed certificate |
| `--branch B` (main) / `--repo URL` | What to deploy |
| `--git-token T` | Private repo: stored in `/etc/sunsea/git-credentials` (600) and used through a git credential helper, so `sunsea update` works; never echoed |
| `--source local` | Deploy the checkout the script lives in instead of cloning |
| `--admin-user NAME` | Support login (default `sunsea-admin`, group sudo, passwordless sudo, key/Tailscale only) |
| `--ssh-key "KEY"` (repeatable), `--ssh-key-url URL` | Public keys for the admin user |
| `--harden-ssh` | Disable SSH password login and root login. **Refused unless a key is installed.** Validated with `sshd -t` first |
| `--tailscale-authkey KEY` | Install Tailscale from its official apt repo, `tailscale up --ssh --hostname sunsea-<host>` |
| `--timezone TZ` | e.g. `Asia/Kolkata` (default: keep) |
| `--backup-keep DAYS` | Backup retention, default 14 |
| `--app-admin-user NAME`, `--admin-email ADDR` | Username / email of the initial ERP super admin (defaults `superadmin`, `admin@<domain or sunsea.local>`). Password: wizard, `SUNSEA_ADMIN_PASSWORD`, or random (printed once, saved in `/root/sunsea-credentials.txt`) |
| `--smtp-host/--smtp-port/--smtp-user/--smtp-from/--smtp-encryption` | Pre-fill SMTP (`SSL`\|`TLS`; password via `SUNSEA_SMTP_PASS`) |
| `--imagekit-public-key K --imagekit-url U` | Use ImageKit cloud storage instead of local (private key via `SUNSEA_IMAGEKIT_PRIVATE_KEY`) |
| `--migrate-from-env`, `--migrate-uploads PATH` | First install only: after installing, copy all data from the database in `SUNSEA_SOURCE_DATABASE_URL` (and optionally the old uploads). See [Migrating data](#migrating-data-from-another-sunsea-database) |
| `--plain` | Plain prompts instead of whiptail |
| `--skip-firewall` | Do not touch ufw |
| `-y`, `--yes` | Non-interactive; also required on non-Debian OSes |

## What gets installed

- **Node.js 22** (NodeSource apt repo), **PostgreSQL** (Debian package, localhost only; role `sunsea`, db `sunsea_erp`, random password),
  **nginx**, **Chromium + fonts** (`PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium`), certbot (only with a domain+email), chrony.
- System user `sunsea` (no shell). App is a git checkout at `/opt/sunsea/app`; built with `npm ci`, `prisma generate`, `tsc`, `vite build`.
- Schema applied with `prisma db push` (the repo has no migrations). **Never** runs with `--accept-data-loss` automatically.
- Images/uploads are stored **locally** (`STORAGE_DRIVER=local`, `UPLOAD_DIR=/var/lib/sunsea/uploads`, dirs 755 / files 644, owned by `sunsea`; nginx serves `/uploads/` straight from disk, read-only, no autoindex, nosniff + restrictive CSP). They are part of every backup.
- `sunsea-backend.service` (hardened, `Restart=always`), `sunsea-backup.timer` (daily 02:30), `sunsea-health.timer` (every 5 min, `sunsea doctor --quiet`, history: `journalctl -t sunsea-health`).
- Persistent journald (1 GB cap), ufw (SSH port auto-detected, 80, 443; rest denied), fail2ban sshd jail, unattended security upgrades, MOTD banner.
- 2 GB `/swapfile` if RAM < 3 GB and no swap (npm/tsc/vite builds OOM otherwise).

## The `sunsea` command

Run as root or via sudo (non-root invocations re-run themselves with sudo).

| Command | What it does |
|---|---|
| `sunsea` (no arguments) | Interactive menu: status/doctor, users, admin credentials, SMTP, image storage, domain/TLS, backups, logs viewer, update/rollback, remote access, services, support bundle, firewall |
| `sunsea users list\|roles\|add\|passwd\|role\|set\|disable\|enable\|delete` | ERP accounts via `deploy/sunsea-admin.cjs`. Prompts when interactive; `--password-stdin` for scripts; passwords are generated if omitted. The last active administrator can never be disabled, deleted or demoted |
| `sunsea smtp [show\|set]`, `sunsea imagekit [show\|local\|set]` | Edit `backend.env` and restart. `imagekit local` switches storage back to local disk |
| `sunsea migrate-images [--apply] [--all-remote]` | Copy ImageKit images to local storage (dry run by default; `--apply` takes a backup first) |
| `sunsea tls [status\|get <domain> <email>\|renew]` | Let's Encrypt management |
| `sunsea ssh-key list\|add\|remove`, `sunsea tailscale [status\|ip\|up <key>]`, `sunsea firewall [show\|open\|close <port>]` | Remote access and ufw; refuses to close the SSH port or remove the last key when password login is off |
| `sunsea status` | Services, ports, URL, version, uptime, disk/mem, last backup |
| `sunsea doctor [--quiet]` | pass/warn/fail checklist with a fix hint per failure; exit 1 on any fail |
| `sunsea logs [backend\|nginx\|db\|install\|health\|all] [-f] [-n N]` | Tail logs |
| `sunsea restart\|start\|stop [backend\|nginx\|db\|all]` | Service control |
| `sunsea update [--branch X] [--ref SHA] [--force]` | Backup, fetch, rebuild, db push (safe), restart, health check. **Auto-rollback** on failure |
| `sunsea rollback` | Back to the commit recorded before the last update |
| `sunsea backup` / `backups` / `restore <file>` | pg_dump -Fc + uploads tar; restore asks for confirmation and takes a safety backup first |
| `sunsea migrate-from [--url-stdin] [--uploads <dir\|tar.gz>] [--dry-run] [-y]` | Replace this server's data with another SUNSEA PostgreSQL database (Neon, another server). See [Migrating data](#migrating-data-from-another-sunsea-database) |
| `sunsea env [show\|edit]` | `show` masks secrets; `edit` opens `$EDITOR` then restarts the backend |
| `sunsea set-url <url>` | Change the public URL: updates env + nginx, rebuilds the frontend. The URL is used for email links and CORS; the web app itself uses same-origin URLs |
| `sunsea db-shell` | `psql` as the app user |
| `sunsea db-push [--accept-data-loss]` | Apply Prisma schema (backup first) |
| `sunsea reset-admin-password [user]` | New random password for the ERP admin (table `admins`); prints it, signs out its sessions |
| `sunsea support-bundle` | Redacted `.tar.gz` in `/tmp` for remote support; prints an `scp` hint |

## Migrating data from another SUNSEA database

Use this to move a SUNSEA installation (for example the Neon cloud database the app used to run on, or
another SUNSEA server) onto a server set up by this installer. **It replaces all data on this server** with
the source's data, including logins: afterwards the source's users and passwords apply and the local admin
account is gone (forgot it? `sunsea reset-admin-password`).

The connection URL is a secret, so it is never passed as an argument: give it through the environment
(`sudo -E` keeps it), on stdin (`--url-stdin`), or type it at the silent prompt.

```bash
# 1. check the connection and see what is there (changes nothing)
SUNSEA_SOURCE_DATABASE_URL='postgresql://user:pass@ep-xxx.neon.tech/neondb?sslmode=require' \
  sudo -E sunsea migrate-from --dry-run

# 2. migrate (asks for confirmation; add -y to skip it)
SUNSEA_SOURCE_DATABASE_URL='postgresql://user:pass@ep-xxx.neon.tech/neondb?sslmode=require' \
  sudo -E sunsea migrate-from
```

What it does: connects and verifies it is a SUNSEA database, installs matching PostgreSQL client tools from
the official PGDG apt repository if the source server is newer than the local `pg_dump` (Neon runs 16/17,
Debian 12 ships 15), takes a **safety backup**, dumps the source (kept as
`/var/backups/sunsea/migrate-source-<time>.dump`), stops the backend, restores everything in one transaction
(on any error nothing changes), applies the current schema (`prisma db push`), starts the backend and prints
row counts. Cloud databases need TLS (`?sslmode=require`) and may need this server's public IP added to the
source's IP allow-list.

- **Images.** Images saved as ImageKit URLs keep working. Images stored on the old server's disk
  (`/uploads/...`) must be copied: pass `--uploads <dir|.tar.gz>` (the old server's uploads directory, e.g.
  `rsync -a olduser@oldhost:/path/to/uploads/ /tmp/uploads/` first, or a tarball of it) or rsync them into
  `/var/lib/sunsea/uploads` yourself and run `chown -R sunsea:sunsea` on it. Existing local files are never deleted.
- **WhatsApp tokens** are encrypted with the old server's `JWT_ACCESS_SECRET`. Either re-enter them in the app, or
  also set `SUNSEA_SOURCE_JWT_SECRET=<old secret>` (min. 32 characters) for the migration: it is written to
  `backend.env` (all users are logged out once).
- **Undo.** `sunsea restore <safety backup>`; the path is printed at the end (`sunsea backups` lists it).
- If the schema update reports possible data loss the data stays as migrated, the backend is started and you are
  told to review it and run `sunsea db-push --accept-data-loss` (or restore the safety backup).

On a **first install** the installer can do it for you: answer yes to "Bring existing data?" in the wizard, or
non-interactively

```bash
export SUNSEA_SOURCE_DATABASE_URL='postgresql://user:pass@ep-xxx.neon.tech/neondb?sslmode=require'
# optional: export SUNSEA_SOURCE_JWT_SECRET='<old JWT_ACCESS_SECRET>'
sudo -E bash install.sh --domain erp.example.com --email you@example.com -y --migrate-from-env --migrate-uploads /root/old-uploads.tar.gz
```

A failed migration does not fail the installation (the fresh server stays usable); the installer prints the
`sunsea migrate-from` command to retry.

## Remote access for support (choose at least one)

1. **Tailscale (recommended behind client NAT/firewalls)** - no inbound ports needed.
   Create a reusable-or-one-off auth key at <https://login.tailscale.com/admin/settings/keys>, then
   `--tailscale-authkey tskey-...`. Connect with `ssh sunsea-admin@sunsea-<hostname>` (or `tailscale ssh`). Tag the node / set ACLs in your tailnet.
2. **SSH keys** - `--ssh-key "ssh-ed25519 AAAA..."` or `--ssh-key-url https://github.com/<you>.keys`. Needs the server's SSH port reachable (port-forward at the client site).
   Add `--harden-ssh` once you have confirmed key login works in a second terminal (re-run the installer with the same flags plus `--harden-ssh`).
3. Without either, support is only possible through someone on site: run `sunsea support-bundle` and send the file.

## Troubleshooting playbook

Start with `sudo sunsea doctor`; every failure prints a `fix:` line. Then:

| Symptom | Diagnose | Usual cause / fix |
|---|---|---|
| Site down / 502 from nginx | `sunsea doctor`; `sunsea logs backend -n 100` | Backend crashed: bad `.env` (`sunsea env edit`), DB down (`sunsea restart db`), out of memory (`dmesg \| grep -i oom`) |
| Backend crash-loops | `systemctl status sunsea-backend`; `journalctl -u sunsea-backend -n 200` | `JWT_ACCESS_SECRET` missing/<32 chars, `DATABASE_URL` wrong, schema missing (`sunsea db-push`) |
| Login/images/WebSocket broken after moving to a new domain/IP (or opened via a NAT public IP) | `grep VITE_ /opt/sunsea/app/frontend/.env.production`; DevTools network tab | Installs before same-origin builds baked an absolute URL (the LAN IP behind NAT): `sunsea update` or `sunsea set-url http://<public-ip>` rebuilds with relative URLs |
| `update` failed | Read its output; it already rolled back and says so | Fix cause, retry; `sunsea logs install`; `sunsea rollback` if you want the old version manually |
| `db push` refused (data loss) | `sunsea backups`, review output | After checking the backup: `sunsea db-push --accept-data-loss` |
| HTTPS certificate failed/expiring | `sunsea doctor`; `certbot renew --dry-run`; `systemctl status certbot.timer` | DNS A record not pointing here, port 80 blocked; re-run installer with same `--domain/--email` |
| PDF generation fails | `ls -l /usr/bin/chromium`; `sunsea logs backend \| grep -i puppeteer` | Chromium missing, out of RAM/swap (`sunsea status`) |
| Disk almost full | `df -h`; `du -xh / --max-depth=2 \| sort -h \| tail`; `sunsea backups` | Lower `--backup-keep`, `journalctl --vacuum-size=200M`, `apt-get clean` |
| Locked out of SSH | Console access; `fail2ban-client status sshd` | `fail2ban-client unban <ip>`; check `/etc/ssh/sshd_config.d/00-sunsea-hardening.conf` |
| Forgot the ERP admin password | `sunsea reset-admin-password` | Prints a new one |
| Need help from the developer | `sunsea support-bundle` | Secrets are redacted (keys matching SECRET/PASS/KEY/TOKEN, DB password). Review before sending; journals may contain business data |

## File locations

| Path | Purpose |
|---|---|
| `/opt/sunsea/app` | Git checkout (backend/, frontend/, deploy/). `frontend/dist` is served by nginx |
| `/etc/sunsea/backend.env` | Backend environment (640 root:sunsea); `backend/.env` is a symlink to it |
| `/etc/sunsea/install.conf` | Installer choices (domain, URL, branch, TLS mode, ...) read by `sunsea` |
| `/etc/sunsea/git-credentials` | Git token for private repos (600, only if `--git-token` used) |
| `/etc/sunsea/tls/` | Self-signed certificate (`--self-signed`) |
| `/var/lib/sunsea/uploads` | Uploaded images/files (`UPLOAD_DIR`; `backend/uploads` symlinks here; survives updates; served by nginx) |
| `/opt/sunsea/app/deploy/sunsea-admin.cjs` | Account-management helper used by the CLI/installer |
| `/var/lib/sunsea/previous-commit` | Commit used by `sunsea rollback` |
| `/var/backups/sunsea` | `sunsea-db-<ts>.dump` and `sunsea-uploads-<ts>.tar.gz` |
| `/root/sunsea-credentials.txt` | Initial credentials (600) |
| `/var/log/sunsea-install.log` | Installer log (timestamped) |
| `/var/log/nginx/sunsea.{access,error}.log` | nginx logs for the site |
| `journalctl -u sunsea-backend` / `-t sunsea-health` | Backend log / watchdog history |
| `/etc/nginx/sites-available/sunsea`, `/etc/nginx/snippets/sunsea-app.conf` | nginx site (certbot edits it) and the shared, installer-managed config |
| `/etc/systemd/system/sunsea-*.{service,timer}` | Service and timers |
| `/usr/local/bin/sunsea` | This CLI (from `deploy/sunsea`) |

Account model (for reference): the bootstrapped super admin lives in the `admins` table; normal users are in `users`
(each linked to an `employees` row) with roles from the `roles` table. Only `ROLE_ADMIN` is seeded - other roles are created in
the app (Settings > Roles), so `sunsea users add` lists whatever roles exist. An email row saved in the app's email settings
overrides the SMTP values in `backend.env`.

Notes: keep `JWT_ACCESS_SECRET` forever (it also derives the key protecting stored WhatsApp tokens). Optional
integrations (ImageKit, SMTP) are commented placeholders in `backend.env`; fill them with `sunsea env edit`.
