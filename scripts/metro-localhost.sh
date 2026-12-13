# Se ejecuta DENTRO del emulador con: run-as com.comercioapp sh /data/local/tmp/metro-localhost.sh
# Fija "Debug server host" = localhost:8081 en la app de desarrollo. Por defecto React
# Native usa 10.0.2.2:8081 en el emulador, una ruta lenta que se queda en
# "Loading from 10.0.2.2:8081..." o termina en "Unable to load script"; localhost pasa
# por el adb reverse. Correrlo con la app detenida: la app reescribe el archivo.
f=shared_prefs/com.comercioapp_preferences.xml
valor='<string name="debug_http_host">localhost:8081</string>'
mkdir -p shared_prefs
if [ ! -f "$f" ]; then
  printf '<?xml version="1.0" encoding="utf-8" standalone="yes" ?>\n<map>\n</map>\n' > "$f"
fi
if grep -q "$valor" "$f"; then
  echo "ya estaba"
elif grep -q 'name="debug_http_host"' "$f"; then
  sed -i "s#<string name=\"debug_http_host\">[^<]*</string>#$valor#" "$f"
  echo "cambiado"
else
  sed -i "s#</map>#    $valor\n</map>#" "$f"
  echo "agregado"
fi
