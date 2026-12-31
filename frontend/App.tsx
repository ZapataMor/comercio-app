import CargaMascota from './src/components/mascota/CargaMascota';
import EstadoConexion from './src/components/EstadoConexion';
/**
 * Comercio — app móvil (React Native)
 * Navegación con React Navigation + sesión persistente (AsyncStorage).
 */
import { DarkTheme, DefaultTheme, InitialState, NavigationContainer, Theme } from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackHeaderProps } from '@react-navigation/native-stack';
import React from 'react';
import { AppState, StatusBar, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAlarmaPedidos } from './src/alarmaPedidos';
import { guardarNavegacion, leerRecuerdo, RECORDAR_PANTALLAS } from './src/recordarPantallas';
import { Colores, font, makeStyles, ThemeProvider, useTheme } from './src/theme';
import { AuthProvider, useAuth } from './src/AuthContext';
import { CartProvider } from './src/CartContext';
import { PedidoPendienteProvider } from './src/PedidoPendienteContext';
import VigilarCarrito from './src/components/VigilarCarrito';
import EnvioPedidoAviso from './src/components/EnvioPedidoAviso';
import AvisoPedidoNuevo from './src/components/AvisoPedidoNuevo';
import AvisoPedidoTienda from './src/components/AvisoPedidoTienda';
import AvisoCompletarInfo from './src/components/AvisoCompletarInfo';
import BarraCliente from './src/components/BarraCliente';
import { FONDO_VIDRIO_PROPIEDAD } from './src/fondosVidrio';
import { CapaVueloPortada, listaDetras } from './src/components/VueloPortada';
import { ConfirmacionProvider } from './src/components/Confirmacion';
import ConfirmarCierre from './src/components/ConfirmarCierre';
import AceptarUbicacion from './src/components/AceptarUbicacion';
import OfertaPedido from './src/components/OfertaPedido';
import { AppDesenfocable } from './src/components/Desenfoque';
import { CapaOndaAgua } from './src/components/OndaAgua';
import EspacioTeclado from './src/components/EspacioTeclado';
import { FlyToCartProvider } from './src/components/FlyToCart';
import BotonEntrar from './src/components/BotonEntrar';
import HeaderPerfil from './src/components/HeaderPerfil';
import HeaderVitrina from './src/components/HeaderVitrina';
import { CapaMenus } from './src/components/MenuDesplegable';
import { VitrinaHeaderLogo } from './src/components/Logo';
import SplashVitrina from './src/components/SplashVitrina';
import SalirConDobleAtras from './src/components/SalirConDobleAtras';
import { NegocioProvider, useNegocio } from './src/NegocioContext';
import { configurarMensajesForeground } from './src/pushNotifications';
import { abrirDestinoTrasEntrar, abrirNotificacion, navigationRef, procesarNotificacionPendiente, rutaInicio } from './src/RootNavigation';
import { ToastProvider } from './src/Toast';
import BotonAyuda from './src/tutorial/BotonAyuda';
import { RaizTutorial } from './src/tutorial/Objetivo';
import { TutorialProvider } from './src/tutorial/TutorialContext';
import { avisarTropiezo } from './src/tutorial/tropiezos';
import { avisarCambioDesdePush, useAvisosEnVivo } from './src/usePolling';
import { actualizarCanalesEnVivo, conectarEnVivo, desconectarEnVivo } from './src/enVivo';
import { Usuario } from './src/api';
import { useToast } from './src/Toast';
import { RootStackParamList } from './src/navTypes';
import HomeScreen from './src/screens/HomeScreen';
import MiInformacionScreen from './src/screens/MiInformacionScreen';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import RegistroGoogleScreen from './src/screens/RegistroGoogleScreen';
import CompletarCuentaScreen from './src/screens/CompletarCuentaScreen';
import MiTiendaScreen from './src/screens/MiTiendaScreen';
import ResenasScreen from './src/screens/ResenasScreen';
import MisNegociosScreen from './src/screens/MisNegociosScreen';
import EntrarWebScreen from './src/screens/EntrarWebScreen';
import MisProductosScreen from './src/screens/MisProductosScreen';
import MisServiciosScreen from './src/screens/MisServiciosScreen';
import ProduccionScreen from './src/screens/ProduccionScreen';
import ProduccionEtapaScreen from './src/screens/ProduccionEtapaScreen';
import EquipoScreen from './src/screens/EquipoScreen';
import CuentasPagoScreen from './src/screens/CuentasPagoScreen';
import AgendarCitaScreen from './src/screens/AgendarCitaScreen';
import CitasScreen from './src/screens/CitasScreen';
import MiEspacioScreen from './src/screens/MiEspacioScreen';
import ComercioPedidoDetalleScreen from './src/screens/ComercioPedidoDetalleScreen';
import PedidosNegocioScreen from './src/screens/PedidosNegocioScreen';
import ConsultarMercadoScreen from './src/screens/ConsultarMercadoScreen';
import ConsultaScreen from './src/screens/ConsultaScreen';
import ConsultasNegocioScreen from './src/screens/ConsultasNegocioScreen';
import ResponderConsultaScreen from './src/screens/ResponderConsultaScreen';
import ExplorarScreen from './src/screens/ExplorarScreen';
import EscaparateScreen from './src/screens/EscaparateScreen';
import BuscarScreen from './src/screens/BuscarScreen';
import MasServiciosScreen from './src/screens/MasServiciosScreen';
import ServiciosSeccionScreen from './src/screens/ServiciosSeccionScreen';
import NegocioScreen from './src/screens/NegocioScreen';
import { AtrasLogoVidrio, BarraVidrioTienda } from './src/components/BarraVidrioNegocio';
import AdminTableroScreen from './src/screens/AdminTableroScreen';
import AdminUsuariosScreen from './src/screens/AdminUsuariosScreen';
import AdminNegociosScreen from './src/screens/AdminNegociosScreen';
import AdminPedidosScreen from './src/screens/AdminPedidosScreen';
import AdminReportesScreen from './src/screens/AdminReportesScreen';
import AdminBarriosScreen from './src/screens/AdminBarriosScreen';
import AdminConductoresScreen from './src/screens/AdminConductoresScreen';
import AdminReputacionScreen from './src/screens/AdminReputacionScreen';
import AdminResenasScreen from './src/screens/AdminResenasScreen';
import EntregasScreen from './src/screens/EntregasScreen';
import PedidosEntregadosScreen from './src/screens/PedidosEntregadosScreen';
import CarritoScreen from './src/screens/CarritoScreen';
import MisDireccionesScreen from './src/screens/MisDireccionesScreen';
import CheckoutScreen from './src/screens/CheckoutScreen';
import MisPedidosScreen from './src/screens/MisPedidosScreen';
import PedidoDetalleScreen from './src/screens/PedidoDetalleScreen';
import MapaScreen from './src/screens/MapaScreen';
import RutaScreen from './src/screens/RutaScreen';
import MapaPropiedadesScreen from './src/screens/MapaPropiedadesScreen';
import PropiedadScreen from './src/screens/PropiedadScreen';
import MisPropiedadesScreen from './src/screens/MisPropiedadesScreen';
import EditarPropiedadScreen from './src/screens/EditarPropiedadScreen';
import ActividadScreen from './src/screens/ActividadScreen';
import MisActividadesScreen from './src/screens/MisActividadesScreen';
import EditarActividadScreen from './src/screens/EditarActividadScreen';
import EmpleoScreen from './src/screens/EmpleoScreen';
import MisEmpleosScreen from './src/screens/MisEmpleosScreen';
import EditarEmpleoScreen from './src/screens/EditarEmpleoScreen';
import MisPostulacionesScreen from './src/screens/MisPostulacionesScreen';
import MisCotizacionesScreen from './src/screens/MisCotizacionesScreen';
import CotizacionScreen from './src/screens/CotizacionScreen';
import GananciasScreen from './src/screens/GananciasScreen';
import PedirViajeScreen from './src/screens/PedirViajeScreen';
import ViajeScreen from './src/screens/ViajeScreen';
import ConductorScreen from './src/screens/ConductorScreen';
import SerDomiciliarioScreen from './src/screens/SerDomiciliarioScreen';
import SalidaScreen from './src/screens/SalidaScreen';
import PublicarSalidaScreen from './src/screens/PublicarSalidaScreen';
import RastreoConductor from './src/components/RastreoConductor';
import RegistroDomiciliarioAlDia from './src/components/RegistroDomiciliarioAlDia';

