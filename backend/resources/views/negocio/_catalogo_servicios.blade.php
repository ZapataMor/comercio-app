{{-- Servicios del catálogo (pedazo «servicios»): se refrescan solos cuando el catálogo cambia. --}}
<span hidden data-actualiza="total-servicios">{{ $servicios->count() }}</span>
@if($servicios->isEmpty())
    <div class="inventario-vacio">
        <p class="inventario-vacio-titulo">Este negocio no ofrece servicios todavía.</p>
        @if($puedeEditar)<button type="button" class="boton boton-oscuro boton-chico" data-abrir="servicio-nuevo">+ Añadir el primero</button>@endif
    </div>
@else
    <ul class="servicios">
        @foreach($servicios as $s)
            <li @class(['servicio', 'agotado' => ! $s->disponible])>
                <div class="servicio-cabeza">
                    <p class="servicio-nombre">{{ $s->nombre }}</p>
                    <span @class(['chip', 'chip-exito' => $s->disponible])>{{ $s->disponible ? 'Disponible' : 'No disponible' }}</span>
                </div>
                @if($s->descripcion)<p class="servicio-descripcion">{{ $s->descripcion }}</p>@endif
                <div class="servicio-pie">
                    <span class="producto-precio">{{ $s->precio ? '$ '.number_format($s->precio, 0, ',', '.') : 'Precio a convenir' }}</span>
                    <span class="chip">{{ $s->duracion_minutos }} min</span>
                    @if($s->permite_citas)<span class="chip chip-acento">Con citas</span>@endif
                </div>
            </li>
        @endforeach
    </ul>
@endif
