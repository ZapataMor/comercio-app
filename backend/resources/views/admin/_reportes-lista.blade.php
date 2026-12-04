{{--
    Zona «reportes»: pestañas por estado, la lista y la paginación. Con
    ?parcial=reportes llega solo esto. Se refresca en vivo cuando llega o se
    atiende un reporte, salvo mientras se escribe una resolución.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
<nav class="admin-pestanas" aria-label="Filtrar reportes">
    @foreach (['pendientes' => 'Pendientes', 'resueltos' => 'Resueltos', 'todos' => 'Todos'] as $clave => $nombre)
        <a href="{{ route('admin.reportes', ['estado' => $clave]) }}" data-parcial-nav data-precargar @class(['selected' => $estado === $clave]) @if($estado === $clave) aria-current="page" @endif>{{ $nombre }}</a>
    @endforeach
</nav>
@if ($errors->any()) <p role="alert" class="text-red-600 mb-4">{{ $errors->first() }}</p> @endif
@forelse ($reportes as $reporte)
    <article class="bg-white rounded-2xl shadow p-5 mb-4">
        <h3 class="font-bold">Pedido #{{ $reporte->pedido?->codigo }} · {{ ucfirst($reporte->objetivo) }}</h3>
        <p class="text-sm text-slate-500">{{ $reporte->created_at->format('d/m/Y H:i') }} · {{ $reporte->pedido?->estadoLabel() }}</p>
        @if($reporte->pedido)<p><a href="{{ route('admin.pedido',$reporte->pedido) }}">Abrir pedido y revisar incidencia →</a></p>@endif
        <p class="mt-2">Cliente: {{ $reporte->pedido?->cliente?->nombre_completo }} (ID {{ $reporte->pedido?->user_id }})</p>
        <p>Comercio: {{ $reporte->pedido?->negocio?->nombre }} (ID {{ $reporte->pedido?->negocio_id }})</p>
        <p>Domiciliario: {{ $reporte->pedido?->domiciliario?->nombre_completo ?? 'Sin asignar' }}</p>
        <p class="mt-3 whitespace-pre-line">{{ $reporte->motivo }}</p>
        @if ($reporte->resuelto_at)
            <p class="mt-3 font-semibold">Resolución: {{ $reporte->resolucion }}</p><p>Atendido el {{ $reporte->resuelto_at->format('d/m/Y H:i') }} por administrador #{{ $reporte->resuelto_por }}</p>
        @else
            <form method="POST" action="{{ route('admin.reportes.resolver', $reporte->id) }}" class="mt-4">
                @csrf @method('PUT')
                <label for="resolucion-{{ $reporte->id }}" class="block text-sm font-semibold">Decisión y acciones tomadas</label>
                <textarea id="resolucion-{{ $reporte->id }}" name="resolucion" required minlength="5" maxlength="1000" class="border rounded-lg w-full p-3 mt-2"></textarea>
                <button class="bg-indigo-600 text-white rounded-lg px-4 py-2 mt-2">Guardar resolución</button>
            </form>
        @endif
    </article>
@empty
    {{-- Cada pestaña dice por qué está vacía. --}}
    <p class="card">{{ ['pendientes' => 'No hay reportes pendientes: todo está atendido.', 'resueltos' => 'Todavía no hay reportes resueltos.'][$estado] ?? 'Todavía no hay reportes.' }}</p>
@endforelse
{{ $reportes->links('negocio._paginas') }}
