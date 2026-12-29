update public.productos
   set costo_ultimo = round(precio_venta * 0.70, 2)
 where sku in (
   'REP-003', 'REP-004', 'REP-005', 'REP-006', 'REP-007', 'REP-008',
   'REP-009', 'REP-010', 'REP-011', 'REP-012', 'REP-013', 'REP-014',
   'REP-015', 'REP-016', 'REP-017', 'REP-018',
   'ACC-003', 'ACC-004', 'ACC-005', 'ACC-006', 'ACC-007', 'ACC-008',
   'ACC-009', 'ACC-010', 'ACC-011', 'ACC-012', 'ACC-013'
 )
   and costo_ultimo = 0
   and precio_venta > 0;
