-- ============================================================================
-- ICOMPUTEC - Seguimiento: garantias
-- Ejecutar DESPUES de 003_operaciones.sql
-- ============================================================================

-- Vista de garantias con el estado ya calculado al dia de hoy.
-- La tabla guarda 'vigente' al crearse; aqui se muestra 'vencida' cuando
-- la fecha de fin ya paso, sin necesidad de actualizar filas.
create or replace view v_garantias_detalle with (security_invoker = true) as
select g.id,
       g.orden_id,
       g.venta_id,
       g.fecha_inicio,
       g.fecha_fin,
       g.cobertura,
       case
         when g.estado <> 'vigente' then g.estado
         when g.fecha_fin < current_date then 'vencida'::estado_garantia
         else 'vigente'::estado_garantia
       end as estado_calculado,
       (g.fecha_fin - current_date) as dias_restantes,
       o.numero  as guia,
       e.id      as equipo_id,
       e.codigo  as equipo_codigo,
       e.tipo    as equipo_tipo,
       e.qr_token,
       c.nombre            as cliente,
       c.telefono          as cliente_telefono,
       c.numero_documento  as cliente_documento
  from garantias g
  left join ordenes_servicio o on o.id = g.orden_id
  left join equipos          e on e.id = coalesce(g.equipo_id, o.equipo_id)
  left join clientes         c on c.id = e.cliente_id;

grant select on v_garantias_detalle to authenticated;
