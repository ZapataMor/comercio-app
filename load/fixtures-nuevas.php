<?php

// Ejecutado exclusivamente en el contenedor de carga, nunca en desarrollo.
// Completa las fixtures de fixtures.php con los módulos posteriores a
// noviembre: propiedades, actividades y vacantes, y aprueba los negocios de
// carga (desde la revisión de negocios nuevos, sin aprobar no se ven).
require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\Actividad;
use App\Models\Empleo;
use App\Models\Negocio;
use App\Models\Propiedad;
use App\Models\User;
use Illuminate\Support\Facades\DB;

if (config('app.env') !== 'staging' || config('database.connections.mysql.database') !== 'vitrina_load') {
    throw new RuntimeException('Los datos de carga solo pueden crearse en vitrina_load/staging.');
}
$usuarios = User::where('email', 'like', '%@carga.invalid')->orderBy('id')->get();
if ($usuarios->isEmpty()) {
    throw new RuntimeException('Primero ejecuta fixtures.php.');
}

// Los tokens Sanctum vencen (SANCTUM_TOKEN_EXPIRATION, 7 dias): si los de
// carga tienen mas de 6 dias, se renuevan en el mismo orden de fixtures.json.
$archivo = '/results/fixtures.json';
$fixtures = json_decode(file_get_contents($archivo), true, flags: JSON_THROW_ON_ERROR);
$masViejo = DB::table('personal_access_tokens')->where('name', 'carga')->min('created_at');
if (! $masViejo || now()->diffInDays($masViejo, true) >= 6) {
    $tokens = [];
    DB::transaction(function () use ($usuarios, &$tokens) {
        DB::table('personal_access_tokens')->where('name', 'carga')->delete();
        foreach ($usuarios as $u) {
            $tokens[] = $u->createToken('carga')->plainTextToken;
        }
    });
    $fixtures['tokens'] = $tokens;
    file_put_contents($archivo, json_encode($fixtures, JSON_THROW_ON_ERROR));
    echo 'Tokens de carga renovados: '.count($tokens).".\n";
}

$aprobados = Negocio::where('nombre', 'like', 'Tienda carga %')->whereNull('aprobado_at')
    ->update(['aprobado_at' => now(), 'activo' => true]);

if (Propiedad::where('titulo', 'like', 'Carga %')->exists()) {
    echo "Los módulos nuevos ya tienen datos de carga; negocios aprobados ahora: $aprobados.\n";
    return;
}

$telefono = '3001234567';
DB::transaction(function () use ($usuarios, $telefono) {
    $tipos = Propiedad::TIPOS;
    for ($i = 0; $i < 300; $i++) {
        $tipo = $tipos[$i % 3];
        $p = new Propiedad([
            'tipo' => $tipo, 'titulo' => "Carga propiedad $i", 'descripcion' => 'Propiedad sintetica para medir capacidad',
            'precio' => 500000 + $i * 1000, 'direccion' => 'Calle 1 # 2-3', 'barrio' => 'Centro',
            'lat' => 11.37 + ($i % 30) / 1000, 'lng' => -72.24 + intdiv($i, 30) / 1000,
            'habitaciones' => $tipo === 'eventos' ? null : 3, 'banos' => $tipo === 'eventos' ? null : 2,
            'capacidad' => $tipo === 'eventos' ? 100 : null,
            'contacto_nombre' => 'Carga', 'contacto_telefono' => $telefono, 'disponible' => true,
        ]);
        $p->user()->associate($usuarios[$i % $usuarios->count()]);
        $p->save();
    }
    for ($i = 0; $i < 150; $i++) {
        $a = new Actividad([
            'tipo' => Actividad::TIPOS[$i % count(Actividad::TIPOS)], 'titulo' => "Carga actividad $i",
            'descripcion' => 'Actividad sintetica', 'fecha' => now()->addDays(1 + $i % 20)->toDateString(),
            'hora' => '06:00', 'lugar' => 'Parque principal', 'cupo' => 50,
            'contacto_nombre' => 'Carga', 'contacto_telefono' => $telefono, 'activa' => true,
        ]);
        $a->user()->associate($usuarios[($i * 7) % $usuarios->count()]);
        $a->save();
    }
    for ($i = 0; $i < 300; $i++) {
        $e = new Empleo([
            'area' => Empleo::AREAS[$i % count(Empleo::AREAS)], 'titulo' => "Carga vacante $i",
            'descripcion' => 'Vacante sintetica', 'jornada' => Empleo::JORNADAS[$i % count(Empleo::JORNADAS)],
            'salario' => 1300000, 'periodo_pago' => 'mes', 'empresa' => 'Empresa carga', 'vacantes' => 1,
            'contacto_nombre' => 'Carga', 'contacto_telefono' => $telefono, 'activa' => true,
        ]);
        $e->user()->associate($usuarios[($i * 3) % $usuarios->count()]);
        $e->publicada_at = now();
        $e->save();
    }
});
echo "Listo: 300 propiedades, 150 actividades, 300 vacantes; negocios aprobados: $aprobados.\n";
