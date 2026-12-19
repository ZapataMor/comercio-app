/**
 * Al tocar un pin del mapa la cámara se acerca dejándolo por encima de la
 * tarjeta que sale abajo.
 * @format
 */
import { centroBajo, ZOOM } from '../src/components/Mapa';

const PIN = { lat: 11.38, lng: -72.24 };

/** Puntos de pantalla entre dos latitudes (Mercator, teselas de 512). */
function puntosEntre(a: number, b: number, zoom: number) {
  const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
  return (y(a) - y(b)) * 512 * 2 ** zoom;
}

test('el centro baja justo los puntos pedidos, sin moverse de lado', () => {
  const centro = centroBajo(PIN, 95, ZOOM.puerta);

  expect(centro.lng).toBe(PIN.lng);
  expect(puntosEntre(PIN.lat, centro.lat, ZOOM.puerta)).toBeCloseTo(95, 0);
});

test('sin nada que tape, el pin queda en el centro', () => {
  expect(centroBajo(PIN, 0, ZOOM.puerta)).toEqual(PIN);
});
