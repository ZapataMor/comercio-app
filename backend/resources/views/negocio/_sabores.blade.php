{{-- Listas de sabores del negocio: una sirve para varios productos. «Hay» desmarcado = se acabó en todos. --}}
<p class="ayuda">Desmarca «Hay» cuando se acabe un sabor: los clientes dejan de verlo en todos los productos que usan la lista.</p>
@php $listaOld = old('_sabores'); @endphp
@foreach([...$listasSabores, null] as $l)
    @php
        $clave = $l ? (string) $l->id : 'nueva';
        $usarOld = $listaOld === $clave;
        $nombres = $usarOld ? array_values(array_filter((array) old('sabores_lista', []), 'is_string')) : ($l ? array_column($l->sabores, 'nombre') : []);
        $hay = $usarOld ? (array) old('hay_lista', []) : ($l?->disponibles() ?? []);
    @endphp
    <details class="sabores-lista" @if($usarOld || $listasSabores->count() <= 1 && ($l || $listasSabores->isEmpty())) open @endif>
        <summary>{{ $l ? $l->nombre : '+ Nueva lista' }}@if($l) <span class="ayuda">{{ count($l->sabores) }} sabores · {{ $l->productos_count }} {{ $l->productos_count === 1 ? 'producto la usa' : 'productos la usan' }}</span>@endif</summary>
        <form method="POST" action="{{ $l ? route('negocio.sabores.guardar', $l->id) : route('negocio.sabores.crear') }}">
            @csrf @if($l) @method('PUT') @endif
            <input type="hidden" name="_sabores" value="{{ $clave }}">
            <label class="campo-panel">Nombre de la lista<input name="nombre" required maxlength="60" value="{{ $usarOld ? old('nombre') : $l?->nombre }}" placeholder="Sabores de helado"></label>
            @include('negocio._lista_items', ['campo' => 'sabores_lista', 'items' => $nombres, 'fijos' => null, 'conHay' => $hay, 'maximo' => \App\Models\ListaSabores::MAX_SABORES, 'placeholder' => 'Escribe un sabor'])
            <div class="botonera"><button class="boton boton-oscuro boton-chico">{{ $l ? 'Guardar cambios' : 'Crear lista' }}</button></div>
        </form>
        @if($l)
            <form method="POST" action="{{ route('negocio.sabores.eliminar', $l->id) }}" data-confirmar="¿Eliminar «{{ $l->nombre }}»? Los productos que la usan se siguen vendiendo, pero el cliente ya no les elige sabor.">
                @csrf @method('DELETE')
                <button class="boton boton-chico boton-peligro">Eliminar lista</button>
            </form>
        @endif
    </details>
@endforeach
