---
title: Políticas legales y datos personales
tags: [estrategia, legal, datos-personales]
estado: en-progreso
actualizado: 2026-12-16
---

# ⚖️ Políticas legales y datos personales

> Revisé cómo lo hacen las apps parecidas que operan en Colombia y reorganicé las políticas de Vitrina.
> Las páginas viven en el sitio (`backend/resources/views/publico/`): `/privacidad`,
> `/aviso-de-privacidad`, `/terminos`, `/condiciones-de-gestion` (nueva), `/condiciones-de-membresia`,
> `/cancelaciones`, `/cookies` y `/eliminar-cuenta`.

> [!warning] No soy abogado
> Esto es un borrador serio y bien fundamentado, no asesoría legal. Antes de publicar en Play Store o
> de cobrar planes, que lo revise un abogado colombiano de protección de datos y consumidor.

## 1. Lo que revisé

| App | Qué leí | Lo que vale la pena copiar |
|---|---|---|
| **Rappi** (Colombia) | Términos de la plataforma (29 may 2026) y política de datos (8 oct 2026), en legal.rappi.com | Se declara **«portal de contacto»** citando el numeral 18 del art. 5 y el art. 53 de la Ley 1480. Al repartidor lo trata como **mandatario** del cliente, no de Rappi. La **fórmula médica la valida el aliado** (la droguería). Tiempos de entrega = estimados, no garantía. Precios erróneos por falla técnica → se puede cancelar. Autorizaciones **separadas por tipo de titular** (usuarios, repartidores, candidatos). Cláusula de la **Ley 2300 de 2023** para mensajes. |
| **DiDi Food** (Colombia) | Aviso de privacidad del usuario, en su Centro de Privacidad | Un aviso **por cada rol** (usuario, tienda, repartidor, conductor). Datos sensibles «solo si los das voluntariamente». Explica la ubicación en primer y segundo plano. Sección de **permisos del teléfono**. Lo que **no** copio: graba llamadas, usa cookies de publicidad «al navegar aceptas», guarda datos en EE. UU. sin más detalle y analítica con IA. |
| **elempleo.com** | Política de datos de Leadersearch | Cuando la empresa que recibe la hoja de vida la usa para sus fines, **la empresa pasa a ser responsable**. Consulta gratis al menos una vez al mes. Marca de **«reclamo en trámite»**. Revocar total o parcialmente. |
| **Uber** (Colombia) | Términos generales | Se presenta como plataforma tecnológica que no presta transporte. Indemnidad y limitación **«salvo que la ley disponga lo contrario»**. |
| **Ley 1480 de 2011** | Arts. 5 (núm. 18), 37, 38, 42 a 44, 46 a 51 y 53 | Ver sección 2. |
| Mercado Libre, Computrabajo, inDrive | — | Sus sitios bloquearon la lectura automática; no los uso como fuente. |

## 2. Lo que la ley NO deja hacer (importante)

- **No existe una cláusula que me exonere de todo.** El art. 43 de la Ley 1480 deja **sin efecto de
  pleno derecho** las cláusulas que limitan la responsabilidad que la ley impone, que hacen renunciar
  al consumidor a sus derechos, que invierten la carga de la prueba o que trasladan la
  responsabilidad a un tercero. El art. 38 prohíbe que el proveedor cambie el contrato solo. Una
  cláusula abusiva no protege: se cae y además da pie a sanciones de la SIC.
- **Lo que sí protege de verdad:**
  1. **Ser portal de contacto de verdad** (art. 53): exigir a cada negocio nombre o razón social,
     cédula o NIT, dirección y teléfono; llevar ese registro y entregarlo al cliente que quiera
     reclamar y a la autoridad. Si Vitrina cumple eso, la garantía y el producto son del negocio.
  2. **Nunca tocar el dinero de los pedidos** (ya es así). La SIC dejó de ver como simple portal a
     quien interviene en el pago.
  3. **Repartir bien los papeles**: negocio = vendedor; domiciliario y conductor = independientes;
     quien publica un anuncio = responsable de su anuncio; en Gestión, el negocio = responsable de
     los datos y Vitrina = encargado.
  4. **Cumplir la Ley 1581** (autorización con prueba, datos sensibles aparte, derechos, plazos):
     las multas de la SIC por datos llegan a 2.000 salarios mínimos.
  5. **Una sociedad** (ver pendientes): hoy Vitrina está a mi nombre como persona natural y respondo
     con todo mi patrimonio.

## 3. Qué cambió en las políticas (16 dic 2026)

