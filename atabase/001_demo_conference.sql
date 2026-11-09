-- Демо-данные по макету: конференция «Наука и технологии 2026» (25 задач) и два соседних проекта.
-- Имена, почты и часть задач (помимо видимых на макете) придуманы для демонстрации.
-- Даты согласованы так, чтобы ни одна зависимость не нарушалась и вёрстка укладывалась в 20 рабочих дней.

BEGIN;

INSERT INTO users (email, full_name) VALUES
    ('af@univ.example', 'А. Фадеев'),
    ('ek@univ.example', 'Е. Ковалёва'),
    ('dm@univ.example', 'Д. Миронов'),
    ('ms@univ.example', 'М. Смирнова'),
    ('nk@univ.example', 'Н. Крылов');

INSERT INTO workspaces (name, plan) VALUES ('Университет', 'pro');

INSERT INTO projects (workspace_id, name, description, deadline_date, created_by)
SELECT w.id, v.name, v.descr, v.deadline::date, u.id
FROM workspaces w
CROSS JOIN users u
CROSS JOIN (VALUES
    ('Наука и технологии 2026', 'Ежегодная студенческая конференция', '2026-09-25'),
    ('Сайт университета',       'Обновление корпоративного сайта',     NULL),
    ('Научный симпозиум',       'Осенний симпозиум кафедры',           NULL)
) AS v(name, descr, deadline)
WHERE w.name = 'Университет' AND u.email = 'af@univ.example';

INSERT INTO project_members (project_id, user_id, role)
SELECT p.id, u.id, v.role::project_role
FROM (VALUES
    ('Наука и технологии 2026', 'af@univ.example', 'manager'),
    ('Наука и технологии 2026', 'ek@univ.example', 'member'),
    ('Наука и технологии 2026', 'dm@univ.example', 'member'),
    ('Наука и технологии 2026', 'ms@univ.example', 'member'),
    ('Наука и технологии 2026', 'nk@univ.example', 'member'),
    ('Сайт университета',       'ms@univ.example', 'manager'),
    ('Сайт университета',       'af@univ.example', 'member'),
    ('Сайт университета',       'ek@univ.example', 'member'),
    ('Сайт университета',       'dm@univ.example', 'member'),
    ('Научный симпозиум',       'ek@univ.example', 'manager'),
    ('Научный симпозиум',       'af@univ.example', 'member'),
    ('Научный симпозиум',       'ms@univ.example', 'member')
) AS v(project, email, role)
JOIN projects p ON p.name = v.project
JOIN users u    ON u.email = v.email;

-- Группы задач (даты и прогресс посчитаем после вставки дочерних)
INSERT INTO tasks (project_id, title, is_group, assignee_id, created_by, sort_order)
SELECT p.id, v.title, true, u.id, u.id, v.sort
FROM (VALUES
    ('Подготовка конференции',          'af@univ.example', 10),
    ('Продвижение и регистрация',       'ms@univ.example', 20),
    ('Сборник и финальная подготовка',  'af@univ.example', 30),
    ('Площадка и логистика',            'ek@univ.example', 40)
) AS v(title, email, sort)
JOIN projects p ON p.name = 'Наука и технологии 2026'
JOIN users u    ON u.email = v.email;

-- Обычные задачи, вехи
INSERT INTO tasks (project_id, parent_id, title, assignee_id, created_by,
                   is_fixed_duration, is_milestone, status, progress,
                   start_date, duration_days, end_date, sort_order)
SELECT p.id, g.id, v.title, a.id, c.id,
       v.locked, v.milestone, v.status::task_status, v.progress,
       v.start::date, v.dur, add_workdays(v.start::date, v.dur), v.sort
