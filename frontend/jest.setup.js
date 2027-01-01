/* eslint-env jest */
/**
 * Mocks de módulos NATIVOS para Jest: en los tests no hay dispositivo, así
 * que Firebase/Notifee/AsyncStorage se reemplazan por versiones inertes.
 */

jest.mock('@react-native-async-storage/async-storage', () => {
  let almacen = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(clave => Promise.resolve(almacen[clave] ?? null)),
      setItem: jest.fn((clave, valor) => {
        almacen[clave] = valor;
        return Promise.resolve();
      }),
      removeItem: jest.fn(clave => {
        delete almacen[clave];
        return Promise.resolve();
      }),
      clear: jest.fn(() => {
        almacen = {};
        return Promise.resolve();
      }),
    },
  };
});

// Desenfoque nativo de la tarjeta del login: en los tests, una vista común.
jest.mock('@react-native-community/blur/src/fabric/BlurViewNativeComponentAndroid', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View };
});

// Skia (la onda de agua al confirmar un pedido): sin GPU en los tests, la
// foto no existe y la onda no se dibuja; lo de debajo aparece igual.
jest.mock('@shopify/react-native-skia', () => ({
  __esModule: true,
  Canvas: () => null,
  Fill: () => null,
  Shader: () => null,
  ImageShader: () => null,
  Skia: { RuntimeEffect: { Make: () => ({}) } },
  makeImageFromView: jest.fn().mockResolvedValue(null),
  TileMode: { Clamp: 0 },
}));

// Reanimated y worklets (el reloj de la onda, en el hilo de la interfaz): sin
// ese hilo en los tests, los valores se leen y las animaciones terminan al toque.
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {
    View: require('react-native').View,
    Text: require('react-native').Text,
    FlatList: require('react-native').FlatList,
    ScrollView: require('react-native').ScrollView,
  },
  useAnimatedScrollHandler: ({ onScroll }) => e => onScroll(e.nativeEvent),
  useAnimatedReaction: (leer, reaccionar) => {
    const antes = require('react').useRef(null);
    const ahora = leer();
    require('react').useEffect(() => {
      reaccionar(ahora, antes.current);
      antes.current = ahora;
    });
  },
  useAnimatedStyle: calcular => calcular(),
  // El mismo objeto en cada render, como en la app.
  useSharedValue: valor => require('react').useRef({ value: valor }).current,
  makeMutable: valor => ({ value: valor }),
  useDerivedValue: calcular => ({ value: calcular() }),
  withTiming: (valor, _config, alTerminar) => {
    alTerminar?.(true);
    return valor;
  },
  withDelay: (_espera, animacion) => animacion,
  cancelAnimation: () => {},
  // Tramos de dos puntos, sin salirse de ellos.
  interpolate: (x, [a, b], [desde, hasta]) => desde + Math.min(1, Math.max(0, (x - a) / (b - a))) * (hasta - desde),
  interpolateColor: (x, [, b], [desde, hasta]) => (x >= b ? hasta : desde),
  Easing: { linear: x => x, quad: x => x * x, cubic: x => x ** 3, bezier: () => x => x, inOut: curva => curva, out: curva => curva },
}));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn, ...args) => fn(...args),
}));

// Cámara del escáner de QR (EscanerQR): en los tests, una vista común que guarda
// sus props para poder simular la lectura de un código con onReadCode.
jest.mock('react-native-camera-kit', () => {
  const { View } = require('react-native');
  return { __esModule: true, Camera: View, CameraType: { Front: 'front', Back: 'back' } };
});

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn().mockResolvedValue('pedidos'),
    displayNotification: jest.fn().mockResolvedValue(undefined),
    cancelNotification: jest.fn().mockResolvedValue(undefined),
    getDisplayedNotifications: jest.fn().mockResolvedValue([]),
    getInitialNotification: jest.fn().mockResolvedValue(null),
    requestPermission: jest.fn().mockResolvedValue({ authorizationStatus: 1 }),
    onForegroundEvent: jest.fn(() => jest.fn()),
    onBackgroundEvent: jest.fn(),
    registerForegroundService: jest.fn(),
    stopForegroundService: jest.fn().mockResolvedValue(undefined),
  },
  AndroidCategory: { ALARM: 'alarm' },
  AndroidForegroundServiceType: { FOREGROUND_SERVICE_TYPE_LOCATION: 8 },
  AndroidImportance: { HIGH: 4, LOW: 2 },
  AndroidVisibility: { PUBLIC: 1 },
  EventType: { PRESS: 1, ACTION_PRESS: 2 },
}));

// Cambios en vivo (WebSocket): en los tests no hay servidor; los avisos se
// simulan con simularAvisoEnVivo (src/enVivo.ts).
jest.mock('pusher-js/react-native', () => {
  return jest.fn().mockImplementation(() => ({
    connection: { bind: jest.fn() },
    subscribe: jest.fn(() => ({ bind: jest.fn() })),
    unsubscribe: jest.fn(),
    disconnect: jest.fn(),
  }));
});

jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn().mockResolvedValue([]),
  types: { images: 'image/*' },
  isErrorWithCode: jest.fn(() => false),
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
}));

jest.mock('@react-native-firebase/app', () => ({
  getApps: jest.fn(() => [{}]),
}));

jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: jest.fn(() => ({})),
  getInitialNotification: jest.fn().mockResolvedValue(null),
  getToken: jest.fn().mockResolvedValue('token-de-prueba'),
  onMessage: jest.fn(() => jest.fn()),
  onNotificationOpenedApp: jest.fn(() => jest.fn()),
  onTokenRefresh: jest.fn(() => jest.fn()),
  requestPermission: jest.fn().mockResolvedValue(1),
  setBackgroundMessageHandler: jest.fn(),
}));

jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    getCurrentPosition: jest.fn(),
    watchPosition: jest.fn(() => 1),
    clearWatch: jest.fn(),
    setRNConfiguration: jest.fn(),
  },
}));

// El mapa es una vista nativa: en los tests basta con contenedores vacíos.
jest.mock('@maplibre/maplibre-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Map = props => React.createElement(View, { style: props.style }, props.children);
  const Marker = props => React.createElement(View, null, props.children);
  const Nada = () => null;
  const LogManager = { onLog: jest.fn() };
  // La línea de la ruta (RutaScreen): una fuente con sus capas.
  const GeoJSONSource = props => React.createElement(View, null, props.children);
  return { __esModule: true, Map, Marker, Camera: Nada, NativeUserLocation: Nada, LogManager, GeoJSONSource, Layer: Nada };
});

jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'));

// Achicar fotos (nativo): en las pruebas devuelve la misma foto.
jest.mock('@bam.tech/react-native-image-resizer', () => ({
  __esModule: true,
  default: { createResizedImage: jest.fn(async uri => ({ uri, path: uri, name: 'foto.jpg', size: 1, width: 1, height: 1 })) },
}));