- **Política de datos (versión 3):** ahora por secciones claras: a quién aplica, qué datos por rol,
  **datos sensibles** (consulta a droguerías y fórmula médica, que la política anterior negaba
  tener), menores, finalidades, **tabla de permisos del teléfono**, lo que es público (reseñas,
  anuncios con celular), con quién se comparte, **Gestión como encargado**, datos fuera de Colombia,
  **decisiones automáticas** (reputación y veto, con revisión por una persona), mensajes (Ley 2300),
  derechos, plazos, **tabla de conservación**, seguridad e incidentes, servicios de otros.
- **Aviso de privacidad:** agrega el aviso de datos sensibles «facultativo» que exige el Decreto 1377.
- **Términos (versión 3):** Vitrina como **portal de contacto** con el registro de identificación de
  los negocios; errores de precio; tiempos estimados; retracto y garantía del negocio; **consultas a
  droguerías** (no es servicio de salud, 123, la droguería valida la fórmula, nada de control
  especial); **empleos, propiedades y actividades** (Vitrina no es agencia de empleo ni
  inmobiliaria; nunca pagar por adelantado); indemnidad razonable del usuario que incumple;
  avisos y comunicaciones; disposiciones generales (cesión a una futura sociedad, divisibilidad).
- **Nueva: Condiciones de Vitrina Gestión** = contrato de transmisión de datos (art. 25 del
  Decreto 1377): el negocio es responsable de los datos de sus clientes y trabajadores; Vitrina
  encargado; marcación de llegada sin GPS ni biometría; qué pasa al terminar.

## 4. Decisiones que tomé en el borrador y debo confirmar

> [!todo] Confirmar o cambiar
> - Gestión: conservar los datos **90 días** después de que el negocio se va, y avisar cambios con
>   **15 días**.
> - Edad mínima **14 años** para clientes y pasajeros (la política de Rappi dice que es para mayores de edad). ¿La subo a 18?
> - Sin publicidad por ahora. Si algún día se hace, pedir autorización aparte.

## 5. Pendientes fuera del código

> [!todo] Legales y de empresa
> - **Constituir una S.A.S.** para Vitrina (responsabilidad limitada al capital) y pasarle la app, la
>   marca y los contratos. Luego cambiar `VITRINA_RESPONSABLE` y `VITRINA_DOCUMENTO` (NIT) en el
>   `.env` del servidor. Los términos ya prevén la cesión.
> - Llenar `VITRINA_DOCUMENTO`, `VITRINA_DIRECCION` y `VITRINA_TELEFONO` en el VPS: el Decreto 1377
>   (art. 13) y la Ley 1480 (art. 50) piden identificación completa.
> - **RNBD** (Registro Nacional de Bases de Datos de la SIC): hoy no me obliga (solo a sociedades con
>   activos de más de 100.000 UVT), pero revisarlo al constituir la sociedad.
> - Revisión por un **abogado** antes de publicar en Play Store.
> - Evaluar un **seguro de responsabilidad civil** (y ciberriesgo) cuando haya usuarios reales.
> - Un **manual interno** corto de datos (quién entra al panel, qué hacer ante un incidente,
>   reportar a la SIC en el plazo que fija).

> [!todo] Cosas de la app que las políticas ya anuncian o recomiendan
> - Que la casilla de la **consulta a droguerías** diga que son datos de salud y que es voluntario, y
>   guardar en el servidor cuándo se aceptó (hoy solo vive en la pantalla).
> - Aviso junto a la foto de la fórmula: «tapa tu nombre y documento si no quieres que las droguerías
>   los vean».
> - **Borrar la foto de la fórmula** unos días después de cerrar la consulta.
> - Guardar **qué versión** de los términos aceptó cada usuario y pedir aceptar de nuevo cuando cambien
>   (hoy solo se guarda la fecha).
> - **Número de radicado** en el formulario de contacto y PQR (art. 50, literal g, de la Ley 1480).
> - Botón para **reportar anuncios** (empleos, propiedades, actividades); hoy solo se reportan reseñas.
> - Que el negocio **acepte las condiciones de Gestión** al activarla.
> - Registros del servidor con rotación (`LOG_STACK=daily` y `LOG_DAILY_DAYS`), hoy crecen sin fin.
> - Mostrar al cliente los **datos de identificación del negocio** (art. 53) o enviarlos cuando los pida.

## Conecta con
- [[_MOC Estrategia]] · [[Proteger la propiedad de Vitrina]] · [[Publicar en Play Store]] · [[Idea - Vitrina Gestión]] · [[Planes de membresía]]
