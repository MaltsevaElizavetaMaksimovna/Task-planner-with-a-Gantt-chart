-- Проверка поиска циклов: отключаем защитный триггер, вносим цикл, ищем, откатываем.
\set ON_ERROR_STOP on
BEGIN;

ALTER TABLE task_dependencies DISABLE TRIGGER task_dependencies_trg;

INSERT INTO task_dependencies (predecessor_id, successor_id)
SELECT a.id, b.id
FROM tasks a, tasks b
WHERE a.title = 'День конференции' AND b.title = 'Концепция и программа';

\echo '--- найденные циклы (ожидается один, с ID задач) ---'
\i queries/03_find_cycles.sql

ROLLBACK;

\echo '--- после отката (ожидается 0 строк) ---'
\i queries/03_find_cycles.sql
