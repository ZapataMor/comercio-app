/**
 * Íconos de línea fina (solo borde), en el estilo de la referencia.
 * Dibujados con react-native-svg para que se vean nítidos y consistentes,
 * con color y grosor configurables. Reemplazan a los emojis de la app.
 *
 * Uso: <Icon name="tienda" size={24} color="#4f46e5" />
 */
import React from 'react';
import { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Circle, G, Path, Polyline, Rect, Svg } from 'react-native-svg';

export type IconName =
  | 'sin-internet'
  | 'casa'
  | 'tienda'
  | 'negocios'
  | 'etiqueta'
  | 'bolsa'
  | 'herramientas'
  | 'moto'
  | 'usuario'
  | 'usuarios'
  | 'ubicacion'
  | 'telefono'
  | 'tarjeta'
  | 'caja'
  | 'basura'
  | 'editar'
  | 'carrito'
  | 'efectivo'
  | 'banco'
  | 'check'
  | 'mas'
  | 'menos'
  | 'cerrar'
  | 'imagen'
  | 'chevron'
  | 'atras'
  | 'lista'
  | 'lupa'
  | 'reloj'
  | 'calendario'
  | 'mapa'
  | 'escudo'
  | 'estrella'
  | 'alerta'
  | 'salir'
  | 'llave'
  | 'fiesta'
  | 'cama'
  | 'ducha'
  | 'area'
  | 'refrescar'
  | 'ojo'
  | 'ojo-cerrado'
  | 'sobre'
  | 'candado'
  | 'girar-derecha'
  | 'girar-izquierda'
  | 'recto'
  | 'vuelta-u'
  | 'glorieta'
  | 'bandera'
  | 'whatsapp'
  | 'maletin'
  | 'bus'
  | 'carro'
  | 'taxi'
  | 'motocarro'
  | 'camion'
  | 'camara'
  | 'hospital'
  | 'ayuda'
  | 'cuadricula'
  | 'correr'
  | 'bicicleta'
  | 'rayo'
  | 'grifo'
  | 'aire'
  | 'lavadora'
  | 'nevera'
  | 'tijeras'
  | 'brocha'
  | 'celular'
  | 'computador'
  | 'televisor'
  | 'escoba'
  | 'llanta'
  | 'gota';

