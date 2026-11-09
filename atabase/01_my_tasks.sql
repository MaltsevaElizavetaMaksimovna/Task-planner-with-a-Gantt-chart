-- Экран «Мои задачи»: все незавершённые задачи пользователя по всем проектам.
-- Параметры: почта пользователя и «сегодня» (на макете сегодня 29.06.2026).
WITH params AS (
    SELECT 'af@univ.example'::text AS user_email,
           DATE '2026-06-29'       AS today
)
SELECT pr.name                       AS project,
       t.title                       AS task,
       t.status,
       t.start_date,
       t.end_date,
       t.end_date - p.today          AS days_left,
       t.end_date < p.today          AS overdue,
       t.is_fixed_duration           AS locked,
       (SELECT string_agg(pt.title, ', ' ORDER BY pt.end_date)
          FROM task_dependencies d
          JOIN tasks pt ON pt.id = d.predecessor_id
         WHERE d.successor_id = t.id AND pt.status <> 'done') AS waiting_for
FROM params p
JOIN users u     ON u.email = p.user_email
JOIN tasks t     ON t.assignee_id = u.id
JOIN projects pr ON pr.id = t.project_id
WHERE t.status <> 'done' AND NOT t.is_group
ORDER BY t.end_date, pr.name;
