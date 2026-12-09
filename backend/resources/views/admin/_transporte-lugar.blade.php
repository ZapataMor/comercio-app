{{-- Un sitio de Transporte. admin-transporte.js lo numera, lo sube, lo quita y lo une a su pin. --}}
<fieldset class="transporte-lugar" data-lugar>
<legend class="transporte-numero" data-numero></legend>
<label>Botón<input name="lugares[{{ $i }}][nombre]" data-dato="nombre" maxlength="24" required value="{{ $l['nombre'] ?? '' }}" placeholder="Ej: Hospital"></label>
<label class="transporte-detalle">Nombre completo (lo lee el conductor)<input name="lugares[{{ $i }}][detalle]" maxlength="60" value="{{ $l['detalle'] ?? '' }}" placeholder="Ej: Hospital San José"></label>
<label>Dibujo<select name="lugares[{{ $i }}][icono]">@foreach($iconos as $icono => $texto)<option value="{{ $icono }}" @selected(($l['icono'] ?? '') === $icono)>{{ $texto }}</option>@endforeach</select></label>
<label>Latitud<input type="number" step="any" name="lugares[{{ $i }}][lat]" data-dato="lat" required value="{{ $l['lat'] ?? '' }}"></label>
<label>Longitud<input type="number" step="any" name="lugares[{{ $i }}][lng]" data-dato="lng" required value="{{ $l['lng'] ?? '' }}"></label>
<div class="transporte-acciones"><button type="button" data-ver class="transporte-secundario">Ver en el mapa</button><button type="button" data-subir class="transporte-secundario">Subir</button><button type="button" data-quitar class="transporte-secundario">Quitar</button></div>
</fieldset>
