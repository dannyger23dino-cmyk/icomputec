-- ============================================================================
-- ICOMPUTEC - Operaciones
-- Ejecutar DESPUES de 002_datos_iniciales.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Apertura de una guia de servicio en un solo paso
-- ----------------------------------------------------------------------------
-- Recibe el cliente y el equipo existentes (ids) o los datos para crearlos.
-- Todo ocurre en una transaccion: si algo falla, no queda nada a medias.

create or replace function crear_guia(
  p_cliente_id uuid,
  p_cliente    jsonb,
  p_equipo_id  uuid,
  p_equipo     jsonb,
  p_orden      jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cliente_id uuid := p_cliente_id;
  v_equipo_id  uuid := p_equipo_id;
  v_codigo     text;
  v_numero     text;
  v_orden_id   uuid;
begin
  if fn_rol() is null then
    raise exception 'sin_permiso';
  end if;

  -- Cliente: se reutiliza si el documento ya existe.
  if v_cliente_id is null then
    select id into v_cliente_id
      from clientes
     where tipo_documento = coalesce((p_cliente ->> 'tipo_documento')::tipo_documento, 'DNI')
       and numero_documento = p_cliente ->> 'numero_documento';

    if v_cliente_id is null then
      insert into clientes (tipo_documento, numero_documento, nombre, telefono)
      values (
        coalesce((p_cliente ->> 'tipo_documento')::tipo_documento, 'DNI'),
        p_cliente ->> 'numero_documento',
        p_cliente ->> 'nombre',
        nullif(p_cliente ->> 'telefono', '')
      )
      returning id into v_cliente_id;
    end if;
  end if;

  -- Equipo: si no viene uno existente, se crea con su codigo interno.
  if v_equipo_id is null then
    v_codigo := nuevo_codigo_equipo();
    insert into equipos (cliente_id, codigo, tipo, marca, modelo, numero_serie)
    values (
      v_cliente_id,
      v_codigo,
      coalesce((p_equipo ->> 'tipo')::tipo_equipo, 'laptop'),
      nullif(p_equipo ->> 'marca', ''),
      nullif(p_equipo ->> 'modelo', ''),
      nullif(p_equipo ->> 'numero_serie', '')
    )
    returning id into v_equipo_id;
  else
    select codigo into v_codigo from equipos where id = v_equipo_id;
  end if;

  v_numero := nuevo_numero_orden();

  insert into ordenes_servicio (
    numero, equipo_id, servicio_id, tecnico_id, estado, fecha_compromiso,
    procesador, memoria, almacenamiento, placa_madre, pantalla, lector_optico,
    bateria, adaptador, defectos_reportados, observaciones,
    precio_servicio, garantia_dias, creado_por
  ) values (
    v_numero,
    v_equipo_id,
    nullif(p_orden ->> 'servicio_id', '')::uuid,
    nullif(p_orden ->> 'tecnico_id', '')::uuid,
    'recibido',
    nullif(p_orden ->> 'fecha_compromiso', '')::timestamptz,
    nullif(p_orden ->> 'procesador', ''),
    nullif(p_orden ->> 'memoria', ''),
    nullif(p_orden ->> 'almacenamiento', ''),
    nullif(p_orden ->> 'placa_madre', ''),
    nullif(p_orden ->> 'pantalla', ''),
    nullif(p_orden ->> 'lector_optico', ''),
    nullif(p_orden ->> 'bateria', ''),
    nullif(p_orden ->> 'adaptador', ''),
    nullif(p_orden ->> 'defectos_reportados', ''),
    nullif(p_orden ->> 'observaciones', ''),
    coalesce((p_orden ->> 'precio_servicio')::numeric, 0),
    coalesce((p_orden ->> 'garantia_dias')::int, 30),
    auth.uid()
  )
  returning id into v_orden_id;

  return jsonb_build_object(
    'orden_id',  v_orden_id,
    'numero',    v_numero,
    'equipo_id', v_equipo_id,
    'codigo',    v_codigo
  );
end $$;

grant execute on function crear_guia(uuid, jsonb, uuid, jsonb, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- Registro del diagnostico por el tecnico
-- ----------------------------------------------------------------------------
create or replace function guardar_diagnostico(
  p_orden_id     uuid,
  p_encontrados  text,
  p_solucion     text,
  p_precio       numeric,
  p_garantia     int
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if fn_rol() is null then
    raise exception 'sin_permiso';
  end if;

  update ordenes_servicio
     set defectos_encontrados = nullif(p_encontrados, ''),
         solucion             = nullif(p_solucion, ''),
         precio_servicio      = coalesce(p_precio, precio_servicio),
         garantia_dias        = coalesce(p_garantia, garantia_dias)
   where id = p_orden_id;
end $$;

grant execute on function guardar_diagnostico(uuid, text, text, numeric, int) to authenticated;

-- ----------------------------------------------------------------------------
-- Cambio de estado con comentario
-- ----------------------------------------------------------------------------
-- El trigger trg_historial_orden ya registra el paso en la linea de tiempo;
-- aqui solo se le agrega el comentario escrito por el usuario.
-- Al pasar a 'entregado' se guarda la fecha de entrega una sola vez.
create or replace function cambiar_estado_orden(
  p_orden_id   uuid,
  p_estado     estado_orden,
  p_comentario text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if fn_rol() is null then
    raise exception 'sin_permiso';
  end if;

  update ordenes_servicio
     set estado = p_estado,
         fecha_entrega = case
                           when p_estado = 'entregado' then coalesce(fecha_entrega, now())
                           else fecha_entrega
                         end
   where id = p_orden_id;

  -- Al entregar se abre la garantia del trabajo, una sola vez.
  if p_estado = 'entregado' then
    insert into garantias (orden_id, equipo_id, fecha_inicio, fecha_fin, cobertura, estado)
    select o.id,
           o.equipo_id,
           current_date,
           current_date + o.garantia_dias,
           'Mano de obra del servicio ' || o.numero,
           'vigente'
      from ordenes_servicio o
     where o.id = p_orden_id
       and o.garantia_dias > 0
       and not exists (select 1 from garantias g where g.orden_id = o.id);
  end if;

  if p_comentario is not null and length(btrim(p_comentario)) > 0 then
    update orden_historial
       set comentario = btrim(p_comentario)
     where id = (
       select id from orden_historial
        where orden_id = p_orden_id
        order by creado_en desc
        limit 1
     );
  end if;
end $$;

grant execute on function cambiar_estado_orden(uuid, estado_orden, text) to authenticated;
