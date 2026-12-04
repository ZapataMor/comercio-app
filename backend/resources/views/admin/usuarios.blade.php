@extends('layouts.app')

@section('titulo', 'Usuarios')

@section('contenido')
@include('admin._nav')

<div class="flex items-center justify-between mb-4">
    <h2 class="text-xl font-bold">Usuarios</h2>
</div>

{{-- Buscar dentro del tipo que se ve: el rol oculto sigue a la pestaña (panel-parcial.js). --}}
<form class="filters" method="GET" action="{{ route('admin.usuarios') }}" data-parcial-filtros="usuarios"><input type="hidden" name="rol" value="{{ $rolActual }}"><label>Buscar usuario<input type="search" name="buscar" value="{{ request('buscar') }}" placeholder="Nombre, usuario, correo o teléfono" maxlength="100"></label><button class="sin-js">Buscar</button></form>
{{-- Crear nuevo usuario --}}
<div class="bg-white rounded-2xl shadow p-5 mb-5">
    <details @if ($errors->any()) open @endif>
        <summary class="cursor-pointer font-semibold text-indigo-600">+ Crear usuario</summary>

        @if ($errors->any())
            <div class="mt-3 rounded-lg bg-red-100 text-red-800 px-4 py-2 text-sm">{{ $errors->first() }}</div>
        @endif

        <form method="POST" action="{{ route('admin.usuarios.store') }}" class="space-y-3 mt-3"
              onchange="var adm=this.rol.value==='administrador';this.querySelectorAll('[data-app]').forEach(function(e){e.style.display=adm?'none':'contents';e.querySelectorAll('input').forEach(function(i){i.disabled=adm})});this.querySelectorAll('[data-panel]').forEach(function(e){e.style.display=adm?'contents':'none';e.querySelectorAll('input').forEach(function(i){i.disabled=!adm})});">
            @csrf
            @php($esAdmin = old('rol', 'usuario') === 'administrador')
            <div class="grid sm:grid-cols-2 gap-3">
                <select name="rol" class="rounded-lg border border-slate-300 px-3 py-2" aria-label="Tipo de cuenta">
                    @foreach ($roles as $rol)
                        <option value="{{ $rol }}" @selected(old('rol', 'usuario') === $rol)>{{ $tipos[$rol] }}</option>
                    @endforeach
                </select>
                {{-- Cliente o domiciliario: entra a la app con su celular y una clave de 4 números. --}}
                <div data-app style="display: {{ $esAdmin ? 'none' : 'contents' }}">
                    <input name="name" value="{{ old('name') }}" required placeholder="Nombre" aria-label="Nombre" maxlength="255" @disabled($esAdmin)
                           class="rounded-lg border border-slate-300 px-3 py-2">
                    <input name="telefono" value="{{ old('telefono') }}" required placeholder="Celular (3001234567)" aria-label="Celular" inputmode="numeric" maxlength="13" @disabled($esAdmin)
                           class="rounded-lg border border-slate-300 px-3 py-2">
                    <input name="pin" required placeholder="Clave de 4 números" aria-label="Clave de 4 números" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" @disabled($esAdmin)
                           class="rounded-lg border border-slate-300 px-3 py-2">
                </div>
                {{-- Administrador: entra a este panel con usuario y contraseña. --}}
                <div data-panel style="display: {{ $esAdmin ? 'contents' : 'none' }}">
                    <input name="username" value="{{ old('username') }}" required placeholder="Usuario" aria-label="Usuario" autocomplete="off" minlength="3" maxlength="50" pattern="[A-Za-z0-9][A-Za-z0-9_.-]*" @disabled(! $esAdmin)
                           class="rounded-lg border border-slate-300 px-3 py-2">
                    <input name="password" type="password" required placeholder="Contraseña (mín. 5)" aria-label="Contraseña" autocomplete="new-password" minlength="5" @disabled(! $esAdmin)
                           class="rounded-lg border border-slate-300 px-3 py-2">
                </div>
            </div>
            <p class="text-xs text-slate-500">Clientes y domiciliarios entran a la app con su celular y la clave de 4 números (pueden cambiarla). Los administradores entran a este panel.</p>
            <button class="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg px-4 py-2">
                Crear usuario
            </button>
        </form>
    </details>
</div>

<p class="resultados-cuenta" data-parcial-cuenta="usuarios" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="usuarios" data-parcial-vivo="usuarios perfil">
    @include('admin._usuarios-lista')
</div>
@endsection
