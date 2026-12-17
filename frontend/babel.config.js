module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Worklets (Reanimated): funciones que corren en el hilo de la interfaz,
  // como el reloj de la onda de agua. Tiene que ir al final.
  plugins: ['react-native-worklets/plugin'],
};
