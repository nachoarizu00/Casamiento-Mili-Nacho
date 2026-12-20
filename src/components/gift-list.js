import { LitElement, html, svg } from 'lit';
import { DESTINOS } from '../data/regalos.js';
import { config as c } from '../config.js';
import { enviar } from '../api.js';
import { fmtUSD, fmtMoneda } from '../format.js';
import { sprig, icons } from './base.js';

// Pantalla aparte (ruta #regalos-lista): lista de regalos de la luna de miel + recorrido para regalar.
const HASH = '#regalos-lista';
const CATALOGO = new Map(DESTINOS.flatMap((d) => d.regalos.map((r) => [r.id, { ...r, destino: d.nombre }])));
const PASOS = ['Cómo regalar', 'Tus datos', 'Confirmar', 'Pago'];
const METODOS = { transferencia: 'Transferencia bancaria', mercadopago: 'Mercado Pago' };
const MAX_ARCHIVO = 6_000_000;

const tc = () => Number(c.gifts.usdToArs) || 1;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'g-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
const blobB64 = (b) =>
  new Promise((ok, no) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(',')[1]);
    fr.onerror = no;
    fr.readAsDataURL(b);
  });

// Las fotos se achican en el celular antes de subirlas; los PDF se mandan tal cual.
async function prepararArchivo(file) {
  if (file.type.startsWith('image/')) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k);
      cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.82));
      return { mime: 'image/jpeg', data: await blobB64(blob) };
    } catch {
      /* si el navegador no decodifica la imagen, se intenta enviar el original */
    }
  }
  if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.type)) throw new Error('Subí una foto (JPG) o un PDF.');
  if (file.size > MAX_ARCHIVO) throw new Error('El archivo pesa demasiado (máximo 6 MB).');
  return { mime: file.type, data: await blobB64(file) };
}

const iconPersona = svg`<circle cx="12" cy="8" r="3.4" /><path d="M5.5 20c.6-3.8 3.1-5.8 6.5-5.8s5.9 2 6.5 5.8" />`;
const iconGrupo = svg`<circle cx="12" cy="7.5" r="3" /><circle cx="5.5" cy="9.5" r="2.2" /><circle cx="18.5" cy="9.5" r="2.2" /><path d="M7.5 20c.4-3.4 2.1-5.2 4.5-5.2s4.1 1.8 4.5 5.2M1.5 18.5c.2-2.4 1.6-3.8 3.6-3.8M22.5 18.5c-.2-2.4-1.6-3.8-3.6-3.8" />`;

const KEY = 'mn_regalos_pendientes';
function leerPendientes() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
function guardarPendiente(p) {
  try { localStorage.setItem(KEY, JSON.stringify([...leerPendientes().filter((x) => x.id !== p.id), p])); } catch { /* sin almacenamiento */ }
}
function quitarPendiente(id) {
  try { localStorage.setItem(KEY, JSON.stringify(leerPendientes().filter((x) => x.id !== id))); } catch { /* sin almacenamiento */ }
}
async function reintentarPendientes() {
  for (const p of leerPendientes()) {
    try { await enviar(p); quitarPendiente(p.id); } catch { /* se reintenta en la próxima visita */ }
  }
}

class MnGiftList extends LitElement {
  static properties = {
    abierto: { state: true }, vista: { state: true }, paso: { state: true }, cart: { state: true },
    moneda: { state: true }, tipo: { state: true }, form: { state: true }, avisoMp: { state: true },
    enviando: { state: true }, registro: { state: true }, error: { state: true }, subida: { state: true }, copiado: { state: true },
  };

  createRenderRoot() {
    return this;
  }

