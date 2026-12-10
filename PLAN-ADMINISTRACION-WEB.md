# Plan: administración web

Revisado el 2026-12-09. Hay dos paneles web:

- **Panel de Vitrina** (`/admin`): ya está casi completo (ver `ADMINISTRACION-WEB.md`).
- **Panel del negocio** (`/negocio`): según ADR-005, la web debe hacer **todo** lo del negocio.
  Aquí está casi todo lo que falta.

> Antes de empezar: confirmar con Zapata qué pidió hace una semana y a cuál de los dos paneles se
> refiere con «administración web». Si pidió algo concreto, eso va primero.

## Lo que ya funciona en `/negocio`

Entrada con código o QR desde la app, elegir negocio, inicio, Mi Tienda con cuentas, catálogo de
productos (crear, editar, agotado, borrar), sedes, módulos por permisos, trabajadores (invitar,
permisos, tareas, llegadas, novedades, días trabajados en Excel), inventario con herramientas,
producción y modelos.

## Pendientes, en orden

### Fase 0: terminar la base (llevar a la web lo que hoy solo está en la app)
Son cosas cortas y se ven enseguida. Es lo mejor para mostrar avance seguido.

1. ✅ **Servicios** (2026-12-09): ya se crean, se editan (incluidas las fotos), se pausan y se borran.
2. ✅ **Reseñas** (2026-12-09): el dueño o administrador responde una vez (como en la app); se ve
   el autor y de qué producto es; las ocultas por Vitrina ya no salen.
3. **Pedidos**: hoy es solo la lista. Faltan el detalle de cada pedido, los filtros por estado y
   fecha, y **exportar a Excel** (se puede reutilizar el exportador CSV del admin).
4. **Agenda**: hoy solo se ve. Faltan confirmar, cancelar y registrar una cita presencial.
5. **Inicio**: un tablero por sede con ventas del día, pedidos pendientes y alertas.
6. **Catálogo en cantidad**: importar productos desde Excel.

### Después (según lo que pida el cliente)
- Pedidos a la medida: cotización, visita para medir, fecha de entrega y garantías (fase 4).
- Proveedores y pedidos de material (fase 5; materiales y producción ya existen).
- Clientes preferenciales: niveles y descuentos (fase 6).
- Pantalla de la sede: QR que cambia para marcar la llegada en el taller.

### En espera: necesita asesoría de un contador
Decidido el 2026-12-09: nada contable se construye hasta hablar con un contador.
- Caja de mostrador por sede: venta rápida, cierre del día y cuadre (fase 1).
- Gastos, compras por proveedor y reportes para el contador (fase 2).
- Pagos al personal: semana, quincena, por obra, adelantos, nómina electrónica.
- Facturación DIAN (fase 7, con un proveedor autorizado).

## Cómo trabajarlo
- Una tarea por sesión, con su prueba (Feature test) y revisada en el navegador.
- Si faltan datos para probar, se agregan con un seeder.
- Al terminar cada una: mandarle a Zapata una captura o un video corto.