FROM (VALUES
    -- проект, группа, название, исполнитель, замок, веха, статус, прогресс, начало, дней, порядок
    ('Наука и технологии 2026','Подготовка конференции','Концепция и программа',               'af@univ.example', false,false,'done',       100,'2026-06-01', 5, 11),
    ('Наука и технологии 2026','Подготовка конференции','Формирование оргкомитета',            'af@univ.example', false,false,'done',       100,'2026-06-01', 5, 12),
    ('Наука и технологии 2026','Подготовка конференции','Шаблоны писем и объявлений',          'ms@univ.example', false,false,'done',       100,'2026-06-08', 5, 13),
    ('Наука и технологии 2026','Подготовка конференции','Договор с типографией',               'nk@univ.example', false,false,'done',       100,'2026-06-08', 5, 14),
    ('Наука и технологии 2026','Подготовка конференции','Дизайн сайта конференции',            'ek@univ.example', false,false,'in_progress', 72,'2026-06-08',10, 15),
    ('Наука и технологии 2026','Подготовка конференции','Разработка и запуск сайта',           'dm@univ.example', true, false,'in_progress', 25,'2026-06-22',10, 16),
    ('Наука и технологии 2026','Продвижение и регистрация','Запуск рекламной кампании',        'ms@univ.example', false,false,'todo',         0,'2026-07-06', 5, 21),
    ('Наука и технологии 2026','Продвижение и регистрация','Регистрация участников',           'ek@univ.example', false,false,'todo',         0,'2026-07-06',25, 22),
    ('Наука и технологии 2026','Продвижение и регистрация','Информирование студентов и преподавателей','ms@univ.example',false,false,'todo',  0,'2026-07-13',10, 23),
    ('Наука и технологии 2026','Продвижение и регистрация','Приём статей',                     'af@univ.example', false,false,'todo',         0,'2026-07-27',10, 24),
    ('Наука и технологии 2026','Сборник и финальная подготовка','Рецензирование и отбор статей','af@univ.example',true, false,'todo',         0,'2026-08-10', 5, 31),
    ('Наука и технологии 2026','Сборник и финальная подготовка','Редактура статей',            'nk@univ.example', false,false,'todo',         0,'2026-08-17', 5, 32),
    ('Наука и технологии 2026','Сборник и финальная подготовка','Вёрстка сборника',            'nk@univ.example', true, false,'todo',         0,'2026-08-24',20, 33),
    ('Наука и технологии 2026','Сборник и финальная подготовка','Печать и доставка сборника',  'nk@univ.example', true, false,'todo',         0,'2026-09-21', 3, 34),
    ('Наука и технологии 2026','Сборник и финальная подготовка','Финальная проверка и подготовка','af@univ.example',false,false,'todo',      0,'2026-09-24', 1, 35),
    ('Наука и технологии 2026','Сборник и финальная подготовка','День конференции',            'af@univ.example', false,true, 'todo',         0,'2026-09-25', 0, 36),
    ('Наука и технологии 2026','Площадка и логистика','Утверждение бюджета',                   'af@univ.example', false,false,'done',       100,'2026-06-01', 3, 41),
    ('Наука и технологии 2026','Площадка и логистика','Бронирование площадки',                 'ek@univ.example', false,false,'done',       100,'2026-06-01', 3, 42),
    ('Наука и технологии 2026','Площадка и логистика','Заказ кейтеринга и оборудования',       'ek@univ.example', false,false,'todo',         0,'2026-09-14', 5, 43),
    ('Наука и технологии 2026','Площадка и логистика','Подготовка площадки',                   'ek@univ.example', false,false,'todo',         0,'2026-09-21', 3, 44),
    ('Наука и технологии 2026','Площадка и логистика','Рассылка программы участникам',         'ms@univ.example', false,false,'todo',         0,'2026-08-17', 3, 45),
    -- другие проекты (без групп)
    ('Сайт университета','','Аудит контента сайта',       'ek@univ.example', false,false,'in_progress',40,'2026-07-06', 5, 10),
    ('Сайт университета','','Редизайн главной страницы',  'af@univ.example', false,false,'todo',         0,'2026-07-13',10, 20),
    ('Сайт университета','','Миграция раздела «Наука»',   'dm@univ.example', false,false,'todo',         0,'2026-07-27',10, 30),
    ('Научный симпозиум','','Программа симпозиума',       'af@univ.example', false,false,'in_progress',20,'2026-07-06', 5, 10),
    ('Научный симпозиум','','Приглашение докладчиков',    'ms@univ.example', false,false,'todo',         0,'2026-07-13',10, 20),
    ('Научный симпозиум','','Бронирование зала',          'ek@univ.example', false,false,'todo',         0,'2026-07-06', 3, 30)
) AS v(project, grp, title, email, locked, milestone, status, progress, start, dur, sort)
JOIN projects p ON p.name = v.project
JOIN users a    ON a.email = v.email
JOIN users c    ON c.email = 'af@univ.example'
LEFT JOIN tasks g ON g.project_id = p.id AND g.is_group AND g.title = v.grp;

