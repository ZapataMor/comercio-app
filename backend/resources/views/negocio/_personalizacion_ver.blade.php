{{-- Las características que elige el cliente, para leerlas en la ficha del catálogo ($lista). --}}
@foreach($lista as $c)
    <dt>{{ $c['nombre'] }}</dt>
    <dd>
        <span class="apagado">{{ ['una' => 'Elige una', 'varias' => $c['maximo'] ? 'Elige hasta '.$c['maximo'] : 'Elige varias', 'texto' => 'Lo escribe el cliente'][$c['tipo']] }}{{ $c['obligatoria'] ? '' : ' (opcional)' }}</span>
        @foreach($c['opciones'] as $o)<span @class(['chip', 'chip-apagado' => ! $o['disponible']])>{{ $o['nombre'] }}{{ $o['precio'] ? ' + $'.number_format($o['precio'], 0, ',', '.') : '' }}{{ $o['disponible'] ? '' : ' (se acabó)' }}</span>@endforeach
    </dd>
@endforeach
