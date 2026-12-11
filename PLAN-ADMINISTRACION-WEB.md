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
3. ✅ **Pedidos** (2026-12-09): el detalle y los filtros ya existían; se agregó **Descargar Excel**
   con los filtros que se ven (hoja de pedidos y hoja de productos vendidos).
4. ✅ **Agenda** (2026-12-09): confirmar, rechazar, cancelar, registrar llegada, completar,
   reasignar y agendar citas presenciales, con las mismas reglas de la app (Api\CitaController).
5. ✅ **Inicio** (2026-12-09): ventas de hoy y de 7 días (sin domicilio, solo para quien
   administra), pendientes con enlace y, por sede, materiales por acabarse y llegadas del día.
   Los pedidos de Vitrina no tienen sede: las ventas van por negocio.
6. ⏸️ **Catálogo en cantidad**: importar productos desde Excel. Sí va, pero más adelante
   (decidido el 2026-12-10). Idea: plantilla para descargar, .xlsx o .csv, vista previa con
   errores por fila antes de guardar y las mismas reglas de `EditorProducto`.

### Después (según lo que pida el cliente)
- Pedidos a la medida (fase 4), por partes:
  1. ✅ Cotizaciones (2026-12-10): crear con líneas y fotos, borrador → enviada → aprobada o
     rechazada (marcada a mano), vencida si pasa la fecha, hoja para imprimir o PDF. Permiso
     `medida.cotizar`.
  2. ✅ Trabajos en curso (2026-12-10): al aprobar nace el trabajo (por empezar → en producción →
     listo → entregado), con fecha de entrega, prioridad (urgente, alta, normal) y atrasados
     marcados (también en Inicio). «Mandar a producción» lo anota en Inventario y producción; al
     terminarse queda como encargo y el trabajo, listo. Permiso `medida.trabajos`.
  3. ✅ Visitas para medir (2026-12-10, en la web): agendar con quién va (no se le cruza con sus
     citas ni con otra visita suya), anotar medidas, notas y fotos (queda hecha), cancelar o
     reagendar; las que pasan sin marcar salen en Inicio y las próximas en la Agenda. «Cotizar»
     hace la cotización en borrador con el cliente, las medidas y una copia de las fotos; solo
     falta ponerle precios. Permiso `medida.visitas`. Falta: anotar desde la app en la visita y
     enlazar las citas del servicio «Visita para tomar medidas» que reservan los clientes.
  4. ✅ Garantías y reclamos (2026-12-10): la cotización dice los meses de garantía (12 por
     defecto, salen en la hoja); corre desde la entrega y se puede ajustar o quitar en el trabajo
     entregado. Reclamos de un trabajo entregado con qué falla, fotos, quién lo atiende y día de
     revisión; quedan marcados si ya no estaba en garantía. Recibido → en revisión → resuelto
     (con lo que se hizo) o no procede (con el motivo), y se reabre si el problema vuelve. Los
     abiertos hace más de 7 días salen como demorados, también en Inicio. Permiso
     `medida.garantias`.
  5. ✅ Que el cliente apruebe desde la app (2026-12-10): la cotización enviada le llega a la
     cuenta de Vitrina con ese celular verificado (push y aviso en Inicio). En Mi espacio →
     «Mis cotizaciones» la ve con líneas, total y garantía, y la aprueba (se crea el trabajo) o
     dice que no, con motivo opcional; vencida o ya respondida, no deja. Después ve en qué va su
     trabajo (aprobada → en producción → listo → entregado) y le llega push cuando está listo y
     al entregarlo. Al negocio le llega push a quienes cotizan y el panel se actualiza solo: en la
     tarjeta sale «Vista en la app», «En su app, sin ver» o «Aprobada/Rechazada en la app». Si el
     celular no tiene cuenta, se sigue mandando impresa o en PDF.
  - Anticipo y cobro de la visita: pendiente de preguntarle a Grumar (toca plata).
- Proveedores y pedidos de material (fase 5; materiales y producción ya existen).
- Clientes preferenciales (fase 6), por partes:
  - ✅ Niveles y descuento por porcentaje (2026-12-10): en Ventas → Clientes preferenciales el dueño
    crea niveles (p. ej. 1A 10 %, 1B 5 %, hasta 10 niveles y hasta 50 %) y se los pone a sus clientes
    desde la lista de quienes le han comprado (búsqueda por nombre o celular). Es por negocio y solo
    cuenta si el negocio tiene el módulo «clientes»: en las demás tiendas el cliente paga normal.
    Un solo porcentaje para todo el catálogo, nunca sobre el domicilio. En la app el cliente ve
    «Eres cliente 1B: 5 % menos en todo» en la tienda, la rebaja en el pago y en su pedido; el negocio
    la ve en el detalle del pedido (app y panel). El pedido guarda el descuento (monto, % y nivel) y el
    subtotal ya va rebajado, así cuadran lo que entrega el domiciliario y los reembolsos; si después
    cambian el porcentaje, los pedidos viejos no se tocan. El nivel vence a los 6 meses sin compras
    entregadas y vuelve solo con la siguiente compra entregada. Permiso «clientes.gestionar».
    Demo: `php artisan db:seed --class=GrumarClientesDemoSeeder`.
  - Afiliados con código (pendiente).
  - Avisos a los clientes de un nivel (pendiente).
  - Subir de nivel solo según lo comprado (opcional, pendiente).
- ✅ Pantalla de la sede (2026-12-10): en Trabajadores → Llegadas, el dueño o el administrador abre
  la pantalla en la tablet o el computador del taller (ahí se cierra su sesión del panel; el equipo
  queda solo mostrando el código). El QR cambia cada 20 segundos; el trabajador toca «Escanear el
  código» en su app, la llegada o la salida queda en esa sede y la pantalla lo saluda con su nombre
  y la hora. Por sede se elige si se marca con el código o con el botón; si quitan todas las
  pantallas, vuelve el botón. En el tablero sale «📍 Con el código» y si la pantalla está prendida.
  Si la cámara no lee el QR, debajo sale un código corto de 6 letras y números («889 S5Z») que se
  escribe en la app (botón «Escribir el código» en el escáner); vale hasta un minuto y solo para
  quien trabaja en ese negocio. Sin GPS ni fotos. Falta: probar la cámara con un celular de verdad
  frente a la tablet.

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
