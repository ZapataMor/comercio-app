import ReembolsosPerfil from './ReembolsosPerfil';
/**
 * Botón "Mi perfil" de la topbar (parte superior derecha), visible para
 * TODOS los roles y en todas las pantallas, también en Explorar. Solo
 * muestra el ícono de la persona; al tocarlo despliega
 * justo debajo (MenuDesplegable) el menú de la cuenta PERSONAL (la persona,
 * no el negocio). Arriba, la cabecera con la inicial, el nombre de la persona
 * (nunca el del negocio) y su contacto: al tocarla abre "Mi información".
 * Debajo, recuadros pequeños con lo suyo ("Mis negocios", "Mi espacio"…), el
 * grupo "Ayuda y legal", que se abre ahí mismo, y al final "Cerrar sesión". Estando en el panel de sus
 * negocios no salen "Mis negocios" ni "Comprar": el panel ya trae esos
 * accesos ("Mis negocios" y "Explorar negocios"). El domiciliario
 * tiene además "Mis entregas", y al cliente que aún no lo es se le ofrece
 * "Ser domiciliario" en un recuadro destacado.
 *
 * Varias cuentas (ver AuthContext): el grupo "Cambiar de cuenta" trae las demás
 * con la sesión abierta en el teléfono, "Agregar cuenta" y "Cerrar todas las
 * sesiones"; "Cerrar sesión" sigue con otra de las guardadas. Con una sola
 * cuenta queda solo "Agregar cuenta".
 *
 * Al domiciliario se le muestran al lado su nivel de confiabilidad
 * (HeaderConfiabilidad) y su turno (HeaderTurno). Cambiar de negocio se
 * hace desde "Mis negocios" (cuadro del panel o este menú), no desde la topbar.
 */
import React from 'react';
import { Linking, Text, View } from 'react-native';
import { Usuario } from '../api';
import { Cuenta, useAuth } from '../AuthContext';
import { WEB_URL } from '../config';
import { useNegocio } from '../NegocioContext';
import { abrirConductor, abrirEntregas, navigationRef } from '../RootNavigation';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { PressableScale } from './anim';
import { useConfirmar } from './Confirmacion';
import HeaderConfiabilidad from './HeaderConfiabilidad';
import HeaderTurno from './HeaderTurno';
import Icon, { IconName } from './Icon';
import MenuDesplegable, { Elegir, GrupoMenu, OpcionMenu } from './MenuDesplegable';
import { Objetivo } from '../tutorial/Objetivo';
import { useSoporte } from '../useSoporte';
import { useTutorial } from '../tutorial/contexto';

type Modulo = {
  titulo: string;
  icono: IconName;
  abrir: () => void;
  /** Línea pequeña bajo el título (solo en el recuadro destacado). */
  detalle?: string;
  destacado?: boolean;
};

/** Páginas públicas del servidor (cancelaciones: cuándo se puede y cómo se devuelve una transferencia). */
const LEGALES: { titulo: string; icono: IconName; ruta: string }[] = [
  { titulo: 'Términos y condiciones', icono: 'lista', ruta: '/terminos' },
  { titulo: 'Privacidad', icono: 'escudo', ruta: '/privacidad' },
  { titulo: 'Cancelaciones y devoluciones', icono: 'refrescar', ruta: '/cancelaciones' },
];

/** Pantallas de la gestión de un negocio (además del Inicio con su panel). */
const RUTAS_NEGOCIO = new Set([
  'MisNegocios',
  'MiTienda',
  'MisProductos',
  'Equipo',
  'CuentasPago',
  'AgendaNegocio',
  'PedidosNegocio',
  'ComercioPedidoDetalle',
]);

/** ¿Está ahora en alguno de sus negocios? */
function enSusNegocios(tieneNegocios: boolean): boolean {
  const ruta = navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
  // El Inicio es la administración del negocio si tiene alguno; si no, es el
  // del administrador.
  return !!ruta && (RUTAS_NEGOCIO.has(ruta) || (ruta === 'Home' && tieneNegocios));
}

