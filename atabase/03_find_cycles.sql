-- Поиск циклов в графе зависимостей. В штатной работе пусто: цикл не пропустит триггер.
-- Нужен для аудита данных (например, после импорта) — см. tests/cycle_detection.sql.
WITH RECURSIVE walk (origin, cur, path, closed) AS (
    SELECT d.predecessor_id, d.successor_id,
           ARRAY[d.predecessor_id, d.successor_id],
           d.successor_id = d.predecessor_id
    FROM task_dependencies d
  UNION ALL
    SELECT w.origin, d.successor_id, w.path || d.successor_id,
           d.successor_id = w.origin OR d.successor_id = ANY (w.path)
    FROM walk w
    JOIN task_dependencies d ON d.predecessor_id = w.cur
    WHERE NOT w.closed
)
SELECT path AS cycle_task_ids
FROM walk
WHERE closed
  AND cur = origin
  AND origin = (SELECT min(x) FROM unnest(path) AS x);   -- каждый цикл один раз
