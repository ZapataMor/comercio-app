/**
 * «Tu ubicación está apagada»: diálogo con el botón para encenderla. Sale
 * cuando la persona necesita ubicarse y la ubicación del TELÉFONO está apagada
 * (el permiso de Vitrina es otra cosa). Antes el mapa no decía nada.
 *
 *   const apagada = useUbicacionApagada();
 *   catch (e) { if (!apagada.avisarSi(e, reintentar)) toast.error(…); }
 *   …
 *   {apagada.dialogo}
 *
 * El botón abre los ajustes de ubicación del teléfono y, al volver a Vitrina,
 * corre `alVolver` (reintentar). `dialogo` va dentro de la pantalla o del
 * <Modal> que lo usa: así queda siempre encima de él.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { abrirAjustesUbicacion, ErrorUbicacion, ubicacionApagada } from '../ubicacion';
import Confirmacion from './Confirmacion';

/** Al abrir un mapa se avisa una sola vez por sesión; al tocar un botón, siempre. */
let avisadoAlAbrir = false;

export function useUbicacionApagada() {
  const [visible, setVisible] = useState(false);
  const alVolver = useRef<(() => void) | null>(null);
  const enAjustes = useRef(false);
  const montado = useRef(true);

  useEffect(() => {
    montado.current = true;
    const sub = AppState.addEventListener('change', estado => {
      if (estado !== 'active' || !enAjustes.current) return;
      enAjustes.current = false;
      alVolver.current?.();
    });
    return () => {
      montado.current = false;
      sub.remove();
    };
  }, []);

  /** Abre los ajustes de ubicación; al volver a la app corre `despues`. */
  const encender = useCallback(async (despues: () => void) => {
    alVolver.current = despues;
    enAjustes.current = true;
    try {
      await abrirAjustesUbicacion();
    } catch {
      // Sin ajustes que abrir: el texto ya dice qué hacer.
      enAjustes.current = false;
    }
  }, []);

  /** Si `e` es por la ubicación apagada, muestra el diálogo y devuelve true. */
  const avisarSi = useCallback((e: unknown, despues: () => void): boolean => {
    if (!(e instanceof ErrorUbicacion) || e.motivo !== 'apagada') return false;
    alVolver.current = despues;
    setVisible(true);
    return true;
  }, []);

  /** Al abrir un mapa: revisa si está apagada y lo dice (una vez por sesión). */
  const revisarAlAbrir = useCallback(async (despues: () => void) => {
    if (avisadoAlAbrir || !(await ubicacionApagada()) || !montado.current) return;
    avisadoAlAbrir = true;
    alVolver.current = despues;
    setVisible(true);
  }, []);

  const dialogo = (
    <Confirmacion
      visible={visible}
      icono="ubicacion"
      titulo="Tu ubicación está apagada"
      texto="Enciende la ubicación del teléfono para que Vitrina sepa dónde estás. Al volver seguimos donde ibas."
      textoBoton="Encender ubicación"
      onCerrar={() => setVisible(false)}
      onConfirmar={() => {
        setVisible(false);
        encender(alVolver.current ?? (() => {}));
      }}
    />
  );

  return { avisarSi, revisarAlAbrir, encender, dialogo };
}