const Stack = createNativeStackNavigator<RootStackParamList>();

// Logo de la marca (día/noche según la hora) como título del header.
const tituloVitrina = () => <VitrinaHeaderLogo />;
// Barra superior propia (ver HeaderVitrina).
const barraVitrina = (props: NativeStackHeaderProps) => <HeaderVitrina {...props} />;
// Tienda: barra transparente, la portada sube detrás. Sin franja: atrás y el
// logo van en una píldora de vidrio (un solo botón) y Mi perfil en su círculo.
const atrasLogoVidrio = () => <AtrasLogoVidrio />;
const atrasPropiedad = () => <AtrasLogoVidrio fuente={FONDO_VIDRIO_PROPIEDAD} />;
const sinTitulo = () => null;
const barraTienda = (props: NativeStackHeaderProps) => <BarraVidrioTienda {...props} />;
const barraVidrioNegocio = { header: barraTienda, headerTransparent: true, headerLeft: atrasLogoVidrio, headerTitle: sinTitulo };
/** Con la foto volando desde Explorar (VueloPortada) las pantallas se funden en su sitio. */
const conVuelo = (vuelo?: boolean) => vuelo
  ? { animation: 'fade' as const, ...(listaDetras() ? { presentation: 'transparentModal' as const } : null) }
  : null;
// Arriba a la derecha de la vitrina pública.
const botonIniciarSesion = () => <BotonEntrar texto="Iniciar sesión o registrarse" />;

/** Tema de React Navigation alineado con el modo (fondos de transición, header). */
function temaNavegacion(c: Colores, noche: boolean): Theme {
  const base = noche ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: noche,
    colors: {
      ...base.colors,
      primary: c.accent,
      background: c.bg,
      card: c.header,
      text: c.onHeader,
      border: c.border,
      notification: c.accent,
    },
  };
}

