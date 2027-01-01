import CargaMascota from '../components/mascota/CargaMascota';
import { useLectura } from '../useLectura';
import { telefonoValido, errorTelefono } from '../direccion';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  DisponibilidadCitas,
  getDisponibilidadCitas,
  reprogramarCita,
  solicitarCita,
  tienePermiso,
} from '../api';
import { useAuth } from '../AuthContext';
import { useNegocio } from '../NegocioContext';
import { fechaCita, hoyColombia } from '../citas';
import { ajustarElecciones, caracteristicasDe, costoElecciones, faltaElegir } from '../opcionesProducto';
import CalendarioCitas from '../components/CalendarioCitas';
import { hora12 } from '../components/EditorHorario';
import ElegirCaracteristicas from '../components/ElegirCaracteristicas';
import RelojHoras from '../components/RelojHoras';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { temasDelNegocio, usePolling } from '../usePolling';
import { diaEntrega, textoDuracion, textoEntrega } from '../duracion';

type Props = NativeStackScreenProps<RootStackParamList, 'AgendarCita'>;
export default function AgendarCitaScreen({ route, navigation }: Props) {
  const {
    negocioId,
    negocioNombre,
    servicio,
    presencial = false,
    reprogramar,
  } = route.params;
  const { auth } = useAuth();
  const token = auth!.token;
  const { negocios } = useNegocio();
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  // Cita presencial: el trabajador la agenda a su nombre; a otro, solo el dueño o el administrador.
  const soloAMiNombre =
    presencial && !tienePermiso(negocios.find(n => n.id === negocioId), 'administrador');
  const [fecha, setFecha] = useState(() => reprogramar?.fecha ?? hoyColombia());
  // 'cualquiera': el negocio asigna a quien esté libre a esa hora. Es lo
  // primero que ve el cliente; en la cita presencial se elige a alguien.
  const [profesional, setProfesional] = useState<number | 'cualquiera' | undefined>(
    reprogramar?.profesionalId ??
      (soloAMiNombre ? auth!.user.id : presencial ? undefined : 'cualquiera'),
  );
  // Vacío: la cita es para quien la pide. Con nombre: para otra persona.
  const [paraOtra, setParaOtra] = useState(false);
  const [aNombreDe, setANombreDe] = useState('');
  const [disponibilidad, setDisponibilidad] =
    useState<DisponibilidadCitas | null>(null);
  const [hora, setHora] = useState('');
  const [notas, setNotas] = useState('');
  // Lo que el negocio deja elegir y su precio, como están ahora (llega con las horas).
  const [vigente, setVigente] = useState({ precio: servicio.precio, caracteristicas: caracteristicasDe(servicio) });
  const [elegidas, setElegidas] = useState(route.params.elecciones ?? []);
  const [avisar, setAvisar] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const dondeElige = useRef(0);
  const posiciones = useRef<Record<string, number>>({});
  const caracteristicas = reprogramar ? [] : vigente.caracteristicas;
  const elecciones = ajustarElecciones(caracteristicas, elegidas);
  // En persona no es obligatorio: quien agenda ya habló con el cliente.
  const entrega = reprogramar ? servicio.entrega_minutos : disponibilidad ? disponibilidad.entrega_minutos : servicio.entrega_minutos;
  const falta = presencial ? null : faltaElegir(caracteristicas, elecciones);
  const [cliente, setCliente] = useState('');
  const [telefono, setTelefono] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [revision, setRevision] = useState(0);

  // Descarta respuestas de fechas/profesionales anteriores, también al salir de la pantalla.
  useLectura(() => {
    let activa = true;
    setCargando(true);
    getDisponibilidadCitas(
      token,
      negocioId,
      servicio.id,
      fecha,
      profesional,
      ...(reprogramar ? [reprogramar.citaId] : []),
    )
      .then(d => {
        if (activa) {
          setDisponibilidad(d);
          if (d.personalizacion) setVigente({ precio: d.precio, caracteristicas: d.personalizacion });
          // Al cambiar de profesional se conserva la hora si también la tiene libre.
          setHora(h => (d.horas.includes(h) ? h : ''));
        }
      })
      .catch(e => {
        if (activa) {
          setDisponibilidad(null);
          setError(messageFromError(e, 'No se pudieron consultar las horas.'));
        }
      })
      .finally(() => {
        if (activa) setCargando(false);
      });
    return () => {
      activa = false;
    };
  }, [token, negocioId, servicio.id, fecha, profesional, revision, reprogramar]);
  const refrescar = useCallback(() => {
    if (!guardando) setRevision(v => v + 1);
  }, [guardando]);
  usePolling(refrescar, 30000, temasDelNegocio(['agenda', 'catalogo', 'negocio', 'equipo'], negocioId));

  const limiteDia =
    !presencial &&
    !!disponibilidad?.max_citas_dia &&
    (disponibilidad.citas_del_dia ?? 0) >= disponibilidad.max_citas_dia;

  async function guardar() {
    if (!hora || !disponibilidad || cargando || guardando || limiteDia) return;
    if (!presencial && !reprogramar && paraOtra && !aNombreDe.trim()) {
      setError('Escribe el nombre de la persona que recibirá el servicio.');
      return;
    }
    if (falta) {
      setAvisar(true);
      setError(`Falta ${falta.tipo === 'texto' ? 'escribir' : 'elegir'} «${falta.nombre}».`);
      scroll.current?.scrollTo({ y: Math.max(0, dondeElige.current + (posiciones.current[falta.nombre] ?? 0) - 12), animated: true });
      return;
    }
    if (presencial && !cliente.trim()) {
      setError('Escribe el nombre del cliente.');
      return;
    }
    if (presencial && telefono && !telefonoValido(telefono)) { setError(errorTelefono); return; }
    setGuardando(true);
    setError('');
    try {
      if (reprogramar) {
        await reprogramarCita(token, reprogramar.citaId, {
          profesional_id: disponibilidad.profesional_id,
          fecha,
          hora,
        });
        toast.exito(
          'Cita reprogramada',
          'El negocio debe confirmar la nueva hora. Revisa Mis citas.',
        );
        navigation.goBack();
        return;
      }
      await solicitarCita(
        token,
        negocioId,
        {
          servicio_id: servicio.id,
          profesional_id: disponibilidad.profesional_id,
          fecha,
          hora,
          notas: notas.trim(),
          ...(elecciones.length ? { elecciones } : {}),
          ...(!presencial && paraOtra && aNombreDe.trim()
            ? { a_nombre_de: aNombreDe.trim() }
            : {}),
          ...(presencial
            ? {
                cliente_nombre: cliente.trim(),
                cliente_telefono: telefono.trim(),
              }
            : {}),
        },
        presencial,
      );
      toast.exito(
        presencial ? 'Cita presencial registrada' : 'Solicitud enviada',
        presencial
          ? 'Ese tiempo ya está ocupado en la agenda.'
          : 'Revisa Mis citas para ver la confirmación del negocio.',
      );
      if (presencial) navigation.replace('AgendaNegocio', { negocioId });
      else navigation.replace('MisCitas');
    } catch (e) {
      setError(messageFromError(e, 'No se pudo solicitar la cita.'));
      setHora('');
      setRevision(v => v + 1);
    } finally {
      setGuardando(false);
    }
  }
  return (
    <ScrollView
      ref={scroll}
      style={styles.fondo}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.negocio}>{negocioNombre}</Text>
      <Text style={styles.titulo}>{servicio.nombre}</Text>
      <Text style={styles.detalle}>
        {textoDuracion(disponibilidad?.duracion_minutos ?? servicio.duracion_minutos)}
        {reprogramar
          ? ''
          : ` · ${
              vigente.precio == null
                ? 'Precio por consultar'
                : `$${(vigente.precio + costoElecciones(elecciones)).toLocaleString('es-CO')}`
            }`}
      </Text>
      {!!entrega && (
        <Text style={styles.entrega}>{textoEntrega(entrega)} después de la cita.</Text>
      )}
      <Text style={styles.aviso}>
        {presencial
          ? 'Registra aquí las citas pactadas en persona o por teléfono para mantener una sola agenda.'
          : reprogramar
          ? 'Elige la nueva fecha y hora. El horario anterior se libera y el negocio tendrá hasta una hora para confirmar el cambio; mientras tanto la cita queda pendiente.'
          : 'El negocio tiene hasta una hora para confirmarte. La cita queda reservada solo cuando la confirme, y te enviamos recordatorios antes de la hora.'}
      </Text>
      {caracteristicas.length > 0 && (
        <View style={styles.caracteristicas} onLayout={e => { dondeElige.current = e.nativeEvent.layout.y; }}>
          <ElegirCaracteristicas
            caracteristicas={caracteristicas}
            elecciones={elegidas}
            onChange={nuevas => {
              setElegidas(nuevas);
              setError('');
            }}
            avisar={avisar}
            todoOpcional={presencial}
            disabled={guardando}
            posiciones={posiciones}
          />
        </View>
      )}
      <Text style={styles.subtitulo}>1. Elige la fecha</Text>
      <CalendarioCitas
        fecha={fecha}
        disabled={guardando}
        onCambiar={f => {
          if (f === fecha) return;
          setFecha(f);
          setHora('');
          setDisponibilidad(null);
          setError('');
        }}
      />
      <Text style={styles.detalle}>{fechaCita(fecha)} · Hora de Colombia</Text>
      <Text style={styles.subtitulo}>2. Elige quién te atiende</Text>
      <View style={styles.opciones}>
        {disponibilidad && !soloAMiNombre && (
          <TouchableOpacity
            disabled={guardando}
            style={[
              styles.chip,
              disponibilidad.profesional_id === null && styles.seleccion,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: disponibilidad.profesional_id === null }}
            onPress={() => {
              setProfesional('cualquiera');
            }}
          >
            <Text
              style={[
                styles.chipTexto,
                disponibilidad.profesional_id === null && styles.seleccionTexto,
              ]}
            >
              Cualquiera
            </Text>
          </TouchableOpacity>
        )}
        {disponibilidad?.profesionales.filter(p => !soloAMiNombre || p.id === auth!.user.id).map(p => (
          <TouchableOpacity
            key={p.id}
            disabled={guardando}
            style={[
              styles.chip,
              p.id === disponibilidad.profesional_id && styles.seleccion,
            ]}
            accessibilityRole="button"
            accessibilityState={{
              selected: p.id === disponibilidad.profesional_id,
            }}
            onPress={() => {
              setProfesional(p.id);
            }}
          >
            <Text
              style={[
                styles.chipTexto,
                p.id === disponibilidad.profesional_id && styles.seleccionTexto,
              ]}
            >
              {p.nombre}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {disponibilidad?.profesional_id === null && (
        <Text style={styles.detalle}>
          Te atenderá quien esté libre a la hora que elijas.
        </Text>
      )}
      <Text style={styles.subtitulo}>3. Elige la hora</Text>
      {cargando ? (
        <CargaMascota accion="agenda" texto="Buscando horarios disponibles" compacto />
      ) : (
        disponibilidad && (
          <>
            {disponibilidad.mensaje ? (
              <Text style={styles.aviso}>{disponibilidad.mensaje}</Text>
            ) : limiteDia ? (
              <Text style={styles.aviso}>
                Ya tienes {disponibilidad.max_citas_dia} citas este día en este
                negocio, el máximo permitido. Elige otra fecha.
              </Text>
            ) : disponibilidad.horas.length === 0 ? (
              <Text style={styles.aviso}>
                {disponibilidad.profesional_id === null
                  ? 'No hay horas disponibles con nadie del equipo en esta fecha. Elige otra fecha.'
                  : 'No hay horas disponibles para este profesional en esta fecha. Elige otra fecha u otro profesional.'}
              </Text>
            ) : (
              <RelojHoras
                horas={disponibilidad.horas}
                valor={hora}
                onCambiar={setHora}
                disabled={guardando}
              />
            )}
          </>
        )
      )}
      {presencial && (
        <>
          <Text style={styles.subtitulo}>Datos del cliente</Text>
          <TextInput
            accessibilityLabel="Nombre del cliente"
            style={styles.input}
            value={cliente}
            onChangeText={setCliente}
            maxLength={150}
            editable={!guardando}
            placeholder="Nombre del cliente *"
            placeholderTextColor={c.muted}
          />
          <TextInput
            accessibilityLabel="Teléfono del cliente"
            style={styles.input}
            value={telefono}
            onChangeText={valor => setTelefono(valor.replace(/[^0-9]/g, '').slice(0, 10))}
            maxLength={10}
            editable={!guardando}
            keyboardType="number-pad"
            placeholder="Teléfono (opcional)"
            placeholderTextColor={c.muted}
          />
        </>
      )}
      {!presencial && !reprogramar && (
        <>
          <Text style={styles.subtitulo}>¿Para quién es la cita?</Text>
          <View style={styles.opciones}>
            {[false, true].map(otra => (
              <TouchableOpacity
                key={String(otra)}
                disabled={guardando}
                accessibilityRole="button"
                accessibilityState={{ selected: paraOtra === otra }}
                style={[styles.chip, paraOtra === otra && styles.seleccion]}
                onPress={() => {
                  setParaOtra(otra);
                  setError('');
                }}
              >
                <Text
                  style={[
                    styles.chipTexto,
                    paraOtra === otra && styles.seleccionTexto,
                  ]}
                >
                  {otra ? 'Para otra persona' : 'Para mí'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {paraOtra && (
            <>
              <TextInput
                accessibilityLabel="A nombre de"
                style={styles.input}
                value={aNombreDe}
                onChangeText={valor => setANombreDe(valor.replace(/[0-9]/g, ''))}
                maxLength={150}
                editable={!guardando}
                placeholder="Nombre de quien recibirá el servicio *"
                placeholderTextColor={c.muted}
              />
              <Text style={styles.detalle}>
                La cita queda a su nombre, pero la gestionas tú: a ti te llegan
                la confirmación y los recordatorios.
              </Text>
            </>
          )}
        </>
      )}
      <Text style={styles.subtitulo}>Notas (opcional)</Text>
      <TextInput
        accessibilityLabel="Notas para la cita"
        style={styles.input}
        value={notas}
        onChangeText={setNotas}
        multiline
        maxLength={1000}
        editable={!guardando}
        placeholder="Ej. Diseño elegido, largo del cabello…"
        placeholderTextColor={c.muted}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {!!error && !disponibilidad && (
        <TouchableOpacity onPress={refrescar}>
          <Text style={styles.chipTexto}>Reintentar consulta</Text>
        </TouchableOpacity>
      )}
      {!!hora && (
        <Text style={styles.aviso}>
          {fechaCita(fecha)} a las {hora12(hora)}{' '}
          {disponibilidad?.profesional_id === null
            ? 'con quien esté libre'
            : `con ${
                disponibilidad?.profesionales.find(
                  p => p.id === disponibilidad.profesional_id,
                )?.nombre
              }`}
          .
          {entrega && diaEntrega(entrega, fecha, hora) ? ` ${textoEntrega(entrega)}: hacia el ${diaEntrega(entrega, fecha, hora)}.` : ''}
        </Text>
      )}
      <TouchableOpacity
        accessibilityRole="button"
        style={[
          styles.boton,
          (!hora || cargando || guardando || limiteDia) && styles.inactivo,
        ]}
        disabled={!hora || cargando || guardando || limiteDia}
        onPress={guardar}
      >
        {guardando ? (
          <ActivityIndicator color={c.onAccent} />
        ) : (
          <Text style={styles.botonTexto}>
            {presencial
              ? 'Registrar cita presencial'
              : reprogramar
              ? 'Reprogramar cita'
              : 'Solicitar cita'}
          </Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}
const useStyles = makeStyles(c => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 20, paddingBottom: 60, gap: 12 },
  negocio: { color: c.muted, fontFamily: font.medium },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 24 },
  subtitulo: {
    color: c.textStrong,
    fontFamily: font.semibold,
    fontSize: 16,
    marginTop: 12,
  },
  detalle: { color: c.muted, fontFamily: font.regular, lineHeight: 20 },
  aviso: {
    color: c.text,
    backgroundColor: c.surface2,
    padding: 14,
    borderRadius: radius.md,
    fontFamily: font.regular,
    lineHeight: 22,
  },
  entrega: { color: c.textStrong, fontFamily: font.semibold, lineHeight: 21, marginTop: 6 },
  caracteristicas: { marginTop: -8, marginBottom: 8 },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    padding: 12,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.sm,
  },
  chipTexto: { color: c.textStrong, fontFamily: font.medium },
  seleccion: { backgroundColor: c.accent, borderColor: c.accent },
  seleccionTexto: { color: c.onAccent },
  input: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    color: c.text,
    borderRadius: radius.md,
    fontFamily: font.regular,
    padding: 14,
  },
  error: { color: c.danger, fontFamily: font.regular, lineHeight: 22 },
  boton: {
    backgroundColor: c.accent,
    borderRadius: radius.md,
    padding: 16,
    alignItems: 'center',
  },
  botonTexto: { color: c.onAccent, fontFamily: font.semibold },
  inactivo: { opacity: 0.45 },
}));
