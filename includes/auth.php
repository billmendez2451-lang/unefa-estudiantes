<?php
/**
 * Utilidades de autenticación exclusiva para el profesor, CSRF e histórico.
 */

declare(strict_types=1);

date_default_timezone_set('America/Caracas');

if (session_status() === PHP_SESSION_NONE) {
    $esHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => $esHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function e(?string $valor): string
{
    return htmlspecialchars((string) $valor, ENT_QUOTES, 'UTF-8');
}

function profesorAutenticado(): bool
{
    return isset($_SESSION['profesor_id'], $_SESSION['profesor_usuario']);
}

function requerirProfesor(): void
{
    if (!profesorAutenticado()) {
        header('Location: index.php');
        exit;
    }
}

function obtenerTokenCsrf(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function verificarTokenCsrf(?string $token): bool
{
    return isset($_SESSION['csrf_token'])
        && is_string($token)
        && hash_equals($_SESSION['csrf_token'], $token);
}

function registrarHistorico(
    PDO $pdo,
    ?int $idEstudiante,
    string $cedula,
    string $nombre,
    string $carrera,
    string $accion,
    string $observacion = ''
): void {
    $usuario = $_SESSION['profesor_usuario'] ?? 'sistema';
    $stmt = $pdo->prepare(
        'INSERT INTO historico (id_estudiante, cedula, nombre, carrera, accion, realizado_por, observacion)
         VALUES (:id_estudiante, :cedula, :nombre, :carrera, :accion, :realizado_por, :observacion)'
    );
    $stmt->execute([
        ':id_estudiante' => $idEstudiante,
        ':cedula'        => $cedula,
        ':nombre'        => $nombre,
        ':carrera'       => $carrera,
        ':accion'        => $accion,
        ':realizado_por' => $usuario,
        ':observacion'   => $observacion !== '' ? $observacion : null,
    ]);
}
