<?php
/**
 * Panel principal del profesor: registro, consulta, edición, eliminación e impresión de estudiantes.
 */

declare(strict_types=1);

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/layout.php';

requerirProfesor();

$pdo = obtenerConexion();
$mensajeExito = '';
$mensajeError = '';

// Cargar catálogo de carreras
$carreras = $pdo->query('SELECT id_carrera, nombre_carrera FROM carreras ORDER BY id_carrera ASC')->fetchAll();
$mapaCarreras = [];
foreach ($carreras as $c) {
    $mapaCarreras[(int) $c['id_carrera']] = $c['nombre_carrera'];
}

// Procesar acciones POST (registrar, editar, eliminar)
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verificarTokenCsrf($_POST['csrf_token'] ?? null)) {
        $mensajeError = 'Token de seguridad inválido. Recargue la página e intente nuevamente.';
    } else {
        $accion = (string) ($_POST['accion'] ?? '');

        if ($accion === 'crear' || $accion === 'actualizar') {
            $idEstudiante = (int) ($_POST['id_estudiante'] ?? 0);
            $cedula = trim((string) ($_POST['cedula'] ?? ''));
            $nombre = trim((string) ($_POST['nombre'] ?? ''));
            $idCarrera = (int) ($_POST['id_carrera'] ?? 0);
            $estado = (string) ($_POST['estado'] ?? 'Activo');

            if ($cedula === '' || $nombre === '' || !isset($mapaCarreras[$idCarrera])) {
                $mensajeError = 'Complete todos los campos obligatorios: Cédula, Nombre y Carrera.';
            } elseif (!in_array($estado, ['Activo', 'Inactivo'], true)) {
                $mensajeError = 'Estado inválido.';
            } else {
                $nombreCarrera = $mapaCarreras[$idCarrera];

                try {
                    if ($accion === 'crear') {
                        $stmt = $pdo->prepare(
                            'INSERT INTO estudiantes (cedula, nombre, id_carrera)
                             VALUES (:cedula, :nombre, :id_carrera)'
                        );
                        $stmt->execute([
                            ':cedula'     => $cedula,
                            ':nombre'     => $nombre,
                            ':id_carrera' => $idCarrera,
                        ]);
                        $nuevoId = (int) $pdo->lastInsertId();

                        registrarHistorico(
                            $pdo,
                            $nuevoId,
                            $cedula,
                            $nombre,
                            $nombreCarrera,
                            'REGISTRO',
                            'Registro inicial del estudiante'
                        );
                        $mensajeExito = "Estudiante {$nombre} ({$cedula}) registrado correctamente.";
                    } else {
                        $stmt = $pdo->prepare(
                            'UPDATE estudiantes
                             SET cedula = :cedula, nombre = :nombre, id_carrera = :id_carrera, estado = :estado
                             WHERE id_estudiante = :id'
                        );
                        $stmt->execute([
                            ':cedula'     => $cedula,
                            ':nombre'     => $nombre,
                            ':id_carrera' => $idCarrera,
                            ':estado'     => $estado,
                            ':id'         => $idEstudiante,
                        ]);

                        registrarHistorico(
                            $pdo,
                            $idEstudiante,
                            $cedula,
                            $nombre,
                            $nombreCarrera,
                            'MODIFICACION',
                            "Actualización de datos (Estado: {$estado})"
                        );
                        $mensajeExito = "Datos de {$nombre} actualizados correctamente.";
                    }
                } catch (PDOException $e) {
                    if ((string) $e->getCode() === '23000') {
                        $mensajeError = "Ya existe un estudiante registrado con la cédula {$cedula}.";
                    } else {
                        $mensajeError = 'Ocurrió un error al guardar el estudiante en la base de datos.';
                    }
                }
            }
        } elseif ($accion === 'eliminar') {
            $idEstudiante = (int) ($_POST['id_estudiante'] ?? 0);
            $stmt = $pdo->prepare(
                'SELECT e.id_estudiante, e.cedula, e.nombre, c.nombre_carrera
                 FROM estudiantes e
                 INNER JOIN carreras c ON c.id_carrera = e.id_carrera
                 WHERE e.id_estudiante = :id'
            );
            $stmt->execute([':id' => $idEstudiante]);
            $est = $stmt->fetch();

            if ($est) {
                $del = $pdo->prepare('DELETE FROM estudiantes WHERE id_estudiante = :id');
                $del->execute([':id' => $idEstudiante]);

                registrarHistorico(
                    $pdo,
                    null,
                    $est['cedula'],
                    $est['nombre'],
                    $est['nombre_carrera'],
                    'ELIMINACION',
                    'Registro eliminado por el profesor'
                );
                $mensajeExito = "Estudiante {$est['nombre']} eliminado del listado (guardado en el histórico).";
            } else {
                $mensajeError = 'El estudiante seleccionado no existe.';
            }
        }
    }
}