  constructor() {
    super();
    this.abierto = false;
    this.vista = 'lista'; // lista | carrito | flujo
    this.paso = 1;
    this.cart = []; // ids de experiencias
    this.moneda = 'USD';
    this.tipo = '';
    this.form = { nombre: '', dedicatoria: '', participantes: '', metodo: '' };
    this.avisoMp = false;
    this.enviando = false;
    this.error = '';
    this.subida = null; // { estado: 'subiendo' | 'ok' | 'error', nombre, msg }
    this.copiado = '';
    this.giftId = '';
    this._pushed = false;
    this._onHash = () => this.sync(true);
    this._onKey = (e) => e.key === 'Escape' && this.atras();
  }

  connectedCallback() {
    super.connectedCallback();
    reintentarPendientes();
    window.addEventListener('hashchange', this._onHash);
    window.addEventListener('keydown', this._onKey);
    this.sync(false);
  }
  disconnectedCallback() {
    window.removeEventListener('hashchange', this._onHash);
    window.removeEventListener('keydown', this._onKey);
    super.disconnectedCallback();
  }

  /* ------------------------------ navegación ------------------------------ */
  sync(porEvento) {
    const quiere = location.hash === HASH;
    if (quiere && !this.abierto) {
      this._pushed = porEvento;
      this.abierto = true;
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(() => {
        const el = this.querySelector('.gl');
        if (el) el.scrollTop = 0;
      });
    } else if (!quiere && this.abierto) {
      this.abierto = false;
      document.body.style.overflow = '';
    }
  }
  cerrar() {
    if (location.hash !== HASH) return;
    if (this._pushed) {
      this._pushed = false;
      history.back(); // el evento hashchange cierra la pantalla
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      this.sync(false);
    }
  }
  atras() {
    if (!this.abierto) return;
    if (this.vista === 'carrito') this.vista = 'lista';
    else if (this.vista === 'flujo') {
      if (this.paso >= 5 || this.enviando) return;
      if (this.paso > 1) this.paso -= 1;
      else this.vista = 'carrito';
    } else this.cerrar();
  }

  /* -------------------------------- cálculos -------------------------------- */
  get items() {
    return this.cart.map((id) => CATALOGO.get(id)).filter(Boolean);
  }
  get totalUsd() {
    return this.items.reduce((s, x) => s + x.usd, 0);
  }
  m(usd) {
    return fmtMoneda(usd, this.moneda, tc());
  }
  get cuenta() {
    return c.gifts.accounts.find((a) => a.moneda === this.moneda) || c.gifts.accounts[0];
  }

