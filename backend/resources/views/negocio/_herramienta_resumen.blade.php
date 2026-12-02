{{-- Indicadores de la hoja de vida de una herramienta (pedazo «resumen» de HerramientasController@ver). --}}
@php
    $pesos = fn (?int $v) => $v === null ? null : '$ '.number_format($v, 0, ',', '.');
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
    $m = $h->mantenimiento();
@endphp
<div class="indicadores herr-indicadores">
    <div class="indicador"><p>Estado</p><strong class="herr-indicador-texto">{{ $h->estadoTexto() }}</strong>
        @if($h->deBaja())<span class="indicador-nota">Desde el {{ $fecha($h->baja_at) }}</span>@endif
    </div>
    <div class="indicador"><p>La tiene</p><strong class="herr-indicador-texto">{{ $h->responsable?->name ?? 'Nadie' }}</strong>
        @if($h->sede && $sedes->count() > 1)<span class="indicador-nota">{{ $h->sede->nombre }}</span>@endif
    </div>
    <div @class(['indicador', 'indicador-alerta' => in_array($m, ['vencido', 'pronto'], true)])><p>Próximo mantenimiento</p>
        <strong class="herr-indicador-texto">{{ $h->proximo_mantenimiento && ! $h->deBaja() ? $fecha($h->proximo_mantenimiento) : '—' }}</strong>
        <span class="indicador-nota">{{ match (true) {
            $h->deBaja() => 'Está de baja',
            in_array($m, ['vencido', 'pronto'], true) => $h->mantenimientoTexto(),
            (bool) $h->cada_dias => 'Cada '.$h->cada_dias.' días',
            default => 'Ponle «cada cuántos días» en sus datos',
        } }}</span>
    </div>
    <div class="indicador"><p>Gastado en mantenimiento</p><strong class="indicador-dinero">{{ $pesos($gastoMantenimiento) }}</strong>
        <span class="indicador-nota">{{ $mantenimientos === 1 ? '1 mantenimiento' : $mantenimientos.' mantenimientos' }}{{ $ultimoMantenimiento ? ' · el último el '.$fecha($ultimoMantenimiento->fecha) : '' }}</span>
    </div>
</div>
