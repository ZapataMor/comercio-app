/**
 * Los pines de lo que se buscó en un mapa: el elegido y, si la tienda tiene
 * varias sucursales, las demás en gris. Tocar una la elige.
 */
import React from 'react';
import { LugarMapa } from '../api';
import { useTheme } from '../theme';
import { IconName } from './Icon';
import { PinEntrega } from './Mapa';

type Props = {
  elegido: LugarMapa;
  /** Todas las sucursales, con la elegida (vacía si es un solo sitio). */
  sucursales: LugarMapa[];
  icono: IconName;
  color?: string;
  onElegir: (lugar: LugarMapa) => void;
};

const mismo = (a: LugarMapa, b: LugarMapa) => a.lat === b.lat && a.lng === b.lng;

export default function PinesBuscados({ elegido, sucursales, icono, color, onElegir }: Props) {
  const { c } = useTheme();
  return (
    <>
      {sucursales.filter(s => !mismo(s, elegido)).map(s => (
        <PinEntrega
          key={`otra-${s.lat},${s.lng}`}
          punto={s}
          nombre={[s.nombre, s.detalle].filter(Boolean).join(', ')}
          icono={icono}
          color={c.muted}
          onPress={() => onElegir(s)}
        />
      ))}
      {/* key: en Android cambiar el fondo de una vista redonda ya montada la deja cuadrada. */}
      <PinEntrega key={`elegido-${elegido.lat},${elegido.lng}`} punto={elegido} nombre={elegido.nombre} icono={icono} color={color} />
    </>
  );
}
