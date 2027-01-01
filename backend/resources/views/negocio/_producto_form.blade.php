{{-- Formulario de producto del panel web (crear o editar). $p = null para uno nuevo. --}}
@php
    $clave = $p ? (string) $p->id : 'nuevo';
    $usarOld = old('_producto') === $clave;
    $v = fn (string $campo, $valor) => $usarOld ? old($campo, $valor) : $valor;
    $venta = match ($p?->unidad_medida) { 'kg' => 'kilos', 'libra' => 'libras', default => 'cantidad' };
    $marcadas = $usarOld ? array_map('intval', (array) old('categorias_marcadas', [])) : ($p ? $p->categoriasCatalogo->pluck('id')->all() : []);
    $extras = $usarOld ? array_values(array_filter((array) old('extras_lista', []), fn ($e) => is_array($e))) : ($p?->extras ?? []);
    $extras = array_pad(array_slice($extras, 0, 20), max(count($extras) + 2, 3), ['nombre' => '', 'precio' => '']);
    $tipoActual = (string) $v('tipo_producto_id', $p?->tipo_producto_id);
    $listaOld = fn (string $campo, ?array $valor) => array_values(array_filter(array_map('strval', array_filter($usarOld ? (array) old($campo, []) : ($valor ?? []), 'is_scalar')), 'strlen'));
    $atributos = $listaOld('atributos_lista', $p?->atributos);
    $fijos = $listaOld('fijos_lista', $p?->ingredientes_fijos);
    $colores = $listaOld('colores_lista', $p?->colores);
    $conSabores = (bool) $v('con_sabores', $p?->pideSabores() ?? false);
    $listaElegida = (string) $v('lista_sabores', $p?->lista_sabores_id ?? $listasSabores->first()?->id ?? 'nueva');
    $otrosNombres = $listaOld('otros_nombres_lista', $p?->nombres_alternos);
    $esComida = ($p?->tipoProducto?->slug ?? 'comida') === \App\Models\TipoProducto::SLUG_COMIDA;
