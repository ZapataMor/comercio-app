/**
 * Aviso en el Inicio para quien administra un negocio que aún no fijó su
 * punto: sin él no sale en el mapa de los clientes. Desde aquí mismo se abre
 * el mapa y el punto queda guardado, sin pasar por el formulario de Mi Tienda.
 *
 * Quien trabaja desde su casa lo dice aquí y marca su punto, que queda privado
 * (solo lo ve quien va a recoger o tiene cita). Y quien no quiere poner ninguno lo dice una
 * vez: el aviso no vuelve para ese negocio en este teléfono.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { Coordenadas, Negocio, tienePermiso } from '../api';
import { messageFromError } from '../formErrors';
import { useNegocio } from '../NegocioContext';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { PressableScale } from './anim';
import Icon from './Icon';
import { ModalMapa } from './SelectorUbicacion';

const clave = (id: number) => `sin_mapa_a_proposito_${id}`;

export default function AvisoSinMapa({ negocio }: { negocio: Negocio }) {
  const { c } = useTheme();
  const styles = useStyles();
  const { guardar } = useNegocio();
  const toast = useToast();
  // De qué negocio se sabe ya que hay que avisar: mientras se lee, no se muestra nada.
  const [avisar, setAvisar] = useState<number | null>(null);
  // Qué se va a marcar: el local (público) o la casa (privada).
  const [mapa, setMapa] = useState<'negocio' | 'casa' | null>(null);
  const [guardando, setGuardando] = useState(false);
  // El punto elegido que no se pudo guardar: al reintentar, el mapa abre en él.
  const [punto, setPunto] = useState<Coordenadas | null>(null);

  useEffect(() => {
    let vigente = true;
    setMapa(null);
    setPunto(null);
    AsyncStorage.getItem(clave(negocio.id))
      .catch(() => null)
      .then(v => { if (vigente) setAvisar(v ? null : negocio.id); });
    return () => { vigente = false; };
  }, [negocio.id]);

  if (avisar !== negocio.id || (negocio.lat != null && negocio.lng != null) || !tienePermiso(negocio, 'administrador')) {
    return null;
  }

  async function fijar(p: Coordenadas) {
    const desdeCasa = mapa === 'casa';
    setMapa(null);
    setPunto(p);
    setGuardando(true);
    try {
      await guardar({ lat: p.lat, lng: p.lng, ...(desdeCasa ? { desde_casa: true } : {}) });
      if (desdeCasa) {
        toast.exito('Listo', 'No sales en el mapa: tu casa solo la verá quien vaya a recoger un pedido o tenga una cita confirmada.');
        return;
      }
      const enRevision = !!negocio.aprobacion && negocio.aprobacion.estado !== 'aprobado';
      toast.exito('Ubicación guardada', enRevision ? 'Saldrás en el mapa cuando aprobemos tu negocio.' : 'Los clientes ya te ven en el mapa.');
    } catch (e) {
      toast.error('No se pudo guardar', messageFromError(e));
    } finally {
      setGuardando(false);
    }
  }

  function noSalir() {
    setAvisar(null);
    AsyncStorage.setItem(clave(negocio.id), '1').catch(() => {});
    toast.info('Entendido', 'Si cambias de idea, fija el punto en Mi negocio, en «Editar información».');
  }

  return (
    <View style={styles.caja}>
      <View style={styles.fila}>
        <Icon name="mapa" size={18} color={c.goldText} />
        <Text style={styles.titulo}>Tu negocio no sale en el mapa</Text>
      </View>
      <Text style={styles.texto}>Fija el punto donde queda para que los clientes y los domiciliarios lo encuentren.</Text>
      <PressableScale style={styles.boton} onPress={() => setMapa('negocio')} disabled={guardando} accessibilityRole="button">
        {guardando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>Fijar en el mapa</Text>}
      </PressableScale>
      <TouchableOpacity style={styles.no} onPress={() => setMapa('casa')} disabled={guardando} accessibilityRole="button">
        <Text style={styles.noTxt}>Trabajo desde mi casa</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.no} onPress={noSalir} disabled={guardando} accessibilityRole="button">
        <Text style={styles.noTxt}>Prefiero no salir en el mapa</Text>
      </TouchableOpacity>
      {mapa && (
        <ModalMapa
          tipo={mapa}
          inicial={punto}
          barrio={negocio.barrio ?? undefined}
          direccion={negocio.direccion ?? undefined}
          onCerrar={() => setMapa(null)}
          onGuardar={fijar}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  caja: { backgroundColor: c.warningSoft, borderRadius: radius.md, padding: 14, marginBottom: 14, gap: 6 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { flex: 1, color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  texto: { color: c.text, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  boton: { backgroundColor: c.brand, borderRadius: radius.sm, paddingVertical: 11, alignItems: 'center', marginTop: 4 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold },
  no: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  noTxt: { color: c.text, fontFamily: font.semibold, fontSize: 13 },
}));
