import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { CodigoAcceso, claveBloqueada, confirmarCodigoAcceso, entrarConClave, limpiarCelular, LoginResponse } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import BotonGoogle, { useEntrarConGoogle } from '../components/BotonGoogle';
import CampoPin from '../components/CampoPin';
import { useConfirmar } from '../components/Confirmacion';
import FieldError from '../components/FieldError';
import Icon from '../components/Icon';
import CampoAcceso from '../components/login/CampoAcceso';
import EscenaAcceso from '../components/login/EscenaAcceso';
import { BotonVolverAcceso, LogoAcceso, SeparadorAcceso, useAtrasAndroid, useEstilosAcceso } from '../components/login/estilosAcceso';
import RecuperarClaveModal from '../components/RecuperarClaveModal';
import { formatoCelular } from '../components/VerificarTelefono';
import { errorTelefono, telefonoValido } from '../direccion';
import { googleDisponible } from '../google';
import { useToast } from '../Toast';
import { FieldErrors, fieldErrorsFromError, messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, useTheme } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

// ─────────────────────────────────────────────────────────────
// Login — fotos de Maicao con filtro de cine y una tarjeta de vidrio
// (EscenaAcceso, la misma del registro y del registro con Google).
//
// Va por pasos, un campo a la vez:
//   1. El celular y «Entrar» (más «Continuar con Google» y «Regístrate»).
//   2. La clave de 4 números (y «¿Olvidaste tu clave?»).
//   3. Solo en un teléfono nuevo: el código que llega por WhatsApp (una sola
//      vez por teléfono). En uno de confianza basta con la clave.
// Si se llegó desde «Agregar cuenta», «atrás» en el primer paso vuelve a la
// cuenta anterior.
// ─────────────────────────────────────────────────────────────

