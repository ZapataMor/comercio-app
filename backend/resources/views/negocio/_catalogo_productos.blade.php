{{--
    Productos del catálogo (pedazo «resultados» de PanelNegocioController@catalogo):
    las tarjetas, la paginación y el modal de cada uno. Es lo único que cambia
    al filtrar, al pasar de página o cuando el catálogo cambia en la app o en
    otra pestaña (panel-parcial.js). El total de la pestaña viaja con él.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
<span hidden data-actualiza="total-productos">{{ $totalProductos }}</span>
@if($productos->isEmpty())
    @if($filtrado)
        {{-- Hay productos, pero no con estos filtros: se dice y se ofrece quitarlos. --}}
        <div class="vacio-filtros">
            <p class="inventario-vacio-titulo">Ningún producto coincide con estos filtros.</p>
            <p class="apagado">Prueba con otra palabra o quita los filtros para ver todo el catálogo.</p>
            <a class="boton boton-claro boton-chico" href="{{ route('negocio.catalogo') }}" data-parcial-nav>Quitar filtros</a>
        </div>
    @else
        <div class="inventario-vacio">
            <p class="inventario-vacio-titulo">Todavía no hay productos.</p>
            <p class="apagado">Lo que añadas aquí se ve al instante en Vitrina, con su foto, su precio y si está disponible.</p>
            @if($puedeEditar)<button type="button" class="boton boton-oscuro boton-chico" data-abrir="producto-nuevo">+ Añadir el primero</button>@endif
        </div>
    @endif
@else
    <ul class="productos">
        @foreach($productos as $p)
            @php $foto = \App\Support\EditorProducto::urlImagen($p->imagen); @endphp
            <li @class(['producto', 'agotado' => ! $p->disponible]) data-producto="{{ $p->id }}">
                <button type="button" class="producto-abrir" data-abrir="producto-{{ $p->id }}" aria-haspopup="dialog">
                    <span class="producto-foto">
                        @if($foto)
                            <img src="{{ $foto }}" alt="{{ $p->nombre }}" loading="lazy">
                        @else
                            <span class="producto-sin-foto" role="img" aria-label="Sin imagen de {{ $p->nombre }}">{{ mb_strtoupper(mb_substr($p->nombre, 0, 1)) }}</span>
                        @endif
                        <span @class(['chip', 'producto-estado', 'chip-exito' => $p->disponible]) data-estado-texto>{{ $p->disponible ? 'Disponible' : 'Agotado' }}</span>
                    </span>
                    <span class="producto-cuerpo">
                        <span class="producto-categoria">{{ $p->categoria?->nombre ?? 'Sin sección' }}</span>
                        <span class="producto-nombre">{{ $p->nombre }}</span>
                        <span class="producto-precio">$ {{ number_format((float) $p->precio, 0, ',', '.') }}@if($p->unidad_medida && $p->unidad_medida !== 'unidad')<small> / {{ $p->unidad_medida }}</small>@endif</span>
                        @if($p->existencias !== null)<span @class(['producto-stock', 'sin-stock' => $p->existencias <= 0])>{{ $p->existencias > 0 ? \App\Gestion\Etapas::textoExistencias($p->existencias) : 'Sin unidades en stock' }}</span>@endif
                    </span>
                </button>
                @if($puedeEditar)
                    <label class="producto-pie interruptor">
                        <input type="checkbox" role="switch" data-disponible="{{ route('negocio.productos.disponible', $p->id) }}" @checked($p->disponible)
                               aria-label="{{ $p->nombre }} disponible">
                        <span class="interruptor-pista" aria-hidden="true"></span>
                        <span class="interruptor-texto" data-estado-texto>{{ $p->disponible ? 'Disponible' : 'Agotado' }}</span>
                    </label>
                @endif
            </li>
        @endforeach
    </ul>
@endif
{{ $productos->links('negocio._paginas') }}

{{-- Un modal por producto: toda la información y, para quien puede, la edición. --}}
@foreach($productos as $p)
    @php
        $foto = \App\Support\EditorProducto::urlImagen($p->imagen);
        $precio = '$ '.number_format((float) $p->precio, 0, ',', '.');
        $venta = match ($p->unidad_medida) { 'kg' => 'Kilos', 'libra' => 'Libras', default => 'Cantidad (unidad)' };
        $atributos = array_values(array_filter((array) ($p->atributos ?? []), 'is_string'));
        $fijos = array_values(array_filter((array) ($p->ingredientes_fijos ?? []), 'is_string'));
        $opcionales = array_values(array_diff($atributos, $fijos));
        $colores = array_values(array_filter((array) ($p->colores ?? []), 'is_string'));
        $extras = array_values(array_filter((array) ($p->extras ?? []), fn ($e) => is_array($e) && trim((string) ($e['nombre'] ?? '')) !== ''));
        $esComida = $p->tipoProducto?->slug === 'comida' || $fijos || $extras;
    @endphp
    <dialog class="modal" id="producto-{{ $p->id }}" aria-labelledby="producto-{{ $p->id }}-titulo">
        <div class="modal-cabeza">
            <p class="producto-categoria">{{ $p->categoria?->nombre ?? 'Sin sección' }}</p>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>

        <div class="modal-detalle">
            <div class="detalle-portada">
                <div class="detalle-foto">
                    @if($foto)<img src="{{ $foto }}" alt="{{ $p->nombre }}" loading="lazy">@else<span class="producto-sin-foto">{{ mb_strtoupper(mb_substr($p->nombre, 0, 1)) }}</span>@endif
                </div>
                <div class="detalle-principal">
                    <h2 id="producto-{{ $p->id }}-titulo">{{ $p->nombre }}</h2>
                    <p class="detalle-precio">{{ $precio }}@if($p->unidad_medida && $p->unidad_medida !== 'unidad')<small> / {{ $p->unidad_medida }}</small>@endif</p>
                    <div class="detalle-chips">
                        <span @class(['chip', 'chip-exito' => $p->disponible])>{{ $p->disponible ? 'Disponible' : 'Agotado' }}</span>
                        @if($p->tipoProducto)<span class="chip">{{ $p->tipoProducto->nombre }}</span>@endif
                        @if($p->existencias !== null)<span class="chip chip-acento">{{ \App\Gestion\Etapas::textoExistencias($p->existencias) }}</span>@endif
                        @if($p->resenas_total)<span class="chip chip-acento">★ {{ number_format((float) $p->resenas_promedio, 1, ',', '.') }} · {{ $p->resenas_total }} {{ $p->resenas_total === 1 ? 'reseña' : 'reseñas' }}</span>@endif
                    </div>
                    <p class="detalle-descripcion">{{ $p->descripcion ?: 'Sin descripción.' }}</p>

                    @if($esComida)
                        <div class="detalle-extras">
                            <h3>Extras <span class="ayuda">se piden aparte</span></h3>
                            @if($extras)
                                <ul>
                                    @foreach($extras as $e)
                                        <li><span>{{ $e['nombre'] }}</span><strong>{{ (int) ($e['precio'] ?? 0) ? '+ $ '.number_format((int) $e['precio'], 0, ',', '.') : 'Gratis' }}</strong></li>
                                    @endforeach
                                </ul>
                            @else
                                <p class="apagado">Sin extras.</p>
                            @endif
                        </div>
                    @endif

                    @if($puedeEditar)
                        <div class="detalle-acciones">
                            <button type="button" class="boton boton-oscuro boton-chico" data-editar>Editar</button>
                            <form method="POST" action="{{ route('negocio.productos.disponible', $p->id) }}">@csrf @method('PATCH')
                                <input type="hidden" name="disponible" value="{{ $p->disponible ? 0 : 1 }}">
                                <button class="boton boton-claro boton-chico">{{ $p->disponible ? 'Marcar agotado' : 'Marcar disponible' }}</button>
                            </form>
                            <form method="POST" action="{{ route('negocio.productos.eliminar', $p->id) }}" data-confirmar="¿Eliminar «{{ $p->nombre }}» del catálogo? Los pedidos anteriores lo conservan.">@csrf @method('DELETE')
                                <button class="boton boton-chico boton-peligro">Eliminar</button>
                            </form>
                        </div>
                    @endif
                </div>
            </div>

            <dl class="detalle-datos">
                @if($esComida)
                    <dt>Ingredientes opcionales</dt>
                    <dd>@forelse($opcionales as $a)<span class="chip">{{ $a }}</span>@empty<span class="apagado">—</span>@endforelse</dd>
                    <dt>Ingredientes obligatorios</dt>
                    <dd>@forelse($fijos as $a)<span class="chip chip-acento">{{ $a }}</span>@empty<span class="apagado">—</span>@endforelse</dd>
                @else
                    <dt>{{ $p->tipoProducto?->atributo_label ?? 'Características' }}</dt>
                    <dd>@forelse($atributos as $a)<span class="chip">{{ $a }}</span>@empty<span class="apagado">—</span>@endforelse</dd>
                @endif
                @if($p->pideSabores())
                    <dt>Sabores</dt>
                    <dd>Elige {{ $p->porciones_sabor }} de «{{ $p->listaSabores->nombre }}»: @foreach($p->listaSabores->sabores as $s)<span @class(['chip', 'chip-apagado' => ! $s['disponible']])>{{ $s['nombre'] }}{{ $s['disponible'] ? '' : ' (se acabó)' }}</span>@endforeach</dd>
                @endif
                @include('negocio._personalizacion_ver', ['lista' => $p->personalizacion ?? []])
                @if($colores)<dt>Colores</dt><dd>@foreach($colores as $a)<span class="chip">{{ $a }}</span>@endforeach</dd>@endif
                <dt>Se vende por</dt><dd>{{ $venta }}</dd>
                <dt>Sección del negocio</dt><dd>{{ $p->categoria?->nombre ?? 'Sin sección' }}</dd>
                @if($modelosActivos)
                    <dt>Modelo</dt><dd>@if($p->modelo)<a class="chip chip-enlace" href="{{ route('negocio.inventario.modelos', ['abrir' => $p->modelo->id]) }}">{{ $p->modelo->nombre }}</a>@else<span class="apagado">—</span>@endif</dd>
                @endif
                <dt>Categorías de Vitrina</dt>
                <dd>@forelse($p->categoriasCatalogo as $c)<span class="chip">{{ $c->nombre }}</span>@empty<span class="apagado">Ninguna</span>@endforelse</dd>
                <dt>Otros nombres</dt><dd>@forelse($p->nombres_alternos ?? [] as $a)<span class="chip">{{ $a }}</span>@empty<span class="apagado">—</span>@endforelse</dd>
                <dt>Creado</dt><dd>{{ $p->created_at?->format('d/m/Y H:i') }}</dd>
                <dt>Última edición</dt><dd>{{ $p->updated_at?->format('d/m/Y H:i') }}</dd>
            </dl>
        </div>

        @if($puedeEditar)
            <div class="modal-edicion">
                <h2>Editar «{{ $p->nombre }}»</h2>
                @include('negocio._producto_form', ['p' => $p])
            </div>
        @endif
    </dialog>
@endforeach
