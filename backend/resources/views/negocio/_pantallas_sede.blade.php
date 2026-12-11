{{--
    Pantalla de la sede, en la pestaña Llegadas (solo dueño o administrador):
    los equipos del taller que muestran el código, abrir uno nuevo en este
    equipo y, por sede, si la llegada se marca con el código o con el botón.
    Reglas en App\Gestion\PantallasSede. Usa $sedes y $variasSedes de la página.
--}}
@php
    $pantallas = $negocioWeb->pantallasSede()->activas()->with('sede')->orderBy('sede_id')->orderBy('id')->get();
    $ventana = \App\Gestion\PantallasSede::VENTANA;
@endphp
<section class="pantallas-sede" aria-labelledby="pantallas-sede-titulo">
    <div class="aviso-llegadas-texto">
        <span class="aviso-llegadas-icono" aria-hidden="true">📺</span>
        <div>
            <h3 id="pantallas-sede-titulo">Pantalla de la sede</h3>
            <p>Deja una tablet o un computador del taller mostrando un código que cambia cada {{ $ventana }} segundos. Cada trabajador lo escanea con su app al llegar y al salir: la llegada queda en esa sede y nadie la marca desde la casa. Sin GPS ni fotos.</p>
        </div>
    </div>

    @if($pantallas->isNotEmpty())
        <ul class="pantallas-lista">
            @foreach($pantallas as $p)
                <li>
                    <span @class(['pantalla-punto', 'en-linea' => $p->enLinea()]) aria-hidden="true"></span>
                    <span class="pantallas-quien">
                        <strong>{{ $p->nombre }}</strong>
                        <span class="apagado">
                            {{ collect([
                                $variasSedes ? $p->sede?->nombre : null,
                                $p->enLinea() ? 'Mostrando el código' : ($p->vista_at ? 'Sin conexión desde '.$p->vista_at->locale('es')->diffForHumans() : 'Todavía no se ha abierto'),
                            ])->filter()->join(' · ') }}
                        </span>
                    </span>
                    <form method="POST" action="{{ route('negocio.pantallas.quitar', $p->id) }}" data-confirmar="¿Quitar «{{ $p->nombre }}»? Ese equipo deja de mostrar el código.">@csrf @method('DELETE')
                        <button class="enlace-boton">Quitar</button>
                    </form>
                </li>
            @endforeach
        </ul>

        <div class="pantallas-sedes" role="group" aria-label="Cómo se marca en cada sede">
            @foreach($sedes as $s)
                <form method="POST" action="{{ route('negocio.pantallas.pedir', $s->id) }}" class="pantallas-sede-fila">@csrf @method('PUT')
                    <span>{{ $variasSedes ? $s->nombre : 'Marcan' }}</span>
                    <div class="chips-opcion">
                        <button name="pedir" value="1" class="chip-opcion" aria-pressed="{{ $s->llegada_con_qr ? 'true' : 'false' }}">Con el código</button>
                        <button name="pedir" value="0" class="chip-opcion" aria-pressed="{{ $s->llegada_con_qr ? 'false' : 'true' }}">Con el botón de la app</button>
                    </div>
                </form>
            @endforeach
            <p class="apagado pantallas-ayuda">«Con el código»: el botón de la app ya no marca; se abre la cámara para escanear. Quien trabaje sin sede fija sigue lo de la sede principal.</p>
        </div>
    @endif

    <form method="POST" action="{{ route('negocio.pantallas.abrir') }}" class="pantallas-abrir"
          data-confirmar="Este equipo quedará mostrando el código para marcar la llegada y aquí se cerrará tu sesión del panel. Hazlo en la tablet o el computador del taller, no en el tuyo. ¿Seguir?">@csrf
        @if($variasSedes)
            <label class="campo-panel">Sede
                <select name="sede_id" required>
                    @foreach($sedes as $s)<option value="{{ $s->id }}">{{ $s->nombre }}</option>@endforeach
                </select>
            </label>
        @else
            <input type="hidden" name="sede_id" value="{{ $sedes->first()?->id }}">
        @endif
        <label class="campo-panel">Nombre del equipo (opcional)
            <input type="text" name="nombre" maxlength="60" placeholder="Tablet de la entrada">
        </label>
        <button class="boton boton-acento">Abrir la pantalla en este equipo</button>
    </form>
</section>
