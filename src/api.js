import { config as c } from './config.js';

// Envía un JSON al Apps Script de la planilla. Devuelve la respuesta o lanza un Error con el motivo.
export async function enviar(payload) {
  if (!c.rsvp.endpoint) throw new Error('Falta rsvp.endpoint en src/config.js');
  let res;
  try {
    // text/plain evita el preflight CORS, que Apps Script no soporta.
    res = await fetch(c.rsvp.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw new Error('No se pudo conectar con el script (red o CORS). ' + err.message);
  }
  const text = await res.text();
  let out;
  try {
    out = JSON.parse(text);
  } catch {
    throw new Error(`Google no devolvió JSON (HTTP ${res.status}). Suele ser un problema de permisos del script. Inicio de la respuesta: ${text.replace(/\s+/g, ' ').slice(0, 140)}`);
  }
  if (!out.ok) throw new Error(`El script respondió con error: ${out.error || 'desconocido'}`);
  return out;
}