// Cargar estudiante en edición si se solicitó ?editar=ID
$estudianteEditar = null;
if (isset($_GET['editar']) && ctype_digit((string) $_GET['editar'])) {
    $stmt = $pdo->prepare(
        'SELECT id_estudiante, cedula, nombre, id_carrera, estado
         FROM estudiantes
         WHERE id_estudiante = :id'
    );
    $stmt->execute([':id' => (int) $_GET['editar']]);
    $estudianteEditar = $stmt->fetch() ?: null;
}

// Filtros de consulta
$busqueda = trim((string) ($_GET['buscar'] ?? ''));
$filtroCarrera = isset($_GET['carrera']) && ctype_digit((string) $_GET['carrera']) ? (int) $_GET['carrera'] : 0;

$condiciones = [];
$parametros = [];

if ($busqueda !== '') {
    $condiciones[] = '(e.cedula LIKE :busqueda_cedula OR e.nombre LIKE :busqueda_nombre)';
    $parametros[':busqueda_cedula'] = '%' . $busqueda . '%';
    $parametros[':busqueda_nombre'] = '%' . $busqueda . '%';
}

if ($filtroCarrera > 0) {
    $condiciones[] = 'e.id_carrera = :id_carrera';
    $parametros[':id_carrera'] = $filtroCarrera;
}

$sqlListado = 'SELECT e.id_estudiante, e.cedula, e.nombre, e.id_carrera, e.estado, e.fecha_registro, c.nombre_carrera
               FROM estudiantes e
               INNER JOIN carreras c ON c.id_carrera = e.id_carrera';

if ($condiciones !== []) {
    $sqlListado .= ' WHERE ' . implode(' AND ', $condiciones);
}
$sqlListado .= ' ORDER BY e.fecha_registro DESC, e.id_estudiante DESC';

$stmtListado = $pdo->prepare($sqlListado);
$stmtListado->execute($parametros);
$estudiantes = $stmtListado->fetchAll();

// Registrar consulta explícita en el histórico cuando el profesor presiona Buscar
if (isset($_GET['consultar']) && ($busqueda !== '' || $filtroCarrera > 0)) {
    $carreraTexto = $filtroCarrera > 0 && isset($mapaCarreras[$filtroCarrera])
        ? $mapaCarreras[$filtroCarrera]
        : 'Todas';
    $criterio = $busqueda !== '' ? $busqueda : 'Filtro por carrera';
    registrarHistorico(
        $pdo,
        null,
        $busqueda !== '' ? $busqueda : 'CONSULTA',
        'Consulta de estudiantes (' . count($estudiantes) . ' resultado/s)',
        $carreraTexto,
        'CONSULTA',
        'Criterio buscado: ' . $criterio
    );
}

// Conteo por carrera
$conteoPorCarrera = $pdo->query(
    'SELECT c.nombre_carrera, COUNT(e.id_estudiante) AS total
     FROM carreras c
     LEFT JOIN estudiantes e ON e.id_carrera = c.id_carrera
     GROUP BY c.id_carrera, c.nombre_carrera
     ORDER BY c.id_carrera ASC'
)->fetchAll();

