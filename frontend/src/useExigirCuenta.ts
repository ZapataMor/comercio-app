import { useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useConfirmar } from './components/Confirmacion';
import { irAEntrar } from './RootNavigation';

/**
 * Sin cuenta se explora el catálogo; para pedir, agendar, reportar o publicar
 * hace falta entrar. Devuelve una función que responde true si hay sesión y, si
 * no, explica por qué se necesita la cuenta y ofrece entrar (al hacerlo vuelve
 * a la tienda o la propiedad que estaba viendo).
 */
export function useExigirCuenta() {
  const { auth } = useAuth();
  const confirmar = useConfirmar();

  return useCallback(
    (texto: string): boolean => {
      if (auth) return true;
      confirmar({
        icono: 'usuario',
        titulo: 'Entra a tu cuenta',
        texto,
        textoBoton: 'Entrar o crear cuenta',
        textoCancelar: 'Seguir mirando',
        accion: irAEntrar,
      });
      return false;
    },
    [auth, confirmar],
  );
}
