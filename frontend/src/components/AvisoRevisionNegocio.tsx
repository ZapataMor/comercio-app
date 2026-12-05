/**
 * Aviso al dueño mientras el administrador no aprueba su negocio: en revisión
 * (puede ir subiendo productos) o con una corrección pedida (el motivo y el
 * botón para pedir otra revisión). Aprobado no muestra nada.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Negocio, pedirRevisionNegocio } from '../api';
import { useAuth } from '../AuthContext';
import { messageFromError } from '../formErrors';
import { useNegocio } from '../NegocioContext';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { PressableScale } from './anim';
import Icon from './Icon';

export default function AvisoRevisionNegocio({ negocio, compacto = false }: { negocio: Negocio; compacto?: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const { recargar } = useNegocio();
  const toast = useToast();
  const [enviando, setEnviando] = useState(false);
  const aprobacion = negocio.aprobacion;

  if (!aprobacion || aprobacion.estado === 'aprobado') {
    return null;
  }
  const rechazado = aprobacion.estado === 'rechazado';
  const administra = negocio.permisos?.administrador ?? negocio.rol === 'propietario';

  async function pedirRevision() {
    setEnviando(true);
    try {
      toast.exito('Enviado a revisión', await pedirRevisionNegocio(auth!.token, negocio.id));
      await recargar();
    } catch (e) {
      toast.error('No se pudo enviar', messageFromError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <View style={[styles.caja, compacto && styles.compacta]} accessibilityRole="summary">
      <View style={styles.fila}>
        <Icon name={rechazado ? 'alerta' : 'reloj'} size={18} color={c.goldText} />
        <Text style={styles.titulo}>{rechazado ? 'Debes corregir tu negocio' : 'Tu negocio está en revisión'}</Text>
      </View>
      {rechazado ? (
        <>
          {!!aprobacion.motivo && <Text style={styles.motivo}>{aprobacion.motivo}</Text>}
          {!compacto && (
            <Text style={styles.texto}>Cuando lo corrijas, pide otra revisión. Los clientes aún no lo ven.</Text>
          )}
        </>
      ) : (
        !compacto && (
          <Text style={styles.texto}>
            Mientras lo revisamos, sube tus productos y completa tus datos. Cuando lo aprobemos aparecerá al público y te
            avisaremos.
          </Text>
        )
      )}
      {rechazado && administra && !compacto && (
        <PressableScale style={styles.boton} onPress={pedirRevision} disabled={enviando}>
          {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>Ya lo corregí, revisar de nuevo</Text>}
        </PressableScale>
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  caja: { backgroundColor: c.warningSoft, borderRadius: radius.md, padding: 14, marginBottom: 14, gap: 6 },
  compacta: { padding: 10, marginTop: 8, marginBottom: 0 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { flex: 1, color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  motivo: { color: c.textStrong, fontFamily: font.medium, fontSize: 14 },
  texto: { color: c.text, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  boton: { backgroundColor: c.brand, borderRadius: radius.sm, paddingVertical: 11, alignItems: 'center', marginTop: 4 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold },
}));
