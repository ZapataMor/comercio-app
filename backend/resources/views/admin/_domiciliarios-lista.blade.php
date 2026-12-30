{{--
    Zona «domiciliarios»: pestañas por estado, las fichas y la paginación. Con
    ?parcial=domiciliarios llega solo esto. Se refresca en vivo cuando alguien
    envía o corrige sus datos, o lo revisa otro administrador.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
<nav class="admin-pestanas admin-filtro-pestanas" aria-label="Filtrar domiciliarios">
    @foreach (['pendientes' => 'Por revisar', 'aprobados' => 'Aprobados', 'rechazados' => 'Deben corregir'] as $clave => $nombre)
        <a href="{{ route('admin.domiciliarios', ['estado' => $clave]) }}" data-parcial-nav data-precargar @class(['selected' => $estado === $clave]) @if($estado === $clave) aria-current="page" @endif>{{ $nombre }}</a>
    @endforeach
</nav>
<div class="negocios-cards conductores-cards">
    @forelse ($registros as $r)
        @php $nombre = $r->user->nombre_completo; @endphp
        <article class="negocio-card">
            {{-- La cara junto a la cédula y la placa junto al vehículo: así se comparan. --}}
            @foreach ([['persona', 'cedula_frente', 'cedula_atras'], ['placa', 'frente'], ['lado', 'atras']] as $grupo)
                <div @class(['conductor-fotos', 'conductor-documentos' => count($grupo) === 3])>
                    @foreach ($grupo as $tipo)
                        @php $texto = \App\Models\RegistroDomiciliario::FOTOS[$tipo]; @endphp
                        <figure>
                            <button type="button" class="foto-ampliar" data-ampliar="{{ $texto }} · {{ $nombre }} · Placa {{ $r->placa }}" aria-label="Ampliar foto: {{ $texto }} de {{ $nombre }}"><img src="{{ $r->urlFoto($tipo) }}" alt="{{ $texto }} de {{ $nombre }}" loading="lazy"></button>
                            <figcaption>{{ $texto }}</figcaption>
                        </figure>
                    @endforeach
                </div>
            @endforeach
            <h3><a href="{{ route('admin.usuario', $r->user) }}">{{ $nombre }}</a></h3>
            <p class="conductor-placa">{{ $r->placa }}</p>
            <dl>
                <dt>Celular</dt><dd>{{ $r->user->telefono ?? 'Sin celular' }}</dd>
                @if ($r->aprobado_at)
                    <dt>Aprobado</dt><dd>{{ $r->aprobado_at->format('d/m/Y H:i') }}</dd>
                @elseif ($r->rechazado_at)
                    <dt>Le pediste corregir</dt><dd>{{ $r->rechazo_motivo }}</dd>
                @else
                    <dt>Enviado</dt><dd>{{ $r->updated_at->format('d/m/Y H:i') }}</dd>
                @endif
            </dl>
            @if ($r->estado() === 'pendiente')
                @include('admin._accion', ['accion' => 'aprobar-domiciliario', 'id' => $r->id, 'label' => 'Aprobar', 'confirmar' => '¿Aprobar a '.$nombre.'? Podrá tomar pedidos.'])
            @endif
            @if ($r->estado() !== 'rechazado')
                <details><summary>{{ $r->aprobado_at ? 'Quitar permiso' : 'Pedir corrección' }}</summary>
                    @include('admin._accion', ['accion' => 'rechazar-domiciliario', 'id' => $r->id, 'motivo' => true, 'label' => 'Enviar a la persona', 'confirmar' => $r->aprobado_at ? '¿Quitarle el permiso? Deja de recibir pedidos.' : '¿Pedirle que corrija sus datos?'])
                </details>
            @endif
        </article>
    @empty
        <x-admin.vacio icono="pedidos"><p>{{ ['pendientes' => 'No hay domiciliarios esperando revisión.', 'aprobados' => 'Todavía no has aprobado a nadie. Los domiciliarios de antes están en Usuarios.', 'rechazados' => 'Nadie tiene correcciones pendientes.'][$estado] }}</p></x-admin.vacio>
    @endforelse
</div>
{{ $registros->links('negocio._paginas') }}
