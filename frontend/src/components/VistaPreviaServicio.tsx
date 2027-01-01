/**
 * Un servicio tocado en la lista de una sección («Técnico de aires»): el mismo
 * modal de la tienda (FichaServicio) sobre la lista, con quién lo ofrece.
 *
 * Abre con lo que ya traía la tarjeta; las demás fotos, el teléfono y si da
 * citas llegan aparte y se ponen cuando la foto ya aterrizó (cambiar el modal a
 * mitad del vuelo la hacía saltar). Si no llegan, se queda con lo de la tarjeta.
 */
import React, { useEffect, useState } from 'react';
import { EleccionCaracteristica, getCatalogo, Negocio, Servicio, ServicioDeSeccion } from '../api';
import { useAuth } from '../AuthContext';
import FichaServicio from './FichaServicio';
import { FotoOrigen } from './FotoViajera';
import { ICONO_SERVICIO_HALLADO } from './ResultadosBusqueda';

type Props = {
  servicio: ServicioDeSeccion;
  /** La foto de la tarjeta tocada: sale de ahí y ahí regresa. */
  foto?: FotoOrigen;
  onFotoFuera?: (fuera: boolean) => void;
  onCerrar: () => void;
  onSolicitarCita: (servicio: Servicio, elecciones: EleccionCaracteristica[]) => void;
  onVerNegocio: () => void;
};

export default function VistaPreviaServicio({ servicio: inicial, foto, onFotoFuera, onCerrar, onSolicitarCita, onVerNegocio }: Props) {
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const [deLaTarjeta] = useState<Servicio>(() => ({
    id: inicial.id,
    limitado: inicial.limitado,
    nombre: inicial.nombre,
    descripcion: inicial.descripcion,
    precio: inicial.precio,
    duracion_minutos: inicial.duracion_minutos,
    entrega_minutos: inicial.entrega_minutos,
    galeria: inicial.imagen ? [inicial.imagen] : [],
  }));
  const [puesta, setPuesta] = useState(false);
  /** null: aún no llega; vacío: no se pudo. */
  const [llegado, setLlegado] = useState<{ negocio?: Negocio; servicio?: Servicio } | null>(null);
  const datos = puesta ? llegado : null;
  const negocio = datos?.negocio;
  const servicio = datos?.servicio ?? deLaTarjeta;
  const negocioId = inicial.negocio.id;

  useEffect(() => {
    let vigente = true;
    getCatalogo(token, negocioId, { seccion: 'servicios', paginas: 1, servicioId: inicial.id })
      .then(r => vigente && setLlegado({ negocio: r.negocio, servicio: r.servicios.find(s => s.id === inicial.id) }))
      .catch(() => vigente && setLlegado({}));
    return () => {
      vigente = false;
    };
  }, [token, negocioId, inicial.id]);

  return (
    <FichaServicio
      servicio={servicio}
      telefono={negocio?.telefono}
      // Sin sesión no hay teléfono que esperar.
      cargando={!datos && !inicial.limitado}
      icono={ICONO_SERVICIO_HALLADO}
      foto={foto}
      onFotoFuera={onFotoFuera}
      onPuesta={() => setPuesta(true)}
      onCerrar={onCerrar}
      onSolicitarCita={elecciones => onSolicitarCita(servicio, elecciones)}
      tienda={{
        nombre: inicial.negocio.nombre,
        limitado: inicial.limitado,
        resenas: inicial.negocio.resenas,
        imagen: negocio?.imagen,
        meta: [negocio?.categoria, negocio?.barrio ?? inicial.negocio.barrio].filter(Boolean).join(' · '),
        abierto: negocio?.activo ?? inicial.negocio.abierto,
        estado_texto: negocio?.estado_texto ?? inicial.negocio.estado_texto,
        abre_texto: negocio?.abre_texto,
      }}
      onVerTienda={onVerNegocio}
    />
  );
}
