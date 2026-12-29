{{--
    Zona «usuarios»: pestañas por tipo, la lista y la paginación. Con
    ?parcial=usuarios llega solo esto. Se refresca en vivo cuando alguien se
    registra o cambia un rol, salvo mientras se escribe un motivo.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
{{-- Pestañas por TIPO de usuario --}}
{{-- Al cambiar de tipo se mantienen la búsqueda, los filtros y el orden. --}}
<nav class="admin-pestanas admin-filtro-pestanas" aria-label="Tipos de cuenta">
    @foreach ($roles as $rol)
        <a href="{{ route('admin.usuarios', ['rol' => $rol] + $filtros) }}" data-parcial-nav data-precargar @class(['selected' => $rol === $rolActual]) @if($rol === $rolActual) aria-current="page" @endif>{{ $tipos[$rol] }}<span>{{ $conteos[$rol] }}</span></a>
    @endforeach
</nav>

{{-- Quita los filtros sin cambiar de pestaña ni de orden (va aquí para seguir a la pestaña). --}}
@php($sinFiltros = route('admin.usuarios', ['rol' => $rolActual] + array_intersect_key($filtros, ['orden' => 1])))
@if($filtrado && $usuarios->isNotEmpty())
    <p class="resultados-cuenta"><a href="{{ $sinFiltros }}" data-parcial-nav>Quitar filtros</a></p>
@endif

{{-- Lista del tipo seleccionado --}}
@if($usuarios->isEmpty())
    @if(array_keys(array_diff_key($filtros, ['orden' => 1])) === ['buscar'])
        <x-admin.vacio icono="buscar" class="vacio-filtros"><p>Ninguna cuenta de tipo «{{ $tipos[$rolActual] }}» coincide con «{{ request('buscar') }}».</p><a href="{{ $sinFiltros }}" data-parcial-nav>Quitar búsqueda</a></x-admin.vacio>
    @elseif($filtrado)
        <x-admin.vacio icono="buscar" class="vacio-filtros"><p>Ninguna cuenta de tipo «{{ $tipos[$rolActual] }}» coincide con estos filtros.</p><a href="{{ $sinFiltros }}" data-parcial-nav>Quitar filtros</a></x-admin.vacio>
    @else
        <x-admin.vacio icono="usuarios"><p>No hay usuarios de tipo «{{ $tipos[$rolActual] }}».</p></x-admin.vacio>
    @endif
@else
<div class="card lista">
    @foreach ($usuarios as $u)
        <div class="lista-fila">
            <span class="inicial" aria-hidden="true">{{ mb_strtoupper(mb_substr($u->nombre_completo, 0, 1)) }}</span>
            <div class="lista-quien">
                <p><a href="{{ route('admin.usuario', $u) }}">{{ $u->nombre_completo }}</a> @if($u->suspendido_at)<span class="badge badge-peligro">Suspendido</span>@endif</p>
                <p class="muted">{{ $u->username ?? $u->email ?? $u->telefono }}</p>
                <p class="muted lista-datos">{{ implode(' · ', array_filter([
                    'Se registró el '.$u->created_at->format('d/m/Y, g:i a'),
                    $u->ultima_entrada ? 'Última entrada: '.\Illuminate\Support\Carbon::parse($u->ultima_entrada)->format('d/m/Y, g:i a') : null,
                    $u->pedidos_count ? $u->pedidos_count.($u->pedidos_count === 1 ? ' pedido' : ' pedidos') : null,
                ])) }}</p>
            </div>
            <form method="POST" action="{{ route('admin.usuarios.rol', $u->id) }}" data-confirm="¿Confirmas el cambio de rol de esta cuenta?">
                @csrf
                @method('PUT')
                <select name="rol" aria-label="Tipo de cuenta de {{ $u->nombre_completo }}">
                    @foreach ($roles as $rol)
                        <option value="{{ $rol }}" @selected($u->tipoCuenta() === $rol)>{{ $tipos[$rol] }}</option>
                    @endforeach
                </select>
                <input name="motivo" aria-label="Motivo del cambio de rol" placeholder="Motivo del cambio" required maxlength="255"><button class="secundario">Guardar</button>
            </form>
        </div>
    @endforeach
</div>
@endif

<p class="muted">
    Nota: por seguridad, no puedes quitarte a ti mismo el rol de administrador.
</p>
{{ $usuarios->links('negocio._paginas') }}
