{{--
    Características que elige el cliente (App\Support\Personalizacion), en el
    formulario de un producto o de un servicio. $lista: las que ya tiene. Las
    filas nuevas salen de las plantillas de catalogo.blade.php (panel-catalogo.js).
--}}
<fieldset class="ancho caracteristicas" data-caracteristicas data-maximo="{{ \App\Support\Personalizacion::MAX_CARACTERISTICAS }}">
    <legend>Lo que el cliente elige <span class="ayuda">Color, relleno, tamaño, un mensaje… Tú pones las características y el cliente escoge al pedir.</span></legend>
    <input type="hidden" name="personalizacion_presente" value="1">
    <div class="caracteristicas-filas" data-caracteristicas-filas>
        @foreach(array_values($lista) as $i => $c)
            @include('negocio._personalizacion_item', ['i' => $i, 'c' => $c])
        @endforeach
    </div>
    <button type="button" class="boton boton-claro boton-chico" data-caracteristica-agregar>+ Agregar característica</button>
</fieldset>