-- Даты и прогресс групп считаем из дочерних задач
UPDATE tasks g
SET start_date = a.s,
    end_date   = a.e,
    progress   = a.p,
    status     = (CASE WHEN a.p = 100 THEN 'done' WHEN a.p > 0 THEN 'in_progress' ELSE 'todo' END)::task_status
FROM (
    SELECT parent_id,
           min(start_date) AS s,
           max(end_date)   AS e,
           COALESCE(round(sum(progress * duration_days)::numeric / NULLIF(sum(duration_days), 0)), 0)::int AS p
    FROM tasks
    WHERE parent_id IS NOT NULL
    GROUP BY parent_id
) a
WHERE g.id = a.parent_id;

-- Зависимости
INSERT INTO task_dependencies (predecessor_id, successor_id, dep_type, lag_days)
SELECT pt.id, st.id, v.dep::dependency_type, v.lag
FROM (VALUES
    ('Наука и технологии 2026','Концепция и программа',            'Шаблоны писем и объявлений',          'FS', 0),
    ('Наука и технологии 2026','Формирование оргкомитета',         'Договор с типографией',               'FS', 0),
    ('Наука и технологии 2026','Концепция и программа',            'Дизайн сайта конференции',            'FS', 0),
    ('Наука и технологии 2026','Дизайн сайта конференции',         'Разработка и запуск сайта',           'FS', 0),
    ('Наука и технологии 2026','Разработка и запуск сайта',        'Запуск рекламной кампании',           'FS', 0),
    ('Наука и технологии 2026','Шаблоны писем и объявлений',       'Запуск рекламной кампании',           'FS', 0),
    ('Наука и технологии 2026','Разработка и запуск сайта',        'Регистрация участников',              'FS', 0),
    ('Наука и технологии 2026','Запуск рекламной кампании',        'Информирование студентов и преподавателей','FS',0),
    ('Наука и технологии 2026','Информирование студентов и преподавателей','Приём статей',                'FS', 0),
    ('Наука и технологии 2026','Регистрация участников',           'Приём статей',                        'SS', 0),
    ('Наука и технологии 2026','Приём статей',                     'Рецензирование и отбор статей',       'FS', 0),
    ('Наука и технологии 2026','Рецензирование и отбор статей',    'Редактура статей',                    'FS', 0),
    ('Наука и технологии 2026','Редактура статей',                 'Вёрстка сборника',                    'FS', 0),
    ('Наука и технологии 2026','Договор с типографией',            'Вёрстка сборника',                    'FS', 0),
    ('Наука и технологии 2026','Вёрстка сборника',                 'Печать и доставка сборника',          'FS', 0),
    ('Наука и технологии 2026','Печать и доставка сборника',       'Финальная проверка и подготовка',     'FS', 0),
    ('Наука и технологии 2026','Подготовка площадки',              'Финальная проверка и подготовка',     'FS', 0),
    ('Наука и технологии 2026','Финальная проверка и подготовка',  'День конференции',                    'FS', 0),
    ('Наука и технологии 2026','Бронирование площадки',            'Заказ кейтеринга и оборудования',     'FS', 10),
    ('Наука и технологии 2026','Заказ кейтеринга и оборудования',  'Подготовка площадки',                 'FS', 0),
    ('Наука и технологии 2026','Рецензирование и отбор статей',    'Рассылка программы участникам',       'FS', 0),
    ('Сайт университета','Аудит контента сайта',      'Редизайн главной страницы', 'FS', 0),
    ('Сайт университета','Редизайн главной страницы', 'Миграция раздела «Наука»',  'FS', 0),
    ('Научный симпозиум','Программа симпозиума',      'Приглашение докладчиков',   'FS', 0)
) AS v(project, pred, succ, dep, lag)
JOIN projects p ON p.name = v.project
JOIN tasks pt   ON pt.project_id = p.id AND pt.title = v.pred
JOIN tasks st   ON st.project_id = p.id AND st.title = v.succ;

COMMIT;
