<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Herramientas con hoja de vida (Inventario y producción › Herramientas).
 *
 * Un artículo de tipo «herramienta» (Pulidora 4 1/2") sigue siendo la
 * tarjeta del inventario y su existencia es cuántas hay; cada una de ellas
 * es ahora una herramienta con su código (PUL-01, PUL-02…):
 *
 * - herramientas: serial, estado (disponible, en uso, en mantenimiento,
 *   dañada o de baja), quién la tiene, sede, compra, costo, garantía y cada
 *   cuántos días le toca mantenimiento (con la fecha del próximo).
 * - herramienta_eventos: su hoja de vida. Alta, mantenimientos (preventivo,
 *   correctivo o reparación, con costo y quién lo hizo), cambios de estado,
 *   asignaciones, notas y la baja.
 *
 * Las herramientas que ya estaban en el inventario se vuelven tantas
 * herramientas como unidades tenían.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('herramientas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->foreignId('articulo_id')->constrained('inventario_articulos')->cascadeOnDelete();
            $table->string('codigo', 30);
            $table->string('serial', 80)->nullable();
            // disponible | en_uso | mantenimiento | danada | baja (App\Models\Herramienta::ESTADOS)
            $table->string('estado', 14)->default('disponible');
            // Quién la tiene a cargo.
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('sede_id')->nullable()->constrained('sedes')->nullOnDelete();
            $table->date('comprada_el')->nullable();
            $table->unsignedBigInteger('costo')->nullable();
            $table->date('garantia_hasta')->nullable();
            $table->unsignedSmallInteger('cada_dias')->nullable();
            $table->date('proximo_mantenimiento')->nullable();
            $table->text('notas')->nullable();
            $table->timestamp('baja_at')->nullable();
            $table->timestamps();

            $table->unique(['negocio_id', 'codigo']);
            $table->index(['articulo_id', 'estado']);
            $table->index(['negocio_id', 'proximo_mantenimiento']);
        });

        Schema::create('herramienta_eventos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('herramienta_id')->constrained('herramientas')->cascadeOnDelete();
            // Quién lo anotó.
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            // alta | mantenimiento | estado | asignacion | nota | baja (App\Models\HerramientaEvento::TIPOS)
            $table->string('tipo', 14);
            $table->date('fecha');
            // Solo en mantenimientos: preventivo | correctivo | reparacion
            $table->string('clase', 12)->nullable();
            $table->text('descripcion')->nullable();
            $table->unsignedBigInteger('costo')->nullable();
            // Técnico o taller que lo hizo.
            $table->string('hecho_por', 120)->nullable();
            $table->string('estado_antes', 14)->nullable();
            $table->string('estado_despues', 14)->nullable();
            $table->timestamps();

            $table->index(['herramienta_id', 'fecha']);
        });

        $this->pasarDatos();
    }

    /** Cada unidad de las herramientas que ya había pasa a ser una herramienta. */
    private function pasarDatos(): void
    {
        $usados = [];
        foreach (DB::table('inventario_articulos')->where('tipo', 'herramienta')->orderBy('id')->get() as $a) {
            $prefijo = strtoupper(substr(preg_replace('/[^A-Za-z]/', '', Str::ascii($a->nombre)), 0, 3)) ?: 'HER';
            $prefijo = str_pad($prefijo, 3, 'X');
            $fecha = substr((string) $a->created_at, 0, 10) ?: now()->toDateString();
            $n = min(500, (int) floor((float) $a->cantidad));
            for ($i = 0; $i < $n; $i++) {
                $clave = $a->negocio_id.'|'.$prefijo;
                $usados[$clave] = ($usados[$clave] ?? 0) + 1;
                $id = DB::table('herramientas')->insertGetId([
                    'negocio_id' => $a->negocio_id,
                    'articulo_id' => $a->id,
                    'codigo' => $prefijo.'-'.str_pad((string) $usados[$clave], 2, '0', STR_PAD_LEFT),
                    'estado' => 'disponible',
                    'sede_id' => $a->sede_id,
                    'costo' => $a->costo,
                    'created_at' => $a->created_at ?? now(),
                    'updated_at' => now(),
                ]);
                DB::table('herramienta_eventos')->insert([
                    'herramienta_id' => $id,
                    'tipo' => 'alta',
                    'fecha' => $fecha,
                    'descripcion' => 'Ya estaba en el inventario.',
                    'estado_despues' => 'disponible',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
            // Las herramientas se cuentan enteras.
            if ((float) $a->cantidad !== (float) $n) {
                DB::table('inventario_articulos')->where('id', $a->id)->update(['cantidad' => $n]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('herramienta_eventos');
        Schema::dropIfExists('herramientas');
    }
};
