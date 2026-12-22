#!/bin/bash
set -euo pipefail
export PATH="/usr/lib/postgresql/17/bin:$PATH"
export PGDATA=/tmp/portfolio-pg
export PGHOST=127.0.0.1
export PGUSER=node
export DB_CONNECTION=pgsql DB_HOST=127.0.0.1 DB_DATABASE=postgres DB_USERNAME=node
export DATABASE_URL=postgresql://node@127.0.0.1/postgres
export SESSION_DRIVER=array CACHE_STORE=array LOG_CHANNEL=stderr
export REDIS_URL=redis://127.0.0.1:6379
export APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"

if [[ ! -f "$PGDATA/PG_VERSION" ]]; then
  initdb --auth=trust --encoding=UTF8 --locale=C >/dev/null
fi
pg_ctl -o "-k /tmp -h 127.0.0.1 -c shared_buffers=16MB -c max_connections=20" -w start
psql -d postgres -v ON_ERROR_STOP=1 -f /srv/schema.sql
redis-server --bind 127.0.0.1 --save "" --maxmemory 16mb --maxmemory-policy allkeys-lru &
until redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
(cd /srv/rx && HOST=127.0.0.1 PORT=3333 node server.js) &
/srv/venv/bin/uvicorn main:app --app-dir /srv/tiss --host 127.0.0.1 --port 8000 &
PHP_CLI_SERVER_WORKERS=2 php -S 127.0.0.1:8080 -t /site /srv/app/router.php &
node - <<'JS'
const { setTimeout: pause } = require('node:timers/promises')
async function ready(url) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(url, {signal: AbortSignal.timeout(1000)})
      if (response.ok) return
    } catch {}
    await pause(500)
  }
  throw new Error('Service failed to start: ' + url)
}
Promise.all([
  ready('http://127.0.0.1:8080/api/agenda/00000000-0000-4000-8000-000000000000'),
  ready('http://127.0.0.1:8000/openapi.json'),
  ready('http://127.0.0.1:3333/health'),
]).catch(error => { console.error(error); process.exitCode = 1 })
JS
nginx -c /srv/deploy/nginx.conf -g 'daemon off;' &
wait -n
exit 1
