-- Цепочка последствий: что зависит от задачи (прямо и через других).
-- Параметры: проект и задача, сдвиг которой оцениваем.
-- level — расстояние по цепочке; compressible показывает, можно ли поджать срок задачи.
WITH RECURSIVE params AS (
    SELECT 'Наука и технологии 2026'::text AS project_name,
           'Разработка и запуск сайта'::text AS task_title
),
root AS (
    SELECT t.id
    FROM params p
    JOIN projects pr ON pr.name = p.project_name
    JOIN tasks t     ON t.project_id = pr.id AND t.title = p.task_title
),
chain (id, level) AS (
    SELECT d.successor_id, 1
    FROM task_dependencies d JOIN root r ON d.predecessor_id = r.id
  UNION
    SELECT d.successor_id, c.level + 1
    FROM task_dependencies d JOIN chain c ON d.predecessor_id = c.id
)
SELECT min(c.level)                                                    AS level,
       t.title                                                         AS affected_task,
       u.full_name                                                     AS assignee,
       t.start_date,
       t.end_date,
       CASE WHEN t.is_fixed_duration THEN 'нельзя сжать' ELSE 'можно поджать' END AS compressible,
       t.is_milestone                                                  AS is_milestone
FROM chain c
JOIN tasks t      ON t.id = c.id
LEFT JOIN users u ON u.id = t.assignee_id
GROUP BY t.id, u.full_name
ORDER BY min(c.level), t.start_date;
