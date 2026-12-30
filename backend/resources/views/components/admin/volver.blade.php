@props(['href'])
<a class="volver" href="{{ $href }}"><x-admin.icono nombre="flecha-atras" :tamano="16" />{{ $slot }}</a>
