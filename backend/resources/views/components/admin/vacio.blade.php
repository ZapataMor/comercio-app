@props(['icono' => 'vacio'])
{{-- Lista sin nada que mostrar: dice por qué y, si hace falta, cómo seguir. --}}
<div {{ $attributes->class(['card', 'vacio']) }}><x-admin.icono :nombre="$icono" :tamano="28" />{{ $slot }}</div>
