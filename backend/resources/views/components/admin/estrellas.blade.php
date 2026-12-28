@props(['valor'])
<span class="estrellas" role="img" aria-label="{{ $valor }} de 5 estrellas">{{ str_repeat('★', (int) $valor) }}<i>{{ str_repeat('★', max(0, 5 - (int) $valor)) }}</i></span>