export default function LoginScreen({ navigation }: Props) {
  const { entrar: guardarSesion, cuentas, recordadas, dispositivos, agregando, cambiarCuenta } = useAuth();
  const { login: l } = useTheme();
  const e = useEstilosAcceso();
  const styles = useStyles();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [telefono, setTelefono] = useState('');
  // Paso 2: el celular ya se escribió y se pide la clave.
  const [conClave, setConClave] = useState(false);
  const [pin, setPin] = useState('');
  // Paso 3 (teléfono nuevo): el backend envió un código por WhatsApp.
  const [codigoAcceso, setCodigoAcceso] = useState<CodigoAcceso | null>(null);
  const [codigo, setCodigo] = useState('');
  const [espera, setEspera] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errores, setErrores] = useState<FieldErrors>({});
  // «¿Olvidaste tu clave?» abierto (con el token de Google, si viene de ahí).
  const [recuperando, setRecuperando] = useState<{ telefono: string; googleIdToken?: string } | null>(null);
  // «Continuar con Google»: si la cuenta es nueva, faltan los últimos pasos del registro.
  const google = useEntrarConGoogle(
    (idToken, perfil) => navigation.navigate('RegistroGoogle', { idToken, perfil }),
    idToken => setRecuperando({ telefono: '', googleIdToken: idToken }),
  );
  const ocupado = cargando || google.cargando;
  const celular = limpiarCelular(telefono);

  function limpiarError(campo: string) {
    setErrores(prev => {
      const next = { ...prev };
      delete next[campo];
      return next;
    });
  }

  function volverAlCelular() {
    setConClave(false);
    setCodigoAcceso(null);
    setPin('');
    setError(null);
    setErrores({});
  }

  function volverALaClave() {
    setCodigoAcceso(null);
    setPin('');
    setErrores({});
  }

  // Sin cuenta se puede mirar: vuelve a lo que estaba viendo o, si la app
  // abrió en el login, a la vitrina pública.
  function mirarSinCuenta() {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('Escaparate');
  }

  // La flecha (y el «atrás» de Android): del código vuelve a la clave, de la
  // clave al celular y, desde «Agregar cuenta», a la cuenta de la que venía
  // (la más reciente). En el primer paso, si llegó desde el catálogo, vuelve a él.
  const anterior = agregando ? cuentas[0] : undefined;
  const volver = codigoAcceso
    ? volverALaClave
    : conClave
      ? volverAlCelular
      : anterior
        ? () => cambiarCuenta(anterior.user.id)
        : navigation.canGoBack()
          ? mirarSinCuenta
          : null;
  useAtrasAndroid(volver);

  // Cuenta regresiva para pedir otro código.
  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera(s => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  function abrirSesion(r: LoginResponse) {
    guardarSesion(r.token, r.user, { dispositivo: r.dispositivo });
  }

  /** Clave bloqueada: se ofrece desbloquearla con «¿Olvidaste tu clave?». */
  function avisarBloqueo(mensaje: string, cel: string) {
    confirmar({
      icono: 'candado',
      titulo: 'Tu clave está bloqueada',
      texto: mensaje,
      textoBoton: 'Desbloquear',
      textoCancelar: 'Ahora no',
      accion: () => setRecuperando({ telefono: cel }),
    });
  }

  function mostrarError(err: unknown) {
    const campos = fieldErrorsFromError(err);
    if (campos.telefono) {
      // El problema es el número: se vuelve a escribirlo.
      volverAlCelular();
      setErrores({ telefono: campos.telefono });
    } else if (Object.keys(campos).length > 0) {
      setErrores(campos);
    } else {
      setError(messageFromError(err));
    }
  }

  /** Token de confianza de la cuenta guardada con ese celular, si la hay. */
  function dispositivoDelCelular(cel: string): string | undefined {
    const cuenta = [...cuentas, ...recordadas].find(c => c.user.telefono === cel && c.user.telefono_verificado !== false);
    return cuenta ? dispositivos[cuenta.user.id] : undefined;
  }

  /** Paso 1 → 2: con un celular válido aparece el campo de la clave. */
  function seguirConClave() {
    setError(null);
    google.setError(null);
    if (!telefonoValido(celular)) {
      setErrores({ telefono: celular ? errorTelefono : 'Escribe tu número de celular.' });
      return;
    }
    setErrores({});
    setPin('');
    setConClave(true);
  }

  async function entrarConCelular(clavePin = pin) {
    setError(null);
    setErrores({});
    if (clavePin.length !== 4) {
      setErrores({ pin: 'Escribe tu clave de 4 números.' });
      return;
    }
    setCargando(true);
    try {
      const r = await entrarConClave(celular, clavePin, dispositivoDelCelular(celular));
      if ('requiere_codigo' in r) {
        setCodigoAcceso(r);
        setCodigo('');
        setEspera(r.espera ?? 60);
      } else {
        abrirSesion(r);
      }
    } catch (err) {
      setPin('');
      if (claveBloqueada(err)) {
        avisarBloqueo(messageFromError(err), celular);
      } else {
        mostrarError(err);
      }
    } finally {
      setCargando(false);
    }
  }

  async function confirmarCodigo() {
    if (!codigoAcceso) return;
    if (!/^\d{6}$/.test(codigo)) {
      setErrores({ codigo: 'El código tiene 6 números.' });
      return;
    }
    setCargando(true);
    setErrores({});
    try {
      abrirSesion(await confirmarCodigoAcceso(codigoAcceso.telefono, pin, codigo));
    } catch (err) {
      if (claveBloqueada(err)) {
        volverALaClave();
        avisarBloqueo(messageFromError(err), codigoAcceso.telefono);
      } else {
        const campos = fieldErrorsFromError(err);
        setErrores({ codigo: campos.codigo ?? campos.pin ?? messageFromError(err) });
      }
    } finally {
      setCargando(false);
    }
  }

  async function reenviarCodigo() {
    if (!codigoAcceso) return;
    setCargando(true);
    setErrores({});
    try {
      const r = await entrarConClave(codigoAcceso.telefono, pin);
      if ('requiere_codigo' in r) {
        setCodigoAcceso(r);
        setEspera(r.espera ?? 60);
      } else {
        abrirSesion(r);
      }
    } catch (err) {
      setErrores({ codigo: messageFromError(err) });
    } finally {
      setCargando(false);
    }
  }

  function entrarConGoogle() {
    setError(null);
    setErrores({});
    google.iniciar(false);
  }

  const fuera = (
    <>
      <RecuperarClaveModal
        visible={!!recuperando}
        telefonoInicial={recuperando?.telefono ?? telefono}
        googleIdToken={recuperando?.googleIdToken}
        onCerrar={() => setRecuperando(null)}
        onListo={sesion => {
          setRecuperando(null);
          toast.exito('Clave nueva guardada', 'Ya entraste con tu clave nueva.');
          abrirSesion(sesion);
        }}
      />
      {google.modal}
    </>
  );

  /** El celular ya escrito, con «Cambiar» para volver al primer paso. */
  const celularElegido = (
    <View style={e.recuadro}>
      <Icon name="telefono" size={18} color={l.campoIcono} />
      <View style={e.recuadroTexto}>
        <Text style={e.recuadroEtiqueta}>Celular</Text>
        <Text style={e.recuadroValor}>+57 {formatoCelular(celular)}</Text>
      </View>
      <TouchableOpacity onPress={volverAlCelular} disabled={ocupado} hitSlop={8} accessibilityRole="button" accessibilityLabel="Cambiar el celular">
        <Text style={e.recuadroAccion}>Cambiar</Text>
      </TouchableOpacity>
    </View>
  );

  // ---------- Paso 3 (teléfono nuevo): el código de WhatsApp ----------
  if (codigoAcceso) {
    return (
      <EscenaAcceso fuera={fuera}>
        <BotonVolverAcceso onPress={volverALaClave} disabled={cargando} accessibilityLabel="Volver a la clave" />
        <LogoAcceso />
        <Text style={e.titulo}>Confirma que eres tú</Text>
        <Text style={e.texto}>
          Es la primera vez que entras en este teléfono. Te enviamos un código por WhatsApp al{' '}
          <Text style={styles.fuerte}>+57 {formatoCelular(codigoAcceso.telefono)}</Text>. Solo se pide esta vez.
        </Text>
        {codigoAcceso.codigo_prueba ? (
          <View style={[e.recuadro, styles.prueba]}>
            <Icon name="alerta" size={16} color={l.campoIcono} />
            <Text style={[e.texto, styles.pruebaTxt]}>
              Modo prueba (WhatsApp sin configurar): tu código es <Text style={styles.fuerte}>{codigoAcceso.codigo_prueba}</Text>
            </Text>
          </View>
        ) : null}
        <View style={[e.bloqueCampo, styles.separado]}>
          <CampoAcceso
            rotulo="Código de WhatsApp"
            icono="whatsapp"
            placeholder="000000"
            value={codigo}
            onChangeText={v => {
              setCodigo(v.replace(/\D/g, '').slice(0, 6));
              limpiarError('codigo');
            }}
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            returnKeyType="done"
            onSubmitEditing={confirmarCodigo}
            accessibilityLabel="Código de 6 números"
            editable={!cargando}
          />
        </View>
        <FieldError mensaje={errores.codigo} />
        <PressableScale style={e.boton} scaleTo={0.97} onPress={confirmarCodigo} disabled={cargando}>
          {cargando ? <ActivityIndicator size="small" color={l.botonTexto} /> : <Text style={e.botonTexto}>Entrar</Text>}
        </PressableScale>
        <View style={styles.enlaces}>
          <TouchableOpacity onPress={reenviarCodigo} disabled={cargando || espera > 0} hitSlop={8}>
            <Text style={[styles.enlace, espera > 0 && styles.enlaceApagado]}>
              {espera > 0 ? `Reenviar en ${espera} s` : 'Reenviar código'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={volverALaClave} disabled={cargando} hitSlop={8}>
            <Text style={styles.enlace}>Volver</Text>
          </TouchableOpacity>
        </View>
      </EscenaAcceso>
    );
  }

  // ---------- Paso 2: la clave de 4 números ----------
  if (conClave) {
    return (
      <EscenaAcceso fuera={fuera}>
        <BotonVolverAcceso onPress={volverAlCelular} disabled={ocupado} accessibilityLabel="Volver al celular" />
        <LogoAcceso />
        <Text style={[e.titulo, styles.tituloClave]}>Escribe tu clave</Text>

        {error ? <Text style={e.error}>{error}</Text> : null}

        {celularElegido}

        <Text style={styles.rotulo}>Clave de 4 números</Text>
        <CampoPin
          vidrio
          autoFocus
          value={pin}
          onChangeText={v => {
            setPin(v);
            limpiarError('pin');
          }}
          onCompleto={v => entrarConCelular(v)}
          editable={!ocupado}
          conError={!!errores.pin}
          accessibilityLabel="Clave de 4 números"
        />
        <FieldError mensaje={errores.pin} />

        <TouchableOpacity style={styles.olvide} onPress={() => setRecuperando({ telefono: celular })} disabled={ocupado}>
          <Text style={styles.olvideTexto}>¿Olvidaste tu clave?</Text>
        </TouchableOpacity>

        <PressableScale style={e.boton} scaleTo={0.97} onPress={() => entrarConCelular()} disabled={ocupado}>
          {cargando ? <ActivityIndicator size="small" color={l.botonTexto} /> : <Text style={e.botonTexto}>Entrar</Text>}
        </PressableScale>
      </EscenaAcceso>
    );
  }

  // ---------- Paso 1: el celular ----------
  return (
    <EscenaAcceso fuera={fuera}>
      {volver ? (
        <BotonVolverAcceso onPress={volver} disabled={ocupado} accessibilityLabel={anterior ? 'Volver a la cuenta anterior' : 'Volver sin entrar'} />
      ) : null}
      <LogoAcceso />

      {error || google.error ? <Text style={e.error}>{error ?? google.error}</Text> : null}

      <View style={e.bloqueCampo}>
        <CampoAcceso
          rotulo="Celular"
          icono="telefono"
          placeholder="300 123 4567"
          value={telefono}
          onChangeText={valor => {
            setTelefono(valor.replace(/[^\d+ ]/g, '').slice(0, 16));
            limpiarError('telefono');
          }}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          returnKeyType="next"
          onSubmitEditing={seguirConClave}
          accessibilityLabel="Número de celular"
          editable={!ocupado}
        />
      </View>
      <FieldError mensaje={errores.telefono} />

      <PressableScale style={e.boton} scaleTo={0.97} onPress={seguirConClave} disabled={ocupado} accessibilityRole="button" accessibilityLabel="Entrar">
        <Text style={e.botonTexto}>Entrar</Text>
      </PressableScale>

      {googleDisponible() ? (
        <>
          <SeparadorAcceso texto="o" />
          <BotonGoogle onPress={entrarConGoogle} cargando={google.cargando} disabled={cargando} />
        </>
      ) : null}

      <TouchableOpacity style={e.pie} onPress={() => navigation.navigate('Register')} disabled={ocupado}>
        <Text style={e.pieTexto}>
          ¿No tienes cuenta? <Text style={e.enlace}>Regístrate</Text>
        </Text>
      </TouchableOpacity>

      {/* Agregando otra cuenta no se sale a mirar: la flecha vuelve a la anterior. */}
      {!agregando ? (
        <TouchableOpacity style={styles.sinCuenta} onPress={mirarSinCuenta} disabled={ocupado} accessibilityRole="button">
          <Text style={styles.enlace}>Mirar negocios sin cuenta</Text>
        </TouchableOpacity>
      ) : null}
    </EscenaAcceso>
  );
}

// `l`: colores propios del login (paletasLogin en theme.tsx), del mismo modo que `c`.
const useStyles = makeStyles((_c, _sombras, l) => ({
  tituloClave: { marginBottom: 16 },
  rotulo: { color: l.rotulo, fontFamily: font.semibold, fontSize: 14, letterSpacing: 0.2, marginBottom: 6 },
  olvide: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', marginTop: 2 },
  olvideTexto: { color: l.rotulo, fontFamily: font.semibold, fontSize: 13, textAlign: 'center' },
  fuerte: { fontFamily: font.bold, color: l.campoTexto },
  separado: { marginTop: 14 },
  prueba: { marginTop: 12, marginBottom: 0 },
  pruebaTxt: { flex: 1 },
  enlaces: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  enlace: { color: l.rotulo, fontFamily: font.bold, fontSize: 13, textDecorationLine: 'underline' },
  enlaceApagado: { opacity: 0.6, textDecorationLine: 'none' },
  sinCuenta: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginTop: 4 },
}));
