#!/usr/bin/env bash
# Создаёт базу, применяет миграции, заливает демо-данные и гоняет проверки.
# Использование: ./setup.sh [имя_базы]   (подключение — стандартные переменные PGHOST/PGUSER/PGPASSWORD)
set -euo pipefail
cd "$(dirname "$0")"
DB="${1:-folio}"

dropdb --if-exists "$DB"
createdb "$DB"

for f in migrations/*.sql seed/*.sql; do
    echo ">> $f"
    psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done

echo ">> tests/smoke.sql"
psql -q -d "$DB" -f tests/smoke.sql
echo ">> tests/cycle_detection.sql"
psql -q -d "$DB" -f tests/cycle_detection.sql
echo "Готово: база $DB собрана, проверки пройдены."
