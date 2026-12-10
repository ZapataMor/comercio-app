@extends('layouts.sitio')
@section('titulo', 'Inicio de sesión cerrado')
@section('descripcion', 'El inicio de sesión en la web de Vitrina está cerrado por ahora.')

@section('contenido')
<section class="portada">
    <div class="sitio-ancho portada-sola">
        <h1>El inicio de sesión está cerrado por ahora</h1>
        <p class="portada-texto">Estamos preparando Vitrina para abrirla muy pronto. Mientras tanto, pre-regístrate y te avisamos por WhatsApp cuando puedas entrar.</p>
        <p><a href="{{ route('pre-registro') }}" class="boton boton-oscuro">Pre-regístrate</a></p>
        @if ($administrador ?? false)
            <p><a href="{{ url('/login?administrador') }}" rel="nofollow">Soy el administrador</a></p>
        @endif
    </div>
</section>
@endsection