/** `listo`: ya terminó el splash (los avisos emergentes esperan a que acabe). */
function Navegacion({ listo }: { listo: boolean }) {
  const { c, modo, login } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { auth, cargando, porCompletar, agregando } = useAuth();
  const roles = auth?.user.roles ?? [];
  // Ruta actual: la barra flotante del cliente decide con ella qué mostrar.
  const [ruta, setRuta] = React.useState<ReturnType<typeof navigationRef.getCurrentRoute>>();
  const actualizarRuta = () => setRuta(navigationRef.getCurrentRoute());

  const fase = !auth ? 'invitado' : porCompletar === auth.user.id ? 'completar' : 'app';
  // La key rearma el navegador al entrar o salir de la cuenta (ver abajo).
  const contenedor = auth ? `usuario-${auth.user.id}-${fase}` : 'sin-sesion';
  // Solo en desarrollo: tras una recarga completa vuelve a las pantallas en que
  // iba (ver recordarPantallas). Se lee antes de montar el navegador.
  const [recuerdo, setRecuerdo] = React.useState<{ contenedor: string; estado?: InitialState } | null>(null);
  React.useEffect(() => {
    if (!RECORDAR_PANTALLAS || cargando) return;
    let vigente = true;
    leerRecuerdo(contenedor).then(estado => {
      if (vigente) setRecuerdo({ contenedor, estado });
    });
    return () => {
      vigente = false;
    };
  }, [cargando, contenedor]);

  if (cargando || (RECORDAR_PANTALLAS && recuerdo?.contenedor !== contenedor)) {
    return (
      <View style={styles.centro}>
        <CargaMascota accion="pintar" texto="Preparando Vitrina" />
      </View>
    );
  }

  // Con la sesión abierta, antes de la app: la cuenta recién registrada ve
  // una vez «Completa tu cuenta» (correo o celular, opcionales).
  // Sin sesión se abre la vitrina pública (anuncios de lo que hay; Apple y la
  // gente esperan poder mirar antes de registrarse): la cuenta se pide al
  // pedir, agendar, reportar o publicar (ver useExigirCuenta). Arranca en el
  // login solo al agregar otra cuenta; si en este teléfono ya hubo una, sale
  // en «Continuar como» al tocar «Iniciar sesión».
  const inicial =
    fase === 'invitado'
      ? agregando ? 'Login' : 'Escaparate'
      : fase === 'completar' ? 'CompletarCuenta' : rutaInicio(auth!.user);
  // Pantallas que llegan hasta el borde de abajo y dejan ellas mismas el
  // espacio de la barra de navegación del sistema (mapas, login, la barra fija
  // de la propiedad). Las demás terminan encima de esa barra.
  const opcionesNegocio = ({ route }: { route: { params: RootStackParamList['Negocio'] } }) => ({
    title: route.params.nombre,
    ...conVuelo(route.params.vuelo),
    ...barraVidrioNegocio,
  });
  const bordeABorde = { contentStyle: { backgroundColor: c.bg } };
  const opcionesPropiedad = ({ route }: { route: { params: RootStackParamList['Propiedad'] } }) => ({
    title: route.params.titulo,
    ...conVuelo(route.params.vuelo),
    ...barraVidrioNegocio,
    headerLeft: atrasPropiedad,
    ...bordeABorde,
  });
  const accesoOpciones = { headerShown: false, animation: 'none' as const, contentStyle: { backgroundColor: login.sombraEscena } };

  return (
    <FlyToCartProvider>
      {/* Los menús de la topbar ("Mi perfil", "Mis negocios") se pintan
          encima, nítidos; la app se pone borrosa detrás. */}
      <CapaMenus>
      <AppDesenfocable style={styles.raiz}>
        {/* La key la rearma al entrar o salir de la cuenta: el navegador solo
            lee initialRouteName al montarse, y sin esto, tras iniciar sesión
            abriría la primera pantalla de la lista en vez de rutaInicio. */}
        {/* El teclado tapa también la barra de navegación, que las pantallas ya
            dejan libre: aquí solo falta el resto. */}
        {/* Con fondo: al fundirse dos pantallas se veía detrás la ventana, blanca. */}
        <EspacioTeclado style={[styles.raiz, { backgroundColor: c.bg }]} descontar={insets.bottom} cederAPantallas>
        <NavigationContainer
          key={contenedor}
          ref={navigationRef}
          initialState={recuerdo?.contenedor === contenedor ? recuerdo.estado : undefined}
          theme={temaNavegacion(c, modo === 'noche')}
          onReady={() => {
            actualizarRuta();
            procesarNotificacionPendiente(auth?.user);
            // Entró desde el catálogo sin cuenta: vuelve a lo que estaba viendo.
            if (fase === 'app') abrirDestinoTrasEntrar(auth?.user);
          }}
          onStateChange={estado => {
            actualizarRuta();
            guardarNavegacion(contenedor, estado);
          }}>
      <Stack.Navigator
        initialRouteName={inicial}
        screenOptions={{
          // Barra propia: pegada a los íconos de la barra de estado.
          header: barraVitrina,
          headerStyle: { backgroundColor: c.header },
          headerTintColor: c.onHeader,
          headerTitleStyle: { fontWeight: '700', fontFamily: font.display, color: c.onHeader },
          headerShadowVisible: false,
          // Abajo, el espacio de la barra de navegación del sistema: con los
          // tres botones (no con la rayita de gestos) tapaba botones y el final
          // de las listas, porque Android 15+ dibuja la app debajo de ella.
          contentStyle: { backgroundColor: c.bg, paddingBottom: insets.bottom },
          // "Mi perfil" (la persona, no el negocio) visible en todos los roles.
          headerRight: fase === 'app' ? () => <HeaderPerfil /> : fase === 'invitado' ? () => <BotonEntrar /> : undefined,
        }}>
        {fase === 'completar' ? (
          <Stack.Screen name="CompletarCuenta" component={CompletarCuentaScreen} options={accesoOpciones} />
        ) : !auth ? (
          <>
            {/* Vitrina pública: lo primero tras el splash sin cuenta.
                Arriba a la derecha, junto al logo, «Iniciar sesión o
                registrarse». */}
            <Stack.Screen
              name="Escaparate"
              component={EscaparateScreen}
              // Sin fundido: desde el login llega con replace y el fundido de
              // react-native-screens deja un velo claro encima.
              options={{ title: 'Vitrina', headerTitle: tituloVitrina, headerRight: botonIniciarSesion, animation: 'none', ...bordeABorde }}
            />
            {/* Desde «Ver todo»: el catálogo a la vista sin cuenta, lo mismo
                que mira el cliente sin carrito ni pedidos. Arriba a la
                derecha, «Entrar» (el de screenOptions). */}
            <Stack.Screen
              name="Explorar"
              component={ExplorarScreen}
              // Sin fundido: desde el login llega con replace y el fundido de
              // react-native-screens deja un velo claro encima.
              options={{ title: 'Vitrina', headerTitle: tituloVitrina, freezeOnBlur: true, animation: 'none', ...bordeABorde }}
            />
            <Stack.Screen name="Buscar" component={BuscarScreen} options={{ title: 'Buscar', headerShown: false, animation: 'none' }} />
            <Stack.Screen name="MasServicios" component={MasServiciosScreen} options={{ title: 'Más servicios' }} />
            <Stack.Screen name="ServiciosSeccion" component={ServiciosSeccionScreen} options={{ title: 'Servicios' }} />
            <Stack.Screen
              name="Negocio"
              component={NegocioScreen}
              options={opcionesNegocio}
            />
            <Stack.Screen name="Resenas" component={ResenasScreen} options={{ title: 'Reseñas' }} />
            <Stack.Screen name="Propiedad" component={PropiedadScreen} options={opcionesPropiedad} />
            <Stack.Screen name="Actividad" component={ActividadScreen} options={({ route }) => ({ title: route.params.titulo, ...bordeABorde })} />
            <Stack.Screen name="Empleo" component={EmpleoScreen} options={{ title: 'Vacante' }} />
            <Stack.Screen name="Salida" component={SalidaScreen} options={{ title: 'Viaje programado' }} />
            {/* Las tres pantallas de acceso comparten fondo y tarjeta
                (EscenaAcceso): sin animación de pantalla el fondo no se mueve
                y solo cambia lo de la tarjeta. */}
            <Stack.Screen name="Login" component={LoginScreen} options={accesoOpciones} />
            <Stack.Screen name="Register" component={RegisterScreen} options={accesoOpciones} />
            <Stack.Screen name="RegistroGoogle" component={RegistroGoogleScreen} options={accesoOpciones} />
          </>
        ) : (
          <>
            {/* Pantallas del cliente: toda cuenta nueva lo es, y el
                domiciliario también. Arranca en Explorar (la lista de
                negocios), salvo el domiciliario, que arranca en Entregas, y
                el comerciante, en Home (ver rutaInicio). */}
            {roles.includes('usuario') && (
              <>
                <Stack.Screen
                  name="Explorar"
                  component={ExplorarScreen}
                  // Los catálogos van en la barra inferior de la pantalla,
                  // que llega hasta el borde; "Mi perfil", arriba a la derecha
                  // como en todas las pantallas (el de screenOptions).
                  options={{
                    title: 'Vitrina',
                    headerTitle: tituloVitrina,
                    // Tapada (p. ej. por Buscar) no se vuelve a dibujar: el
                    // teclado cambia el alto de toda la app y redibujar este
                    // catálogo con sus fotos trababa la otra pantalla.
                    freezeOnBlur: true,
                    ...bordeABorde,
                  }}
                />
                {/* Búsqueda: pantalla aparte sin la barra de arriba; trae su
                    propia flecha para volver. Aparece sin animación: el
                    fundido sobre el catálogo, sumado al teclado, se trababa. */}
                <Stack.Screen
                  name="Buscar"
                  component={BuscarScreen}
                  options={{ title: 'Buscar', headerShown: false, animation: 'none' }}
                />
                <Stack.Screen name="MasServicios" component={MasServiciosScreen} options={{ title: 'Más servicios' }} />
                <Stack.Screen name="ServiciosSeccion" component={ServiciosSeccionScreen} options={{ title: 'Servicios' }} />
                <Stack.Screen
                  name="Negocio"
                  component={NegocioScreen}
                  // El nombre de la tienda va en el título grande de la
                  // pantalla; arriba, la marca, como en Explorar.
                  options={opcionesNegocio}
                />
                <Stack.Screen name="Carrito" component={CarritoScreen} options={{ title: 'Carrito' }} />
                <Stack.Screen name="MisDirecciones" component={MisDireccionesScreen} options={{ title: 'Mis direcciones' }} />
                <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: 'Confirmar pedido' }} />
                <Stack.Screen name="MisPedidos" component={MisPedidosScreen} options={{ title: 'Mis pedidos' }} />
                <Stack.Screen name="PedidoDetalle" component={PedidoDetalleScreen} options={{ title: 'Seguimiento' }} />
                {/* Listas de mercado y las ofertas que llegan. */}
                <Stack.Screen name="ConsultarMercado" component={ConsultarMercadoScreen} options={{ title: 'Cotiza tu mercado' }} />
                <Stack.Screen name="Consulta" component={ConsultaScreen} options={{ title: 'Tu lista de mercado' }} />
                {/* Propiedades: casas en venta o alquiler y patios para eventos. */}
                <Stack.Screen name="MapaPropiedades" component={MapaPropiedadesScreen} options={{ title: 'Mapa de propiedades', ...bordeABorde }} />
                <Stack.Screen name="Propiedad" component={PropiedadScreen} options={opcionesPropiedad} />
                <Stack.Screen name="MisPropiedades" component={MisPropiedadesScreen} options={{ title: 'Mis propiedades' }} />
                <Stack.Screen name="EditarPropiedad" component={EditarPropiedadScreen} options={{ title: 'Publicar propiedad' }} />
                {/* Actividades para reunirse: detalle, las que organizo y el formulario. */}
                <Stack.Screen name="Actividad" component={ActividadScreen} options={({ route }) => ({ title: route.params.titulo, ...bordeABorde })} />
                <Stack.Screen name="MisActividades" component={MisActividadesScreen} options={{ title: 'Mis actividades' }} />
                <Stack.Screen name="EditarActividad" component={EditarActividadScreen} options={{ title: 'Publicar actividad' }} />
                {/* Empleos: la vacante, las que publiqué, el formulario y a las que me postulé. */}
                <Stack.Screen name="Empleo" component={EmpleoScreen} options={{ title: 'Vacante' }} />
                <Stack.Screen name="MisEmpleos" component={MisEmpleosScreen} options={{ title: 'Mis vacantes' }} />
                <Stack.Screen name="EditarEmpleo" component={EditarEmpleoScreen} options={{ title: 'Publicar vacante' }} />
                <Stack.Screen name="MisPostulaciones" component={MisPostulacionesScreen} options={{ title: 'Mis postulaciones' }} />
              </>
            )}

            {/* Home: menú de los demás roles y panel del negocio activo. El
                cliente llega aquí desde "Mis negocios" (menú del ícono de
                usuario); el comerciante arranca aquí. */}
            <Stack.Screen
              name="Home"
              component={HomeScreen}
              options={{ title: 'Vitrina', headerTitle: tituloVitrina }}
            />
            {/* "Mis entregas" del domiciliario. Va sin condición de rol porque
                "Ser domiciliario" navega aquí en cuanto lo aprueban, antes
                de que esta lista se vuelva a pintar. */}
            <Stack.Screen
              name="Entregas"
              component={EntregasScreen}
              options={{ title: 'Mis entregas', headerTitle: tituloVitrina }}
            />
            {/* Mi información, Mis negocios y Privacidad se abren desde el menú
                del ícono de usuario (HeaderPerfil), sin pantalla intermedia. */}
            <Stack.Screen
              name="MiInformacion"
              component={MiInformacionScreen}
              options={{ title: 'Mi información', headerRight: () => null }}
            />

            {/* Mapa de negocios (cliente) y de domiciliarios en vivo (admin). */}
            {(roles.includes('usuario') || roles.includes('administrador')) && (
              <Stack.Screen name="Mapa" component={MapaScreen} options={{ title: 'Mapa', ...bordeABorde }} />
            )}
            {/* Transporte: pedir un viaje, el viaje (pasajero o conductor) y el
                modo conductor. Sin condición de rol: cualquiera con cuenta
                pide viajes o se registra como conductor. */}
            <Stack.Screen name="PedirViaje" component={PedirViajeScreen} options={{ title: 'Pedir viaje', ...bordeABorde }} />
            <Stack.Screen name="Viaje" component={ViajeScreen} options={{ title: 'Tu viaje', ...bordeABorde }} />
            <Stack.Screen name="Conductor" component={ConductorScreen} options={{ title: 'Modo conductor', headerTitle: tituloVitrina }} />
            <Stack.Screen name="Salida" component={SalidaScreen} options={{ title: 'Viaje programado' }} />
            <Stack.Screen name="Ganancias" component={GananciasScreen} options={{ title: 'Tus ganancias' }} />
            <Stack.Screen name="PublicarSalida" component={PublicarSalidaScreen} options={{ title: 'Publicar un viaje' }} />
            <Stack.Screen name="SerDomiciliario" component={SerDomiciliarioScreen} options={{ title: 'Ser domiciliario' }} />
            {/* «Cómo llegar» dentro de la app (cliente y domiciliario). */}
            <Stack.Screen name="Ruta" component={RutaScreen} options={{ title: 'Cómo llegar', ...bordeABorde }} />

            {/* Negocios: cualquier usuario puede crear los suyos o trabajar en
                otros (el acceso lo decide la membresía, no un rol global). */}
            <Stack.Screen name="MisNegocios" component={MisNegociosScreen} options={{ title: 'Mis negocios' }} />
            <Stack.Screen name="EntrarWeb" component={EntrarWebScreen} options={{ title: 'Entrar a la web' }} />
            <Stack.Screen name="MiTienda" component={MiTiendaScreen} options={{ title: 'Mi Tienda' }} />
            {/* Las lee el cliente y también el dueño, desde Mi Tienda. */}
            <Stack.Screen name="Resenas" component={ResenasScreen} options={{ title: 'Reseñas' }} />
            <Stack.Screen name="MisProductos" component={MisProductosScreen} options={{ title: 'Mis productos' }} />
            <Stack.Screen name="MisServicios" component={MisServiciosScreen} options={{ title: 'Mis servicios' }} />
            <Stack.Screen name="Produccion" component={ProduccionScreen} options={{ title: 'Producción' }} />
            <Stack.Screen name="ProduccionEtapa" component={ProduccionEtapaScreen} options={{ title: 'Por hacer' }} />
            <Stack.Screen name="Equipo" component={EquipoScreen} options={{ title: 'Equipo' }} />
            <Stack.Screen name="CuentasPago" component={CuentasPagoScreen} options={{ title: 'Cuentas para transferencias' }} />
            <Stack.Screen name="AgendarCita" component={AgendarCitaScreen} options={{ title: 'Agendar cita' }} />
            <Stack.Screen name="MisCitas" component={CitasScreen} options={{ title: 'Mis citas' }} />
            <Stack.Screen name="MisCotizaciones" component={MisCotizacionesScreen} options={{ title: 'Mis cotizaciones' }} />
            <Stack.Screen name="Cotizacion" component={CotizacionScreen} options={({ route }) => ({ title: route.params.titulo ?? 'Cotización' })} />
            {/* Mi espacio: propiedades, actividades, vacantes, postulaciones y citas en una lista. */}
            <Stack.Screen name="MiEspacio" component={MiEspacioScreen} options={{ title: 'Mi espacio' }} />
            <Stack.Screen name="AgendaNegocio" component={CitasScreen} options={{ title: 'Agenda de citas' }} />
            <Stack.Screen
              name="ComercioPedidoDetalle"
              component={ComercioPedidoDetalleScreen}
              options={{ title: 'Pedido' }}
            />
            <Stack.Screen name="PedidosNegocio" component={PedidosNegocioScreen} options={{ title: 'Pedidos' }} />
            {/* Tiendas: la bandeja de listas de mercado cercanas y responder una. */}
            <Stack.Screen name="ConsultasNegocio" component={ConsultasNegocioScreen} options={{ title: 'Listas de mercado' }} />
            <Stack.Screen name="ResponderConsulta" component={ResponderConsultaScreen} options={{ title: 'Cotizar lista' }} />

            {roles.includes('administrador') && (
              <>
                <Stack.Screen name="AdminTablero" component={AdminTableroScreen} options={{ title: 'Administración' }} />
                <Stack.Screen name="AdminUsuarios" component={AdminUsuariosScreen} options={{ title: 'Usuarios' }} />
                <Stack.Screen name="AdminNegocios" component={AdminNegociosScreen} options={{ title: 'Negocios' }} />
                <Stack.Screen name="AdminPedidos" component={AdminPedidosScreen} options={{ title: 'Pedidos en curso' }} />
            <Stack.Screen name="AdminConductores" component={AdminConductoresScreen} options={{ title: 'Conductores' }} />
            <Stack.Screen name="AdminReportes" component={AdminReportesScreen} options={{ title: 'Reportes' }} />
                <Stack.Screen name="AdminBarrios"component={AdminBarriosScreen} options={{ title: 'Barrios sugeridos' }} />
                <Stack.Screen
                  name="AdminReputacion"
                  component={AdminReputacionScreen}
                  options={{ title: 'Confiabilidad' }}
                />
                <Stack.Screen name="AdminResenas" component={AdminResenasScreen} options={{ title: 'Reseñas' }} />
              </>
            )}

            {/* Historial de las entregas que el domiciliario ya completó. */}
            {roles.includes('domiciliario') && (
              <Stack.Screen
                name="PedidosEntregados"
                component={PedidosEntregadosScreen}
                options={{ title: 'Pedidos entregados' }}
              />
            )}
          </>
        )}
      </Stack.Navigator>
        </NavigationContainer>
        </EspacioTeclado>
        <CapaVueloPortada />
        <BarraCliente ruta={ruta?.name} seccion={ruta?.name === 'Negocio' || ruta?.name === 'Explorar' ? ruta.params?.seccion : undefined} />
        {listo && ruta?.name !== 'Checkout' && <EnvioPedidoAviso />}
        <AvisoCompletarInfo ruta={ruta?.name} listo={listo} />
      </AppDesenfocable>
      </CapaMenus>
    </FlyToCartProvider>
  );
}

