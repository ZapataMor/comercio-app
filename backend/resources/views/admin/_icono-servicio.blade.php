{{-- Íconos de los servicios generales, copiados de frontend/src/components/Icon.tsx
     (mismo dibujo de línea en 24×24). Uso: @include('admin._icono-servicio', ['icono' => 'aire']) --}}
@php
    $trazos = [
        'aire' => '<rect x="2.5" y="5" width="19" height="8" rx="2"/><path d="M6 10h12"/><path d="M8 16c0 1 .8 1.5.8 2.5M12 16c0 1 .8 1.5.8 2.5M16 16c0 1 .8 1.5.8 2.5"/>',
        'rayo' => '<path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12z"/>',
        'grifo' => '<path d="M3.5 7v6"/><path d="M3.5 10H13a4 4 0 0 1 4 4v1"/><path d="M8 10V6.5M5.5 4.5h5"/><path d="M15 15h4"/><path d="M17 18.2c-.6.8-.9 1.3-.9 1.8a.9.9 0 0 0 1.8 0c0-.5-.3-1-.9-1.8z"/>',
        'llave' => '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3 20 3"/><path d="M17 6l3 3"/><path d="M14.5 8.5l2.5 2.5"/>',
        'brocha' => '<rect x="3" y="3" width="14" height="5" rx="1.5"/><path d="M17 5.5h2.5a1 1 0 0 1 1 1V10a1 1 0 0 1-1 1H11v3"/><rect x="9.5" y="14" width="3" height="7" rx="1"/>',
        'casa' => '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/>',
        'herramientas' => '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>',
        'escoba' => '<path d="M20.5 3.5 13 11"/><path d="M10.5 8.5l5 5"/><path d="M10.5 8.5 4 15l5 5 6.5-6.5"/><path d="M6.5 17.5l2.5-2.5M9 20l2.5-2.5"/>',
        'escudo' => '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>',
        'carro' => '<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><path d="M3 12h18"/><path d="M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
        'moto' => '<circle cx="6" cy="16.5" r="3"/><circle cx="18" cy="16.5" r="3"/><path d="M6 16.5 9.5 9H15l3 7.5"/><path d="M9.5 9 8 6H6"/><path d="M15 9h3"/>',
        'llanta' => '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>',
        'gota' => '<path d="M12 2.8s-6.5 7-6.5 11.7a6.5 6.5 0 0 0 13 0C18.5 9.8 12 2.8 12 2.8z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
        'bicicleta' => '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M12 19v-4l-3-3 5-4 2 3h3"/><circle cx="17" cy="4.5" r="1.4"/>',
        'lavadora' => '<rect x="4" y="2.5" width="16" height="19" rx="2.5"/><path d="M4 7h16"/><circle cx="12" cy="14" r="4.5"/><path d="M7 4.8h.01M10 4.8h.01"/><path d="M9.5 14.5c1-.8 2-.8 3 0s2 .8 3 0"/>',
        'nevera' => '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M5 10h14"/><path d="M8.5 5.5v2M8.5 13v3"/>',
        'celular' => '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
        'computador' => '<rect x="4" y="4.5" width="16" height="11" rx="1.8"/><path d="M2 19.5h20"/>',
        'televisor' => '<rect x="2.5" y="6.5" width="19" height="13" rx="2"/><path d="M8 2.5l4 4 4-4"/>',
        'tijeras' => '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>',
        'estrella' => '<path d="M12 2.8l2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.31l-5.69 2.99 1.09-6.33-4.6-4.49 6.36-.92z"/>',
        'camion' => '<path d="M5 17H2V5h12v12H9"/><path d="M14 9h4l4 4.5V17h-2M14 17h2"/><circle cx="7" cy="17.5" r="2"/><circle cx="18" cy="17.5" r="2"/>',
        'fiesta' => '<path d="M9 3.5c-2.8 0-5 2.3-5 5.2C4 12 6.6 14.8 9 15.5c2.4-.7 5-3.5 5-6.8 0-2.9-2.2-5.2-5-5.2z"/><path d="M9 15.5 8 17.2h2L9 15.5"/><path d="M9 17.2c0 1.8 1.2 2.4 1.2 3.8"/><path d="M16.5 7.5c-1.1.6-1.9 1.9-1.9 3.4 0 2.5 2 4.6 3.9 5.1 1.9-.5 3.5-2.6 3.5-5.1 0-2.6-1.7-4.2-3.7-4.2"/><path d="M18.5 16v5"/>',
        'hospital' => '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M12 8v8M8 12h8"/>',
        'maletin' => '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8.5 7V5.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5V7"/><path d="M3 12.5h18"/>',
        'tienda' => '<path d="M3 9l1.4-5h15.2L21 9"/><path d="M3 9h18"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/><path d="M9.5 20.5v-5.5h5v5.5"/>',
        'cuadricula' => '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
    ];
@endphp
<svg class="icono-servicio" viewBox="0 0 24 24" width="{{ $tamano ?? 24 }}" height="{{ $tamano ?? 24 }}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{!! $trazos[$icono] ?? $trazos['herramientas'] !!}</svg>
