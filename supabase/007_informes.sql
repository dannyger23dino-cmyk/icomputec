-- ============================================================================
-- ICOMPUTEC - Informes tecnicos
-- Ejecutar DESPUES de 006_ventas.sql
-- ============================================================================

-- Tabla 25: informes tecnicos emitidos (datos congelados al momento de emitir,
-- aunque despues la guia o el equipo cambien).
create table if not exists informes_tecnicos (
  id                  uuid primary key default gen_random_uuid(),
  numero              text not null unique,
  orden_id            uuid references ordenes_servicio(id) on delete set null,
  orden_numero        text,
  cliente_nombre      text not null,
  cliente_documento   text,
  cliente_telefono    text,
  equipo_codigo       text,
  equipo_tipo         text,
  equipo_marca        text,
  equipo_modelo       text,
  equipo_serie        text,
  defectos_reportados text,
  diagnostico         text,
  solucion            text not null,
  tecnico             text,
  garantia_dias       int,
  creado_por          uuid references perfiles(id),
  creado_en           timestamptz not null default now()
);

create index if not exists informes_tecnicos_creado_idx
  on informes_tecnicos (creado_en desc);

alter table informes_tecnicos enable row level security;

create policy informes_sel on informes_tecnicos
  for select to authenticated using (true);

create policy informes_ins on informes_tecnicos
  for insert to authenticated with check (fn_rol() is not null);

-- ----------------------------------------------------------------------------
-- Numeracion automatica: INF-2026-0001
-- ----------------------------------------------------------------------------
create or replace function nuevo_numero_informe() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_anio text := to_char(now(), 'YYYY');
  v_siguiente integer;
begin
  select coalesce(max(nullif(regexp_replace(numero, '^INF-\d{4}-', ''), '')::int), 0) + 1
    into v_siguiente
    from informes_tecnicos
   where numero like 'INF-' || v_anio || '-%';

  return 'INF-' || v_anio || '-' || lpad(v_siguiente::text, 4, '0');
end $$;

grant execute on function nuevo_numero_informe() to authenticated;

-- ----------------------------------------------------------------------------
-- Emitir un informe tecnico
-- p_informe = {"cliente_nombre": "...", "solucion": "...", "orden_numero": "...",
--              "equipo_codigo": "...", "garantia_dias": 30, ...}
-- ----------------------------------------------------------------------------
create or replace function crear_informe(
  p_orden_id uuid,
  p_informe  jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id     uuid;
  v_numero text;
  v_cliente text := btrim(coalesce(p_informe->>'cliente_nombre', ''));
  v_solucion text := btrim(coalesce(p_informe->>'solucion', ''));
begin
  if fn_rol() is null then
    raise exception 'sin_permiso';
  end if;
  if v_cliente = '' then
    raise exception 'cliente_obligatorio';
  end if;
  if v_solucion = '' then
    raise exception 'solucion_obligatoria';
  end if;

  v_numero := nuevo_numero_informe();

  insert into informes_tecnicos (
    numero, orden_id, orden_numero,
    cliente_nombre, cliente_documento, cliente_telefono,
    equipo_codigo, equipo_tipo, equipo_marca, equipo_modelo, equipo_serie,
    defectos_reportados, diagnostico, solucion,
    tecnico, garantia_dias, creado_por
  ) values (
    v_numero,
    p_orden_id,
    nullif(btrim(p_informe->>'orden_numero'), ''),
    v_cliente,
    nullif(btrim(p_informe->>'cliente_documento'), ''),
    nullif(btrim(p_informe->>'cliente_telefono'), ''),
    nullif(btrim(p_informe->>'equipo_codigo'), ''),
    nullif(btrim(p_informe->>'equipo_tipo'), ''),
    nullif(btrim(p_informe->>'equipo_marca'), ''),
    nullif(btrim(p_informe->>'equipo_modelo'), ''),
    nullif(btrim(p_informe->>'equipo_serie'), ''),
    nullif(btrim(p_informe->>'defectos_reportados'), ''),
    nullif(btrim(p_informe->>'diagnostico'), ''),
    v_solucion,
    nullif(btrim(p_informe->>'tecnico'), ''),
    nullif(p_informe->>'garantia_dias', '')::int,
    auth.uid()
  )
  returning id into v_id;

  return jsonb_build_object('informe_id', v_id, 'numero', v_numero);
end $$;

grant execute on function crear_informe(uuid, jsonb) to authenticated;
