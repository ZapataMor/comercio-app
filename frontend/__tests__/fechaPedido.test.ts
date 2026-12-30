import { fechaPedido } from '../src/fechaPedido';

const ahora = new Date(2026, 11, 30, 18, 0);

test('dice cuándo fue el pedido como se habla', () => {
  expect(fechaPedido('30/12/2026 13:47', ahora)).toBe('Hoy, 1:47 p. m.');
  expect(fechaPedido('29/12/2026 00:05', ahora)).toBe('Ayer, 12:05 a. m.');
  expect(fechaPedido('02/03/2026 12:30', ahora)).toBe('2 mar, 12:30 p. m.');
  expect(fechaPedido('31/12/2025 09:00', ahora)).toBe('31 dic 2025, 9:00 a. m.');
});

test('un texto que no reconoce se deja como llegó', () => {
  expect(fechaPedido('hace 5 min', ahora)).toBe('hace 5 min');
});
