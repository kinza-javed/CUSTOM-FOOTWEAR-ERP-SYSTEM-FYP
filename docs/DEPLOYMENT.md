# Deployment guide

## 1. Server requirements

- Linux server or VPS with Docker Engine 24+ and the Docker Compose plugin
- 2 vCPU, 2 GB RAM, 20 GB disk is enough for one company
- A domain name pointing to the server (for HTTPS)

## 2. First deployment

```bash
git clone <your repository URL> footwear-erp
cd footwear-erp/Website
cp .env.example .env
```

Edit `.env`:

| Variable | Value |
|---|---|
| `DJANGO_SECRET_KEY` | Output of `python -c "import secrets; print(secrets.token_urlsafe(64))"` |
| `DJANGO_ALLOWED_HOSTS` | Your domain, e.g. `erp.example.com` |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | `https://erp.example.com` |
| `DJANGO_HTTPS` | `True` once HTTPS is configured (step 3) |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database name, user and a long random password |

```bash
docker compose up -d --build
docker compose exec backend python manage.py createsuperuser
```

Open `http://<server>/`, sign in, go to **Settings** and enter the company details and the SAR → PKR rate.

The backend container applies database migrations and collects static files every time it starts.
PostgreSQL is not published to the internet; only nginx listens on port 80. Each service has a health check, and
nginx starts only after the API and web app report healthy (`docker compose ps` shows the state).

To verify a new server end to end, run the web test suite through nginx with the test-only override
`docker-compose.e2e.yml` (raises the sign-in rate limit) on a throw-away database — see docs/TESTING.md.
Never use that override in production.

## 3. HTTPS (required for real use)

Terminate TLS in nginx (for example with a certificate from Let's Encrypt):

1. Obtain a certificate for your domain (e.g. `certbot certonly --standalone -d erp.example.com` before starting nginx).
2. Mount the certificate folder into the `nginx` service and add a `listen 443 ssl` server block with
   `ssl_certificate` / `ssl_certificate_key`, keeping the same `location` blocks; redirect port 80 to 443.
3. Set `DJANGO_HTTPS=True` in `.env` and run `docker compose up -d`.

With `DJANGO_HTTPS=True` Django enables HSTS, secure cookies and HTTPS redirects.

## 4. Updates

```bash
git pull
docker compose up -d --build
```

## 5. Backups

```bash
# Database
docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > backup_$(date +%F).sql.gz
# Uploaded images
docker run --rm -v footwear-erp_media_files:/data -v "$PWD":/backup alpine tar czf /backup/media_$(date +%F).tgz -C /data .
```

Restore: `gunzip -c backup.sql.gz | docker compose exec -T db psql -U "$POSTGRES_USER" "$POSTGRES_DB"`.
Keep at least one copy off the server and test a restore regularly.

## 6. Mobile app against the server

Set `EXPO_PUBLIC_API_URL=https://erp.example.com/api/v1` in `Mobile/.env` before building, or enter that address on the
app's sign-in screen. See `Mobile/README.md` for building an APK/AAB with EAS. Production builds accept only
`https://` addresses; the `preview` test build also accepts `http://` on the local network.

## 7. Operations checklist

- [ ] `DJANGO_SECRET_KEY` and database password are long, random and stored only in `.env`
- [ ] HTTPS enabled and `DJANGO_HTTPS=True`
- [ ] Daily database backup scheduled and a restore tested
- [ ] Only OWNER/ADMIN accounts created for people who run the business
- [ ] SAR → PKR exchange rate reviewed whenever it changes materially
