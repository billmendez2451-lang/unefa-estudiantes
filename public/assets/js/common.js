/**
 * Utilidades compartidas para la interfaz estática en Netlify.
 */

window.UnefaApp = (function () {
  'use strict';

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatFecha(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return String(isoString);
    return date.toLocaleString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !url.includes('auth-login') && !url.includes('auth-me')) {
      window.location.href = 'index.html';
      throw new Error('Sesión expirada');
    }
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || 'Error en la solicitud');
    }
    return data;
  }

  async function requireProfesorSession() {
    try {
      const res = await fetch('/api/auth-me', { credentials: 'same-origin' });
      if (!res.ok) {
        window.location.href = 'index.html';
        return null;
      }
      const data = await res.json();
      const pill = document.getElementById('profesor-pill');
      if (pill && data.profesor) {
        pill.textContent = `Prof. ${data.profesor.nombre || data.profesor.usuario}`;
      }
      return data.profesor;
    } catch {
      window.location.href = 'index.html';
      return null;
    }
  }

  function bindLogout() {
    const btn = document.getElementById('btn-logout');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      await fetch('/api/auth-logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
      window.location.href = 'index.html';
    });
  }

  async function registrarImpresion(tipo, idEstudiante = null) {
    try {
      await apiFetch('/api/impresion', {
        method: 'POST',
        body: JSON.stringify({ tipo, id_estudiante: idEstudiante }),
      });
    } catch {
      // No bloquear la impresión si falla el registro remoto
    }
  }

  function imprimirFichaIndividual(est) {
    registrarImpresion('individual', est.id_estudiante);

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
      `<tr><th>Cédula</th><td>${escapeHtml(est.cedula)}</td></tr>` +
      `<tr><th>Nombre</th><td>${escapeHtml(est.nombre)}</td></tr>` +
      `<tr><th>Carrera</th><td>${escapeHtml(est.nombre_carrera)}</td></tr>` +
      `<tr><th>Estado</th><td>${escapeHtml(est.estado)}</td></tr>` +
      '</table>' +
      `<div class="footer">Emitido el: ${escapeHtml(fecha)}</div>` +
      '</body></html>'
    );
    ventana.document.close();
    ventana.focus();
    ventana.print();
  }

  return {
    escapeHtml,
    formatFecha,
    apiFetch,
    requireProfesorSession,
    bindLogout,
    registrarImpresion,
    imprimirFichaIndividual,
  };
})();
