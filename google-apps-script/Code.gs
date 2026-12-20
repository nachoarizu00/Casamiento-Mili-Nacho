/**
 * Recibe las confirmaciones y los regalos de la invitación y los guarda en esta planilla.
 * Se pega en Extensiones > Apps Script de la Google Sheet (ver README.md).
 *
 * Pestañas que crea solas:
 *   - Confirmaciones   (RSVP)
 *   - Regalos          (una fila por regalo, con estado, comprobante y casilla "Agradecido")
 *   - Detalle regalos  (una fila por experiencia regalada)
 * Los comprobantes se guardan en una carpeta de tu Google Drive.
 */
const SHEET_NAME = 'Confirmaciones';
const SHEET_REGALOS = 'Regalos';
const SHEET_DETALLE = 'Detalle regalos';
const FOLDER_NAME = 'Comprobantes - Casamiento Mili y Nacho';
// Solo si el script NO se creó desde la planilla (Extensiones > Apps Script):
// pegá acá el ID de la planilla (lo que va entre /d/ y /edit en su URL).
const SPREADSHEET_ID = '';

const HEADERS = ['Fecha', 'Nombre', 'Asiste', 'Restricciones alimentarias', 'Acompañantes', 'Restricciones acompañantes', 'Cantidad total', 'Menores (4-18)', 'Restricciones menores', 'Cantidad menores'];
const HEADERS_REGALOS = ['Fecha', 'ID', 'Nombre', 'Tipo', 'Con quién', 'Dedicatoria', 'Regalos', 'Total (USD)', 'Moneda', 'Monto a transferir', 'Tipo de cambio', 'Método de pago', 'Estado', 'Comprobante', 'Agradecido'];
const HEADERS_DETALLE = ['Fecha', 'ID regalo', 'Nombre', 'Destino', 'Experiencia', 'USD', 'ID experiencia'];
const MAX_COMPROBANTE_CHARS = 9000000; // ~6,5 MB en base64
const MIME_COMPROBANTE = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.website) return json({ ok: true }); // honeypot anti-spam
    if (d.accion === 'regalo') return json(guardarRegalo_(d));
    if (d.accion === 'comprobante') return json(guardarComprobante_(d));
    return json(guardarRsvp_(d));
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------------------- Confirmaciones ---------------------------- */

function guardarRsvp_(d) {
  if (!d.nombre || !d.asiste) return { ok: false, error: 'Faltan datos' };

  const sheet = hoja_(SHEET_NAME, HEADERS);
  const asiste = d.asiste === 'si';
  const extras = asiste && Array.isArray(d.acompanantes)
    ? d.acompanantes.filter(x => x && String(x.nombre || '').trim()).slice(0, 5)
    : [];
  const nombres = extras.map(x => String(x.nombre).trim()).join(', ');
  const restrExtras = extras
    .filter(x => String(x.restricciones || '').trim())
    .map(x => String(x.nombre).trim() + ': ' + String(x.restricciones).trim())
    .join('; ');
  const menores = asiste && Array.isArray(d.menores)
    ? d.menores.filter(x => x && String(x.nombre || '').trim()).slice(0, 8)
    : [];
  const menoresTxt = menores
    .map(x => String(x.nombre).trim() + (String(x.edad || '').trim() ? ' (' + String(x.edad).trim() + ')' : ''))
    .join(', ');
  const restrMenores = menores
    .filter(x => String(x.restricciones || '').trim())
    .map(x => String(x.nombre).trim() + ': ' + String(x.restricciones).trim())
    .join('; ');

  sheet.appendRow([
    new Date(),
    seguro_(String(d.nombre).trim()),
    asiste ? 'Sí' : 'No',
    asiste ? seguro_(String(d.restricciones || '').trim()) : '',
    seguro_(nombres),
    seguro_(restrExtras),
    asiste ? 1 + extras.length + menores.length : 0,
    seguro_(menoresTxt),
    seguro_(restrMenores),
    menores.length,
  ]);
  return { ok: true };
}

/* -------------------------------- Regalos -------------------------------- */

