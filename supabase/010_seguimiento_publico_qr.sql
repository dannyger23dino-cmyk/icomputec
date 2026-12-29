create or replace function seguimiento_publico_qr(p_qr_token uuid)
returns table (
  equipo_codigo text,
  equipo_tipo text,
  equipo_marca text,
  equipo_modelo text,
  cliente_nombre text,
  cliente_telefono text,
  cliente_tipo_documento text,
  cliente_numero_documento text,
  guia_numero text,
  servicio_nombre text,
  estado text,
  fecha_ingreso timestamptz,
  fecha_compromiso timestamptz,
  fecha_entrega timestamptz,
  historial jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    e.codigo,
    e.tipo::text,
    e.marca,
    e.modelo,
    c.nombre,
    c.telefono,
    c.tipo_documento::text,
    c.numero_documento,
    ultima.guia_numero,
    ultima.servicio_nombre,
    ultima.estado,
    ultima.fecha_ingreso,
    ultima.fecha_compromiso,
    ultima.fecha_entrega,
    coalesce(ultima.historial, '[]'::jsonb)
  from equipos e
  join clientes c on c.id = e.cliente_id
  left join lateral (
    select
      o.numero as guia_numero,
      s.nombre as servicio_nombre,
      o.estado::text as estado,
      o.fecha_ingreso,
      o.fecha_compromiso,
      o.fecha_entrega,
      h.historial
    from ordenes_servicio o
    left join servicios s on s.id = o.servicio_id
    cross join lateral (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('estado', oh.estado_nuevo::text, 'fecha', oh.creado_en)
          order by oh.creado_en, oh.id
        ),
        '[]'::jsonb
      ) as historial
      from orden_historial oh
      where oh.orden_id = o.id
    ) h
    where o.equipo_id = e.id
    order by o.fecha_ingreso desc, o.id desc
    limit 1
  ) ultima on true
  where e.qr_token = p_qr_token;
$$;

revoke all on function seguimiento_publico_qr(uuid) from public;
grant execute on function seguimiento_publico_qr(uuid) to anon, authenticated;
