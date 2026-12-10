{{--
    Reseñas (pedazo «resultados» de PanelNegocioController@resenas): la lista
    y la paginación. Cambia al pasar de página o con el aviso «resenas» cuando
    un cliente califica un pedido, el negocio responde o el admin oculta una.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($resenas->isEmpty())
    <div class="inventario-vacio">
        <p class="inventario-vacio-titulo">Todavía no hay reseñas.</p>
        <p class="apagado">Las que dejen tus clientes al calificar un pedido aparecen aquí al instante.</p>
    </div>
@else
    <ul class="filas">
        @foreach($resenas as $r)
            <li class="resena" id="resena-{{ $r->id }}">
                <div class="resena-cabeza">
                    <span class="estrellas" aria-label="{{ (int) $r->estrellas }} de 5 estrellas">{{ str_repeat('★', (int) $r->estrellas) }}<span class="estrellas-vacias" aria-hidden="true">{{ str_repeat('★', max(0, 5 - (int) $r->estrellas)) }}</span></span>
                    <strong>{{ \App\Support\Resenas::autor($r->user) }}</strong>
                    <span class="apagado">{{ $r->created_at?->format('d/m/Y') }}</span>
                    <span class="chip">{{ $r->producto ? $r->producto->nombre : 'El negocio' }}</span>
                </div>
                <p>{{ $r->comentario ?: 'Sin comentario.' }}</p>

                @if($r->respuesta !== null)
                    <div class="resena-respuesta">
                        <span class="resena-respuesta-titulo">Tu respuesta · {{ $r->respondida_at?->format('d/m/Y') }}</span>
                        <p>{{ $r->respuesta }}</p>
                    </div>
                @elseif($puedeResponder)
                    @php $esta = (string) old('_resena') === (string) $r->id; @endphp
                    <details class="resena-responder" @if($esta && $errors->any()) open @endif>
                        <summary class="enlace">Responder</summary>
                        <form method="POST" action="{{ route('negocio.resenas.responder', $r->id) }}" class="formulario">
                            @csrf
                            <input type="hidden" name="_resena" value="{{ $r->id }}">
                            @if($esta && $errors->has('respuesta'))<p class="aviso aviso-error" role="alert">{{ $errors->first('respuesta') }}</p>@endif
                            <label class="campo-panel ancho">Tu respuesta <span class="ayuda">Se publica debajo de la reseña y no se puede cambiar después. Hasta 500 caracteres.</span>
                                <textarea name="respuesta" rows="3" maxlength="500" required>{{ $esta ? old('respuesta') : '' }}</textarea>
                            </label>
                            <div class="botonera"><button class="boton boton-oscuro boton-chico">Publicar respuesta</button></div>
                        </form>
                    </details>
                @endif
            </li>
        @endforeach
    </ul>
    {{ $resenas->links('negocio._paginas') }}
@endif
