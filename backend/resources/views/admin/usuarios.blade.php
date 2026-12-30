@extends('layouts.app')

@section('titulo', 'Usuarios')

@section('contenido')
<x-admin.encabezado titulo="Usuarios" />

{{-- Crear nuevo usuario --}}
<div class="card">
    <details @if ($errors->any()) open @endif>
        <summary>Crear usuario</summary>
        <form method="POST" action="{{ route('admin.usuarios.store') }}"
              onchange="var adm=this.rol.value==='administrador';this.querySelectorAll('[data-app]').forEach(function(e){e.style.display=adm?'none':'contents';e.querySelectorAll('input').forEach(function(i){i.disabled=adm})});this.querySelectorAll('[data-panel]').forEach(function(e){e.style.display=adm?'contents':'none';e.querySelectorAll('input').forEach(function(i){i.disabled=!adm})});">
            @csrf
            @php($esAdmin = old('rol', 'usuario') === 'administrador')
            <div class="campos">
                <label>Tipo de cuenta
                    <select name="rol">
                        @foreach ($roles as $rol)
                            <option value="{{ $rol }}" @selected(old('rol', 'usuario') === $rol)>{{ $tipos[$rol] }}</option>
                        @endforeach
                    </select>
                </label>
                {{-- Cliente o domiciliario: entra a la app con su celular y una clave de 4 números. --}}
                <div data-app style="display: {{ $esAdmin ? 'none' : 'contents' }}">
                    <label>Nombre<input name="name" value="{{ old('name') }}" required maxlength="255" @disabled($esAdmin)></label>
                    <label>Celular<input name="telefono" value="{{ old('telefono') }}" required placeholder="3001234567" inputmode="numeric" maxlength="13" @disabled($esAdmin)></label>
                    <label>Clave de 4 números<input name="pin" required inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" @disabled($esAdmin)></label>
                </div>
                {{-- Administrador: entra a este panel con usuario y contraseña. --}}
                <div data-panel style="display: {{ $esAdmin ? 'contents' : 'none' }}">
                    <label>Usuario<input name="username" value="{{ old('username') }}" required autocomplete="off" minlength="3" maxlength="50" pattern="[A-Za-z0-9][A-Za-z0-9_.-]*" @disabled(! $esAdmin)></label>
                    <label>Contraseña (mín. 5)<input name="password" type="password" required autocomplete="new-password" minlength="5" @disabled(! $esAdmin)></label>
                </div>
            </div>
            <p class="card-nota">Clientes y domiciliarios entran a la app con su celular y la clave de 4 números (pueden cambiarla). Los administradores entran a este panel.</p>
            <button>Crear usuario</button>
        </form>
    </details>
</div>

{{-- Buscar, filtrar y ordenar dentro del tipo que se ve: el rol oculto sigue a la pestaña (panel-parcial.js). --}}
<form class="filters" method="GET" action="{{ route('admin.usuarios') }}" data-parcial-filtros="usuarios"><input type="hidden" name="rol" value="{{ $rolActual }}"><label>Buscar usuario<input type="search" name="buscar" value="{{ request('buscar') }}" placeholder="Nombre, usuario, correo o teléfono" maxlength="100"></label>
    <label>Ordenar por<select name="orden">@foreach($ordenes as $clave => $texto)<option value="{{ $clave }}" @selected($orden === $clave)>{{ $texto }}</option>@endforeach</select></label>
    <label>Registrados desde<input type="date" name="desde" value="{{ request('desde') }}"></label>
    <label>Registrados hasta<input type="date" name="hasta" value="{{ request('hasta') }}"></label>
    <label>Estado<select name="estado"><option value="">Todas</option><option value="activas" @selected(request('estado') === 'activas')>Activas</option><option value="suspendidas" @selected(request('estado') === 'suspendidas')>Suspendidas</option></select></label>
    <label>Cuentas<select name="cuentas"><option value="">Todas</option><option value="reales" @selected(request('cuentas') === 'reales')>Reales</option><option value="prueba" @selected(request('cuentas') === 'prueba')>De prueba</option></select></label>
    <button class="sin-js">Buscar</button>
</form>
<p class="resultados-cuenta" data-parcial-cuenta="usuarios" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="usuarios" data-parcial-vivo="usuarios perfil">
    @include('admin._usuarios-lista')
</div>
@endsection
