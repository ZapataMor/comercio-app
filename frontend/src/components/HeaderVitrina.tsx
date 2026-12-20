import { getHeaderTitle, Header, HeaderBackButton } from '@react-navigation/elements';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';
import React from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarraVisibleContext } from '../tutorial/contexto';

/** Alto del contenido de la barra (sin la barra de estado). */
export const ALTO_CONTENIDO_HEADER = Platform.select({ android: 48, default: 44 });

export default function HeaderVitrina({ navigation, route, options, back }: NativeStackHeaderProps) {
  const insets = useSafeAreaInsets();
  // Android intercepta los toques en toda la barra de estado, incluso
  // debajo de sus íconos. Los botones deben quedar fuera de esa zona.
  const barraEstado = insets.top;
  const { headerLeft, headerRight, headerStyle, ...resto } = options;
  // headerStyle del native-stack solo trae el color de fondo. Transparente: se
  // ve la pantalla de detrás (la portada de la tienda).
  const fondo = options.headerTransparent
    ? 'transparent'
    : headerStyle && 'backgroundColor' in headerStyle
      ? headerStyle.backgroundColor
      : undefined;

  return (
    <Header
      {...(resto as React.ComponentProps<typeof Header>)}
      title={getHeaderTitle(options, route.name)}
      back={back}
      headerStatusBarHeight={barraEstado}
      headerStyle={{ backgroundColor: fondo, height: barraEstado + ALTO_CONTENIDO_HEADER }}
      // Mismo margen derecho que la barra nativa (los botones no traen el suyo).
      headerRightContainerStyle={{ paddingEnd: 16 }}
      // Los botones de esta barra (la que se ve) pueden ser señalados por el
      // tutorial; la copia invisible de la barra nativa, no (ver contexto.ts).
      headerRight={
        headerRight
          ? p => <BarraVisibleContext.Provider value>{headerRight(p)}</BarraVisibleContext.Provider>
          : undefined
      }
      headerLeft={
        typeof headerLeft === 'function'
          ? p => headerLeft({ ...p, canGoBack: !!back })
          : back
            ? ({ tintColor }) => <HeaderBackButton tintColor={tintColor} onPress={navigation.goBack} />
            : undefined
      }
    />
  );
}
