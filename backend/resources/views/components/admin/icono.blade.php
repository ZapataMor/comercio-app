@props(['nombre', 'tamano' => 22])
{{-- Íconos de línea (24×24) del panel del administrador, con el trazo de frontend/src/components/Icon.tsx. --}}
@php
    $trazos = [
        'resumen' => '<rect x="3.5" y="3.5" width="7" height="9" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.8"/><rect x="13.5" y="11.5" width="7" height="9" rx="1.8"/><rect x="3.5" y="15.5" width="7" height="5" rx="1.8"/>',
        'usuarios' => '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c.4-3.6 3-5.6 6.5-5.6s6.1 2 6.5 5.6"/><path d="M15.500 4.700a3.500 3.500 0 0 1 0 6.600"/><path d="M18 14.900c2 .8 3.200 2.500 3.500 5.100"/>',
        'negocios' => '<path d="M3 9l1.4-5h15.2L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/><path d="M9.500 20v-4.500h5V20"/>',
        'pedidos' => '<path d="M5.500 8h13l1 11.500a1 1 0 0 1-1 1.100h-13a1 1 0 0 1-1-1.100z"/><path d="M8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500"/>',
        'transporte' => '<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><path d="M3 12h18"/><path d="M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
        'quejas' => '<path d="M4 4.500h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V5.500a1 1 0 0 1 1-1z"/><path d="M12 7.800v3.400M12 13.900h.01"/>',
        'ajustes' => '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>',
        'salir' => '<path d="M14 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8"/><path d="M10 12h11M17.500 8.500 21 12l-3.500 3.500"/>',
        'menu' => '<path d="M4 7h16M4 12h16M4 17h16"/>',
        'reloj' => '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
        'estrella' => '<path d="M12 2.800l2.840 5.760 6.360.920-4.600 4.490 1.090 6.330L12 17.310l-5.690 2.990 1.090-6.330-4.600-4.490 6.360-.920z"/>',
        'listo' => '<circle cx="12" cy="12" r="8.500"/><path d="M8.300 12.200l2.500 2.500 4.900-5.200"/>',
        'cancelado' => '<circle cx="12" cy="12" r="8.500"/><path d="M9 9l6 6M15 9l-6 6"/>',
        'alerta' => '<path d="M12 3.500 2.800 19.500h18.400z"/><path d="M12 10v4M12 16.800h.01"/>',
        'buscar' => '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
        'vacio' => '<path d="M3.500 13.500 6 5h12l2.500 8.500V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/><path d="M3.500 13.500h5l1.500 2.500h4l1.500-2.500h5"/>',
        'descargar' => '<path d="M12 4v11M7.500 11 12 15.500 16.500 11"/><path d="M4.500 19.500h15"/>',
        'flecha-atras' => '<path d="M20 12H4M10 6l-6 6 6 6"/>',
        'flecha' => '<path d="M7 17 17 7M9 7h8v8"/>',
    ];
@endphp
<svg viewBox="0 0 24 24" width="{{ $tamano }}" height="{{ $tamano }}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{!! $trazos[$nombre] !!}</svg>
