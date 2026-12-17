@extends('layouts.sitio')
@section('titulo', 'Inicio de sesión cerrado')
@section('descripcion', 'El inicio de sesión en la web de Vitrina está cerrado por ahora.')

@section('contenido')
<header class="portada portada-pagina">
    <div class="sitio-ancho reticula">
        <p class="folio rotulo">Iniciar sesión</p>
        <div class="cuerpo">
            <h1>El inicio de sesión está cerrado por ahora</h1>
            <p class="portada-texto">Estamos preparando Vitrina para abrirla muy pronto. Mientras tanto, pre-regístrate y te avisamos por WhatsApp cuando puedas entrar.</p>
            <div class="acciones">
                <a href="{{ route('pre-registro') }}" class="boton boton-oscuro">Pre-regístrate <span class="flecha" aria-hidden="true">→</span></a>
                @if ($administrador ?? false)
                    <a href="{{ url('/login?administrador') }}" class="enlace" rel="nofollow">Soy el administrador</a>
                @endif
            </div>
        </div>
    </div>
</header>
@endsection
