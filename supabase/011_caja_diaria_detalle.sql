create or replace view v_caja_movimientos with (security_invoker = true) as
select
  p.id,
  p.fecha::date as fecha,
  p.fecha as fecha_hora,
  p.monto,
  p.metodo,
  v.numero as venta_numero,
  v.tipo,
  coalesce(c.nombre, 'Cliente varios') as cliente,
  o.numero as guia_numero,
  coalesce(
    s.nombre,
    nullif(items.servicio, ''),
    case when v.tipo = 'orden_servicio' then 'Servicio técnico' else 'Venta de productos' end
  ) as servicio,
  coalesce(items.descripcion, 'Sin detalle registrado') as descripcion
from pagos p
join ventas v on v.id = p.venta_id and v.estado = 'completada'
left join clientes c on c.id = v.cliente_id
left join ordenes_servicio o on o.id = v.orden_id
left join servicios s on s.id = o.servicio_id
left join lateral (
  select
    string_agg(
      vi.cantidad::text || ' × ' || vi.descripcion,
      ' · ' order by vi.id
    ) as descripcion,
    string_agg(vi.descripcion, ' · ' order by vi.id)
      filter (where vi.servicio_id is not null) as servicio
  from venta_items vi
  where vi.venta_id = v.id
) items on true;

grant select on v_caja_movimientos to authenticated;
