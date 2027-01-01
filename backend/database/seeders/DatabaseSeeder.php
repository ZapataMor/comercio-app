<?php

namespace Database\Seeders;

use App\Models\Negocio;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // Sin WithoutModelEvents: los hooks de los modelos generan el código
        // público de cada usuario y la membresía del dueño de cada negocio.

        // Primero los roles, para poder asignarlos a los usuarios.
        $this->call(RoleSeeder::class);

        // Catálogo oficial de barrios de Maicao (para el selector de la app).
        $this->call(BarriosSeeder::class);

        // Usuarios de prueba (uno por rol, contraseña conocida) para desarrollo.
        $this->call(DemoUsersSeeder::class);

        // Los 30 negocios demo: perfil, pin en el mapa, horario, catálogo
        // (ingredientes, tallas, colores, usos...) y servicios con cita.
        $this->call(NegociosDemoSeeder::class);

        // Ingredientes fijos y extras con precio de los platos (hamburguesas, picadas...).
        $this->call(ExtrasComidaDemoSeeder::class);
        $this->call(SaboresDemoSeeder::class);
        $this->call(PersonalizacionDemoSeeder::class);

        // Clientes de prueba con reseñas de tiendas y productos.
        $this->call(ResenasDemoSeeder::class);

        // Una receta preferida de cliente@demo.co para ver la recomendación.
        $this->call(RecetasDemoSeeder::class);

        // Casas en venta y en alquiler y patios para eventos (sección Propiedades).
        $this->call(PropiedadesDemoSeeder::class);

        // Planes para reunirse: trote, bicicleta, baile y una carrera (sección Actividades).
        $this->call(ActividadesDemoSeeder::class);

        // Vacantes de trabajo de negocios demo y particulares (sección Empleos).
        $this->call(EmpleosDemoSeeder::class);

        // ---- Lo mismo que antes se corría a mano con los comandos vitrina:*,
        // para que todo salga con un solo `php artisan migrate:fresh --seed`
        // y quede como en comercios-demo.txt. El orden importa.

        // Panel web de Vitrina Gestión con todos los módulos (crea la sede principal).
        $this->comando('vitrina:gestion-para-todos', ['--force' => true]);

        // 5 trabajadores por negocio (celulares desde 3200000000, clave 1920).
        $this->comando('vitrina:trabajadores-de-prueba');

        // Comerciantes y domiciliarios con celular desde 3000000000 y clave 1920.
        // OJO: borra a los clientes, y con ellos sus reseñas y pedidos.
        $this->comando('vitrina:cuentas-de-prueba', ['--force' => true]);

        // Sitios sin cuenta (restaurantes…) que se encuentran en los mapas.
        $this->call(LugaresMapaSeeder::class);

        // Transporte: los domiciliarios también son conductores (moto, carro y carga).
        $this->call(ViajesDemoSeeder::class);
        // Viajes programados con cupos, con conductores que no son domiciliarios.
        $this->call(SalidasDemoSeeder::class);
        // Gente pidiendo viaje ahora, para el mapa del conductor (duran 2 horas).
        $this->call(SolicitudesViajeDemoSeeder::class);

        // Grumar, la latonería del señor Ismael (celular 3000000032), con sedes,
        // trabajadores (3300000001 a 21), catálogo, inventario y producción.
        $this->call(GrumarDemoSeeder::class);

        // Pedidos de la semana, citas de los próximos días y tareas hechas de
        // Grumar, para probar los filtros y la paginación del panel web.
        $this->call(GrumarPanelDemoSeeder::class);
        // Cotizaciones de Pedidos a la medida, una en cada estado.
        $this->call(GrumarCotizacionesDemoSeeder::class);
        $this->call(GrumarVisitasDemoSeeder::class);
        $this->call(GrumarGarantiasDemoSeeder::class);

        // Insumos y recetas «con cada pedido» en dos restaurantes.
        $this->comando('vitrina:recetas-restaurante-de-prueba', ['negocio' => 'El Rincón Paisa']);
        $this->comando('vitrina:recetas-restaurante-de-prueba', ['negocio' => 'La Fonda Antioqueña']);

        // Materiales y herramientas de latonería en Construrey.
        if ($construrey = Negocio::where('nombre', 'Construrey')->value('id')) {
            $this->comando('vitrina:inventario-de-prueba', ['negocio' => $construrey]);
        }
    }

    /** Corre un comando de datos de prueba y detiene la siembra si falla. */
    private function comando(string $nombre, array $opciones = []): void
    {
        $this->command?->getOutput()->writeln("  <comment>{$nombre}</comment>");
        $codigo = Artisan::call($nombre, $opciones, $this->command?->getOutput());
        if ($codigo !== 0) {
            throw new RuntimeException("Falló {$nombre} (código {$codigo}).");
        }
    }
}