/** Módulos del menú según la cuenta y la pantalla en la que está. */
function modulosPara(roles: string[], esConductor: boolean, enNegocio: boolean, registro: Usuario['registro_domiciliario']): Modulo[] {
  // "Mi información" no va aquí: se abre tocando la cabecera con el nombre.
  const modulos: Modulo[] = [];
  // En el panel de sus negocios ya están los cuadros "Mis negocios" y
  // "Explorar negocios": aquí no se repiten.
  if (!enNegocio) {
    modulos.push({ titulo: 'Mis negocios', icono: 'tienda', abrir: () => navigationRef.navigate('MisNegocios') });
  }
  if (roles.includes('usuario')) {
    modulos.push({ titulo: 'Mis direcciones', icono: 'ubicacion', abrir: () => navigationRef.navigate('MisDirecciones') });
  }
  if (roles.includes('domiciliario')) {
    modulos.push({ titulo: 'Mis entregas', icono: 'moto', abrir: abrirEntregas });
  }
  if (esConductor) {
    modulos.push({ titulo: 'Modo conductor', icono: 'carro', abrir: () => abrirConductor() });
  }
  // Propiedades, actividades, vacantes, postulaciones y citas: una lista
  // aparte (MiEspacioScreen) en vez de cinco opciones aquí.
  modulos.push({ titulo: 'Mi espacio', icono: 'cuadricula', abrir: () => navigationRef.navigate('MiEspacio') });
  if (roles.includes('usuario') && !roles.includes('domiciliario')) {
    modulos.push({
      titulo: 'Ser domiciliario',
      detalle:
        registro === 'pendiente'
          ? 'Estamos revisando tus datos'
          : registro === 'rechazado'
            ? 'Debes corregir tus datos'
            : 'Lleva pedidos de los negocios a los clientes',
      icono: 'moto',
      abrir: () => navigationRef.navigate('SerDomiciliario'),
      destacado: true,
    });
  }
  return modulos;
}

const nombreCompleto = (u: Usuario) => [u.name, u.apellidos].filter(Boolean).join(' ');
const inicial = (u: Usuario) => u.name.trim().charAt(0).toUpperCase() || '?';
/** Correo o, si se registró con el celular, el celular. */
const contacto = (u: Usuario) => u.email || u.telefono || '';

/**
 * Las opciones del menú de la cuenta: devuelve la función que arma sus
 * renglones (se llama al abrir el menú o el panel).
 */
