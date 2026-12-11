<?php
/**
 * Página de inicio: Acceso exclusivo para profesores mediante usuario y contraseña.
 */

declare(strict_types=1);

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';

if (profesorAutenticado()) {
    header('Location: dashboard.php');
    exit;
}

$error = '';
$usuarioIngresado = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verificarTokenCsrf($_POST['csrf_token'] ?? null)) {
        $error = 'Sesión de formulario inválida. Recargue la página e intente nuevamente.';
    } else {
        $usuarioIngresado = trim((string) ($_POST['usuario'] ?? ''));
        $contrasena = (string) ($_POST['contrasena'] ?? '');

        if ($usuarioIngresado === '' || $contrasena === '') {
            $error = 'Debe ingresar su nombre de usuario y contraseña.';
        } else {
            $pdo = obtenerConexion();
            $stmt = $pdo->prepare(
                'SELECT id_profesor, usuario, contrasena, nombre_completo
                 FROM profesores
                 WHERE usuario = :usuario
                 LIMIT 1'
            );
            $stmt->execute([':usuario' => $usuarioIngresado]);
            $profesor = $stmt->fetch();

            if ($profesor && password_verify($contrasena, $profesor['contrasena'])) {
                session_regenerate_id(true);
                $_SESSION['profesor_id'] = (int) $profesor['id_profesor'];
                $_SESSION['profesor_usuario'] = $profesor['usuario'];
                $_SESSION['profesor_nombre'] = $profesor['nombre_completo'];

                header('Location: dashboard.php');
                exit;
            }

            $error = 'Usuario o contraseña incorrectos. Acceso restringido a profesores.';
        }
    }
}

$csrfToken = obtenerTokenCsrf();
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Acceso Docente | Base de Datos UNEFA</title>
  <link rel="stylesheet" href="assets/css/styles.css">
</head>
<body class="login-page">
  <main class="login-card">
    <header class="login-header">
      <span class="login-badge">Acceso Exclusivo Profesor</span>
      <h1>UNEFA - Estudiantes</h1>
      <p>Sistema de Registro y Consulta Académica</p>
    </header>

    <section class="login-body">
      <?php if ($error !== ''): ?>
        <div class="alert alert-error" role="alert"><?= e($error) ?></div>
      <?php endif; ?>

      <form method="POST" action="index.php" autocomplete="off">
        <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">

        <div class="form-group">
          <label for="usuario">Nombre de usuario</label>
          <input
            type="text"
            id="usuario"
            name="usuario"
            class="form-control"
            value="<?= e($usuarioIngresado) ?>"
            placeholder="Ej: profesor"
            required
            autofocus
          >
        </div>

        <div class="form-group">
          <label for="contrasena">Contraseña</label>
          <input
            type="password"
            id="contrasena"
            name="contrasena"
            class="form-control"
            placeholder="Ingrese su contraseña"
            required
          >
        </div>

        <button type="submit" class="btn btn-primary btn-block">
          Ingresar a la Base de Datos
        </button>
      </form>
    </section>
  </main>
</body>
</html>
