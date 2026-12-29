update public.productos as p
   set precio_venta = precios.precio
  from (
    values
      ('REP-003', 320.00::numeric),
      ('REP-004', 95.00::numeric),
      ('REP-005', 85.00::numeric),
      ('REP-006', 150.00::numeric),
      ('REP-007', 190.00::numeric),
      ('REP-008', 180.00::numeric),
      ('REP-009', 120.00::numeric),
      ('REP-010', 95.00::numeric),
      ('REP-011', 120.00::numeric),
      ('REP-012', 180.00::numeric),
      ('REP-013', 90.00::numeric),
      ('REP-014', 150.00::numeric),
      ('REP-015', 35.00::numeric),
      ('REP-016', 15.00::numeric),
      ('REP-017', 5.00::numeric),
      ('REP-018', 10.00::numeric),
      ('ACC-003', 20.00::numeric),
      ('ACC-004', 35.00::numeric),
      ('ACC-005', 45.00::numeric),
      ('ACC-006', 20.00::numeric),
      ('ACC-007', 12.00::numeric),
      ('ACC-008', 35.00::numeric),
      ('ACC-009', 25.00::numeric),
      ('ACC-010', 45.00::numeric),
      ('ACC-011', 65.00::numeric),
      ('ACC-012', 40.00::numeric),
      ('ACC-013', 15.00::numeric)
  ) as precios(sku, precio)
 where p.sku = precios.sku
   and p.precio_venta = 0;
