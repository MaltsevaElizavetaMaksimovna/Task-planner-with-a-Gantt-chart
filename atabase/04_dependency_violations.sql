-- Проверка согласованности дат: зависимости, которые нарушены текущим расписанием.
-- FS: старт последователя не раньше следующего рабочего дня после конца предшественника (+ лаг).
-- SS: старт не раньше старта предшественника (+ лаг). FF/SF — по концу последователя.
SELECT pt.title AS predecessor,
       st.title AS successor,
       d.dep_type,
       d.lag_days,
       r.required_date,
       r.actual_date
FROM task_dependencies d
JOIN tasks pt ON pt.id = d.predecessor_id
JOIN tasks st ON st.id = d.successor_id
CROSS JOIN LATERAL (
    SELECT CASE d.dep_type
               WHEN 'FS' THEN shift_workdays(next_workday(pt.end_date), d.lag_days)
               WHEN 'SS' THEN shift_workdays(pt.start_date, d.lag_days)
               WHEN 'FF' THEN shift_workdays(pt.end_date,   d.lag_days)
               WHEN 'SF' THEN shift_workdays(pt.start_date, d.lag_days)
           END AS required_date,
           CASE WHEN d.dep_type IN ('FS', 'SS') THEN st.start_date ELSE st.end_date END AS actual_date
) r
WHERE r.actual_date < r.required_date;