/**
 * Un aviso del proceso de su pedido le llega al cliente que mira la app como
 * mensaje emergente sin sonido (la notificación con sonido es para cuando no
 * la mira: ver configurarMensajesForeground). Al tocarlo abre el pedido, salvo
 * que ya lo tenga abierto.
 */
function avisoDePedido(
  toast: ReturnType<typeof useToast>,
  data: Record<string, unknown>,
  titulo: string,
  cuerpo: string | undefined,
  user: Usuario | undefined,
) {
  const pedidoId = Number(data.pedido_id);
  const actual = navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined;
  const yaLoMira = actual?.name === 'PedidoDetalle' && (actual.params as { id?: number } | undefined)?.id === pedidoId;
  const tipo = data.estado === 'entregado' ? 'exito' : data.estado === 'cancelado' ? 'error' : 'info';
  const plano = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]));
  toast.avisar(tipo, titulo, cuerpo, yaLoMira ? undefined : () => abrirNotificacion(plano, user));
}

function PushBridge() {
  const { auth } = useAuth();
  const toast = useToast();

  React.useEffect(() => {
    return configurarMensajesForeground(auth?.user, (message, viendo) => {
      // Los avisos de datos traen su texto aparte, y los silenciosos no traen.
      const titulo = message.notification?.title ?? message.data?.titulo;
      const cuerpo = message.notification?.body ?? message.data?.cuerpo;
      // Sin mirar la app ya le sonó la notificación: no hace falta el mensaje.
      if (viendo && typeof titulo === 'string' && message.data?.tipo !== 'confirmar_cierre') {
        const texto = typeof cuerpo === 'string' ? cuerpo : undefined;
        if (message.data?.tipo === 'estado_pedido') {
          avisoDePedido(toast, message.data, titulo, texto, auth?.user);
        } else {
          toast.info(titulo, texto);
        }
      }
      // Algo cambió: las pantallas en vivo se refrescan ya, sin esperar.
      avisarCambioDesdePush();
    });
  }, [auth?.user, toast]);

  // Con la app en segundo plano, tocar una notificación solo la deja pendiente.
  React.useEffect(() => {
    procesarNotificacionPendiente(auth?.user);
    const sub = AppState.addEventListener('change', estado => {
      if (estado === 'active') procesarNotificacionPendiente(auth?.user);
    });
    return () => sub.remove();
  }, [auth?.user]);

  return null;
}

