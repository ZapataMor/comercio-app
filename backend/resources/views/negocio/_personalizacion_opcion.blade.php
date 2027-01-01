<div class="caracteristica-opcion" data-opcion>
    <input name="personalizacion[{{ $i }}][opciones][{{ $j }}][nombre]" maxlength="80" value="{{ $o['nombre'] ?? '' }}" placeholder="Opción" aria-label="Opción" data-opcion-nombre>
    <input name="personalizacion[{{ $i }}][opciones][{{ $j }}][precio]" inputmode="numeric" value="{{ ($o['precio'] ?? 0) ?: '' }}" placeholder="+ $0" aria-label="Lo que suma al precio" title="Lo que suma al precio (vacío = no cambia)">
    <label class="lista-item-hay"><input type="checkbox" name="personalizacion[{{ $i }}][opciones][{{ $j }}][disponible]" value="1" @checked($o['disponible'] ?? true)> <span class="hay-si">Hay</span><span class="hay-no">Se acabó</span></label>
    <button type="button" class="lista-item-quitar" data-opcion-quitar aria-label="Quitar la opción">✕</button>
</div>
