{{--
    Indicadores de Inventario y producción (pedazo «resumen»): se refrescan
    solos cuando algo cambia. «Ver cuáles» filtra la lista sin recargar.
    Datos de InventarioController@index.
--}}
@php
    use App\Models\InventarioArticulo;
    $pesos = fn (?int $v) => $v === null ? null : '$ '.number_format($v, 0, ',', '.');
    $esHerramienta = $tipo === 'herramienta';
@endphp
<div class="indicadores inventario-indicadores">
@if($esHerramienta)
    <div class="indicador"><p>Herramientas</p><strong>{{ number_format($herramientasActivas, 0, ',', '.') }}</strong>
        <span class="indicador-nota">De {{ $total }} {{ $total === 1 ? 'tipo' : 'tipos' }}</span>
    </div>
    <div @class(['indicador', 'indicador-alerta' => $herramientasFuera > 0])>
        <p>En mantenimiento o dañadas</p><strong>{{ $herramientasFuera }}</strong>
        @if($herramientasFuera)<a class="indicador-enlace" href="{{ route('negocio.inventario', ['tipo' => 'herramienta', 'estado' => 'fuera']) }}" data-parcial-nav="resultados">Ver cuáles</a>@endif
    </div>
    <div @class(['indicador', 'indicador-alerta' => $herramientasMantenimiento > 0])>
        <p>Mantenimiento vencido o cerca</p><strong>{{ $herramientasMantenimiento }}</strong>
        @if($herramientasMantenimiento)<a class="indicador-enlace" href="{{ route('negocio.inventario', ['tipo' => 'herramienta', 'estado' => 'vencidos']) }}" data-parcial-nav="resultados">Ver cuáles</a>@endif
    </div>
@else
    <div class="indicador"><p>{{ InventarioArticulo::TIPOS_PLURAL[$tipo] }}</p><strong>{{ number_format($total, 0, ',', '.') }}</strong></div>
    <div @class(['indicador', 'indicador-alerta' => $bajos > 0])>
        <p>Por acabarse o agotados</p><strong>{{ $bajos }}</strong>
        @if($bajos)<a class="indicador-enlace" href="{{ route('negocio.inventario', ['estado' => 'bajos']) }}" data-parcial-nav="resultados">Ver cuáles</a>@endif
    </div>
@endif
    <div class="indicador"><p>Valor de lo que hay</p><strong class="indicador-dinero">{{ $conCosto ? $pesos($valorTotal) : '—' }}</strong>
        @if(! $conCosto && $total)<span class="indicador-nota">Ponle costo a los artículos para verlo.</span>@endif
    </div>
</div>
