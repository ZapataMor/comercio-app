{{--
    Indicadores de Trabajadores (pedazo «resumen» de TrabajadoresController@index).
    Se refrescan solos con los avisos «equipo» y «tareas»; los totales de las
    pestañas viajan con ellos (data-actualiza).
--}}
@php $trabajanHoy = $todos->filter(fn ($m) => \App\Gestion\Horario::trabaja(\App\Gestion\Horario::leer($m->pivot->horario), now()))->count(); @endphp
<span hidden data-actualiza="total-trabajadores">{{ $totalTrabajadores }}</span>
<span hidden data-actualiza="total-pendientes">{{ $totalPendientes }}</span>
<div class="indicadores trabajadores-indicadores">
    <div class="indicador"><p>Trabajadores</p><strong>{{ $totalTrabajadores }}</strong></div>
    <div class="indicador"><p>Trabajan hoy</p><strong>{{ $trabajanHoy }}</strong></div>
    <div class="indicador"><p>Tareas pendientes</p><strong>{{ $totalPendientes }}</strong></div>
    @if($invitaciones->isNotEmpty())<div class="indicador"><p>Invitaciones sin aceptar</p><strong>{{ $invitaciones->count() }}</strong></div>@endif
</div>