function guardarRegalo_(d) {
  const id = String(d.id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return { ok: false, error: 'ID de regalo inválido' };
  if (!d.nombre || !String(d.nombre).trim()) return { ok: false, error: 'Falta el nombre' };
  const items = Array.isArray(d.items)
    ? d.items.filter(x => x && x.nombre && Number(x.usd) > 0).slice(0, 40)
    : [];
  if (!items.length) return { ok: false, error: 'No hay regalos' };

  const sheet = hoja_(SHEET_REGALOS, HEADERS_REGALOS);
  if (buscarFila_(sheet, id) > 0) return { ok: true, duplicado: true }; // reintento: no duplica

  const ahora = new Date();
  const totalUsd = items.reduce((s, x) => s + Number(x.usd), 0);
  const metodo = d.metodo === 'mercadopago' ? 'Mercado Pago' : 'Transferencia bancaria';
  const moneda = d.moneda === 'ARS' ? 'ARS' : 'USD';
  sheet.appendRow([
    ahora,
    id,
    seguro_(String(d.nombre).trim()),
    d.tipo === 'compartido' ? 'Compartido' : 'Solo',
    seguro_(String(d.participantes || '').trim()),
    seguro_(String(d.dedicatoria || '').trim()),
    seguro_(items.map(x => String(x.nombre) + ' (USD ' + Number(x.usd) + ')').join('\n')),
    totalUsd,
    moneda,
    Number(d.montoMoneda) || totalUsd,
    Number(d.tc) || '',
    metodo,
    'Esperando comprobante',
    '',
    false,
  ]);
  const fila = sheet.getLastRow();
  sheet.getRange(fila, HEADERS_REGALOS.length).insertCheckboxes();
  sheet.getRange(fila, 7).setWrap(true);

  const detalle = hoja_(SHEET_DETALLE, HEADERS_DETALLE);
  items.forEach(x => detalle.appendRow([
    ahora, id, seguro_(String(d.nombre).trim()), seguro_(String(x.destino || '')),
    seguro_(String(x.nombre)), Number(x.usd), seguro_(String(x.id || '')),
  ]));
  return { ok: true };
}

function guardarComprobante_(d) {
  const id = String(d.id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return { ok: false, error: 'ID de regalo inválido' };
  const ext = MIME_COMPROBANTE[d.mime];
  if (!ext) return { ok: false, error: 'Formato no permitido (usá JPG, PNG o PDF)' };
  if (typeof d.data !== 'string' || !d.data || d.data.length > MAX_COMPROBANTE_CHARS) {
    return { ok: false, error: 'Archivo vacío o demasiado pesado' };
  }

  const sheet = hoja_(SHEET_REGALOS, HEADERS_REGALOS);
  const fila = buscarFila_(sheet, id);
  if (fila < 0) return { ok: false, error: 'No encontramos ese regalo' };
  const celda = sheet.getRange(fila, 14);
  const previos = String(celda.getValue() || '').split('\n').filter(Boolean);
  if (previos.length >= 3) return { ok: false, error: 'Ya hay 3 comprobantes para este regalo' };

  const nombre = String(sheet.getRange(fila, 3).getValue() || 'regalo').replace(/[^\wÀ-ÿ .-]/g, '').trim();
  const blob = Utilities.newBlob(Utilities.base64Decode(d.data), d.mime, nombre + ' - ' + id.slice(0, 8) + '.' + ext);
  const archivo = carpeta_().createFile(blob);
  previos.push(archivo.getUrl());
  celda.setValue(previos.join('\n'));
  sheet.getRange(fila, 13).setValue('Comprobante recibido');
  return { ok: true };
}

/* -------------------------------- Utilidades ------------------------------- */

function getSpreadsheet() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('El script no está conectado a una planilla. Completá SPREADSHEET_ID.');
  return ss;
}

// Devuelve la pestaña (la crea si no existe) con los encabezados al día.
function hoja_(nombre, headers) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getRange(1, headers.length).getValue() === '') {
    // planilla creada con una versión anterior del script: completa los encabezados nuevos
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  }
  return sheet;
}

// Fila (1-based) del regalo con ese ID en la columna B, o -1.
function buscarFila_(sheet, id) {
  const ultima = sheet.getLastRow();
  if (ultima < 2) return -1;
  const ids = sheet.getRange(2, 2, ultima - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return -1;
}

function carpeta_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

// Evita que un texto escrito por un invitado se interprete como fórmula de la planilla.
function seguro_(v) {
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Abrir la URL /exec en el navegador: responde "ok" si todo está bien desplegado.
function doGet() {
  return json({ ok: true, mensaje: 'Funciona. Las confirmaciones y los regalos se envían por POST.' });
}

/* ---------------------------------- Pruebas --------------------------------- */

/**
 * PRUEBA 1 (confirmaciones): elegí "probar" en el menú de funciones y tocá Ejecutar.
 * Pide permisos si faltan, escribe una fila de prueba y muestra el error real en "Registro de ejecución".
 */
function probar() {
  const r = doPost({ postData: { contents: JSON.stringify({
    nombre: 'PRUEBA Borrar', asiste: 'si', restricciones: 'ninguna',
    acompanantes: [{ nombre: 'Acompañante Prueba', restricciones: '' }],
    menores: [{ nombre: 'Menor Prueba', edad: '9', restricciones: 'sin gluten' }],
  }) } });
  Logger.log(r.getContent());
}

/**
 * PRUEBA 2 (regalos y comprobantes): elegí "probarRegalo" y tocá Ejecutar.
 * Hay que correrla una vez para aceptar el permiso de Google Drive (donde se guardan los comprobantes).
 * Crea una fila de prueba en "Regalos", dos en "Detalle regalos" y un PDF de prueba en la carpeta de comprobantes.
 */
function probarRegalo() {
  const id = 'PRUEBA-' + new Date().getTime();
  const r1 = doPost({ postData: { contents: JSON.stringify({
    accion: 'regalo', id: id, nombre: 'PRUEBA Borrar', tipo: 'compartido', participantes: 'Otra Persona',
    dedicatoria: '¡Felicidades!', metodo: 'transferencia', moneda: 'ARS', tc: 1630, totalUsd: 175, montoMoneda: 285250,
    items: [
      { id: 'roma-prueba', nombre: 'Experiencia de prueba A', destino: 'Roma', usd: 50 },
      { id: 'venecia-prueba', nombre: 'Experiencia de prueba B', destino: 'Venecia', usd: 125 },
    ],
  }) } });
  Logger.log(r1.getContent());
  const pdf = Utilities.base64Encode('%PDF-1.1\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
  const r2 = doPost({ postData: { contents: JSON.stringify({ accion: 'comprobante', id: id, mime: 'application/pdf', data: pdf }) } });
  Logger.log(r2.getContent());
}
