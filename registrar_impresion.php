<?php
/**
 * Registra en la tabla `historico` cada vez que el profesor pulsa el ícono de imprimir.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../includes/auth.php';

header('Content-Type: application/json; charset=utf-8');

if (!profesorAutenticado()) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'No autorizado']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Método no permitido']);
    exit;
}

$entrada = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($entrada) || !verificarTokenCsrf($entrada['csrf_token'] ?? null)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Token CSRF inválido']);
    exit;
}

$tipo = (string) ($entrada['tipo'] ?? 'listado');
$idEstudiante = isset($entrada['id_estudiante']) ? (int) $entrada['id_estudiante'] : 0;

$pdo = obtenerConexion();

if ($tipo === 'individual' && $idEstudiante > 0) {
    $stmt = $pdo->prepare(
        'SELECT e.id_estudiante, e.cedula, e.nombre, c.nombre_carrera
         FROM estudiantes e
         INNER JOIN carreras c ON c.id_carrera = e.id_carrera
         WHERE e.id_estudiante = :id'
    );
    $stmt->execute([':id' => $idEstudiante]);
    $est = $stmt->fetch();

    if ($est) {
        registrarHistorico(
            $pdo,
            (int) $est['id_estudiante'],
            $est['cedula'],
            $est['nombre'],
            $est['nombre_carrera'],
            'IMPRESION',
            'Impresión de ficha individual del estudiante'
        );
    }
} else {
    $detalle = $tipo === 'historico'
        ? 'Impresión del reporte histórico de movimientos'
        : 'Impresión del listado general de estudiantes';

    registrarHistorico(
        $pdo,
        null,
        'REPORTE',
        'Listado / Reporte Académico',
        'Todas',
        'IMPRESION',
        $detalle
    );
}

echo json_encode(['ok' => true]);
