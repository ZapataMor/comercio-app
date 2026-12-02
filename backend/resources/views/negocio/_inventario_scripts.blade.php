{{--
    Scripts de Inventario y producción. Van los mismos en Materiales,
    Herramientas, la hoja de vida, Producción y Modelos: al cambiar de pestaña
    sin recargar (panel-parcial.js) llega el contenido de otra, y cada script
    se vuelve a preparar con el evento «parcial:cargado».
--}}
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script src="{{ asset('panel-inventario.js') }}?v={{ filemtime(public_path('panel-inventario.js')) }}"></script>
<script src="{{ asset('panel-produccion.js') }}?v={{ filemtime(public_path('panel-produccion.js')) }}"></script>
