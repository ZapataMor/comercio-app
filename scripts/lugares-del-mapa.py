"""Lugares con nombre (restaurantes, iglesias, tiendas...) para el buscador de los mapas.

Los toma de Overture Maps (abierto, licencia CDLA Permissive 2.0) y los guarda en
backend/resources/mapa/lugares.json. No guarda telefonos, correos ni redes.

    python -m venv venv && venv/Scripts/python -m pip install duckdb
    venv/Scripts/python scripts/lugares-del-mapa.py 2026-12-16.0

La version se mira en https://docs.overturemaps.org/release-calendar/
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

import duckdb

RAIZ = Path(__file__).resolve().parent.parent / 'backend' / 'resources' / 'mapa'
CONFIANZA_MINIMA = 0.5
# A los locales de comida pequenos casi nadie los confirma: con direccion, basta menos.
CONFIANZA_COMIDA = 0.3
COMIDA = re.compile('restaurant|food|eatery|cafe|bakery|pizz')
LADO = 0.05
RELLENO = {'el', 'la', 'los', 'las', 'de', 'del', 'y', 'e', 'colombia', 'guajira'}


def palabras(texto):
    plano = unicodedata.normalize('NFD', texto).encode('ascii', 'ignore').decode().lower()
    return re.findall(r'[a-z0-9]+', plano)


def main():
    version = sys.argv[1]
    zonas = {n: (m['lat'], m['lng']) for n, m in json.loads((RAIZ / 'calles.json').read_text(encoding='utf-8'))['municipios'].items()}
    lats, lngs = zip(*zonas.values())
    con = duckdb.connect()
    con.execute("install httpfs; load httpfs; set s3_region='us-west-2'")
    filas = con.execute(f"""
        select names.primary, coalesce(basic_category, taxonomy.primary), confidence,
               (bbox.ymin + bbox.ymax) / 2, (bbox.xmin + bbox.xmax) / 2, addresses[1].freeform
        from read_parquet('s3://overturemaps-us-west-2/release/{version}/theme=places/type=place/*.parquet')
        where bbox.xmin between {min(lngs) - LADO} and {max(lngs) + LADO}
          and bbox.ymin between {min(lats) - LADO} and {max(lats) + LADO}
          and confidence >= {CONFIANZA_COMIDA}
          and coalesce(operating_status, 'open') <> 'permanently_closed'
    """).fetchall()

    lugares = {}
    for nombre, tipo, confianza, lat, lng, direccion in filas:
        nombre = ' '.join((nombre or '').split())
        zona = next((z for z, (a, o) in zonas.items() if abs(lat - a) <= LADO and abs(lng - o) <= LADO), None)
        if not zona or not tipo or not 3 <= len(nombre) <= 80:
            continue
        if confianza < CONFIANZA_MINIMA and not (COMIDA.search(tipo) and re.search(r'\d', direccion or '') and '@' not in direccion):
            continue
        # El mismo sitio aparece varias veces («Restaurante Oriental Maicao», «Oriental Restaurante»).
        clave = frozenset(palabras(nombre)) - RELLENO - set(palabras(zona))
        if not clave:
            continue
        lejos = abs(lat - zonas[zona][0]) + abs(lng - zonas[zona][1])
        puntaje = (round(confianza, 2), -lejos)
        antes = lugares.get((zona, clave))
        if not antes or puntaje > antes[0]:
            direccion = ' '.join((direccion or '').split())
            lugares[zona, clave] = (puntaje, [nombre, tipo, round(lat, 5), round(lng, 5), direccion if len(direccion) <= 60 else ''])

    salida = {z: [] for z in zonas}
    for (zona, _), (puntaje, lugar) in sorted(lugares.items(), key=lambda x: (-x[1][0][0], x[1][1][0])):
        salida[zona].append(lugar)
    (RAIZ / 'lugares.json').write_text(json.dumps({
        'fuente': f'Overture Maps Foundation, version {version}, licencia CDLA Permissive 2.0 (overturemaps.org)',
        'municipios': salida,
    }, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    for zona, lista in salida.items():
        print(f'{zona}: {len(lista)} lugares')


main()
