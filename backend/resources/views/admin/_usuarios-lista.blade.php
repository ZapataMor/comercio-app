{{--
    Zona «usuarios»: pestañas por tipo, la lista y la paginación. Con
    ?parcial=usuarios llega solo esto. Se refresca en vivo cuando alguien se
    registra o cambia un rol, salvo mientras se escribe un motivo.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
{{-- Pestañas por TIPO de usuario --}}
{{-- Al cambiar de tipo se mantiene lo que se busca. --}}
<nav class="admin-pestanas" aria-label="Tipos de cuenta">
    @foreach ($roles as $rol)
        <a href="{{ route('admin.usuarios', array_filter(['rol' => $rol, 'buscar' => request('buscar')])) }}" data-parcial-nav data-precargar @class(['selected' => $rol === $rolActual]) @if($rol === $rolActual) aria-current="page" @endif>{{ $tipos[$rol] }}<span>{{ $conteos[$rol] }}</span></a>
    @endforeach
</nav>

{{-- Lista del tipo seleccionado --}}
<div class="bg-white rounded-2xl shadow divide-y">
    @forelse ($usuarios as $u)
        <div class="flex items-center justify-between p-4 gap-3">
            <div class="min-w-0">
                <p class="font-medium truncate"><a href="{{ route('admin.usuario', $u) }}">{{ $u->nombre_completo }}</a> @if($u->suspendido_at)<span class="badge">Suspendido</span>@endif</p>
                <p class="text-slate-500 text-sm truncate">{{ $u->username ?? $u->email }}</p>
            </div>
            <form method="POST" action="{{ route('admin.usuarios.rol', $u->id) }}" class="flex flex-wrap items-center gap-2" data-confirm="¿Confirmas el cambio de rol de esta cuenta?">
                @csrf
                @method('PUT')
                <select name="rol" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                    @foreach ($roles as $rol)
                        <option value="{{ $rol }}" @selected($u->tipoCuenta() === $rol)>{{ $tipos[$rol] }}</option>
                    @endforeach
                </select>
                <input name="motivo" aria-label="Motivo del cambio de rol" placeholder="Motivo del cambio" required maxlength="255"><button class="text-sm bg-slate-800 hover:bg-slate-900 text-white rounded-lg px-3 py-1.5">Guardar</button>
            </form>
        </div>
    @empty
        @if(filled(request('buscar')))
            <div class="vacio-filtros"><p>Ninguna cuenta de tipo «{{ $tipos[$rolActual] }}» coincide con «{{ request('buscar') }}».</p><a href="{{ route('admin.usuarios', ['rol' => $rolActual]) }}" data-parcial-nav>Quitar búsqueda</a></div>
        @else
            <p class="text-slate-400 text-sm p-4">No hay usuarios de tipo «{{ $tipos[$rolActual] }}».</p>
        @endif
    @endforelse
</div>

<p class="text-slate-400 text-xs mt-3">
    Nota: por seguridad, no puedes quitarte a ti mismo el rol de administrador.
</p>
{{ $usuarios->links('negocio._paginas') }}
