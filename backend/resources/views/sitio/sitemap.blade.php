{{-- Partido para que no se lea como etiqueta PHP abierta con short_open_tag=On (imagen Docker). --}}
{!! '<'.'?xml version="1.0" encoding="UTF-8"?'.'>' !!}
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
@foreach ($paginas as $pagina)
    <url><loc>{{ route($pagina) }}</loc></url>
@endforeach
</urlset>
