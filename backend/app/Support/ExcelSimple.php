<?php

namespace App\Support;

use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use ZipArchive;

/**
 * Un archivo de Excel (.xlsx) sencillo, sin librerías: varias hojas, la
 * primera fila en negrilla y fija al bajar, y anchos de columna. Sirve para
 * entregarle datos al contador; no lleva fórmulas (todo texto va como texto,
 * así que nada de lo que escriba un usuario se ejecuta como fórmula).
 *
 *   ExcelSimple::descargar('mes.xlsx', [
 *       'Resumen' => ['columnas' => ['Trabajador', 'Horas'], 'filas' => [['Ana', 176.5]], 'anchos' => [28, 10]],
 *   ]);
 */
final class ExcelSimple
{
    /**
     * @param  array<string, array{columnas: list<string>, filas: iterable<list<string|int|float|null>>, anchos?: list<int>}>  $hojas
     */
    public static function descargar(string $nombre, array $hojas): BinaryFileResponse
    {
        return response()->download(self::archivo($hojas), $nombre, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ])->deleteFileAfterSend();
    }

    /** Escribe el .xlsx en un archivo temporal y devuelve su ruta. */
    public static function archivo(array $hojas): string
    {
        $ruta = tempnam(sys_get_temp_dir(), 'xlsx');
        $zip = new ZipArchive;
        if ($zip->open($ruta, ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('No se pudo crear el archivo de Excel.');
        }

        $nombres = array_keys($hojas);
        $zip->addFromString('[Content_Types].xml', self::tipos(count($nombres)));
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            .'</Relationships>');
        $zip->addFromString('xl/workbook.xml', self::libro($nombres));
        $zip->addFromString('xl/_rels/workbook.xml.rels', self::relacionesLibro(count($nombres)));
        $zip->addFromString('xl/styles.xml', self::estilos());
        foreach (array_values($hojas) as $i => $hoja) {
            $zip->addFromString('xl/worksheets/sheet'.($i + 1).'.xml', self::hoja($hoja));
        }
        $zip->close();

        return $ruta;
    }

    private static function tipos(int $hojas): string
    {
        $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            .'<Default Extension="xml" ContentType="application/xml"/>'
            .'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            .'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
        for ($i = 1; $i <= $hojas; $i++) {
            $xml .= '<Override PartName="/xl/worksheets/sheet'.$i.'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        }

        return $xml.'</Types>';
    }

    /** @param list<string> $nombres */
    private static function libro(array $nombres): string
    {
        $hojas = '';
        foreach ($nombres as $i => $nombre) {
            // Excel no acepta en el nombre de la hoja : \ / ? * [ ] ni más de 31 caracteres.
            $limpio = mb_substr(str_replace([':', '\\', '/', '?', '*', '[', ']'], ' ', $nombre), 0, 31);
            $hojas .= '<sheet name="'.self::texto($limpio).'" sheetId="'.($i + 1).'" r:id="rId'.($i + 1).'"/>';
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            .'<sheets>'.$hojas.'</sheets></workbook>';
    }

    private static function relacionesLibro(int $hojas): string
    {
        $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
        for ($i = 1; $i <= $hojas; $i++) {
            $xml .= '<Relationship Id="rId'.$i.'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'.$i.'.xml"/>';
        }

        return $xml.'<Relationship Id="rId'.($hojas + 1).'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    }

    /** Estilo 0: normal. Estilo 1: negrilla con fondo suave (los títulos de columna). */
    private static function estilos(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
            .'<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FFF4EFE7"/><bgColor indexed="64"/></patternFill></fill></fills>'
            .'<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
            .'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            .'<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            .'<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'
            .'</styleSheet>';
    }

    private static function hoja(array $hoja): string
    {
        $columnas = '';
        foreach ($hoja['anchos'] ?? [] as $i => $ancho) {
            $columnas .= '<col min="'.($i + 1).'" max="'.($i + 1).'" width="'.(int) $ancho.'" customWidth="1"/>';
        }
        $filas = self::fila(1, $hoja['columnas'], true);
        $n = 1;
        foreach ($hoja['filas'] as $fila) {
            $filas .= self::fila(++$n, array_values($fila), false);
        }

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            // La fila de títulos queda fija al bajar.
            .'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
            .($columnas ? '<cols>'.$columnas.'</cols>' : '')
            .'<sheetData>'.$filas.'</sheetData></worksheet>';
    }

    private static function fila(int $numero, array $valores, bool $titulo): string
    {
        $celdas = '';
        foreach ($valores as $i => $valor) {
            if ($valor === null || $valor === '') {
                continue;
            }
            $ref = self::columna($i).$numero;
            $estilo = $titulo ? ' s="1"' : '';
            $celdas .= is_int($valor) || is_float($valor)
                ? '<c r="'.$ref.'"'.$estilo.'><v>'.$valor.'</v></c>'
                : '<c r="'.$ref.'"'.$estilo.' t="inlineStr"><is><t xml:space="preserve">'.self::texto((string) $valor).'</t></is></c>';
        }

        return '<row r="'.$numero.'">'.$celdas.'</row>';
    }

    /** 0 → A, 25 → Z, 26 → AA. */
    private static function columna(int $i): string
    {
        $letras = '';
        for ($i++; $i > 0; $i = intdiv($i - 1, 26)) {
            $letras = chr(65 + ($i - 1) % 26).$letras;
        }

        return $letras;
    }

    /** Texto seguro para XML (sin caracteres de control que Excel rechaza). */
    private static function texto(string $valor): string
    {
        return htmlspecialchars(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $valor) ?? '', ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }
}
