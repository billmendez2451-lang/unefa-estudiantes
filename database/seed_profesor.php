<?php
/**
 * Script de inicialización para crear el usuario profesor por defecto
 * si todavía no existe en la tabla `profesores`.
 *
 * Usuario por defecto: profesor
 * Contraseña por defecto: unefa2026
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

$pdo = obtenerConexion();

$usuario = 'profesor';
$contrasenaPlana = 'unefa2026';
$nombreCompleto = 'Profesor UNEFA';

$stmt = $pdo->prepare('SELECT id_profesor FROM profesores WHERE usuario = :usuario');
$stmt->execute([':usuario' => $usuario]);

if (!$stmt->fetch()) {
    $hash = password_hash($contrasenaPlana, PASSWORD_DEFAULT);
    $insert = $pdo->prepare(
        'INSERT INTO profesores (usuario, contrasena, nombre_completo)
         VALUES (:usuario, :contrasena, :nombre_completo)'
    );
    $insert->execute([
        ':usuario'         => $usuario,
        ':contrasena'      => $hash,
        ':nombre_completo' => $nombreCompleto,
    ]);
    echo "Profesor creado correctamente (usuario: {$usuario}).\n";
} else {
    echo "El usuario profesor ya existe.\n";
}
