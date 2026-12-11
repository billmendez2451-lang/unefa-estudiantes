<?php
/**
 * Configuración de credenciales para hosting web (ej. InfinityFree).
 *
 * INSTRUCCIONES:
 * 1. Copia este archivo como `config/env.php` (o edita `config/env.php` directamente).
 * 2. Coloca los datos MySQL que te entrega el panel de tu hosting.
 * 3. En XAMPP local no es necesario crear `env.php`: usará los valores locales por defecto.
 */

return [
    'DB_HOST'   => 'sqlXXX.infinityfree.com',
    'DB_PORT'   => '3306',
    'DB_NAME'   => 'if0_XXXXXXXX_unefa',
    'DB_USER'   => 'if0_XXXXXXXX',
    'DB_PASS'   => 'TU_CONTRASENA_MYSQL',
    'APP_DEBUG' => false,
];