@endphp
<form method="POST" enctype="multipart/form-data" class="formulario producto-form"
      action="{{ $p ? route('negocio.productos.guardar', $p->id) : route('negocio.productos.crear') }}">
    @csrf @if($p) @method('PUT') @endif
    <input type="hidden" name="_producto" value="{{ $clave }}">

    <div class="ancho producto-form-foto">
        <div class="producto-form-vista" data-vista-foto>
            @if($p?->imagen)<img src="{{ \App\Support\EditorProducto::urlImagen($p->imagen) }}" alt="" loading="lazy" decoding="async">@else<span>Sin imagen</span>@endif
        </div>
        <label class="campo-panel">Imagen <span class="ayuda">JPG o PNG, hasta 4 MB. {{ $p?->imagen ? 'Si eliges otra, reemplaza la actual.' : '' }}</span>
            <input type="file" name="imagen" accept="image/*" data-elegir-foto>
        </label>
    </div>

    <label class="campo-panel ancho">Nombre<input name="nombre" required maxlength="255" value="{{ $v('nombre', $p?->nombre) }}"></label>
    <label class="campo-panel ancho">Descripción<textarea name="descripcion" rows="3">{{ $v('descripcion', $p?->descripcion) }}</textarea></label>

    <label class="campo-panel">Precio (pesos)<input name="precio" required inputmode="numeric" value="{{ $v('precio', $p ? (int) $p->precio : '') }}" placeholder="3500"></label>
    <label class="campo-panel">Se vende por
        <select name="venta">
            @foreach(['cantidad' => 'Cantidad (unidad)', 'kilos' => 'Kilos', 'libras' => 'Libras'] as $valor => $texto)
                <option value="{{ $valor }}" @selected($v('venta', $venta) === $valor)>{{ $texto }}</option>
            @endforeach
        </select>
    </label>

    <label class="campo-panel ancho"><span>Unidades en stock <span class="ayuda">Opcional. Déjalo vacío si no llevas la cuenta; lo que se registra como hecho en Producción se suma solo.</span></span>
        <input name="existencias" inputmode="decimal" autocomplete="off" value="{{ $v('existencias', $p && $p->existencias !== null ? \App\Models\InventarioArticulo::numero($p->existencias) : '') }}" placeholder="Sin contar">
    </label>

    <label class="campo-panel">Tipo de producto
        <select name="tipo_producto_id" required data-tipo-producto>
            <option value="">Elige uno</option>
            @foreach($tipos as $t)
                <option value="{{ $t->id }}" data-slug="{{ $t->slug }}" data-etiqueta="{{ $t->atributo_label }}" @selected($tipoActual === (string) $t->id)>{{ $t->nombre }}</option>
            @endforeach
        </select>
    </label>
    <label class="campo-panel"><span><span data-etiqueta-tiempo>{{ $esComida ? 'Tiempo de preparación' : 'Tiempo de empaque' }}</span> <span class="ayuda">minutos</span></span>
        <input name="minutos_preparacion" type="number" required min="{{ \App\Models\Producto::MINUTOS_MIN }}" max="{{ \App\Models\Producto::MINUTOS_MAX }}" inputmode="numeric"
               value="{{ $v('minutos_preparacion', $p?->minutos_preparacion) }}" placeholder="15">
        <span class="ayuda" data-ayuda-tiempo>{{ $esComida ? 'Lo que tardas normalmente en prepararlo.' : 'Lo que tardas normalmente en empacarlo.' }}</span>
    </label>
    <label class="campo-panel">Sección del negocio
        <select name="categoria_id">
            <option value="">Sin sección</option>
            @foreach($categorias as $c)
                <option value="{{ $c->id }}" @selected((string) $v('categoria_id', $p?->categoria_id) === (string) $c->id)>{{ $c->nombre }}</option>
            @endforeach
        </select>
    </label>

    <div class="campo-panel ancho">
        <span><span data-etiqueta-atributos>{{ $p?->tipoProducto?->atributo_label ?? 'Características' }}</span>
            <span class="ayuda" data-solo="comida">Agrega uno por uno. Marca «Obligatorio» los que el cliente no puede quitar; los demás son opcionales.</span></span>
        @include('negocio._lista_items', ['campo' => 'atributos_lista', 'items' => $atributos, 'fijos' => $fijos, 'placeholder' => 'Escribe uno y presiona Agregar'])
    </div>
    <fieldset class="ancho producto-sabores">
        <legend>Sabores <span class="ayuda">Para helados, jugos, pizzas por mitades, alitas…</span></legend>
        <input type="hidden" name="sabores_presente" value="1">
        <label class="casilla"><input type="checkbox" name="con_sabores" value="1" data-elige-sabores @checked($conSabores)> El cliente elige sabores</label>
        <div class="producto-sabores-datos" data-con-sabores @unless($conSabores) hidden @endunless>
            <label class="campo-panel">¿Cuántas trae?<input name="porciones_sabor" type="number" min="1" max="{{ \App\Models\ListaSabores::MAX_PORCIONES }}" inputmode="numeric" value="{{ $v('porciones_sabor', $p?->porciones_sabor ?? 1) }}">
                <span class="ayuda">Una banana split de 3 bolas lleva 3. El cliente puede repetir sabor.</span></label>
            <label class="campo-panel">Se llaman
                <select name="unidad_sabor">
                    @foreach(['bola' => 'Bolas', 'porcion' => 'Porciones', 'sabor' => 'Sabores'] as $valor => $texto)
                        <option value="{{ $valor }}" @selected($v('unidad_sabor', $p?->unidad_sabor ?? 'porcion') === $valor)>{{ $texto }}</option>
                    @endforeach
                </select>
            </label>
            <label class="campo-panel ancho">Lista de sabores
                <select name="lista_sabores" data-lista-sabores>
                    @foreach($listasSabores as $l)
                        <option value="{{ $l->id }}" @selected($listaElegida === (string) $l->id)>{{ $l->nombre }} ({{ count($l->sabores) }})</option>
                    @endforeach
                    <option value="nueva" @selected($listaElegida === 'nueva')>+ Nueva lista</option>
                </select>
                <span class="ayuda">La misma lista sirve para varios productos. Los sabores que hay se cambian en «Sabores», arriba del catálogo.</span>
            </label>
            <div class="ancho producto-sabores-nueva" data-lista-nueva @unless($listaElegida === 'nueva') hidden @endunless>
                <label class="campo-panel">Nombre de la lista<input name="lista_nueva_nombre" maxlength="60" value="{{ $usarOld ? old('lista_nueva_nombre') : '' }}" placeholder="Sabores de helado"></label>
                @include('negocio._lista_items', ['campo' => 'sabores_lista', 'items' => $listaOld('sabores_lista', []), 'fijos' => null, 'conHay' => $usarOld ? (array) old('hay_lista', []) : [], 'maximo' => \App\Models\ListaSabores::MAX_SABORES, 'placeholder' => 'Escribe un sabor'])
            </div>
        </div>
    </fieldset>
    @include('negocio._personalizacion', ['lista' => (array) $v('personalizacion', $p?->personalizacion ?? [])])
    <fieldset class="ancho producto-extras" data-solo="comida">
        <legend>Extras <span class="ayuda">Se piden aparte; precio 0 = gratis.</span></legend>
        @foreach($extras as $i => $e)
            <div class="producto-extra">
                <input name="extras_lista[{{ $i }}][nombre]" maxlength="100" value="{{ $e['nombre'] ?? '' }}" placeholder="Nombre del extra" aria-label="Nombre del extra {{ $i + 1 }}">
                <input name="extras_lista[{{ $i }}][precio]" inputmode="numeric" value="{{ $e['precio'] ?? '' }}" placeholder="Precio" aria-label="Precio del extra {{ $i + 1 }}">
                <label class="casilla producto-extra-sabor" data-con-sabores @unless($conSabores) hidden @endunless><input type="checkbox" name="extras_lista[{{ $i }}][con_sabor]" value="1" @checked(! empty($e['con_sabor']))> El cliente le elige sabor (como una bola adicional)</label>
            </div>
        @endforeach
    </fieldset>
    <div class="campo-panel ancho" data-solo="ropa-y-calzado"><span>Colores</span>
        @include('negocio._lista_items', ['campo' => 'colores_lista', 'items' => $colores, 'placeholder' => 'Escribe un color'])
    </div>
    <div class="campo-panel ancho"><span>Otros nombres <span class="ayuda">Cómo más lo busca la gente (máximo 10).</span></span>
        @include('negocio._lista_items', ['campo' => 'otros_nombres_lista', 'items' => $otrosNombres, 'maximo' => 10, 'placeholder' => 'Escribe otro nombre'])
    </div>

    <fieldset class="ancho producto-categorias">
        <legend>Categorías de Vitrina <span class="ayuda">Hasta 8; ayudan a que te encuentren al explorar.</span></legend>
        <div>
            @foreach($categoriasCatalogo as $c)
                <label class="chip-casilla"><input type="checkbox" name="categorias_marcadas[]" value="{{ $c->id }}" @checked(in_array($c->id, $marcadas, true))><span>{{ $c->nombre }}</span></label>
            @endforeach
        </div>
    </fieldset>

    <label class="casilla ancho"><input type="hidden" name="disponible" value="0"><input type="checkbox" name="disponible" value="1" @checked((bool) $v('disponible', $p?->disponible ?? true))> Disponible para pedir</label>

    <div class="ancho botonera producto-form-acciones">
        <button class="boton boton-oscuro boton-chico">{{ $p ? 'Guardar cambios' : 'Crear producto' }}</button>
        <button type="button" class="enlace-boton" data-cancelar-edicion>{{ $p ? 'Cancelar' : 'Cerrar' }}</button>
    </div>
</form>