$csrfToken = obtenerTokenCsrf();
renderizarCabecera('Gestión de Estudiantes', 'estudiantes');
?>

<section class="stats-grid no-print" aria-label="Resumen por carrera">
  <?php foreach ($conteoPorCarrera as $stat): ?>
    <div class="stat-box">
      <div class="stat-label"><?= e($stat['nombre_carrera']) ?></div>
      <div class="stat-value"><?= (int) $stat['total'] ?></div>
    </div>
  <?php endforeach; ?>
</section>

<?php if ($mensajeExito !== ''): ?>
  <div class="alert alert-success no-print" role="status"><?= e($mensajeExito) ?></div>
<?php endif; ?>

<?php if ($mensajeError !== ''): ?>
  <div class="alert alert-error no-print" role="alert"><?= e($mensajeError) ?></div>
<?php endif; ?>

<div class="grid-layout">
  <!-- Formulario de registro / edición -->
  <section class="card form-panel no-print">
    <div class="card-header">
      <h2><?= $estudianteEditar ? 'Editar Estudiante' : 'Registrar Estudiante' ?></h2>
    </div>

    <form method="POST" action="dashboard.php">
      <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
      <input type="hidden" name="accion" value="<?= $estudianteEditar ? 'actualizar' : 'crear' ?>">
      <?php if ($estudianteEditar): ?>
        <input type="hidden" name="id_estudiante" value="<?= (int) $estudianteEditar['id_estudiante'] ?>">
      <?php endif; ?>

      <div class="form-group">
        <label for="id_carrera">Carrera</label>
        <select id="id_carrera" name="id_carrera" class="form-control" required>
          <option value="">-- Seleccione una carrera --</option>
          <?php foreach ($carreras as $carrera): ?>
            <?php
              $seleccionado = $estudianteEditar
                  ? ((int) $estudianteEditar['id_carrera'] === (int) $carrera['id_carrera'])
                  : false;
            ?>
            <option value="<?= (int) $carrera['id_carrera'] ?>" <?= $seleccionado ? 'selected' : '' ?>>
              <?= e($carrera['nombre_carrera']) ?>
            </option>
          <?php endforeach; ?>
        </select>
      </div>

      <div class="form-group">
        <label for="cedula">Cédula</label>
        <input
          type="text"
          id="cedula"
          name="cedula"
          class="form-control"
          placeholder="Ej: V-28123456"
          value="<?= e($estudianteEditar['cedula'] ?? '') ?>"
          required
        >
      </div>

      <div class="form-group">
        <label for="nombre">Nombre completo</label>
        <input
          type="text"
          id="nombre"
          name="nombre"
          class="form-control"
          placeholder="Ej: María Pérez"
          value="<?= e($estudianteEditar['nombre'] ?? '') ?>"
          required
        >
      </div>

      <?php if ($estudianteEditar): ?>
        <div class="form-group">
          <label for="estado">Estado</label>
          <select id="estado" name="estado" class="form-control">
            <option value="Activo" <?= ($estudianteEditar['estado'] === 'Activo') ? 'selected' : '' ?>>Activo</option>
            <option value="Inactivo" <?= ($estudianteEditar['estado'] === 'Inactivo') ? 'selected' : '' ?>>Inactivo</option>
          </select>
        </div>
      <?php endif; ?>

      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="submit" class="btn btn-primary" style="flex:1;">
          <?= $estudianteEditar ? 'Guardar Cambios' : 'Guardar Estudiante' ?>
        </button>
        <?php if ($estudianteEditar): ?>
          <a href="dashboard.php" class="btn btn-secondary">Cancelar</a>
        <?php endif; ?>
      </div>
    </form>
  </section>

  <!-- Listado y consulta de estudiantes -->
  <section class="card">
    <div class="print-only-header">
      <h1>Universidad Nacional Experimental Politécnica de la Fuerza Armada (UNEFA)</h1>
      <p>Listado Oficial de Estudiantes Registrados · Fecha de impresión: <?= date('d/m/Y H:i') ?></p>
    </div>

    <div class="card-header no-print">
      <h2>Estudiantes Registrados (<?= count($estudiantes) ?>)</h2>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <a href="historico.php" class="btn btn-secondary">Consultar Histórico</a>
        <button type="button" class="btn btn-print" data-print-report="listado" title="Imprimir listado de estudiantes">
          <?= iconoImprimirSvg() ?>
          <span>Imprimir</span>
        </button>
      </div>
    </div>

    <form method="GET" action="dashboard.php" class="filter-bar no-print">
      <input type="hidden" name="consultar" value="1">
      <div class="form-group">
        <label for="buscar">Buscar por Cédula o Nombre</label>
        <input
          type="text"
          id="buscar"
          name="buscar"
          class="form-control"
          placeholder="Cédula o nombre..."
          value="<?= e($busqueda) ?>"
        >
      </div>

      <div class="form-group">
        <label for="carrera">Filtrar por Carrera</label>
        <select id="carrera" name="carrera" class="form-control">
          <option value="0">Todas las carreras</option>
          <?php foreach ($carreras as $carrera): ?>
            <option value="<?= (int) $carrera['id_carrera'] ?>" <?= $filtroCarrera === (int) $carrera['id_carrera'] ? 'selected' : '' ?>>
              <?= e($carrera['nombre_carrera']) ?>
            </option>
          <?php endforeach; ?>
        </select>
      </div>

      <button type="submit" class="btn btn-primary">Consultar</button>
      <?php if ($busqueda !== '' || $filtroCarrera > 0): ?>
        <a href="dashboard.php" class="btn btn-secondary">Limpiar</a>
      <?php endif; ?>
    </form>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Cédula</th>
            <th>Nombre</th>
            <th>Carrera</th>
            <th>Estado</th>
            <th>Fecha Registro</th>
            <th class="actions-col">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <?php if ($estudiantes === []): ?>
            <tr>
              <td colspan="6" style="text-align:center; color:#64748b; padding:24px;">
                No hay estudiantes registrados con los filtros seleccionados.
              </td>
            </tr>
          <?php else: ?>
            <?php foreach ($estudiantes as $est): ?>
              <tr>
                <td><strong><?= e($est['cedula']) ?></strong></td>
                <td><?= e($est['nombre']) ?></td>
                <td><?= e($est['nombre_carrera']) ?></td>
                <td>
                  <span class="badge <?= $est['estado'] === 'Activo' ? 'badge-activo' : 'badge-inactivo' ?>">
                    <?= e($est['estado']) ?>
                  </span>
                </td>
                <td><?= e(date('d/m/Y H:i', strtotime((string) $est['fecha_registro']))) ?></td>
                <td class="actions-cell">
                  <button
                    type="button"
                    class="btn btn-sm btn-print"
                    title="Imprimir ficha de <?= e($est['nombre']) ?>"
                    data-print-student="1"
                    data-student-id="<?= (int) $est['id_estudiante'] ?>"
                    data-student-cedula="<?= e($est['cedula']) ?>"
                    data-student-nombre="<?= e($est['nombre']) ?>"
                    data-student-carrera="<?= e($est['nombre_carrera']) ?>"
                    data-student-estado="<?= e($est['estado']) ?>"
                  >
                    <?= iconoImprimirSvg() ?>
                  </button>

                  <a
                    href="dashboard.php?editar=<?= (int) $est['id_estudiante'] ?>"
                    class="btn btn-sm btn-edit"
                  >Editar</a>

                  <form
                    method="POST"
                    action="dashboard.php"
                    data-confirm-delete="<?= e($est['nombre']) ?>"
                    style="display:inline;"
                  >
                    <input type="hidden" name="csrf_token" value="<?= e($csrfToken) ?>">
                    <input type="hidden" name="accion" value="eliminar">
                    <input type="hidden" name="id_estudiante" value="<?= (int) $est['id_estudiante'] ?>">
                    <button type="submit" class="btn btn-sm btn-danger">Eliminar</button>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          <?php endif; ?>
        </tbody>
      </table>
    </div>
  </section>
</div>

<?php
renderizarPie();
