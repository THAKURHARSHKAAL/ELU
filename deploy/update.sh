#!/bin/bash
# Runs on the AWS server as root, straight from the archive (see README.md). Starts the code in release/elu.tgz with the settings in the /elu/env parameter.
set -euo pipefail
set -a; . /etc/elu.conf; set +a
export PATH="$PATH:/snap/bin"
mountpoint -q /srv/elu || { echo "The data disk isn't mounted"; exit 1; }
new=$(mktemp -d /opt/elu-new.XXXX)
trap 'rm -rf "$new"' EXIT
aws s3 cp --only-show-errors "s3://$BUCKET/release/elu.tgz" - | tar xz -C "$new"
(umask 077; aws ssm get-parameter --name /elu/env --with-decryption --query Parameter.Value --output text > "$new/.env")
cd "$new"
compose() { docker compose -p elu -f docker-compose.yml -f deploy/compose.aws.yml "$@"; }
compose build # the running app stays up if this fails
rm -rf /opt/elu.old; [ ! -d /opt/elu ] || mv /opt/elu /opt/elu.old
mv "$new" /opt/elu; cd /opt/elu
compose up -d --remove-orphans
docker image prune -f > /dev/null
cat > /etc/cron.d/elu-backup <<'CRON'
30 21 * * * root . /etc/elu.conf; export AWS_DEFAULT_REGION; /snap/bin/aws s3 cp --only-show-errors --recursive --exclude '*.part' /srv/elu/data/backups "s3://$BUCKET/backups/" 2>&1 | logger -t elu-backup
CRON
for i in $(seq 30); do compose exec -T app node -e "fetch('http://localhost:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" && { echo "ELU is running"; exit 0; }; sleep 2; done
compose logs --tail 40 app; exit 1
