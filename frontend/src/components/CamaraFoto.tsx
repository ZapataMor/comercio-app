/**
 * Tomar una foto sin salir de Vitrina (CampoFoto): la cámara a pantalla
 * completa con lo que debe verse, y la foto tomada para revisarla antes de
 * usarla. `frontal` abre la cámara de adelante (la foto de la cara).
 *
 * Los colores son fijos a propósito: va sobre la imagen de la cámara, de día y
 * de noche, como el escáner de QR.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Text, View } from 'react-native';
import { Camera, CameraApi, CameraType } from 'react-native-camera-kit';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pedirCamara, PermisoCamara } from '../permisoCamara';
import { font, makeStyles, radius } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';

type Props = {
  titulo: string;
  ayuda: string;
  frontal?: boolean;
  /** Se pide antes de abrirla: preguntando encima, la pantalla se quedaba a medio subir. */
  permisoInicial: PermisoCamara;
  onFoto: (uri: string) => void;
  onCerrar: () => void;
};

/** Se monta al abrirla: así cada vez empieza de cero. */
export default function CamaraFoto({ titulo, ayuda, frontal = false, permisoInicial, onFoto, onCerrar }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const camara = useRef<CameraApi>(null);
  const [permiso, setPermiso] = useState(permisoInicial);
  const [adelante, setAdelante] = useState(frontal);
  const [foto, setFoto] = useState<string | null>(null);
  const [tomando, setTomando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vivo = useRef(true);

  function preguntar() {
    pedirCamara()
      .then(p => vivo.current && setPermiso(p))
      .catch(() => vivo.current && setPermiso('no'));
  }

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  async function tomar() {
    if (tomando || !camara.current) return;
    setTomando(true);
    setError(null);
    try {
      const r = await camara.current.capture();
      if (vivo.current) setFoto(r.uri);
    } catch {
      if (vivo.current) setError('No se pudo tomar la foto. Intenta otra vez.');
    } finally {
      if (vivo.current) setTomando(false);
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={() => (foto ? setFoto(null) : onCerrar())} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.fondo}>
        <View style={[styles.arriba, { paddingTop: insets.top + 16 }]}>
          <Text style={styles.titulo}>{foto ? '¿Quedó bien?' : titulo}</Text>
          <Text style={styles.texto}>{ayuda}</Text>
          {!!error && <Text style={styles.aviso}>{error}</Text>}
        </View>

        <View style={styles.medio}>
          {foto ? (
            <Image source={{ uri: foto }} style={styles.lleno} resizeMode="contain" resizeMethod="resize" />
          ) : permiso === 'si' ? (
            <Camera
              ref={camara}
              style={styles.lleno}
              cameraType={adelante ? CameraType.Front : CameraType.Back}
              flashMode="auto"
              onError={() => setError('No se pudo abrir la cámara. Puedes elegir una foto del celular.')}
            />
          ) : (
            <View style={styles.sinPermiso}>
              <Text style={styles.texto}>Sin permiso de cámara no se puede tomar la foto. También puedes elegir una del celular.</Text>
              <PressableScale style={styles.boton} onPress={permiso === 'nunca' ? () => Linking.openSettings() : preguntar} accessibilityRole="button">
                <Text style={styles.botonTxt}>{permiso === 'nunca' ? 'Abrir ajustes' : 'Permitir la cámara'}</Text>
              </PressableScale>
            </View>
          )}
        </View>

        {/* Con `key`: reciclando el disparador como «Usar esta», los primeros toques se perdían en Android. */}
        <View key={foto ? 'revisar' : 'tomar'} style={[styles.abajo, { paddingBottom: insets.bottom + 20 }]}>
          {foto ? (
            <>
              <PressableScale style={[styles.boton, styles.mitad]} onPress={() => setFoto(null)} accessibilityRole="button">
                <Text style={styles.botonTxt}>Tomar otra</Text>
              </PressableScale>
              <PressableScale style={[styles.boton, styles.mitad, styles.usar]} onPress={() => onFoto(foto)} accessibilityRole="button">
                <Text style={[styles.botonTxt, styles.usarTxt]}>Usar esta</Text>
              </PressableScale>
            </>
          ) : (
            <>
              <PressableScale style={styles.redondo} onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar la cámara">
                <Icon name="cerrar" size={22} color="#FFFFFF" />
              </PressableScale>
              <PressableScale
                style={[styles.disparador, permiso !== 'si' && styles.apagado]}
                onPress={tomar}
                disabled={permiso !== 'si' || tomando}
                accessibilityRole="button"
                accessibilityLabel="Tomar la foto">
                <View style={styles.disparadorCentro}>{tomando && <ActivityIndicator color="#1B1F3B" />}</View>
              </PressableScale>
              <PressableScale
                style={[styles.redondo, permiso !== 'si' && styles.apagado]}
                onPress={() => setAdelante(x => !x)}
                disabled={permiso !== 'si' || tomando}
                accessibilityRole="button"
                accessibilityLabel="Cambiar de cámara">
                <Icon name="refrescar" size={22} color="#FFFFFF" />
              </PressableScale>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(() => ({
  fondo: { flex: 1, backgroundColor: '#000000' },
  arriba: { paddingHorizontal: 24, paddingBottom: 16 },
  titulo: { color: '#FFFFFF', fontFamily: font.displaySemi, fontSize: 18 },
  texto: { color: '#FFFFFF', fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 4 },
  aviso: { color: '#FFD27A', fontFamily: font.semibold, fontSize: 14, marginTop: 8 },
  medio: { flex: 1, overflow: 'hidden' },
  lleno: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sinPermiso: { flex: 1, justifyContent: 'center', paddingHorizontal: 32, gap: 16 },
  abajo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 24, paddingTop: 20 },
  boton: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', alignSelf: 'center' },
  botonTxt: { color: '#FFFFFF', fontFamily: font.bold, fontSize: 15 },
  mitad: { flex: 1 },
  usar: { backgroundColor: '#FFFFFF' },
  usarTxt: { color: '#1B1F3B' },
  redondo: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  disparador: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  disparadorCentro: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  apagado: { opacity: 0.4 },
}));
