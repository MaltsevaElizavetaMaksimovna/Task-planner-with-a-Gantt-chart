-- Миграция 002: функции работы с рабочими днями
-- ВРЕМЕННАЯ реализация: учитывает только субботу и воскресенье.
-- На шаге 4 (производственный календарь) заменяется версией с праздниками, каникулами и сессиями;
-- сигнатуры функций останутся теми же.

BEGIN;

CREATE FUNCTION is_workday(d date) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
    SELECT extract(isodow FROM d) < 6
$$;

-- Сдвиг на n рабочих дней (n может быть отрицательным)
CREATE FUNCTION shift_workdays(d date, n integer) RETURNS date
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
    r date := d;
    step integer := CASE WHEN n < 0 THEN -1 ELSE 1 END;
    remaining integer := abs(n);
BEGIN
    WHILE remaining > 0 LOOP
        r := r + step;
        IF is_workday(r) THEN
            remaining := remaining - 1;
        END IF;
    END LOOP;
    RETURN r;
END;
$$;

-- Ближайший рабочий день строго после d
CREATE FUNCTION next_workday(d date) RETURNS date
LANGUAGE sql IMMUTABLE AS $$
    SELECT shift_workdays(d, 1)
$$;

-- Дата окончания задачи, которая начинается в start и длится days рабочих дней
-- (день начала считается первым). Для вехи (0 дней) возвращает дату начала.
CREATE FUNCTION add_workdays(p_start date, p_days integer) RETURNS date
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN p_days <= 1 THEN p_start ELSE shift_workdays(p_start, p_days - 1) END
$$;

COMMIT;
