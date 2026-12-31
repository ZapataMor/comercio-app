import CargaMascota from '../components/mascota/CargaMascota';
import { useLectura } from '../useLectura';
import React, { useCallback, useState } from 'react';
import { useEnVivo } from '../usePolling';
import { ScrollView, Text, TouchableOpacity } from 'react-native';
import { ClienteDireccion, eliminarClienteDireccion, getClienteDirecciones, marcarDireccionPrincipal } from '../api';
import { useAuth } from '../AuthContext';
import { useConfirmar } from '../components/Confirmacion';
import EditarDireccion from '../components/EditarDireccion';
import { messageFromError } from '../formErrors';
import { font, makeStyles, radius } from '../theme';
import { Objetivo } from '../tutorial/Objetivo';

export default function MisDireccionesScreen({ route }: { route?: { params?: { nueva?: boolean } } }) {
  const { auth, actualizarUsuario } = useAuth();
  const confirmar = useConfirmar();
  const [guardando, setGuardando] = useState(false);
  const styles = useStyles();
  const [direcciones, setDirecciones] = useState<ClienteDireccion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState<ClienteDireccion | null | undefined>(route?.params?.nueva ? null : undefined);
  const cargar = useCallback(async () => {
    if (!auth) return;
    setCargando(true); setError('');
    try { setDirecciones(await getClienteDirecciones(auth.token)); }
    catch (e) { setError(messageFromError(e)); }
    finally { setCargando(false); }
  }, [auth]);
  useLectura(() => { cargar(); }, [cargar]);
  useEnVivo(['direcciones'], cargar);
  async function cambiar(d: ClienteDireccion, borrar: boolean) {
    if (!auth || guardando) return;
    setGuardando(true);
    setError('');
    try {
      const nuevas = await (borrar ? eliminarClienteDireccion : marcarDireccionPrincipal)(auth.token, d.id);
      setDirecciones(nuevas);
      const principal = nuevas.find(v => v.es_principal);
      actualizarUsuario({ ...auth.user, direccion: principal?.direccion ?? null, barrio: principal?.barrio ?? null });
    } catch (e) { setError(messageFromError(e)); }
    finally { setGuardando(false); }
  }
  function borrar(d: ClienteDireccion) {
    confirmar({
      icono: 'basura', titulo: '¿Eliminar esta dirección?',
      texto: `${d.nombre || d.direccion}.${d.es_principal ? ' Si tienes otra dirección, pasará a ser la principal.' : ''}`,
      textoBoton: 'Eliminar', textoCancelar: 'Cancelar', peligro: true,
      accion: () => cambiar(d, true),
    });
  }
  return <>
    <ScrollView style={styles.fondo} contentContainerStyle={styles.contenido}>
      {cargando ? <CargaMascota accion="ruta" texto="Buscando tus direcciones" compacto /> : error ? <>
        <Text style={styles.error}>{error}</Text>
        <TouchableOpacity onPress={cargar}><Text style={styles.enlace}>Reintentar</Text></TouchableOpacity>
      </> : <>
        {!direcciones.length && <Objetivo id="direcciones.lista"><Text style={styles.texto}>Aún no tienes direcciones guardadas.</Text></Objetivo>}
        {direcciones.map((d, i) => <Objetivo key={d.id} id="direcciones.lista" activo={i === 0} style={styles.card}>
          <Text style={styles.titulo}>{d.nombre || (d.es_principal ? 'Dirección principal' : 'Otra dirección')}</Text>
          {d.es_principal && <Text style={styles.principal}>Principal</Text>}
          <Text style={styles.texto}>{d.direccion} · Barrio {d.barrio}</Text>
          <TouchableOpacity disabled={guardando} accessibilityLabel={`Editar ${d.nombre || d.direccion}`} onPress={() => setEditando(d)}><Text style={styles.enlace}>Editar dirección</Text></TouchableOpacity>
          {!d.es_principal && <TouchableOpacity disabled={guardando} accessibilityLabel={`Marcar como principal ${d.nombre || d.direccion}`} onPress={() => cambiar(d, false)}><Text style={styles.enlace}>Marcar como principal</Text></TouchableOpacity>}
          <TouchableOpacity disabled={guardando} accessibilityLabel={`Eliminar ${d.nombre || d.direccion}`} onPress={() => borrar(d)}><Text style={styles.eliminar}>Eliminar dirección</Text></TouchableOpacity>
        </Objetivo>)}
      </>}
      <Objetivo id="direcciones.agregar" style={styles.agregar}>
        <TouchableOpacity disabled={guardando} onPress={() => setEditando(null)}><Text style={styles.enlace}>+ Agregar dirección</Text></TouchableOpacity>
      </Objetivo>
    </ScrollView>
    {editando !== undefined && <EditarDireccion direccion={editando} onCerrar={() => setEditando(undefined)} onGuardada={d => {
      setDirecciones(prev => prev.some(v => v.id === d.id) ? prev.map(v => v.id === d.id ? d : v) : [...prev, d]);
      setEditando(undefined);
      cargar();
    }} />}
  </>;
}
const useStyles = makeStyles(c => ({
  fondo: { flex: 1, backgroundColor: c.bg }, contenido: { padding: 20, gap: 12 },
  card: { padding: 16, borderWidth: 1, borderColor: c.border, borderRadius: radius.md, backgroundColor: c.surface },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 17, marginBottom: 6 },
  texto: { color: c.text, fontFamily: font.regular }, enlace: { color: c.goldText, fontFamily: font.semibold, paddingVertical: 12 },
  principal: { color: c.goldText, fontFamily: font.bold, marginBottom: 6 },
  eliminar: { color: c.danger, fontFamily: font.semibold, paddingVertical: 12 },
  // El recuadro del tutorial abraza el enlace, no todo el ancho.
  agregar: { alignSelf: 'flex-start' },
  error: { color: c.danger, fontFamily: font.regular },
}));
