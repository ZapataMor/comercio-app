{{--
    Zona «conductores»: pestañas por estado, las fichas y la paginación. Con
    ?parcial=conductores llega solo esto. Se refresca en vivo cuando alguien se
    registra, corrige sus datos o lo revisa otro administrador.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
<nav class="admin-pestanas" aria-label="Filtrar conductores">
    @foreach (['pendientes' => 'Por revisar', 'aprobados' => 'Aprobados', 'rechazados' => 'Deben corregir', 'incompletos' => 'Sin fotos'] as $clave => $nombre)
        <a href="{{ route('admin.conductores', ['estado' => $clave]) }}" data-parcial-nav data-precargar @class(['selected' => $estado === $clave]) @if($estado === $clave) aria-current="page" @endif>{{ $nombre }}</a>
    @endforeach
</nav>
@if ($errors->any()) <p role="alert" class="text-red-600 mb-4">{{ $errors->first() }}</p> @endif
<div class="negocios-cards conductores-cards">
    @forelse ($conductores as $c)
        <article class="negocio-card">
            <div class="conductor-fotos">
                @foreach (['persona' => 'Cara', 'vehiculo' => 'Vehículo'] as $tipo => $texto)
                    <figure>
                        @if ($url = $c->urlFoto($tipo))
                            <button type="button" class="foto-ampliar" data-ampliar="{{ $c->user->nombre_completo }} · Placa {{ $c->placa }}" aria-label="Ampliar foto: {{ $texto }} de {{ $c->user->nombre_completo }}"><img src="{{ $url }}" alt="{{ $texto }} de {{ $c->user->nombre_completo }}" loading="lazy"></button>
                        @else
                            <div class="foto-vacia">Sin foto</div>
                        @endif
                        <figcaption>{{ $texto }}</figcaption>
                    </figure>
                @endforeach
            </div>
            <h3><a href="{{ route('admin.usuario', $c->user) }}">{{ $c->user->nombre_completo }}</a></h3>
            <p class="conductor-placa">{{ $c->placa }}</p>
            <dl>
                <dt>Vehículo</dt><dd>{{ \App\Models\Conductor::NOMBRES[$c->vehiculo] ?? $c->vehiculo }} · {{ $c->marca }} · {{ $c->color }}</dd>
                <dt>Celular</dt><dd>{{ $c->user->telefono ?? 'Sin celular' }}</dd>
                @if ($c->aprobado())<dt>Estado</dt><dd>{{ $c->en_linea ? 'En línea' : 'Fuera de línea' }}</dd>@endif
                @if ($c->rechazo_motivo)<dt>Le pediste corregir</dt><dd>{{ $c->rechazo_motivo }}</dd>@endif
            </dl>
            @if (! $c->aprobado() && $c->tieneFotos())
                @include('admin._accion', ['accion' => 'aprobar-conductor', 'id' => $c->id, 'label' => 'Aprobar', 'confirmar' => '¿Aprobar a '.$c->user->nombre_completo.'? Podrá llevar pasajeros.'])
            @endif
            @if ($c->estadoRevision() === 'pendiente' || $c->aprobado())
                <details><summary>{{ $c->aprobado() ? 'Quitar aprobación' : 'Pedir corrección' }}</summary>
                    @include('admin._accion', ['accion' => 'rechazar-conductor', 'id' => $c->id, 'motivo' => true, 'label' => 'Enviar al conductor', 'confirmar' => $c->aprobado() ? '¿Quitarle la aprobación? Deja de recibir viajes.' : '¿Pedirle que corrija sus datos?'])
                </details>
            @endif
        </article>
    @empty
        <p class="card">{{ ['pendientes' => 'No hay conductores esperando revisión.', 'aprobados' => 'Todavía no hay conductores aprobados.', 'rechazados' => 'Nadie tiene correcciones pendientes.', 'incompletos' => 'Todos los registrados subieron sus fotos.'][$estado] }}</p>
    @endforelse
</div>
{{ $conductores->links('negocio._paginas') }}