/** Lo que de la sesión cambia en vivo (roles, datos, turno, negocios). */
function huellaUsuario(u: Usuario): string {
  return JSON.stringify([
    u.name, u.apellidos ?? null, u.email, [...u.roles].sort(), u.direccion ?? null, u.barrio ?? null,
    u.telefono ?? null, u.codigo_publico ?? null, !!u.en_turno,
    // Formas de entrar (Mi información las muestra).
    !!u.telefono_verificado, !!u.google,
    (u.negocios ?? []).map(n => [n.id, n.nombre, n.rol]).sort((a, b) => Number(a[0]) - Number(b[0])),
  ]);
}

/**
 * Conexión de cambios en vivo (src/enVivo.ts) mientras hay sesión. Si el admin
 * me cambia el rol, si entro a un equipo o edito mi perfil en otro teléfono,
 * la sesión se pone al día sola (y con ella el menú y las pantallas). Si me
 * suspenden, la API responde 401 y la app vuelve al login.
 */
function EnVivoBridge() {
  const { auth, actualizarUsuario } = useAuth();
  const token = auth?.token ?? null;
  const usuarioRef = React.useRef(auth?.user);
  usuarioRef.current = auth?.user;

  const aplicar = React.useCallback(
    (nuevo: Usuario | null) => {
      const actual = usuarioRef.current;
      if (nuevo && actual && nuevo.id === actual.id && huellaUsuario(nuevo) !== huellaUsuario(actual)) {
        actualizarUsuario({ ...actual, ...nuevo });
      }
    },
    [actualizarUsuario],
  );

  React.useEffect(() => {
    if (!token) {
      desconectarEnVivo();
      return;
    }
    // Sin conexión en vivo las pantallas siguen con su refresco de respaldo,
    // pero que quede en el log: así se descubrió que nunca conectaba.
    conectarEnVivo(token)
      .then(aplicar)
      .catch(e => console.warn('No se pudo conectar a los cambios en vivo.', e));
    return () => desconectarEnVivo();
  }, [token, aplicar]);

  useAvisosEnVivo(token ? ['perfil', 'negocios', '*'] : null, () => {
    actualizarCanalesEnVivo().then(aplicar).catch(() => {});
  });

  return null;
}