export function useOpcionesPerfil(): (elegir: Elegir) => React.ReactNode[] {
  const soporte = useSoporte();
  const styles = useStyles();
  const { c } = useTheme();
  const { auth, cuentas, cambiarCuenta, agregarCuenta, salir, salirDeTodas } = useAuth();
  const { negocios } = useNegocio();
  const toast = useToast();
  const confirmar = useConfirmar();
  const { abrirAyuda } = useTutorial();
  const user = auth?.user;
  // Las demás cuentas con la sesión abierta en este teléfono (la más reciente primero).
  const otras = cuentas.filter(cuenta => cuenta.user.id !== user?.id);

  function cambiarA(cuenta: Cuenta) {
    cambiarCuenta(cuenta.user.id);
    toast.info('Cambiaste de cuenta', `Ahora estás como ${nombreCompleto(cuenta.user)}.`);
  }

  function cerrarSesion() {
    const siguiente = salir();
    if (siguiente) {
      toast.info('Sesión cerrada', `Sigues como ${nombreCompleto(siguiente.user)}.`);
    }
  }

  function cerrarTodas() {
    confirmar({
      icono: 'salir',
      titulo: '¿Cerrar todas las sesiones?',
      texto:
        `Saldrás de las ${cuentas.length} cuentas abiertas en este teléfono. ` +
        'Para volver a entrar a cada una necesitarás su celular y su clave (y, en este teléfono, el código de WhatsApp).',
      textoBoton: 'Cerrar todas',
      textoCancelar: 'Cancelar',
      peligro: true,
      accion: salirDeTodas,
    });
  }

  return (elegir: Elegir) => [
          !!user && (
            <PressableScale
              style={styles.cabecera}
              accessibilityRole="button"
              accessibilityLabel={`Mi información: ${nombreCompleto(user)}`}
              onPress={() => elegir(() => navigationRef.navigate('MiInformacion'))}>
              <View style={styles.avatar}>
                <Text style={styles.avatarTxt}>{inicial(user)}</Text>
              </View>
              <View style={styles.cabeceraTexto}>
                <Text style={styles.nombre} numberOfLines={1}>
                  {nombreCompleto(user)}
                </Text>
                <Text style={styles.email} numberOfLines={1}>
                  {contacto(user)}
                </Text>
              </View>
              {/* con varias cuentas, marca cuál es la activa */}
              {otras.length > 0 && <Icon name="check" size={18} color={c.success} strokeWidth={2} />}
              <Icon name="chevron" size={18} color={c.chevron} />
            </PressableScale>
          ),
          ...modulosPara(user?.roles ?? [], !!user?.conductor, enSusNegocios(negocios.length > 0), user?.registro_domiciliario).map(m => (
            <OpcionMenu
              icono={m.icono}
              titulo={m.titulo}
              detalle={m.detalle}
              variante={m.destacado ? 'destacado' : undefined}
              onPress={() => elegir(m.abrir)}
            />
          )),
          negocios.length > 0 && <ReembolsosPerfil />,
          // Lo que casi nunca se toca: ayuda y textos legales, juntos.
          <GrupoMenu icono="ayuda" titulo="Ayuda y legal">
            {/* Guías paso a paso (la misma lista de «¿No sabes cómo hacer algo?»). */}
            <OpcionMenu icono="ayuda" titulo="¿Cómo se usa?" detalle="Guías paso a paso" onPress={() => elegir(abrirAyuda)} />
            {/* Soporte de Vitrina por WhatsApp (sin número configurado no aparece). */}
            {soporte.disponible && (
              <OpcionMenu
                icono="whatsapp"
                titulo="Soporte"
                detalle={soporte.horario || 'Escríbenos por WhatsApp'}
                onPress={() => elegir(() => soporte.abrir())}
              />
            )}
            {LEGALES.map(l => (
              <OpcionMenu key={l.ruta} icono={l.icono} titulo={l.titulo} onPress={() => elegir(() => Linking.openURL(`${WEB_URL}${l.ruta}`))} />
            ))}
          </GrupoMenu>,
          // Con una sola cuenta no hay nada que agrupar.
          otras.length === 0 ? (
            <OpcionMenu icono="mas" titulo="Agregar cuenta" onPress={() => elegir(agregarCuenta)} />
          ) : (
            <GrupoMenu icono="usuarios" titulo="Cambiar de cuenta" detalle={`${cuentas.length} abiertas`}>
              {otras.map(cuenta => (
                <PressableScale
                  key={cuenta.user.id}
                  style={styles.cuenta}
                  accessibilityRole="button"
                  accessibilityLabel={`Cambiar a la cuenta de ${nombreCompleto(cuenta.user)}`}
                  onPress={() => elegir(() => cambiarA(cuenta))}>
                  <View style={[styles.avatar, styles.avatarOtra]}>
                    <Text style={[styles.avatarTxt, styles.avatarOtraTxt]}>{inicial(cuenta.user)}</Text>
                  </View>
                  <View style={styles.cabeceraTexto}>
                    <Text style={styles.cuentaNombre} numberOfLines={1}>
                      {nombreCompleto(cuenta.user)}
                    </Text>
                    <Text style={styles.email} numberOfLines={1}>
                      {contacto(cuenta.user)}
                    </Text>
                  </View>
                </PressableScale>
              ))}
              <OpcionMenu icono="mas" titulo="Agregar cuenta" onPress={() => elegir(agregarCuenta)} />
              <OpcionMenu icono="salir" titulo="Cerrar todas las sesiones" onPress={() => elegir(cerrarTodas)} />
            </GrupoMenu>
          ),
          <OpcionMenu
            icono="salir"
            titulo="Cerrar sesión"
            detalle={otras.length > 0 ? `Sigues como ${otras[0].user.name.trim()}` : undefined}
            variante="peligro"
            onPress={() => elegir(cerrarSesion)}
          />,
        ];
}

export default function HeaderPerfil() {
  const styles = useStyles();
  const opciones = useOpcionesPerfil();
  return (
    <View style={styles.fila}>
      <HeaderConfiabilidad />
      <HeaderTurno />
      <Objetivo id="perfil.menu" enBarra>
        <MenuDesplegable vidrio icono="usuario" etiqueta="Mi perfil" renglones={opciones} />
      </Objetivo>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Tocable (abre Mi información): recuadro como las demás opciones.
  cabecera: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10,
    borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent',
  },
  avatar: {
    width: 36, height: 36, borderRadius: radius.pill, backgroundColor: c.accent,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarTxt: { color: c.onAccent, fontFamily: font.displayExtra, fontSize: 15 },
  cabeceraTexto: { flex: 1 },
  nombre: { fontSize: 14, fontFamily: font.bold, color: c.textStrong },
  email: { fontSize: 12, fontFamily: font.regular, color: c.muted, marginTop: 1 },
  // Otra cuenta guardada: renglón como las opciones del menú, con su inicial.
  cuenta: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10,
    borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent',
  },
  avatarOtra: { width: 30, height: 30, backgroundColor: c.accentSoft },
  avatarOtraTxt: { color: c.textStrong, fontSize: 13 },
  cuentaNombre: { fontSize: 14, fontFamily: font.semibold, color: c.textStrong },
}));