  /* -------------------------------- acciones -------------------------------- */
  agregar(id) {
    if (!this.cart.includes(id)) this.cart = [...this.cart, id];
    this.vista = 'carrito';
  }
  quitar(id) {
    this.cart = this.cart.filter((x) => x !== id);
    if (!this.cart.length) this.vista = 'lista';
  }
  setForm(k, v) {
    this.form = { ...this.form, [k]: v };
  }
  setMetodo(v) {
    this.setForm('metodo', v);
    // Mercado Pago opera en pesos
    this.avisoMp = v === 'mercadopago' && this.moneda === 'USD';
    if (this.avisoMp) this.moneda = 'ARS';
    else if (v !== 'mercadopago') this.avisoMp = false;
  }
  elegirTipo(t) {
    this.tipo = t;
    this.paso = 2;
  }
  datosListos(e) {
    e.preventDefault();
    this.paso = 3;
  }
  async copiar(texto, clave) {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado = clave;
      setTimeout(() => (this.copiado = ''), 1800);
    } catch {}
  }

  /* Registra el regalo en la planilla. Reutiliza el envío en curso. */
  registrar() {
    if (this._reg && this.registro !== 'error') return this._reg;
    if (!this.giftId) this.giftId = uuid();
    this.registro = 'enviando';
    const payload = {
      accion: 'regalo',
      id: this.giftId,
      nombre: this.form.nombre.trim(),
      tipo: this.tipo,
      participantes: this.tipo === 'compartido' ? this.form.participantes.trim() : '',
      dedicatoria: this.form.dedicatoria.trim(),
      metodo: this.form.metodo,
      moneda: this.moneda,
      tc: tc(),
      totalUsd: this.totalUsd,
      montoMoneda: this.moneda === 'ARS' ? Math.round(this.totalUsd * tc()) : this.totalUsd,
      items: this.items.map((x) => ({ id: x.id, nombre: x.nombre, destino: x.destino, usd: x.usd })),
    };
    this._payload = payload;
    this._reg = enviar(payload).then(
      () => { this.registro = 'ok'; quitarPendiente(payload.id); },
      (err) => { console.error('[Regalos]', err); this.error = String(err.message || err); this.registro = 'error'; throw err; },
    );
    this._reg.catch(() => {});
    return this._reg;
  }

  /* "Confirmar": pasa directo a los datos de pago; el registro sigue en segundo plano. */
  hacerRegalo() {
    this.error = '';
    const sig = JSON.stringify([this.tipo, this.form, this.moneda, this.cart]);
    if (this._sig && this._sig !== sig) {
      // Volvió a editar después de confirmar: se registra como un regalo nuevo con los datos actualizados.
      this.giftId = '';
      this._reg = null;
      this.registro = '';
      this.subida = null;
    }
    this._sig = sig;
    this.registrar();
    this.paso = 4;
    this.querySelector('.gl-flow')?.scrollTo(0, 0);
  }

  async yaHice() {
    if (this.enviando) return;
    this.enviando = true;
    this.error = '';
    try {
      await this.registrar();
    } catch {
      /* Si no se pudo registrar ahora, se guarda en el dispositivo y se reintenta solo. */
      guardarPendiente(this._payload);
    }
    this.enviando = false;
    this.error = '';
    this.paso = 5;
    this.querySelector('.gl-flow')?.scrollTo(0, 0);
    clearTimeout(this._t);
    this._t = setTimeout(() => { if (this.paso === 5) this.listo(); }, 5000);
  }

  async subirComprobante(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    this.subida = { estado: 'subiendo', nombre: file.name };
    try {
      const { mime, data } = await prepararArchivo(file);
      await this.registrar();
      await enviar({ accion: 'comprobante', id: this.giftId, mime, data });
      this.subida = { estado: 'ok', nombre: file.name };
    } catch (err) {
      console.error('[Comprobante]', err);
      this.subida = { estado: 'error', nombre: file.name, msg: String(err.message || err) };
    }
  }

  listo() {
    clearTimeout(this._t);
    this.cart = [];
    this.tipo = '';
    this.form = { nombre: '', dedicatoria: '', participantes: '', metodo: '' };
    this.avisoMp = false;
    this.giftId = '';
    this._reg = null;
    this._sig = '';
    this.registro = '';
    this.subida = null;
    this.error = '';
    this.paso = 1;
    this.vista = 'lista';
    this.cerrar();
  }

  /* --------------------------------- vistas --------------------------------- */
  fotos(d) {
    const f = d.fotos || [];
    if (!f.length) return '';
    return html`<div class="gl-photos n${Math.min(f.length, 3)}">
      ${f.slice(0, 3).map((p) => html`<img src=${p.src} alt=${p.alt || d.nombre} loading="lazy" decoding="async" />`)}
    </div>`;
  }

  creditos() {
    const todas = DESTINOS.flatMap((d) => (d.fotos || []).map((f) => ({ ...f, destino: d.nombre }))).filter((f) => f.credito);
    if (!todas.length) return '';
    return html`<details class="gl-credits">
      <summary>Créditos de las fotos</summary>
      <ul>
        ${todas.map((f) => html`<li>${f.destino}: ${f.credito}</li>`)}
      </ul>
    </details>`;
  }

  lista() {
    return html`
      <div class="gl-inner">
        <header class="gl-head">
          <p class="caps small">Lista de regalos</p>
          <h1 class="script gl-title">Nuestra luna de miel</h1>
          ${sprig}
          <p class="note">${c.gifts.intro}</p>
        </header>
        ${DESTINOS.map(
          (d) => html`
            <section class="gl-dest" id=${'dest-' + d.id}>
              <h2>${d.nombre}</h2>
              ${this.fotos(d)}
              <div class="gl-gifts">
                ${d.regalos.map(
                  (r) => html`
                    <button type="button" class="gl-gift ${this.cart.includes(r.id) ? 'sel' : ''}" @click=${() => this.agregar(r.id)}>
                      <span class="n">${r.nombre}</span>
                      <span class="p">${fmtUSD(r.usd)}</span>
                    </button>
                  `
                )}
              </div>
            </section>
          `
        )}
        ${this.creditos()}
      </div>
    `;
  }

  barra() {
    if (!this.cart.length || this.vista !== 'lista') return '';
    const n = this.cart.length;
    return html`<button type="button" class="gl-bar" @click=${() => (this.vista = 'carrito')}>
      <span>${n} ${n === 1 ? 'regalo' : 'regalos'} · ${this.m(this.totalUsd)}</span>
      <span class="caps">Ver mi regalo</span>
    </button>`;
  }

  selectorMoneda() {
    return html`<div class="gl-moneda" role="group" aria-label="Moneda">
      ${['USD', 'ARS'].map(
        (m) => html`<button type="button" class=${this.moneda === m ? 'on' : ''} ?disabled=${this.form.metodo === 'mercadopago' && m === 'USD'} @click=${() => (this.moneda = m)}>${m === 'USD' ? 'Dólares' : 'Pesos'}</button>`
      )}
    </div>`;
  }

  carrito() {
    return html`
      <div class="gl-modal" @click=${(e) => e.target === e.currentTarget && (this.vista = 'lista')}>
        <div class="gl-card" role="dialog" aria-modal="true" aria-label="Tu regalo">
          <div class="gl-card-head">
            <h2 class="caps title">Tu regalo</h2>
            <button type="button" class="gl-x" aria-label="Cerrar" @click=${() => (this.vista = 'lista')}>×</button>
          </div>
          <ul class="gl-items">
            ${this.items.map(
              (x) => html`<li>
                <div><span class="n">${x.nombre}</span><span class="d">${x.destino}</span></div>
                <div class="r"><span class="p">${this.m(x.usd)}</span><button type="button" class="link" @click=${() => this.quitar(x.id)}>Quitar</button></div>
              </li>`
            )}
          </ul>
          ${this.selectorMoneda()}
          <p class="gl-total"><span class="caps small">Total</span><strong>${this.m(this.totalUsd)}</strong></p>
          ${this.moneda === 'ARS' ? html`<p class="gl-hint">Tipo de cambio: 1 USD = $ ${tc().toLocaleString('es-AR')}</p>` : ''}
          <div class="gl-actions">
            <button type="button" class="btn" @click=${() => (this.vista = 'lista')}>Agregar otro regalo</button>
            <button type="button" class="btn fill" @click=${() => { this.vista = 'flujo'; this.paso = 1; }}>Continuar</button>
          </div>
        </div>
      </div>
    `;
  }

  estaciones() {
    return html`<ol class="gl-steps" aria-label="Pasos">
      ${PASOS.map((p, i) => {
        const n = i + 1;
        const cls = n < this.paso ? 'done' : n === this.paso ? 'now' : '';
        return html`<li class="gl-step ${cls}" aria-current=${n === this.paso ? 'step' : 'false'}>
          <span class="dot">${n < this.paso ? '✓' : n}</span><span>${p}</span>
        </li>`;
      })}
    </ol>`;
  }

  paso1() {
    return html`
      <div class="gl-tipos">
        <button type="button" class="gl-tipo" @click=${() => this.elegirTipo('solo')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round">${iconPersona}</svg>
          <span class="caps">Regalo solo</span>
        </button>
        <button type="button" class="gl-tipo" @click=${() => this.elegirTipo('compartido')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round">${iconGrupo}</svg>
          <span class="caps">Regalo compartido</span>
        </button>
      </div>
      <div class="gl-actions"><button type="button" class="btn" @click=${() => (this.vista = 'carrito')}>Volver</button></div>
    `;
  }

  paso2() {
    const f = this.form;
    return html`
      <form class="rsvp-form gl-form" @submit=${this.datosListos}>
        <label>Dedicatoria
          <textarea rows="3" .value=${f.dedicatoria} @input=${(e) => this.setForm('dedicatoria', e.target.value)} placeholder="Unas palabras para nosotros (opcional)"></textarea>
        </label>
        <label>Nombre y apellido
          <input required autocomplete="name" .value=${f.nombre} @input=${(e) => this.setForm('nombre', e.target.value)} />
        </label>
        ${this.tipo === 'compartido'
          ? html`<label>¿Con quién lo regalás?
              <input required .value=${f.participantes} @input=${(e) => this.setForm('participantes', e.target.value)} placeholder="Nombres de las demás personas con las que regalás" />
            </label>`
          : ''}
        <label>Monto
          <input class="gl-monto" readonly tabindex="-1" .value=${this.m(this.totalUsd)} />
        </label>
        <label>Método de pago
          <select required .value=${f.metodo} @change=${(e) => this.setMetodo(e.target.value)}>
            <option value="" disabled ?selected=${!f.metodo}>Seleccioná un método de pago</option>
            ${Object.entries(METODOS).map(([v, t]) => html`<option value=${v} ?selected=${f.metodo === v}>${t}</option>`)}
          </select>
        </label>
        ${this.avisoMp ? html`<p class="gl-hint">Mercado Pago opera en pesos: te mostramos el monto en ARS.</p>` : ''}
        <div class="gl-actions">
          <button type="button" class="btn" @click=${() => (this.paso = 1)}>Volver</button>
          <button type="submit" class="btn fill">Siguiente</button>
        </div>
      </form>
    `;
  }

  fila(k, v) {
    return html`<div class="gl-fila"><dt class="caps small">${k}</dt><dd>${v}</dd></div>`;
  }

  paso3() {
    const f = this.form;
    return html`
      <dl class="gl-resumen">
        ${this.fila(this.tipo === 'compartido' ? 'Regalan' : 'Regala', this.tipo === 'compartido' ? html`${f.nombre.trim()}<br />junto con ${f.participantes.trim()}` : f.nombre.trim())}
        ${this.fila('Regalo', html`${this.items.map((x) => html`<span class="gl-li">${x.nombre} <em>${this.m(x.usd)}</em></span>`)}`)}
        ${this.fila('Monto', html`<strong>${this.m(this.totalUsd)}</strong>`)}
        ${this.fila('Medio de pago', METODOS[f.metodo])}
        ${f.dedicatoria.trim() ? this.fila('Dedicatoria', html`<em>${f.dedicatoria.trim()}</em>`) : ''}
      </dl>
      <div class="gl-actions">
        <button type="button" class="btn" @click=${() => (this.paso = 2)}>Volver</button>
        <button type="button" class="btn fill" @click=${this.hacerRegalo}>Confirmar</button>
      </div>
    `;
  }

  dato(etiqueta, valor, clave) {
    return html`<div class="gl-dato">
      <div><span class="caps small">${etiqueta}</span><span class="v">${valor}</span></div>
      <button type="button" class="gl-copy" aria-label=${'Copiar ' + etiqueta} title="Copiar" @click=${() => this.copiar(valor, clave)}>${this.copiado === clave ? html`<span class="gl-copiado">✓</span>` : html`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons.copy}</svg>`}</button>
    </div>`;
  }

  paso4() {
    const a = this.cuenta;
    const s = this.subida;
    return html`
      <p class="gl-pagar"><span class="caps small">Transferí</span><strong>${this.m(this.totalUsd)}</strong></p>
      <div class="gl-cuenta">
        <p class="caps small">${a.banco} · ${a.tipo}</p>
        ${this.dato('Alias', a.alias, 'alias')}
        ${this.dato('CBU', a.cbu, 'cbu')}
      </div>
      ${this.form.metodo === 'mercadopago'
        ? html`<p class="gl-hint">Desde la app de Mercado Pago, elegí “Transferir” e ingresá este alias o CBU.</p>`
        : ''}
      <p class="note gl-comprobante">Si querés, podés adjuntar el comprobante de pago para que podamos identificar más fácil tu regalo! No te preocupes: es opcional!</p>
      <input id="gl-file" type="file" accept="image/*,application/pdf" hidden @change=${this.subirComprobante} />
      <div class="gl-actions col">
        <button type="button" class="btn" ?disabled=${s?.estado === 'subiendo'} @click=${() => this.querySelector('#gl-file').click()}>
          ${s?.estado === 'subiendo' ? 'Subiendo…' : s?.estado === 'ok' ? 'Subir otro comprobante' : 'Subir comprobante'}
        </button>
        ${s?.estado === 'ok' ? html`<p class="gl-ok">Comprobante enviado: ${s.nombre}</p>` : ''}
        ${s?.estado === 'error'
          ? html`<p class="error">${s.msg && !s.msg.startsWith('El script') && !s.msg.startsWith('Google') && !s.msg.startsWith('No se pudo') ? s.msg : 'No pudimos subir el comprobante. Probá de nuevo.'}</p>
              ${location.search.includes('debug') ? html`<p class="debug">${s.msg}</p>` : ''}`
          : ''}
        <button type="button" class="btn" ?disabled=${this.enviando} @click=${() => (this.paso = 3)}>Volver</button>
        <button type="button" class="btn fill" ?disabled=${s?.estado === 'subiendo' || this.enviando} @click=${this.yaHice}>${this.enviando ? 'Enviando…' : '¡Ya hice el regalo!'}</button>
      </div>
    `;
  }

  paso5() {
    const f = this.form;
    const comp = this.tipo === 'compartido';
    const nombres = comp && f.participantes.trim() ? `${f.nombre.trim()} y ${f.participantes.trim()}` : f.nombre.trim();
    return html`
      <div class="gl-gracias">
        <p class="gl-g1">Muchísimas gracias ${nombres}!!</p>
        <p class="gl-g2">Nos vemos el 13 de febrero. Nos alegra mucho que ${comp ? 'vengan' : 'vengas'}! :)</p>
        <button type="button" class="btn fill" @click=${this.listo}>Volver a la invitación</button>
      </div>
    `;
  }

  flujo() {
    const titulos = { 1: 'Elegí cómo regalar', 2: 'Tus datos', 3: 'Confirmá tu regalo', 4: 'Datos para transferir', 5: '' };
    return html`
      <div class="gl-flow" role="dialog" aria-modal="true">
        <div class="gl-inner gl-flow-inner">
          <div class="gl-card-head">
            <h2 class="caps title">Regalo para Mili y Nacho</h2>
            ${this.paso < 5 ? html`<button type="button" class="gl-x" aria-label="Cerrar" @click=${() => (this.vista = 'carrito')}>×</button>` : ''}
          </div>
          ${this.paso < 5 ? this.estaciones() : ''}
          ${titulos[this.paso] ? html`<h3 class="gl-paso">${titulos[this.paso]}</h3>` : ''}
          ${[null, this.paso1, this.paso2, this.paso3, this.paso4, this.paso5][this.paso].call(this)}
        </div>
      </div>
    `;
  }

  render() {
    if (!this.abierto) return html``;
    return html`
      <div class="gl" role="dialog" aria-modal="true" aria-label="Lista de regalos">
        <div class="gl-top">
          <button type="button" class="gl-back" @click=${this.cerrar}>← Volver a la invitación</button>
        </div>
        ${this.lista()}
        ${this.barra()}
        ${this.vista === 'carrito' ? this.carrito() : ''}
        ${this.vista === 'flujo' ? this.flujo() : ''}
      </div>
    `;
  }
}
customElements.define('mn-gift-list', MnGiftList);
