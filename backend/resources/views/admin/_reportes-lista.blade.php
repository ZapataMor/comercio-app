{{--
    Zona «reportes»: pestañas por estado, la lista y la paginación. Con
    ?parcial=reportes llega solo esto. Se refresca en vivo cuando llega o se
    atiende un reporte, salvo mientras se escribe una resolución.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
<nav class="admin-pestanas admin-filtro-pestanas" aria-label="Filtrar reportes">
    @foreach (['pendientes' => 'Pendientes', 'resueltos' => 'Resueltos', 'todos' => 'Todos'] as $clave => $nombre)
        <a href="{{ route('admin.reportes', ['estado' => $clave]) }}" data-parcial-nav data-precargar @class(['selected' => $estado === $clave]) @if($estado === $clave) aria-current="page" @endif>{{ $nombre }}</a>
    @endforeach
</nav>
@forelse ($reportes as $reporte)
    <article class="card">
        <div class="card-cabeza">
            <div>
                <h3>Pedido #{{ $reporte->pedido?->codigo }} · {{ ucfirst($reporte->objetivo) }}</h3>
                <p>{{ $reporte->created_at->format('d/m/Y H:i') }} · {{ $reporte->pedido?->estadoLabelAdmin() }}</p>
            </div>
            <span @class(['badge', 'badge-exito' => $reporte->resuelto_at])>{{ $reporte->resuelto_at ? 'Resuelto' : 'Pendiente' }}</span>
        </div>
        <p class="cita">{{ $reporte->motivo }}</p>
        <dl class="ficha-datos">
            <div><dt>Cliente</dt><dd>{{ $reporte->pedido?->cliente?->nombre_completo }} (ID {{ $reporte->pedido?->user_id }})</dd></div>
            <div><dt>Comercio</dt><dd>{{ $reporte->pedido?->negocio?->nombre }} (ID {{ $reporte->pedido?->negocio_id }})</dd></div>
            <div><dt>Domiciliario</dt><dd>{{ $reporte->pedido?->domiciliario?->nombre_completo ?? 'Sin asignar' }}</dd></div>
            @if($reporte->pedido)<div><dt>Pedido</dt><dd><a href="{{ route('admin.pedido',$reporte->pedido) }}">Abrir pedido y revisar incidencia →</a></dd></div>@endif
        </dl>
        @if ($reporte->resuelto_at)
            <div class="card-seccion"><p><strong>Resolución: {{ $reporte->resolucion }}</strong></p><p class="muted">Atendido el {{ $reporte->resuelto_at->format('d/m/Y H:i') }} por administrador #{{ $reporte->resuelto_por }}</p></div>
        @else
            <form method="POST" action="{{ route('admin.reportes.resolver', $reporte->id) }}" class="card-seccion">
                @csrf @method('PUT')
                <label for="resolucion-{{ $reporte->id }}">Decisión y acciones tomadas
                <textarea id="resolucion-{{ $reporte->id }}" name="resolucion" required minlength="5" maxlength="1000"></textarea></label>
                <div class="inline-actions" style="margin-top:12px"><button>Guardar resolución</button></div>
            </form>
        @endif
    </article>
@empty
    {{-- Cada pestaña dice por qué está vacía. --}}
    <x-admin.vacio icono="listo"><p>{{ ['pendientes' => 'No hay reportes pendientes: todo está atendido.', 'resueltos' => 'Todavía no hay reportes resueltos.'][$estado] ?? 'Todavía no hay reportes.' }}</p></x-admin.vacio>
@endforelse
{{ $reportes->links('negocio._paginas') }}
