<?php
/**
 * Componentes compartidos de interfaz (cabecera, navegación e ícono de imprimir).
 */

declare(strict_types=1);

function iconoImprimirSvg(): string
{
    return '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        . '<polyline points="6 9 6 2 18 2 18 9"></polyline>'
        . '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>'
        . '<rect x="6" y="14" width="12" height="8"></rect>'
        . '</svg>';
}

function renderizarCabecera(string $tituloPagina, string $paginaActiva): void
{
    $nombreProfesor = $_SESSION['profesor_nombre'] ?? ($_SESSION['profesor_usuario'] ?? 'Profesor');
    $csrfToken = obtenerTokenCsrf();
    ?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="csrf-token" content="<?= e($csrfToken) ?>">
  <title><?= e($tituloPagina) ?> | UNEFA</title>
  <link rel="stylesheet" href="assets/css/styles.css">
</head>
<body>
  <header class="topbar no-print">
    <div class="topbar-inner">
      <div class="brand">
        <span class="brand-title">UNEFA - Base de Datos Estudiantil</span>
        <span class="brand-subtitle">7ma Etapa de Diseño · Control Académico</span>
      </div>

      <nav class="nav-links" aria-label="Navegación principal">
        <a href="dashboard.php" class="nav-link <?= $paginaActiva === 'estudiantes' ? 'active' : '' ?>">Estudiantes</a>
        <a href="historico.php" class="nav-link <?= $paginaActiva === 'historico' ? 'active' : '' ?>">Consultar Histórico</a>
        <span class="user-pill">Prof. <?= e($nombreProfesor) ?></span>
        <a href="logout.php" class="nav-link nav-logout">Cerrar sesión</a>
      </nav>
    </div>
  </header>
  <main class="container">
    <?php
}

function renderizarPie(): void
{
    ?>
  </main>
  <script src="assets/js/app.js"></script>
</body>
</html>
    <?php
}
