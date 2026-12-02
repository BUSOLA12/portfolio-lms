# Server deployment

Scripts that run portfolio-lms on one plain Ubuntu 24.04 server: PostgreSQL,
the Express API, the Next.js web app, and Caddy in front for HTTPS. Nothing
here is tied to one provider. The first host is an Oracle Cloud Always Free
VM; the same scripts provision any other Ubuntu server when we move.

| File                          | Runs on       | Does                                                      |
| ----------------------------- | ------------- | --------------------------------------------------------- |
| `setup.sh`                    | the server    | One-time provisioning. Safe to re-run.                    |
| `deploy.sh`                   | the server    | Pull, install, build, migrate, restart. `sudo lms-deploy` |
| `backup.sh`                   | the server    | Nightly `pg_dump`, 14 days kept. `sudo lms-backup`        |
| `pull-backup.sh`              | your computer | Copies the latest backup off the server.                  |
| `templates/*.service, .timer` | the server    | systemd units for the API, web app and backups.           |
| `templates/api.env, web.env`  | the server    | Environment files, filled once with fresh secrets.        |
| `templates/Caddyfile`         | the server    | HTTPS and routing for the three hostnames.                |

## Layout on the server

```
/srv/portfolio-lms           the repository, owned by the `lms` user
/etc/portfolio-lms/api.env   API secrets and settings (root:lms, 640)
/etc/portfolio-lms/web.env   web app settings
/var/backups/portfolio-lms   nightly database dumps (root only)
```

The API listens on port 4000 and the web app on 3000, both reachable only
through Caddy, which answers on 80 and 443.

## First-time setup

1. Create an Ubuntu 24.04 server with a public IP, and allow inbound TCP 80
   and 443 in the provider's firewall. On Oracle: the subnet's security list.
2. Copy this folder to the server and run the setup script:

   ```
   scp -i ~/.ssh/oracle-greenatetech.key -r deploy ubuntu@<server-ip>:~/
   ssh -i ~/.ssh/oracle-greenatetech.key ubuntu@<server-ip>
   sudo DOMAIN=greenatetech.com bash ~/deploy/setup.sh
   ```

3. Fill in `EMAIL_API_KEY` in `/etc/portfolio-lms/api.env`, then
   `sudo systemctl restart lms-api`.
4. Point the DNS A records for `greenatetech.com`, `www.greenatetech.com` and
   `api.greenatetech.com` at the server's IP. Caddy issues the certificates
   itself once they resolve. Keep the records' TTL short (300 seconds), so a
   later move takes minutes.

## Deploying an update

Push to `main`, then on the server:

```
sudo lms-deploy
```

A failed migration stops the deploy before the services restart, so new code
never runs against an unmigrated database.

## Backups

The `lms-backup` timer dumps the database at 02:30 server time (UTC) and keeps
14 days on the server. A copy on the server does not survive losing the
server, so copy it off regularly from your own computer:

```
bash deploy/pull-backup.sh <server-ip>
```

Backups land in `~/portfolio-lms-backups`; the newest 30 are kept. Restore on
any Postgres with:

```
sudo -u postgres pg_restore --clean --if-exists -d portfolio_lms <file>.dump
```

## Moving to another server

1. Run `setup.sh` on the new server.
2. Copy the old `/etc/portfolio-lms/api.env` across, replacing the new one, so
   the secrets carry over and existing auth sessions and emailed links stay
   valid. Keep the new server's `DATABASE_URL` line.
3. Restore the latest backup, then `sudo lms-deploy`.
4. Switch the DNS records to the new IP.

## Useful commands

```
sudo systemctl status lms-api lms-web caddy
sudo journalctl -u lms-api -f          # live API logs
sudo journalctl -u lms-web -n 100      # recent web app logs
systemctl list-timers lms-backup       # when the next backup runs
```
