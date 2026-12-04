{{--
    Citas próximas (pedazo «resultados» de PanelNegocioController@agenda): la
    tabla y la paginación. Cambia al pasar de página o con el aviso «citas»
    cuando se reserva, confirma, reasigna o cancela una cita en la app.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($citas->isEmpty())
    <div class="inventario-vacio">
        <p class="inventario-vacio-titulo">No hay citas próximas.</p>
        <p class="apagado">Las citas que reserven tus clientes en Vitrina aparecen aquí al instante.</p>
    </div>
@else
    <div class="tabla-scroll">
        <table class="tabla">
            <thead><tr><th>Fecha</th><th>Servicio</th><th>Cliente</th><th>Profesional</th><th>Estado</th></tr></thead>
            <tbody>
            @foreach($citas as $c)
                <tr>
                    <td class="fuerte">{{ $c->inicio?->format('d/m/Y H:i') }}</td>
                    <td>{{ $c->servicio_nombre }}</td>
                    <td>{{ $c->cliente_nombre }}</td>
                    <td>{{ $c->profesional?->name ?? '—' }}</td>
                    <td><span class="chip">{{ ucfirst($c->estado) }}</span></td>
                </tr>
            @endforeach
            </tbody>
        </table>
    </div>
    {{ $citas->links('negocio._paginas') }}
@endif
