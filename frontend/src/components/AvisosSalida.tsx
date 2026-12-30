/**
 * «Avísame si sale uno», en los viajes programados: si nadie ha publicado la
 * ruta que se busca (o todos van llenos) se deja el aviso y llega un push
 * cuando un conductor la publique. Debajo, los avisos puestos, para quitarlos.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { avisarmeSalida, AvisoSalida, FiltrosSalidas, quitarAvisoSalida } from '../api';
import { useAuth } from '../AuthContext';
import { messageFromError } from '../formErrors';
import { diaTexto, esperaTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useExigirCuenta } from '../useExigirCuenta';
import { PressableScale } from './anim';
import Icon from './Icon';

type Props = {
  avisos: AvisoSalida[];
  onCambio: (avisos: AvisoSalida[]) => void;
  /** Lo que busca ahora; null: hay cupos o no ha elegido ruta. */
  buscado: Required<FiltrosSalidas> | null;
};

export default function AvisosSalida({ avisos, onCambio, buscado }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const exigirCuenta = useExigirCuenta();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const [enviando, setEnviando] = useState(false);
  const puesto = !!buscado && avisos.some(a => a.tipo === buscado.tipo && (a.origen ?? '') === buscado.origen && (a.destino ?? '') === buscado.destino && a.fecha === buscado.fecha);

  async function hacer(accion: () => Promise<{ avisos: AvisoSalida[]; message?: string }>, titulo: string) {
    if (enviando) return;
    setEnviando(true);
    try {
      const r = await accion();
      onCambio(r.avisos);
      toast.exito(titulo, r.message);
    } catch (e) {
      toast.error('No se pudo', messageFromError(e));
    } finally {
      setEnviando(false);
    }
  }

  function avisarme() {
    if (!exigirCuenta('Para avisarte entra con tu celular o crea tu cuenta.')) return;
    hacer(() => avisarmeSalida(token, buscado!), 'Listo, te avisamos');
  }

  return (
    <>
      {!!buscado && !puesto && (
        <PressableScale style={styles.boton} onPress={avisarme} disabled={enviando} accessibilityRole="button">
          {enviando ? <ActivityIndicator color={c.goldText} /> : <Icon name="reloj" size={20} color={c.goldText} />}
          <Text style={styles.botonTxt}>Avísame si sale uno</Text>
        </PressableScale>
      )}
      {avisos.length > 0 && (
        <>
          <Text style={styles.titulo}>Te avisamos si sale</Text>
          {avisos.map(a => (
            <View key={a.id} style={styles.fila}>
              <Icon name={a.tipo === 'carga' ? 'camion' : 'carro'} size={20} color={c.goldText} />
              <View style={styles.lleno}>
                <Text style={styles.ruta}>{esperaTexto(a)}</Text>
                <Text style={styles.dia}>{a.fecha ? diaTexto(a.fecha) : 'Cualquier día'}</Text>
              </View>
              <PressableScale onPress={() => hacer(() => quitarAvisoSalida(token, a.id), 'Quitaste el aviso')} disabled={enviando} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Quitar el aviso: ${esperaTexto(a)}`}>
                <Icon name="cerrar" size={18} color={c.muted} />
              </PressableScale>
            </View>
          ))}
        </>
      )}
    </>
  );
}

const useStyles = makeStyles(c => ({
  lleno: { flex: 1 },
  boton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14, paddingVertical: 14, borderRadius: radius.md, borderWidth: 1, borderColor: c.accent, backgroundColor: c.surface },
  botonTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 24 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, padding: 14, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  ruta: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  dia: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 1 },
}));
