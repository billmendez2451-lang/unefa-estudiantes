/**
 * Lógica del cliente para impresión (ícono de imprimir) y confirmaciones.
 */

(function () {
  'use strict';

  function obtenerCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') : '';
  }

  async function registrarImpresion(tipo, idEstudiante) {
    try {
      await fetch('registrar_impresion.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csrf_token: obtenerCsrfToken(),
          tipo: tipo || 'listado',
          id_estudiante: idEstudiante || null
        })
      });
    } catch (_err) {
      // No bloquear la impresión si falla el registro asíncrono
    }
  }

  // Botones generales de impresión (listado de estudiantes o histórico)
  document.querySelectorAll('[data-print-report]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      const tipo = btn.getAttribute('data-print-report') || 'listado';
      await registrarImpresion(tipo, null);
      window.print();
    });
  });

  // Botones de impresión de ficha individual
  document.querySelectorAll('[data-print-student]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      const id = btn.getAttribute('data-student-id');
      const cedula = btn.getAttribute('data-student-cedula') || '';
      const nombre = btn.getAttribute('data-student-nombre') || '';
      const carrera = btn.getAttribute('data-student-carrera') || '';
      const estado = btn.getAttribute('data-student-estado') || '';

      await registrarImpresion('individual', id);

      const ventana = window.open('', '_blank', 'width=720,height=520');
      if (!ventana) {
        window.print();
        return;
      }

      const fecha = new Date().toLocaleString('es-VE');
      ventana.document.write(
        '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">' +
        '<title>Ficha de Estudiante - UNEFA</title>' +
        '<style>' +
        'body{font-family:Segoe UI,Arial,sans-serif;padding:36px;color:#111;}' +
        '.header{text-align:center;border-bottom:2px solid #0b2d5b;padding-bottom:12px;margin-bottom:24px;}' +
        '.header h1{margin:0;font-size:20px;color:#0b2d5b;}' +
        '.header p{margin:4px 0 0;font-size:13px;color:#555;}' +
        'table{width:100%;border-collapse:collapse;margin-top:10px;}' +
        'th,td{border:1px solid #cbd5e1;padding:10px 14px;text-align:left;font-size:14px;}' +
        'th{background:#f1f5f9;width:32%;color:#0b2d5b;}' +
        '.footer{margin-top:36px;font-size:12px;color:#64748b;text-align:right;}' +
        '</style></head><body>' +
        '<div class="header">' +
        '<h1>Universidad Nacional Experimental Politécnica de la Fuerza Armada (UNEFA)</h1>' +
        '<p>Constancia de Registro Estudiantil</p>' +
        '</div>' +
        '<table>' +
        '<tr><th>Cédula</th><td>' + escaparHtml(cedula) + '</td></tr>' +
        '<tr><th>Nombre</th><td>' + escaparHtml(nombre) + '</td></tr>' +
        '<tr><th>Carrera</th><td>' + escaparHtml(carrera) + '</td></tr>' +
        '<tr><th>Estado</th><td>' + escaparHtml(estado) + '</td></tr>' +
        '</table>' +
        '<div class="footer">Emitido el: ' + escaparHtml(fecha) + '</div>' +
        '</body></html>'
      );
      ventana.document.close();
      ventana.focus();
      ventana.print();
    });
  });

  function escaparHtml(texto) {
    return String(texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Confirmación al eliminar estudiante
  document.querySelectorAll('form[data-confirm-delete]').forEach(function (form) {
    form.addEventListener('submit', function (event) {
      const nombre = form.getAttribute('data-confirm-delete') || 'este estudiante';
      if (!window.confirm('¿Está seguro de eliminar a ' + nombre + '? Esta acción quedará registrada en el histórico.')) {
        event.preventDefault();
      }
    });
  });
})();
