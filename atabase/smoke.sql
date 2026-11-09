-- Проверки: ограничения базы и целостность демо-данных. Любая ошибка = FAIL.
\set ON_ERROR_STOP on

CREATE FUNCTION pg_temp.tid(p_project text, p_title text) RETURNS bigint
LANGUAGE sql AS $$
    SELECT t.id FROM tasks t JOIN projects p ON p.id = t.project_id
    WHERE p.name = p_project AND t.title = p_title
$$;

-- Помощник: выполнить SQL и убедиться, что он ОТКЛОНЁН базой
CREATE FUNCTION pg_temp.must_fail(p_name text, p_sql text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE rejected boolean := false;
BEGIN
    BEGIN
        EXECUTE p_sql;
    EXCEPTION WHEN OTHERS THEN
        rejected := true;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'FAIL: % — база пропустила запрещённое', p_name;
    END IF;
    RAISE NOTICE 'ok: %', p_name;
END;
$$;

CREATE FUNCTION pg_temp.must_equal(p_name text, p_actual bigint, p_expected bigint) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    IF p_actual IS DISTINCT FROM p_expected THEN
        RAISE EXCEPTION 'FAIL: % — получено %, ожидалось %', p_name, p_actual, p_expected;
    END IF;
    RAISE NOTICE 'ok: % (%)', p_name, p_actual;
END;
$$;

-- Ограничения
SELECT pg_temp.must_fail('зависимость задачи на саму себя',
    format('INSERT INTO task_dependencies(predecessor_id, successor_id) VALUES (%1$s, %1$s)',
           pg_temp.tid('Наука и технологии 2026', 'Приём статей')));

SELECT pg_temp.must_fail('цикл: День конференции -> Концепция',
    format('INSERT INTO task_dependencies(predecessor_id, successor_id) VALUES (%s, %s)',
           pg_temp.tid('Наука и технологии 2026', 'День конференции'),
           pg_temp.tid('Наука и технологии 2026', 'Концепция и программа')));

SELECT pg_temp.must_fail('дубликат зависимости',
    format('INSERT INTO task_dependencies(predecessor_id, successor_id) VALUES (%s, %s)',
           pg_temp.tid('Наука и технологии 2026', 'Приём статей'),
           pg_temp.tid('Наука и технологии 2026', 'Рецензирование и отбор статей')));

SELECT pg_temp.must_fail('зависимость между проектами',
    format('INSERT INTO task_dependencies(predecessor_id, successor_id) VALUES (%s, %s)',
           pg_temp.tid('Сайт университета', 'Аудит контента сайта'),
           pg_temp.tid('Научный симпозиум', 'Бронирование зала')));

SELECT pg_temp.must_fail('родитель не группа',
    format('INSERT INTO tasks(project_id, parent_id, title, created_by)
            SELECT project_id, id, ''x'', created_by FROM tasks WHERE id = %s',
           pg_temp.tid('Наука и технологии 2026', 'Приём статей')));

SELECT pg_temp.must_fail('родитель из другого проекта',
    format('INSERT INTO tasks(project_id, parent_id, title, created_by)
            SELECT p.id, %s, ''x'', 1 FROM projects p WHERE p.name = ''Сайт университета''',
           (SELECT id FROM tasks WHERE title = 'Подготовка конференции')));

SELECT pg_temp.must_fail('статус done при прогрессе < 100',
    format('UPDATE tasks SET status = ''done'' WHERE id = %s',
           pg_temp.tid('Наука и технологии 2026', 'Приём статей')));

SELECT pg_temp.must_fail('веха с длительностью > 0',
    format('UPDATE tasks SET duration_days = 3 WHERE id = %s',
           pg_temp.tid('Наука и технологии 2026', 'День конференции')));

SELECT pg_temp.must_fail('прогресс > 100',
    format('UPDATE tasks SET progress = 120 WHERE id = %s',
           pg_temp.tid('Наука и технологии 2026', 'Приём статей')));

-- Демо-данные
SELECT pg_temp.must_equal('задач в проекте конференции',
    (SELECT count(*) FROM tasks t JOIN projects p ON p.id = t.project_id WHERE p.name = 'Наука и технологии 2026'), 25);
SELECT pg_temp.must_equal('выполнено задач (не групп)',
    (SELECT count(*) FROM tasks t JOIN projects p ON p.id = t.project_id
      WHERE p.name = 'Наука и технологии 2026' AND t.status = 'done' AND NOT t.is_group), 6);
SELECT pg_temp.must_equal('задач с замком срока',
    (SELECT count(*) FROM tasks t JOIN projects p ON p.id = t.project_id
      WHERE p.name = 'Наука и технологии 2026' AND t.is_fixed_duration), 4);
SELECT pg_temp.must_equal('зависимостей всего', (SELECT count(*) FROM task_dependencies), 24);
SELECT pg_temp.must_equal('«Мои задачи» у А. Фадеева',
    (SELECT count(*) FROM tasks t JOIN users u ON u.id = t.assignee_id
      WHERE u.email = 'af@univ.example' AND t.status <> 'done' AND NOT t.is_group), 6);
SELECT pg_temp.must_equal('конец проекта = дата конференции',
    (SELECT count(*) FROM tasks t JOIN projects p ON p.id = t.project_id
      WHERE p.name = 'Наука и технологии 2026' AND t.is_milestone AND t.end_date = p.deadline_date), 1);
SELECT pg_temp.must_equal('нарушений зависимостей в датах', (SELECT count(*) FROM (
    SELECT 1 FROM task_dependencies d
    JOIN tasks pt ON pt.id = d.predecessor_id
    JOIN tasks st ON st.id = d.successor_id
    WHERE (d.dep_type = 'FS' AND st.start_date < shift_workdays(next_workday(pt.end_date), d.lag_days))
       OR (d.dep_type = 'SS' AND st.start_date < shift_workdays(pt.start_date, d.lag_days))
) v), 0);
