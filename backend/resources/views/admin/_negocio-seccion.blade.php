{{--
    Zona «seccion» de la ficha del negocio: las pestañas y lo que muestran.
    Las pestañas cambian solo esta zona (panel-parcial.js); Pedidos y Reseñas
    tienen además su propia zona «resultados» para los filtros.
--}}
<div class="negocio-tabs" role="navigation" aria-label="Secciones del negocio">
    @foreach(['informacion'=>'Información','productos'=>'Productos ('.$negocio->productos_count.')','servicios'=>'Servicios ('.$negocio->servicios_count.')','pedidos'=>'Pedidos e historial ('.$negocio->pedidos_count.')','resenas'=>'Reseñas','reputacion'=>'Reputación','equipo'=>'Equipo'] as $clave=>$label)
        <a href="{{ route('admin.negocio', [$negocio, 'seccion'=>$clave]) }}" data-parcial-nav="seccion" data-precargar @class(['selected'=>$seccion===$clave]) @if($seccion===$clave) aria-current="page" @endif>{{ $label }}</a>
    @endforeach
</div>

@if($seccion === 'informacion')
    <div class="negocio-info-grid">
        <section class="card"><h2>Información del negocio</h2><p>{{ $negocio->descripcion ?: 'Sin descripción registrada.' }}</p>
            <dl class="ficha-datos"><div><dt>Dirección</dt><dd>{{ $negocio->direccion ?: 'Sin dirección' }} · {{ $negocio->barrio }}</dd></div>
                <div><dt>Dónde atiende</dt><dd>{{ $negocio->desde_casa ? 'Desde su casa: la dirección no es pública y no sale en el mapa de la app' : 'En un local' }}</dd></div>
                <div><dt>Teléfono</dt><dd>{{ $negocio->telefono ?: 'Sin teléfono' }}</dd></div>
                <div><dt>Propietario</dt><dd>@if($negocio->user)<a href="{{ route('admin.usuario',$negocio->user) }}">{{ $negocio->user->nombre_completo }}</a>@else Sin propietario @endif</dd></div>
                <div><dt>Preparación estimada</dt><dd>{{ $negocio->tiempo_preparacion }} minutos</dd></div>
                <div><dt>Registrado</dt><dd>{{ $negocio->created_at?->format('d/m/Y H:i') }}</dd></div>
                <div><dt>Ubicación</dt><dd>@if($negocio->tieneUbicacion()){{ $negocio->lat }}, {{ $negocio->lng }} · <a href="https://www.openstreetmap.org/?mlat={{ $negocio->lat }}&mlon={{ $negocio->lng }}#map=17/{{ $negocio->lat }}/{{ $negocio->lng }}" target="_blank" rel="noopener noreferrer">Ver ubicación</a>@else Sin ubicación registrada @endif</dd></div>
            </dl>
        </section>
        <section class="card"><h2>Horario</h2>
            @if(\App\Support\HorarioNegocio::esSiempre($negocio->horario))
                <p>Abierto 24/7: las 24 horas, todos los días y festivos.</p>
            @else
            @forelse(array_replace(array_fill_keys(\App\Support\HorarioNegocio::CLAVES, null), array_intersect_key($negocio->horario ?? [], array_flip(\App\Support\HorarioNegocio::CLAVES))) as $dia=>$horas)
                <div class="negocio-horario"><strong>{{ ['lun'=>'Lunes','mar'=>'Martes','mie'=>'Miércoles','jue'=>'Jueves','vie'=>'Viernes','sab'=>'Sábado','dom'=>'Domingo','fes'=>'Festivos'][$dia] ?? $dia }}</strong>
                    <span>@if($horas){{ $horas['abre'] }} – {{ $horas['cierra'] }}@if(!empty($horas['almuerzo']))<small>Descanso: {{ $horas['almuerzo']['inicio'] }} – {{ $horas['almuerzo']['fin'] }}</small>@endif @else Cerrado @endif</span>
                </div>
            @empty<p>Sin horario configurado.</p>@endforelse
            @endif
        </section>
    </div>
    <section class="card"><h2>Imagen del negocio</h2><p class="muted">Fotografía registrada en la ficha del negocio.</p>
        @include('admin._foto', ['rutaFoto'=>$negocio->imagen, 'textoFoto'=>$negocio->nombre, 'claseFoto'=>'negocio-foto-grande'])
    </section>
