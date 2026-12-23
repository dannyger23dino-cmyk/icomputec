-- ============================================================================
-- ICOMPUTEC - Datos iniciales
-- Ejecutar DESPUES de 001_esquema_inicial.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Numeracion automatica de guias y equipos
-- ----------------------------------------------------------------------------

-- Numero de guia con formato OS-2026-0001.
create or replace function nuevo_numero_orden() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_anio text := to_char(now(), 'YYYY');
  v_siguiente integer;
begin
  select coalesce(max(nullif(regexp_replace(numero, '^OS-\d{4}-', ''), '')::int), 0) + 1
    into v_siguiente
    from ordenes_servicio
   where numero like 'OS-' || v_anio || '-%';

  return 'OS-' || v_anio || '-' || lpad(v_siguiente::text, 4, '0');
end $$;

-- Codigo interno de equipo con formato EQ-0001.
create or replace function nuevo_codigo_equipo() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_siguiente integer;
begin
  select coalesce(max(nullif(regexp_replace(codigo, '^EQ-', ''), '')::int), 0) + 1
    into v_siguiente
    from equipos
   where codigo like 'EQ-%';

  return 'EQ-' || lpad(v_siguiente::text, 4, '0');
end $$;

grant execute on function nuevo_numero_orden() to authenticated;
grant execute on function nuevo_codigo_equipo() to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Perfil automatico al crear un usuario en Supabase Auth
-- ----------------------------------------------------------------------------
-- Cada usuario que se cree en Authentication > Users recibe su fila en perfiles.
-- El nombre y el rol se toman de los metadatos del usuario si se indican;
-- si no, queda como tecnico inactivo hasta que el administrador lo asigne.

create or replace function fn_nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, nombre_completo, rol, activo)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre_completo', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data ->> 'rol')::rol_usuario, 'tecnico'),
    true
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists trg_nuevo_usuario on auth.users;
create trigger trg_nuevo_usuario
  after insert on auth.users
  for each row execute function fn_nuevo_usuario();

-- ----------------------------------------------------------------------------
-- 3. Catalogo de servicios del taller
-- ----------------------------------------------------------------------------

insert into servicios (codigo, nombre, descripcion, categoria, precio_base) values
  ('SRV-01', 'Diagnostico de laptops',        'Evaluacion completa del equipo para determinar la falla.',        'diagnostico', 0),
  ('SRV-02', 'Diagnostico de PCs',            'Evaluacion completa del equipo de escritorio.',                   'diagnostico', 0),
  ('SRV-03', 'Diagnostico de SSD/HDD',        'Prueba de estado y salud del disco con reporte de sectores.',     'diagnostico', 0),
  ('SRV-04', 'Diagnostico de impresoras',     'Evaluacion de impresora laser o de inyeccion.',                   'diagnostico', 0),
  ('SRV-05', 'Recuperacion de informacion',   'Rescate de archivos de discos danados o formateados.',            'recuperacion', 0),
  ('SRV-06', 'Mantenimiento de laptops',      'Limpieza interna, cambio de pasta termica y revision general.',   'mantenimiento', 0),
  ('SRV-07', 'Mantenimiento de PCs',          'Limpieza interna, orden de cables y revision general.',           'mantenimiento', 0),
  ('SRV-08', 'Mantenimiento de impresoras',   'Limpieza, calibracion y revision de rodillos.',                   'mantenimiento', 0),
  ('SRV-09', 'Formateo e instalacion de sistema', 'Formateo, instalacion de sistema operativo y drivers.',        'software', 0),
  ('SRV-10', 'Instalacion de programas',      'Instalacion y configuracion de programas solicitados.',           'software', 0),
  ('SRV-11', 'Reparacion de PC',              'Reparacion de fallas de hardware en equipos de escritorio.',      'reparacion', 0),
  ('SRV-12', 'Reparacion de laptops',         'Reparacion de fallas de hardware en laptops.',                    'reparacion', 0),
  ('SRV-13', 'Reparacion electronica',        'Reparacion a nivel de componentes y soldadura.',                  'reparacion', 0),
  ('SRV-14', 'Venta de laptops',              'Equipos nuevos y usados con garantia.',                           'venta', 0),
  ('SRV-15', 'Venta de repuestos',            'Repuestos originales y compatibles.',                             'venta', 0),
  ('SRV-16', 'Venta de accesorios',           'Accesorios para computadora.',                                    'venta', 0)
on conflict (codigo) do nothing;

-- ----------------------------------------------------------------------------
-- 4. Tecnicos del taller
-- ----------------------------------------------------------------------------
-- Los usuarios se crean en Authentication > Users con correo y contrasena.
-- El trigger de la seccion 2 crea su perfil automaticamente.
-- Despues de crearlos, ejecuta esto UNA VEZ cambiando los correos reales:

-- update perfiles set nombre_completo = 'Danny',    rol = 'administrador' where id = (select id from auth.users where email = 'danny@icomputec.pe');
-- update perfiles set nombre_completo = 'Sergio',   rol = 'tecnico'       where id = (select id from auth.users where email = 'sergio@icomputec.pe');
-- update perfiles set nombre_completo = 'John',     rol = 'tecnico'       where id = (select id from auth.users where email = 'john@icomputec.pe');
-- update perfiles set nombre_completo = 'Juan',     rol = 'tecnico'       where id = (select id from auth.users where email = 'juan@icomputec.pe');
-- update perfiles set nombre_completo = 'David',    rol = 'tecnico'       where id = (select id from auth.users where email = 'david@icomputec.pe');
-- update perfiles set nombre_completo = 'Wilian',   rol = 'tecnico'       where id = (select id from auth.users where email = 'wilian@icomputec.pe');
-- update perfiles set nombre_completo = 'Sebastian', rol = 'tecnico'      where id = (select id from auth.users where email = 'sebastian@icomputec.pe');
-- update perfiles set nombre_completo = 'Ronaldo',  rol = 'tecnico'       where id = (select id from auth.users where email = 'ronaldo@icomputec.pe');
-- update perfiles set nombre_completo = 'Recepcion', rol = 'recepcion'    where id = (select id from auth.users where email = 'recepcion@icomputec.pe');
