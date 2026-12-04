{{--
    Hoja de vida de una herramienta, dentro de su modal en Herramientas
    (inventario.blade.php). Es el pedazo «hoja»: llega al abrirla desde la
    lista del tipo (panel-inventario.js) y se refresca en vivo. Datos de
    HerramientasController::hoja(); sin $h, la herramienta ya no existe.

    Arriba, «‹ Pulidora 4 1/2"» vuelve a la lista de ese tipo; debajo, lo que
    se ve sin abrir nada (estado, quién la tiene, mantenimiento) y una etapa a
    la vez: Ficha, Mantenimientos, Estado y uso, Historial.
--}}
@php
    use App\Http\Controllers\Web\HerramientasController;
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
    if ($h) {
        $a = $h->articulo;
        $m = $h->mantenimiento();
        $cuentas_etapas = ['mantenimientos' => $listaMantenimientos->count(), 'uso' => $listaUso->count(), 'historial' => $h->eventos->count()];
        // Los errores solo si son de un formulario de esta herramienta.
        $deEsta = (int) old('_herramienta') === $h->id;
    }
@endphp
@if(! $h)
    <div class="modal-cabeza">
        <p class="producto-categoria">Hoja de vida</p>
        <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
    </div>
    <p class="apagado hoja-vacia">Esta herramienta ya no está en el inventario.</p>
@else
<div class="modal-cabeza hoja-cabeza">
    <button type="button" class="hoja-volver" data-hoja-volver="articulo-{{ $a->id }}">
        <span aria-hidden="true">‹</span> {{ $a->nombre }}
    </button>
    <div class="hoja-cabeza-acciones">
        <a class="boton boton-claro boton-chico" href="{{ route('negocio.inventario.herramienta', ['herramienta' => $h->id, 'imprimir' => 1]) }}" target="_blank" rel="noopener">Imprimir</a>
        <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
    </div>
</div>

<div class="hoja-cuerpo">
    @if(session('ok'))<div class="aviso aviso-ok" role="status">{{ session('ok') }}</div>@endif
    @if($deEsta && $errors->any())<div class="aviso aviso-error" role="alert"><strong>Revisa estos datos</strong><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>@endif

    <header class="hoja-titulo">
        <p class="producto-categoria">Hoja de vida</p>
        <h2 id="hoja-titulo">{{ $h->codigo }} <span>{{ $a->nombre }}</span></h2>
        <div class="hoja-resumen">
            <span class="chip {{ $h->estadoChip() }}">{{ $h->estadoTexto() }}</span>
            @if($h->deBaja())
                <span>Desde el {{ $fecha($h->baja_at) }}</span>
            @else
                <span>La tiene <strong>{{ $h->responsable?->name ?? 'nadie' }}</strong></span>
                @if(in_array($m, ['vencido', 'pronto'], true))
                    <span class="chip {{ $m === 'vencido' ? 'chip-peligro' : 'chip-aviso' }}">{{ $h->mantenimientoTexto() }}</span>
                @elseif($h->proximo_mantenimiento)
                    <span>Mantenimiento el <strong>{{ $fecha($h->proximo_mantenimiento) }}</strong></span>
                @endif
            @endif
        </div>
    </header>

    {{-- Una etapa a la vez (las pestañas las maneja panel-catalogo.js y quedan en ?pestana=). --}}
    <div class="pestanas herr-pestanas" role="tablist" aria-label="Hoja de vida de {{ $h->codigo }}">
        @foreach(HerramientasController::ETAPAS as $clave => $texto)
            <button type="button" role="tab" class="pestana" id="pestana-{{ $clave }}" aria-controls="etapa-{{ $clave }}" data-pestana="{{ $clave }}"
                    aria-selected="{{ $etapa === $clave ? 'true' : 'false' }}" @if($etapa !== $clave) tabindex="-1" @endif>
                {{ $texto }}@isset($cuentas_etapas[$clave]) <span class="bloque-cuenta">{{ $cuentas_etapas[$clave] }}</span>@endisset
            </button>
        @endforeach
    </div>

    <div class="herr-etapas">@include('negocio._herramienta_etapas')</div>
</div>
@endif
