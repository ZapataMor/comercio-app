import React, { useState } from 'react';
import { ActivityIndicator, Image, ImageProps, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import Icon from './Icon';
import { EscenaCarga } from './mascota/CargaMascota';
import { useCargaDemorada } from './mascota/useCargaDemorada';

/** Conserva el espacio de la foto sin tapar el resto de la pantalla. */
export default function ImagenConCarga(props: ImageProps) {
  const fuente = props.source;
  const uri = fuente && typeof fuente === 'object' && !Array.isArray(fuente) ? fuente.uri : undefined;
  if (!uri || !/^https?:/.test(uri)) return <Image {...props} />;
  return <FotoRemota key={uri} {...props} />;
}

function FotoRemota({ style, onLoad, onError, ...props }: ImageProps) {
  const { c } = useTheme();
  const [estado, setEstado] = useState<'cargando' | 'lista' | 'error'>('cargando');
  const [grande, setGrande] = useState(false);
  const mostrarCarga = useCargaDemorada(estado === 'cargando');

  return (
    <View style={[style, styles.marco]} onLayout={({ nativeEvent: { layout } }) => {
      setGrande(layout.width >= 160 && layout.height >= 130);
    }}>
      <Image
        {...props}
        style={StyleSheet.absoluteFill}
        onLoad={e => { setEstado('lista'); onLoad?.(e); }}
        onError={e => { setEstado('error'); onError?.(e); }}
      />
      {mostrarCarga && (grande
        ? <EscenaCarga compacto accion="foto" texto="Cargando imagen" />
        : <ActivityIndicator color={c.accent} accessibilityLabel="Cargando imagen" />)}
      {estado === 'error' && <View accessible accessibilityLabel="Imagen no disponible"><Icon name="imagen" size={20} color={c.muted} /></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  marco: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
