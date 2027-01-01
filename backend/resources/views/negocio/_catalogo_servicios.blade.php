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
            @php $portada = collect($s->galeria ?? [])->first(fn ($f) => is_string($f)); @endphp
            <li @class(['servicio', 'agotado' => ! $s->disponible]) data-servicio="{{ $s->id }}">
                @if($portada)<img class="servicio-portada" src="{{ $portada }}" alt="{{ $s->nombre }}" loading="lazy">@endif
                <div class="servicio-cabeza">
                    <p class="servicio-nombre">{{ $s->nombre }}</p>
                    <span @class(['chip', 'chip-exito' => $s->disponible])>{{ $s->disponible ? 'Disponible' : 'Pausado' }}</span>
                </div>
                @if($s->descripcion)<p class="servicio-descripcion">{{ $s->descripcion }}</p>@endif
                <div class="servicio-pie">
                    <span class="producto-precio">{{ $s->precio ? '$ '.number_format($s->precio, 0, ',', '.') : 'Precio a convenir' }}</span>
                    @if($s->entrega_minutos)<span class="chip chip-acento">{{ \App\Support\TiempoServicio::entrega($s->entrega_minutos) }}</span>@endif
                    @if(! $s->entrega_minutos || $s->permite_citas)<span class="chip">{{ $s->entrega_minutos ? 'Cita de ' : '' }}{{ \App\Support\TiempoServicio::texto($s->duracion_minutos) }}</span>@endif
                    @if($s->permite_citas)<span class="chip chip-acento">Con citas</span>@endif
                    @foreach($s->secciones as $seccion)<span class="chip">{{ $seccion->nombre }}</span>@endforeach
                </div>
                @if($s->personalizacion)<dl class="detalle-datos servicio-elige">@include('negocio._personalizacion_ver', ['lista' => $s->personalizacion])</dl>@endif
                @if($puedeEditar)
                    <div class="servicio-acciones">
                        <button type="button" class="boton boton-oscuro boton-chico" data-abrir="servicio-{{ $s->id }}" aria-haspopup="dialog">Editar</button>
                        <form method="POST" action="{{ route('negocio.servicios.disponible', $s->id) }}">@csrf @method('PATCH')
                            <input type="hidden" name="disponible" value="{{ $s->disponible ? 0 : 1 }}">
                            <button class="boton boton-claro boton-chico">{{ $s->disponible ? 'Pausar' : 'Activar' }}</button>
                        </form>
                        <form method="POST" action="{{ route('negocio.servicios.eliminar', $s->id) }}" data-confirmar="¿Eliminar el servicio «{{ $s->nombre }}»? Las citas que ya tiene se conservan.">@csrf @method('DELETE')
                            <button class="boton boton-chico boton-peligro">Eliminar</button>
                        </form>
                    </div>
                @endif
            </li>
        @endforeach
    </ul>

    @if($puedeEditar)
        {{-- Un modal de edición por servicio. --}}
        @foreach($servicios as $s)
            <dialog class="modal modal-solo-edicion modal-mediano" id="servicio-{{ $s->id }}" aria-labelledby="servicio-{{ $s->id }}-titulo">
                <div class="modal-cabeza">
                    <h2 id="servicio-{{ $s->id }}-titulo">Editar «{{ $s->nombre }}»</h2>
                    <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
                </div>
                <div class="modal-edicion">@include('negocio._servicio_form', ['s' => $s])</div>
            </dialog>
        @endforeach
    @endif
@endif
