@extends('layouts.app')
@section('titulo', 'Gestión · '.$negocio->nombre)
@section('contenido')
<x-admin.volver :href="route('admin.gestion')">Vitrina Gestión</x-admin.volver>
<x-admin.encabezado :titulo="$negocio->nombre">Propietario: {{ $negocio->user?->nombre_completo ?? 'sin propietario' }} · {{ $negocio->barrio ?: 'sin barrio' }}
    <x-slot:acciones><a class="button secundario" href="{{ route('admin.negocio', $negocio) }}">Ficha del negocio</a></x-slot:acciones>
</x-admin.encabezado>

<section class="card">
    <h2>Panel web</h2>
    @if($negocio->gestion_activa)
        <p><span class="badge badge-exito">Encendido</span> desde {{ $negocio->gestion_activada_at?->format('d/m/Y') }}. Los miembros entran en <code>{{ route('login') }}</code> con el QR desde la app, con WhatsApp o con Google.</p>
    @else
        <p>Apagado. Al encenderlo se crea la sede principal con la dirección del negocio.</p>
    @endif
    <form method="POST" action="{{ route('admin.gestion.panel', $negocio) }}" class="action-form" data-confirm="{{ $negocio->gestion_activa ? '¿Apagar el panel web? Los datos se conservan.' : '¿Encender el panel web para este negocio?' }}">
        @csrf
        <input type="hidden" name="activa" value="{{ $negocio->gestion_activa ? 0 : 1 }}">
        <label>Motivo<input name="motivo" required maxlength="255" placeholder="Ej.: contrató Vitrina Gestión"></label>
        <button @if($negocio->gestion_activa) class="peligro" @endif>{{ $negocio->gestion_activa ? 'Apagar panel web' : 'Encender panel web' }}</button>
    </form>
</section>

<section class="card">
    <h2>Plantilla</h2>
    <p>Actual: <strong>{{ $negocio->plantillaGestion?->nombre ?? 'ninguna' }}</strong>. Aplicar una plantilla suma sus módulos a los que ya tiene y define la ficha técnica de sus productos.</p>
    <form method="POST" action="{{ route('admin.gestion.aplicar-plantilla', $negocio) }}" class="action-form">
        @csrf
        <label>Plantilla
            <select name="plantilla_gestion_id" required>
                @foreach($plantillas as $p)
                    <option value="{{ $p->id }}" @selected($negocio->plantilla_gestion_id === $p->id)>{{ $p->nombre }}</option>
                @endforeach
            </select>
        </label>
        <button>Aplicar plantilla</button>
    </form>
</section>

<section class="card">
    <h2>Módulos</h2>
    <p class="muted">El núcleo (Inicio, Mi tienda, Catálogo, Pedidos, Equipo, Agenda y Reseñas) siempre viene con el panel. Si marcas un módulo que necesita otro, el otro se enciende solo. Apagar un módulo lo esconde, no borra sus datos.</p>
    <form method="POST" action="{{ route('admin.gestion.modulos', $negocio) }}">
        @csrf
        @foreach($grupos as $grupo => $modulos)
            <fieldset class="grupo">
                <legend>{{ \App\Gestion\Modulos::GRUPOS[$grupo] }}</legend>
                <div class="opciones dos">
                @foreach($modulos as $clave => $m)
                    <label class="casilla arriba opcion">
                        <input type="checkbox" name="modulos[]" value="{{ $clave }}" @checked(in_array($clave, $encendidos, true))>
                        <span>{{ $m['nombre'] }}
                            @if($m['estado'] !== 'disponible')<span class="opcional">(en construcción)</span>@endif
                            <span class="muted">{{ $m['descripcion'] }}@if($m['depende_de']) Necesita: {{ collect($m['depende_de'])->map(fn ($d) => \App\Gestion\Modulos::get($d)['nombre'])->join(', ') }}.@endif</span>
                        </span>
                    </label>
                @endforeach
                </div>
            </fieldset>
        @endforeach
        <button>Guardar módulos</button>
    </form>
</section>

<section class="card">
    <h2>Sedes</h2>
    <div class="table-wrap"><table>
        <thead><tr><th>Sede</th><th>Tipo</th><th>Dirección</th><th>Factura</th><th>Estado</th></tr></thead>
        <tbody>
        @forelse($negocio->sedes as $s)
            <tr><td>{{ $s->nombre }} @if($s->principal)<span class="badge badge-info">Principal</span>@endif</td><td>{{ $s->tipoTexto() }}</td><td>{{ $s->direccion }} {{ $s->barrio ? '· '.$s->barrio : '' }}</td><td>{{ $s->factura ? 'Sí' : 'No' }}</td><td><span @class(['badge', $s->activa ? 'badge-exito' : 'badge-neutro'])>{{ $s->activa ? 'Activa' : 'Inactiva' }}</span></td></tr>
        @empty
            <tr><td colspan="5" class="celda-vacia">Sin sedes (se crea la principal al encender el panel).</td></tr>
        @endforelse
        </tbody>
    </table></div>
</section>

<section class="card">
    <h2>Sesiones web abiertas</h2>
    <div class="table-wrap"><table>
        <thead><tr><th>Persona</th><th>Navegador</th><th>Desde</th><th></th></tr></thead>
        <tbody>
        @forelse($accesos as $a)
            <tr>
                <td>{{ $a->user?->nombre_completo }}</td>
                <td>{{ \App\Gestion\AccesosWeb::describirNavegador($a->navegador) }} · {{ $a->ip }}</td>
                <td>{{ $a->usado_at?->format('d/m/Y H:i') }}</td>
                <td><form method="POST" action="{{ route('admin.gestion.cerrar-acceso', [$negocio, $a]) }}" data-confirm="¿Cerrar esta sesión web?">@csrf<button class="secundario">Cerrar</button></form></td>
            </tr>
        @empty
            <tr><td colspan="4" class="celda-vacia">Nadie tiene la web abierta.</td></tr>
        @endforelse
        </tbody>
    </table></div>
</section>
@endsection
