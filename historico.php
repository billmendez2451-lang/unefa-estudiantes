<?php
/**
 * Módulo "Consultar el histórico": muestra e imprime el historial de movimientos en la base de datos.
 */

declare(strict_types=1);

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/layout.php';

requerirProfesor();

$pdo = obtenerConexion();

$carreras = $pdo->query('SELECT nombre_carrera FROM carreras ORDER BY id_carrera ASC')->fetchAll();
$accionesValidas = ['REGISTRO', 'MODIFICACION', 'ELIMINACION', 'CONSULTA', 'IMPRESION'];

$buscar = trim((string) ($_GET['buscar'] ?? ''));
$accion = (string) ($_GET['accion'] ?? '');
$carrera = trim((string) ($_GET['carrera'] ?? ''));
$fechaDesde = trim((string) ($_GET['desde'] ?? ''));
$fechaHasta = trim((string) ($_GET['hasta'] ?? ''));

$condiciones = [];
$parametros = [];

if ($buscar !== '') {
    $condiciones[] = '(cedula LIKE :buscar_cedula OR nombre LIKE :buscar_nombre)';
    $parametros[':buscar_cedula'] = '%' . $buscar . '%';
    $parametros[':buscar_nombre'] = '%' . $buscar . '%';
}

if ($accion !== '' && in_array($accion, $accionesValidas, true)) {
    $condiciones[] = 'accion = :accion';
    $parametros[':accion'] = $accion;
}

if ($carrera !== '') {
    $condiciones[] = 'carrera = :carrera';
    $parametros[':carrera'] = $carrera;
}

if ($fechaDesde !== '') {
    $condiciones[] = 'DATE(fecha_hora) >= :desde';
    $parametros[':desde'] = $fechaDesde;
}

if ($fechaHasta !== '') {
    $condiciones[] = 'DATE(fecha_hora) <= :hasta';
    $parametros[':hasta'] = $fechaHasta;
}

$sql = 'SELECT id_historico, cedula, nombre, carrera, accion, realizado_por, observacion, fecha_hora
        FROM historico';

if ($condiciones !== []) {
    $sql .= ' WHERE ' . implode(' AND ', $condiciones);
}

$sql .= ' ORDER BY fecha_hora DESC, id_historico DESC LIMIT 300';

$stmt = $pdo->prepare($sql);
$stmt->execute($parametros);
$registros = $stmt->fetchAll();

renderizarCabecera('Consultar Histórico', 'historico');
?>

<section class="card">
  <div class="print-only-header">
    <h1>Universidad Nacional Experimental Politécnica de la Fuerza Armada (UNEFA)</h1>
    <p>Reporte Histórico de Movimientos · Fecha de impresión: <?= date('d/m/Y H:i') ?></p>
  </div>

  <div class="card-header no-print">
    <h2>Histórico de Estudiantes y Operaciones (<?= count($registros) ?>)</h2>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <a href="dashboard.php" class="btn btn-secondary">Volver a Estudiantes</a>
      <button type="button" class="btn btn-print" data-print-report="historico" title="Imprimir reporte histórico">
        <?= iconoImprimirSvg() ?>
        <span>Imprimir Histórico</span>
      </button>
    </div>
  </div>

  <form method="GET" action="historico.php" class="filter-bar no-print">
    <div class="form-group">
      <label for="buscar">Cédula o Nombre</label>
      <input type="text" id="buscar" name="buscar" class="form-control" placeholder="Buscar..." value="<?= e($buscar) ?>">
    </div>

    <div class="form-group">
      <label for="accion">Acción</label>
      <select id="accion" name="accion" class="form-control">
        <option value="">Todas</option>
        <?php foreach ($accionesValidas as $act): ?>
          <option value="<?= e($act) ?>" <?= $accion === $act ? 'selected' : '' ?>><?= e($act) ?></option>
        <?php endforeach; ?>
      </select>
    </div>

    <div class="form-group">
      <label for="carrera">Carrera</label>
      <select id="carrera" name="carrera" class="form-control">
        <option value="">Todas</option>
        <?php foreach ($carreras as $c): ?>
          <option value="<?= e($c['nombre_carrera']) ?>" <?= $carrera === $c['nombre_carrera'] ? 'selected' : '' ?>>
            <?= e($c['nombre_carrera']) ?>
          </option>
        <?php endforeach; ?>
      </select>
    </div>

    <div class="form-group">
      <label for="desde">Desde</label>
      <input type="date" id="desde" name="desde" class="form-control" value="<?= e($fechaDesde) ?>">
    </div>

    <div class="form-group">
      <label for="hasta">Hasta</label>
      <input type="date" id="hasta" name="hasta" class="form-control" value="<?= e($fechaHasta) ?>">
    </div>

    <button type="submit" class="btn btn-primary">Filtrar</button>
    <?php if ($buscar !== '' || $accion !== '' || $carrera !== '' || $fechaDesde !== '' || $fechaHasta !== ''): ?>
      <a href="historico.php" class="btn btn-secondary">Limpiar</a>
    <?php endif; ?>
  </form>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Fecha y Hora</th>
          <th>Acción</th>
          <th>Cédula</th>
          <th>Nombre</th>
          <th>Carrera</th>
          <th>Profesor</th>
          <th>Observación</th>
        </tr>
      </thead>
      <tbody>
        <?php if ($registros === []): ?>
          <tr>
            <td colspan="7" style="text-align:center; color:#64748b; padding:24px;">
              Aún no hay movimientos registrados con estos criterios.
            </td>
          </tr>
        <?php else: ?>
          <?php foreach ($registros as $reg): ?>
            <?php $claseBadge = 'badge-' . strtolower((string) $reg['accion']); ?>
            <tr>
              <td><?= e(date('d/m/Y H:i:s', strtotime((string) $reg['fecha_hora']))) ?></td>
              <td><span class="badge <?= e($claseBadge) ?>"><?= e($reg['accion']) ?></span></td>
              <td><strong><?= e($reg['cedula']) ?></strong></td>
              <td><?= e($reg['nombre']) ?></td>
              <td><?= e($reg['carrera']) ?></td>
              <td><?= e($reg['realizado_por']) ?></td>
              <td><?= e($reg['observacion'] ?? '') ?></td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</section>

<?php
renderizarPie();