@elseif($seccion === 'productos')
    <h2 class="admin-subtitulo">Productos e imágenes</h2>
    <div class="negocios-cards">
        @forelse($productos as $producto)
            <article class="negocio-card producto-card">
                @include('admin._foto', ['rutaFoto'=>$producto->imagen, 'textoFoto'=>$producto->nombre, 'claseFoto'=>'producto-foto'])
                <h3>{{ $producto->nombre }}</h3>@if($producto->descripcion)<p class="muted">{{ $producto->descripcion }}</p>@endif
                <p class="precio">$ {{ number_format($producto->precio,0,',','.') }} COP <small>/ {{ $producto->unidad_medida }}</small></p>
                <p class="badges" style="margin:8px 0"><span @class(['badge', $producto->disponible ? 'badge-exito' : 'badge-neutro'])>{{ $producto->disponible ? 'Disponible' : 'No disponible' }}</span><span class="badge badge-neutro">{{ $producto->categoria?->nombre ?? 'Sin categoría' }}</span></p>
                @foreach(['atributos'=>'Opciones','colores'=>'Colores','ingredientes_fijos'=>'Ingredientes fijos'] as $campo=>$label)
                    @if($producto->$campo)<p><strong>{{ $label }}:</strong> {{ implode(' · ', $producto->$campo) }}</p>@endif
                @endforeach
                @if($producto->extras)<details><summary>Extras</summary>@foreach($producto->extras as $extra)<p>{{ $extra['nombre'] }} · $ {{ number_format($extra['precio'] ?? 0,0,',','.') }}</p>@endforeach</details>@endif
            </article>
        @empty<x-admin.vacio icono="vacio"><p>Este negocio todavía no tiene productos.</p></x-admin.vacio>@endforelse
    </div>{{ $productos->links('negocio._paginas') }}
@elseif($seccion === 'servicios')
    <h2 class="admin-subtitulo">Servicios e imágenes</h2><div class="negocios-cards">
        @forelse($servicios as $servicio)<article class="negocio-card"><h3>{{ $servicio->nombre }}</h3><p class="muted">{{ $servicio->descripcion }}</p><p class="precio">{{ $servicio->precio === null ? 'Precio a consultar' : '$ '.number_format($servicio->precio,0,',','.').' COP' }} <small>· {{ \App\Support\TiempoServicio::texto($servicio->duracion_minutos) }}@if($servicio->entrega_minutos) · {{ \App\Support\TiempoServicio::entrega($servicio->entrega_minutos) }}@endif</small></p><p class="badges" style="margin-top:8px"><span @class(['badge', $servicio->disponible ? 'badge-exito' : 'badge-neutro'])>{{ $servicio->disponible ? 'Disponible':'No disponible' }}</span><span class="badge badge-neutro">{{ $servicio->permite_citas ? 'Permite citas':'Sin citas' }}</span></p>
            <div class="servicio-galeria">@forelse($servicio->galeria ?? [] as $foto)@include('admin._foto', ['rutaFoto'=>$foto,'textoFoto'=>$servicio->nombre,'claseFoto'=>'producto-foto'])@empty<p class="muted">Sin imágenes registradas.</p>@endforelse</div>
        </article>@empty<x-admin.vacio icono="vacio"><p>Sin servicios registrados.</p></x-admin.vacio>@endforelse
    </div>{{ $servicios->links('negocio._paginas') }}
@elseif($seccion === 'pedidos')
    <h2 class="admin-subtitulo">Pedidos e historial de {{ $negocio->nombre }}</h2>
    @include('admin._pedidos-contenido')
@elseif($seccion === 'resenas')
    <h2 class="admin-subtitulo">Reseñas del negocio y sus productos</h2>
    @include('admin._resenas-contenido')
@elseif($seccion === 'reputacion')
    <h2 class="admin-subtitulo">Reputación de {{ $negocio->nombre }}</h2>
    @include('admin._reputacion-detalle-contenido')
@elseif($seccion === 'equipo')
    <h2 class="admin-subtitulo">Equipo del negocio</h2><div class="negocios-cards">
    @forelse($negocio->miembros as $miembro)<article class="negocio-card"><div class="negocio-card-top"><span class="inicial" aria-hidden="true">{{ mb_strtoupper(mb_substr($miembro->nombre_completo, 0, 1)) }}</span><span @class(['badge', $miembro->pivot->activo ? 'badge-exito' : 'badge-neutro'])>{{ $miembro->pivot->activo ? 'Activo':'Inactivo' }}</span></div><h3><a href="{{ route('admin.usuario',$miembro) }}">{{ $miembro->nombre_completo }}</a></h3><p>{{ ucfirst($miembro->pivot->rol) }}</p><p>{{ $miembro->telefono }}<br>{{ $miembro->email }}</p><p class="muted">Permisos: {{ collect($negocio->permisosPara($miembro))->filter()->keys()->map(fn($p)=>ucfirst(str_replace('_',' ',$p)))->join(' · ') ?: 'Sin permisos activos' }}</p></article>@empty<x-admin.vacio icono="usuarios"><p>Sin miembros registrados.</p></x-admin.vacio>@endforelse
    </div>
@endif
