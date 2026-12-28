@props(['titulo'])
{{-- Encabezado de una página del panel: título, texto de entrada (slot) y acciones a la derecha. --}}
<div class="admin-encabezado">
    <div>
        <h1>{{ $titulo }}</h1>
        @if(trim($slot) !== '')<p class="admin-entrada">{{ $slot }}</p>@endif
    </div>
    @isset($acciones)<div class="admin-encabezado-acciones">{{ $acciones }}</div>@endisset
</div>