/**
 * La alarma de pedidos y su aviso siguen vivos en toda la app, no solo en el
 * Inicio. `mostrarAviso`: el aviso espera a que termine el splash.
 *
 * Donde venden comida el pedido sale en un aviso grande para aceptarlo ya; en
 * las demás tiendas, en un mensaje arriba a la derecha que abre el pedido para
 * revisar primero si tienen los productos.
 */
function AlarmaBridge({ mostrarAviso }: { mostrarAviso: boolean }) {
  const { auth } = useAuth();
  const { negocio, negocios } = useNegocio();
  const enEspera = useAlarmaPedidos(auth?.token ?? null, negocios.length > 0);
  const deComida = React.useMemo(() => enEspera.filter(p => p.de_comida !== false), [enEspera]);
  const deTienda = React.useMemo(() => enEspera.filter(p => p.de_comida === false), [enEspera]);
  if (!mostrarAviso) return null;
  return (
    <>
      <AvisoPedidoNuevo pedidos={deComida} />
      <AvisoPedidoTienda pedidos={deTienda} negocioActual={negocio?.id ?? null} />
    </>
  );
}

/** Antes del cierre automático se le pregunta al dueño, en cualquier pantalla. */
function CierreBridge() {
  const { auth } = useAuth();
  const { negocios } = useNegocio();
  return auth && negocios.length > 0 ? <ConfirmarCierre key={auth.user.id} /> : null;
}

