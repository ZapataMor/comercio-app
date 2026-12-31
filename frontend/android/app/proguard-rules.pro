# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# Entrar con Google (Credential Manager): el proveedor de Play Services se
# carga por reflexión.
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** {
  *;
}

# Mapa (MapLibre): la vista del mapa lee estos dos campos por su nombre para no
# cerrarse mal al salir de la pantalla. Sin ellos solo deja un error en el log.
-keepclassmembers class org.maplibre.android.maps.renderer.surfaceview.MapLibreSurfaceView {
  *** detachedListener;
  *** renderThread;
}

# Skia: su código nativo busca estas clases por el nombre y no trae reglas.
-keep class com.reactnative.skia.** { *; }

# Pantallas (react-native-screens): al volver a la app cuando Android la había
# cerrado, RNScreensFragmentFactory (ver MainActivity.kt) reconoce sus pantallas
# por el nombre del paquete. Con el nombre cambiado, la app se cae al abrirla
# desde un aviso.
-keepnames class com.swmansion.rnscreens.** { *; }
