<?php
/**
 * Configuración de conexión PDO a MySQL (compatible con XAMPP local y hosting web).
 */

declare(strict_types=1);

$envArchivo = __DIR__ . '/env.php';
$envConfig = is_file($envArchivo) ? (array) require $envArchivo : [];

function leerConfig(string $clave, array $envConfig, string $porDefecto = ''): string
{
    $valorEnv = getenv($clave);
    if ($valorEnv !== false && $valorEnv !== '') {
        return (string) $valorEnv;
    }
    if (isset($envConfig[$clave]) && $envConfig[$clave] !== '') {
        return (string) $envConfig[$clave];
    }
    return $porDefecto;
}

define('DB_HOST', leerConfig('DB_HOST', $envConfig, '127.0.0.1'));
define('DB_PORT', leerConfig('DB_PORT', $envConfig, '3306'));
define('DB_NAME', leerConfig('DB_NAME', $envConfig, 'unefa_estudiantes'));
define('DB_USER', leerConfig('DB_USER', $envConfig, 'root'));
define('DB_PASS', (string) (getenv('DB_PASS') !== false ? getenv('DB_PASS') : ($envConfig['DB_PASS'] ?? '')));
define('DB_CHARSET', 'utf8mb4');
define('APP_DEBUG', (bool) ($envConfig['APP_DEBUG'] ?? false));

function obtenerConexion(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_PORT,
        DB_NAME,
        DB_CHARSET
    );

    $opciones = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];

    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $opciones);
        return $pdo;
    } catch (PDOException $e) {
        error_log('Error de conexión MySQL: ' . $e->getMessage());
        http_response_code(500);
        if (APP_DEBUG) {
            die('Error de conexión con la base de datos: ' . htmlspecialchars($e->getMessage(), ENT_QUOTES, 'UTF-8'));
        }
        die('No se pudo conectar con la base de datos. Verifique la configuración en config/env.php o que MySQL esté activo.');
    }
}