/** Al domiciliario los pedidos se le ofrecen en cualquier pantalla. */
function OfertaBridge() {
  const { auth } = useAuth();
  return auth?.user.roles.includes('domiciliario') ? <OfertaPedido key={auth.user.id} /> : null;
}

/** El conductor de Transporte comparte su posición en cualquier pantalla. */
function ConductorBridge() {
  const { auth } = useAuth();
  return auth?.user.conductor && !auth.user.roles.includes('domiciliario') ? <RastreoConductor key={auth.user.id} /> : null;
}

/** Con la solicitud de domiciliario abierta, la cuenta se pone al día en cualquier pantalla. */
function RegistroDomiciliarioBridge() {
  const { auth } = useAuth();
  const estado = auth?.user.registro_domiciliario;
  return auth && (estado === 'pendiente' || estado === 'rechazado') && !auth.user.roles.includes('domiciliario')
    ? <RegistroDomiciliarioAlDia key={auth.user.id} />
    : null;
}

/** Domiciliarios y conductores aceptan compartir su ubicación antes del permiso. */
function AceptarUbicacionBridge() {
  const { auth } = useAuth();
  return auth ? <AceptarUbicacion key={auth.user.id} user={auth.user} /> : null;
}

/** Cuenta el toque para la ayuda y deja que siga a su destino. */
function contarToque() {
  avisarTropiezo({ tipo: 'toque' });
  return false;
}

