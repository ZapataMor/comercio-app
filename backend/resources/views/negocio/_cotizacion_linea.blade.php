{{-- Una línea de la cotización: qué se cobra, cuántas y a cuánto. $i es la posición (o __i__ en la plantilla). --}}
<tr data-linea>
    <td><input name="lineas[{{ $i }}][descripcion]" maxlength="200" value="{{ $linea['descripcion'] ?? '' }}" placeholder="Portón corredizo 3 × 2,20 m" aria-label="Descripción"></td>
    <td><input name="lineas[{{ $i }}][cantidad]" inputmode="decimal" value="{{ isset($linea['cantidad']) ? rtrim(rtrim(number_format((float) $linea['cantidad'], 3, ',', ''), '0'), ',') : '1' }}" aria-label="Cantidad" data-linea-cantidad></td>
    <td><input name="lineas[{{ $i }}][precio]" inputmode="numeric" value="{{ isset($linea['precio']) && $linea['precio'] !== '' ? number_format((int) preg_replace('/\D/', '', (string) $linea['precio']), 0, ',', '.') : '' }}" placeholder="0" aria-label="Precio unitario" data-linea-precio></td>
    <td class="cot-linea-subtotal" data-linea-subtotal>—</td>
    <td><button type="button" class="enlace-boton" data-linea-quitar aria-label="Quitar línea">✕</button></td>
</tr>