const GLYPHS: Record<IconName, React.ReactNode> = {
  'sin-internet': <><Path d="M2 2l20 20M3 8a16 16 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0" /><Circle cx="12" cy="20" r="1" /></>,
  casa: (
    <>
      <Path d="M3 10.5 12 3l9 7.5" />
      <Path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <Path d="M9.5 21v-6h5v6" />
    </>
  ),
  tienda: (
    <>
      <Path d="M3 9l1.4-5h15.2L21 9" />
      <Path d="M3 9h18" />
      <Path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" />
      <Path d="M9.5 20.5v-5.5h5v5.5" />
    </>
  ),
  // Varios negocios: capas apiladas (la tienda sola es el Abierto/Cerrado).
  negocios: (
    <>
      <Path d="M12 3 3 7.5 12 12l9-4.5L12 3z" />
      <Path d="M3 12l9 4.5 9-4.5" />
      <Path d="M3 16.5 12 21l9-4.5" />
    </>
  ),
  etiqueta: (
    <>
      <Path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 12.9V3.5h9.4l8.2 8.2a2 2 0 0 1 0 1.7z" />
      <Circle cx="7.5" cy="7.5" r="1.2" />
    </>
  ),
  bolsa: (
    <>
      <Path d="M6 2 3.5 6.5V20a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1V6.5L18 2z" />
      <Path d="M3.5 6.5h17" />
      <Path d="M16 10a4 4 0 0 1-8 0" />
    </>
  ),
  herramientas: (
    <Path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z" />
  ),
  moto: (
    <>
      <Circle cx="6" cy="16.5" r="3" />
      <Circle cx="18" cy="16.5" r="3" />
      <Path d="M6 16.5 9.5 9H15l3 7.5" />
      <Path d="M9.5 9 8 6H6" />
      <Path d="M15 9h3" />
    </>
  ),
  usuario: (
    <>
      <Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <Circle cx="12" cy="7" r="4" />
    </>
  ),
  usuarios: (
    <>
      <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <Circle cx="9" cy="7" r="4" />
      <Path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <Path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  ubicacion: (
    <>
      <Path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <Circle cx="12" cy="10" r="3" />
    </>
  ),
  telefono: (
    <Path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
  ),
  tarjeta: (
    <>
      <Rect x="2" y="5" width="20" height="14" rx="2" />
      <Path d="M2 10h20" />
    </>
  ),
  caja: (
    <>
      <Path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <Polyline points="3.3 7 12 12 20.7 7" />
      <Path d="M12 22V12" />
    </>
  ),
  editar: (
    <>
      <Path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16v4Z" />
      <Path d="M13.5 6.5l4 4" />
    </>
  ),
  basura: (
    <>
      <Path d="M3 6h18" />
      <Path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <Path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <Path d="M10 11v6" />
      <Path d="M14 11v6" />
    </>
  ),
  carrito: (
    <>
      <Circle cx="9" cy="21" r="1.6" />
      <Circle cx="19" cy="21" r="1.6" />
      <Path d="M2 3h2.5l2.3 12.2a1.6 1.6 0 0 0 1.6 1.3h9.1a1.6 1.6 0 0 0 1.6-1.3L21.5 7H6" />
    </>
  ),
  efectivo: (
    <>
      <Rect x="2" y="6" width="20" height="12" rx="2" />
      <Circle cx="12" cy="12" r="2.5" />
      <Path d="M5.5 9.5v5" />
      <Path d="M18.5 9.5v5" />
    </>
  ),
  banco: (
    <>
      <Path d="M3 9.5 12 4l9 5.5" />
      <Path d="M4 9.5h16" />
      <Path d="M5.5 10v8" />
      <Path d="M9.5 10v8" />
      <Path d="M14.5 10v8" />
      <Path d="M18.5 10v8" />
      <Path d="M3 20.5h18" />
    </>
  ),
  check: <Path d="M20 6 9 17l-5-5" />,
  mas: <Path d="M12 5v14M5 12h14" />,
  menos: <Path d="M5 12h14" />,
  cerrar: (
    <>
      <Path d="M18 6 6 18" />
      <Path d="M6 6l12 12" />
    </>
  ),
  imagen: (
    <>
      <Rect x="3" y="3" width="18" height="18" rx="2" />
      <Circle cx="8.5" cy="8.5" r="1.5" />
      <Path d="M21 15l-5-5L5 21" />
    </>
  ),
  chevron: <Path d="M9 6l6 6-6 6" />,
  // Flecha hacia la izquierda: volver a la pantalla anterior.
  atras: (
    <>
      <Path d="M19 12H5" />
      <Path d="M11 18l-6-6 6-6" />
    </>
  ),
  estrella: <Path d="M12 2.8l2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.31l-5.69 2.99 1.09-6.33-4.6-4.49 6.36-.92z" />,
  lista: (
    <>
      <Path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2" />
      <Rect x="8" y="2" width="8" height="4" rx="1" />
      <Path d="M8 11h8" />
      <Path d="M8 15h8" />
      <Path d="M8 19h5" />
    </>
  ),
  lupa: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Path d="M21 21l-4.3-4.3" />
    </>
  ),
  reloj: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7.5V12l3 2" />
    </>
  ),
  calendario: (
    <>
      <Rect x="3" y="4.5" width="18" height="16.5" rx="2" />
      <Path d="M3 9.5h18" />
      <Path d="M8 2.5v4" />
      <Path d="M16 2.5v4" />
    </>
  ),
  mapa: (
    <>
      <Path d="M9 4 3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4z" />
      <Path d="M9 4v13.5" />
      <Path d="M15 6.5V20" />
    </>
  ),
  // Confiabilidad (reputación de negocios y domiciliarios).
  escudo: (
    <>
      <Path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3z" />
      <Path d="M8.8 12.2l2.2 2.2 4.2-4.4" />
    </>
  ),
  alerta: (
    <>
      <Path d="M10.3 4.1 2.6 17.5a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.1a2 2 0 0 0-3.4 0z" />
      <Path d="M12 9.5v4" />
      <Path d="M12 17h.01" />
    </>
  ),
  // Propiedades: alquiler (llave), patios para eventos (globos), habitaciones,
  // baños y área.
  llave: (
    <>
      <Circle cx="7.5" cy="15.5" r="4.5" />
      <Path d="M10.7 12.3 20 3" />
      <Path d="M17 6l3 3" />
      <Path d="M14.5 8.5l2.5 2.5" />
    </>
  ),
  fiesta: (
    <>
      <Path d="M9 3.5c-2.8 0-5 2.3-5 5.2C4 12 6.6 14.8 9 15.5c2.4-.7 5-3.5 5-6.8 0-2.9-2.2-5.2-5-5.2z" />
      <Path d="M9 15.5 8 17.2h2L9 15.5" />
      <Path d="M9 17.2c0 1.8 1.2 2.4 1.2 3.8" />
      <Path d="M16.5 7.5c-1.1.6-1.9 1.9-1.9 3.4 0 2.5 2 4.6 3.9 5.1 1.9-.5 3.5-2.6 3.5-5.1 0-2.6-1.7-4.2-3.7-4.2" />
      <Path d="M18.5 16v5" />
    </>
  ),
  cama: (
    <>
      <Path d="M3 18V6" />
      <Path d="M3 13h18v5" />
      <Path d="M21 13v-2a3 3 0 0 0-3-3h-7v5" />
      <Circle cx="7" cy="10" r="2" />
      <Path d="M3 18h18" />
    </>
  ),
  ducha: (
    <>
      <Path d="M4 21V7a4 4 0 0 1 8 0" />
      <Path d="M9 7h6" />
      <Path d="M10.5 11v.01M13.5 11v.01M10.5 14v.01M13.5 14v.01M12 17v.01M15 17v.01M16.5 13v.01" />
    </>
  ),
  area: (
    <>
      <Rect x="4" y="4" width="16" height="16" rx="1.5" />
      <Path d="M4 9h3M4 14h3M9 4v3M14 4v3" />
    </>
  ),
  whatsapp: (
    <>
      <Path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.2A8.5 8.5 0 1 1 20.5 11.6z" />
      <Path d="M9 8.8c0 3.3 2.7 6.2 6 6.2l1.2-1.5-2-1-1 .9c-1-.5-2-1.5-2.5-2.5l.9-1-1-2z" />
    </>
  ),
  // Actualizar: flecha en círculo.
  refrescar: (
    <>
      <Path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <Path d="M21 3v5h-5" />
    </>
  ),
  // Ver la contraseña: ojo abierto.
  ojo: (
    <>
      <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
  // Ocultar la contraseña: ojo tachado.
  'ojo-cerrado': (
    <>
      <Path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17.8 17.8 0 0 1-2.9 3.9" />
      <Path d="M6.6 6.6A17.6 17.6 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <Path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <Path d="M2 2l20 20" />
    </>
  ),
  // Campos del login: correo (sobre) y contraseña (candado).
  sobre: (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2" />
      <Path d="M3 7l9 6 9-6" />
    </>
  ),
  candado: (
    <>
      <Rect x="4" y="11" width="16" height="10" rx="2" />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  // Indicaciones de «Cómo llegar»: girar, seguir derecho, vuelta en U,
  // glorieta y la bandera de llegada.
  'girar-derecha': (
    <>
      <Path d="M7 21v-8a4 4 0 0 1 4-4h9" />
      <Path d="M16 5l4 4-4 4" />
    </>
  ),
  'girar-izquierda': (
    <>
      <Path d="M17 21v-8a4 4 0 0 0-4-4H4" />
      <Path d="M8 5L4 9l4 4" />
    </>
  ),
  recto: (
    <>
      <Path d="M12 21V4" />
      <Path d="M6 10l6-6 6 6" />
    </>
  ),
  'vuelta-u': (
    <>
      <Path d="M17 21V10a5 5 0 0 0-10 0v9" />
      <Path d="M3 15l4 4 4-4" />
    </>
  ),
  glorieta: (
    <>
      <Circle cx="12" cy="9" r="5" />
      <Path d="M12 14v7" />
      <Path d="M17 4v4h-4" />
    </>
  ),
  bandera: (
    <>
      <Path d="M5 21V4" />
      <Path d="M5 4h12l-2.5 4.5L17 13H5" />
    </>
  ),
  // Cerrar sesión: puerta con flecha hacia afuera.
  salir: (
    <>
      <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <Path d="M16 17l5-5-5-5" />
      <Path d="M21 12H9" />
    </>
  ),
  // Signo de pregunta en un círculo: ayuda y tutoriales.
  // Ofertas laborales.
  maletin: (
    <>
      <Rect x="3" y="7" width="18" height="13" rx="2" />
      <Path d="M8.5 7V5.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5V7" />
      <Path d="M3 12.5h18" />
    </>
  ),
  // Transporte: el bus (intermunicipal) y el carro (taxi).
  bus: (
    <>
      <Path d="M5 17V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v11z" />
      <Path d="M5 11h14" />
      <Path d="M8 14.5h.01M16 14.5h.01" />
      <Path d="M7.5 17v3M16.5 17v3" />
    </>
  ),
  carro: (
    <>
      <Path d="M5 17H3v-5l2-5h14l2 5v5h-2" />
      <Path d="M3 12h18" />
      <Path d="M9 17h6" />
      <Circle cx="7" cy="17" r="2" />
      <Circle cx="17" cy="17" r="2" />
    </>
  ),
  taxi: (
    <>
      <Path d="M5 18H3v-5l2-5h14l2 5v5h-2" />
      <Path d="M3 13h18" />
      <Path d="M9 18h6" />
      <Path d="M9 8V4.5h6V8" />
      <Circle cx="7" cy="18" r="2" />
      <Circle cx="17" cy="18" r="2" />
    </>
  ),
  // Tres ruedas: cabina adelante y carpa atrás.
  motocarro: (
    <>
      <Path d="M4 17H2.5V5H15l4.5 7 2 1.5V17H20" />
      <Path d="M8 17h8" />
      <Path d="M2.5 11.5H19M12 5v12" />
      <Circle cx="6" cy="17.5" r="2" />
      <Circle cx="18" cy="17.5" r="2" />
    </>
  ),
  camion: (
    <>
      <Path d="M5 17H2V5h12v12H9" />
      <Path d="M14 9h4l4 4.5V17h-2M14 17h2" />
      <Circle cx="7" cy="17.5" r="2" />
      <Circle cx="18" cy="17.5" r="2" />
    </>
  ),
  hospital: (
    <>
      <Rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <Path d="M12 8v8M8 12h8" />
    </>
  ),
  camara: (
    <>
      <Path d="M3 8a2 2 0 0 1 2-2h2.5L9 4h6l1.5 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <Circle cx="12" cy="13" r="4" />
    </>
  ),
  ayuda: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.2 1-1.2 1.8v.5" />
      <Path d="M12 17.2v.1" />
    </>
  ),
  // «Más» de la barra de Explorar: cuatro casillas (abre los otros catálogos).
  cuadricula: (
    <>
      <Rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
      <Rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
      <Rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
      <Rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
    </>
  ),
  // Actividades: una persona corriendo y la bicicleta.
  correr: (
    <>
      <Circle cx="13.5" cy="4.5" r="1.6" />
      <Path d="M4 17l5 1 .75-1.5" />
      <Path d="M15 21v-4l-4-3 1-6" />
      <Path d="M7 12V9l5-1 3 3 3 1" />
    </>
  ),
  bicicleta: (
    <>
      <Circle cx="5.5" cy="17.5" r="3.5" />
      <Circle cx="18.5" cy="17.5" r="3.5" />
      <Path d="M12 19v-4l-3-3 5-4 2 3h3" />
      <Circle cx="17" cy="4.5" r="1.4" />
    </>
  ),
  // Servicios generales («Servicios más pedidos» y «Más servicios»).
  rayo: <Path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12z" />,
  grifo: (
    <>
      <Path d="M3.5 7v6" />
      <Path d="M3.5 10H13a4 4 0 0 1 4 4v1" />
      <Path d="M8 10V6.5M5.5 4.5h5" />
      <Path d="M15 15h4" />
      <Path d="M17 18.2c-.6.8-.9 1.3-.9 1.8a.9.9 0 0 0 1.8 0c0-.5-.3-1-.9-1.8z" />
    </>
  ),
  aire: (
    <>
      <Rect x="2.5" y="5" width="19" height="8" rx="2" />
      <Path d="M6 10h12" />
      <Path d="M8 16c0 1 .8 1.5.8 2.5M12 16c0 1 .8 1.5.8 2.5M16 16c0 1 .8 1.5.8 2.5" />
    </>
  ),
  lavadora: (
    <>
      <Rect x="4" y="2.5" width="16" height="19" rx="2.5" />
      <Path d="M4 7h16" />
      <Circle cx="12" cy="14" r="4.5" />
      <Path d="M7 4.8h.01M10 4.8h.01" />
      <Path d="M9.5 14.5c1-.8 2-.8 3 0s2 .8 3 0" />
    </>
  ),
  nevera: (
    <>
      <Rect x="5" y="2.5" width="14" height="19" rx="2.5" />
      <Path d="M5 10h14" />
      <Path d="M8.5 5.5v2M8.5 13v3" />
    </>
  ),
  tijeras: (
    <>
      <Circle cx="6" cy="6" r="3" />
      <Circle cx="6" cy="18" r="3" />
      <Path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" />
    </>
  ),
  // Rodillo de pintar.
  brocha: (
    <>
      <Rect x="3" y="3" width="14" height="5" rx="1.5" />
      <Path d="M17 5.5h2.5a1 1 0 0 1 1 1V10a1 1 0 0 1-1 1H11v3" />
      <Rect x="9.5" y="14" width="3" height="7" rx="1" />
    </>
  ),
  celular: (
    <>
      <Rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <Path d="M11 18.5h2" />
    </>
  ),
  computador: (
    <>
      <Rect x="4" y="4.5" width="16" height="11" rx="1.8" />
      <Path d="M2 19.5h20" />
    </>
  ),
  televisor: (
    <>
      <Rect x="2.5" y="6.5" width="19" height="13" rx="2" />
      <Path d="M8 2.5l4 4 4-4" />
    </>
  ),
  escoba: (
    <>
      <Path d="M20.5 3.5 13 11" />
      <Path d="M10.5 8.5l5 5" />
      <Path d="M10.5 8.5 4 15l5 5 6.5-6.5" />
      <Path d="M6.5 17.5l2.5-2.5M9 20l2.5-2.5" />
    </>
  ),
  llanta: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Circle cx="12" cy="12" r="3.5" />
      <Path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21" />
    </>
  ),
  gota: (
    <>
      <Path d="M12 2.8s-6.5 7-6.5 11.7a6.5 6.5 0 0 0 13 0C18.5 9.8 12 2.8 12 2.8z" />
      <Path d="M9 15a3 3 0 0 0 3 3" />
    </>
  ),
};


export type IconProps = {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** Acepta también estilos de texto (p. ej. heredados de un emoji) por comodidad. */
  style?: StyleProp<ViewStyle | TextStyle>;
};

/** Un nombre de ícono que llega del servidor: si esta versión no lo tiene, uno de ubicación. */
export const iconoSeguro = (nombre: string): IconName => (nombre in GLYPHS ? (nombre as IconName) : 'ubicacion');

export default function Icon({ name, size = 22, color = '#0f172a', strokeWidth = 1.8, style }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={style as StyleProp<ViewStyle>}>
      <G
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round">
        {GLYPHS[name]}
      </G>
    </Svg>
  );
}
