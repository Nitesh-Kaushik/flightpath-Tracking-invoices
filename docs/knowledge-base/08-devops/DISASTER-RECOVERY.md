# Disaster Recovery Plan

## Scenarios

| Scenario | RTO target | RPO target | Procedure |
|----------|------------|------------|-----------|
| API container crash | 5 min | 0 | `docker compose up -d flipkart-api` |
| VPS reboot | 15 min | 0 | Docker restart policy `unless-stopped` |
| Postgres corruption | 2 hr | Last backup | Restore from pg_dump |
| Full VPS loss | 24 hr | Last backup | New VPS + restore volume + redeploy tar |
| ENCRYPTION_KEY loss | N/A | N/A | **Unrecoverable** card/password ciphertext |

## DR steps — full VPS loss

1. Provision new server, install Docker
2. Restore `/opt/platform/.env` from secure backup
3. Restore postgres volume or SQL dump
4. Clone/deploy platform compose + flipkart project
5. Run `deploy-to-vps.ps1` with latest code
6. Verify DNS still points to new IP
7. Smoke test login + checkout queue

## Communication

- Notify operators of maintenance window
- Document incident in post-mortem (link ADR if architecture change needed)

## Prevention

- Daily backups off-VPS (S3/FTP)
- Monitor disk space on postgres volume
- Document ENCRYPTION_KEY in secure vault