function App() {
  // Toda la app toma los colores del modo vigente (día/noche según la hora).
  return (
    <ThemeProvider>
      <AppContenido />
    </ThemeProvider>
  );
}

function AppContenido() {
  // Splash animado de la marca (toldo → V → foco → destello → nombre) al
  // abrir la app; tapa la carga inicial y luego se desvanece.
  const { c } = useTheme();
  const styles = useStyles();
  const [splashVisible, setSplashVisible] = React.useState(true);
  const ocultarSplash = React.useCallback(() => setSplashVisible(false), []);

  return (
    <AuthProvider>
      <NegocioProvider>
        <CartProvider>
          <SafeAreaProvider>
            <ToastProvider>
              <EstadoConexion />
              {/* Diálogos de confirmación con el estilo de la app (useConfirmar). */}
              <ConfirmacionProvider>
                <PedidoPendienteProvider>
                {/* Tutoriales de principiante y la ayuda «¿No sabes cómo hacer algo?». */}
                <TutorialProvider listo={!splashVisible}>
                <StatusBar barStyle="light-content" backgroundColor={c.header} />
                <PushBridge />
                <EnVivoBridge />
                {!splashVisible && <OfertaBridge />}
                {!splashVisible && <ConductorBridge />}
                {!splashVisible && <RegistroDomiciliarioBridge />}
                {!splashVisible && <AceptarUbicacionBridge />}
                {!splashVisible && <CierreBridge />}
                {/* Cada toque cuenta para notar si alguien toca sin rumbo (no lo captura). */}
                <RaizTutorial style={styles.raiz} onStartShouldSetResponderCapture={contarToque}>
                  {/* Antes de la navegación: su Atrás corre al final (ver el componente). */}
                  <SalirConDobleAtras />
                  {/* La onda de agua al confirmar un pedido fotografía y cubre toda la navegación. */}
                  <CapaOndaAgua>
                    <Navegacion listo={!splashVisible} />
                  </CapaOndaAgua>
                  {/* Después de la navegación: el mensaje de pedido nuevo de las tiendas va encima. */}
                  <AlarmaBridge mostrarAviso={!splashVisible} />
                  {!splashVisible && <VigilarCarrito />}
                  <BotonAyuda />
                  {splashVisible && <SplashVitrina onFin={ocultarSplash} />}
                </RaizTutorial>
                </TutorialProvider>
                </PedidoPendienteProvider>
              </ConfirmacionProvider>
            </ToastProvider>
          </SafeAreaProvider>
        </CartProvider>
      </NegocioProvider>
    </AuthProvider>
  );
}

const useStyles = makeStyles(c => ({
  raiz: { flex: 1 },
  centro: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: c.bg },
}));

export default App;
