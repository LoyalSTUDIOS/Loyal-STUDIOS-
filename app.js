/* ═══ LOYAL STUDIOS — APP ═══ */

// State
let fB = "all", fG = "all", fT = "all";
let cur = null, curImg = 0, curSize = null;
// E11: conservar el carrito de E8 por identificador y tomar precios del inventario.
const $ = id => document.getElementById(id);
const CART_KEY = "ls_cart_v2";
const CATALOGO_ERROR = "No pudimos cargar el catálogo. Volvé a intentarlo en unos momentos.";
let cart = leerCarrito();
let enviando = false;
let catalogoEstado = "cargando";

function leerCarrito() {
  try {
    const ids = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return Array.isArray(ids) ? [...new Set(ids.filter(id => Number.isSafeInteger(id) && id > 0))] : [];
  } catch (_) {
    return [];
  }
}

function guardarCarrito() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (_) {}
  updateCartUI();
}

function html(texto) {
  const entidades = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(texto ?? "").replace(/[&<>"']/g, c => entidades[c]);
}

// ═══ INTRO ═══
// El PRIMER reveal lo maneja un <script> inline en index.html para que se
// ejecute de inmediato (sin esperar a que descarguen/parseen estos JS en el
// celular). Acá sólo vive la lógica de "repetir intro".
const INTRO_DURATION = 4700;
function replayIntro(){
  // E11: usar la intro seleccionada también al repetir.
  if (INTRO !== "anterior") {
    window.introTerminada = reproducirIntroNueva(true);
    return;
  }
  const intro = document.getElementById("intro");
  const html = window.__LS_INTRO_HTML;
  if(!intro || !html) return;
  // Reset content (restarts all CSS animations from 0)
  window.__LS_REVEAL = null;            // permite que un nuevo reveal corra
  intro.style.display = "";
  intro.classList.remove("gone");
  intro.innerHTML = html;
  setTimeout(()=>{
    const i = document.getElementById("intro");
    if(!i) return;
    i.classList.add("gone");
    document.getElementById("site").classList.add("show");
    setTimeout(()=>{ i.style.display="none"; }, 500);
  }, INTRO_DURATION);
}

// ═══ ROUTING ═══
// E11: guardar la posición y los filtros de la portada en el historial nativo.
history.scrollRestoration = "manual";
let ruta = 0;
let piezaMostrada = null;
let restaurarTrasCarga = new URLSearchParams(location.search).has("pieza");

function posicionCatalogo(ancla) {
  // E11: además de los píxeles, recuerda la prenda que se veía y su distancia al borde superior.
  const tarjeta = ancla != null ? document.querySelector(`#grid .card-link[href="?pieza=${ancla}"]`)
    : [...document.querySelectorAll("#grid .card-link")].find(a => a.parentElement.getBoundingClientRect().bottom > 0);
  const caja = tarjeta?.parentElement.getBoundingClientRect();
  const id = tarjeta?.getAttribute("href").split("=")[1];
  return { y: bloqueoY ?? window.scrollY, fG, fB, fT, ancla: id ?? null, desfase: caja ? caja.top : 0 };
}

function openDetail(id) {
  const url = new URL(location.href);
  if (url.searchParams.get("pieza") === String(id)) return;
  if (!url.searchParams.has("pieza")) {
    history.replaceState({ catalogo: posicionCatalogo(id) }, "");
  }
  url.searchParams.set("pieza", id);
  history.pushState({
    catalogo: history.state?.catalogo, fichas: (history.state?.fichas || 0) + 1
  }, "", url);
  aplicarRuta();
}

async function aplicarRuta() {
  const solicitud = ++ruta;
  const params = new URLSearchParams(location.search);
  const pieza = params.get("pieza");
  mostrarCarrito(params.get("vista") === "carrito");
  if (pieza !== null) {
    if (piezaMostrada !== pieza) await cargarDetalle(pieza, solicitud);
    return;
  }

  piezaMostrada = null;
  cur = null;
  closeLightbox();
  showPage("home");
  const posicion = history.state?.catalogo;
  if (!posicion) return;
  if (fG !== posicion.fG || fB !== posicion.fB || fT !== (posicion.fT || "all")) {
    ({ fG, fB, fT = "all" } = posicion);
    document.querySelectorAll("[data-g]").forEach(b => b.classList.toggle("on", b.dataset.g === fG));
    document.querySelectorAll("[data-b]").forEach(b => b.classList.toggle("on", b.dataset.b === fB));
    render();
  }
  // E11: el catálogo puede seguir cargando (recarga, fotos): reintenta hasta que la página tenga altura.
  // La ficha es una capa encima de la portada: si este documento ya mostró el catálogo, el scroll sigue intacto
  // y no se toca. Solo tras recargar o entrar directo a una ficha hay que llevar a la persona a su prenda.
  if (!restaurarTrasCarga) return;
  restaurarTrasCarga = false;
  // Se repite unos instantes porque fotos y secciones pueden cambiar de alto después; se detiene si la persona se mueve.
  // Si la persona (o un enlace) mueve la página a otro lugar, se deja de corregir: nunca se le pelea el scroll.
  let cuadros = 0, tocado = false, puesto = window.scrollY;
  const soltar = () => { tocado = true; };
  ["wheel", "touchstart", "keydown"].forEach(t => addEventListener(t, soltar, { once: true, passive: true }));
  const ajeno = () => { if (Math.abs(window.scrollY - puesto) > 2) { tocado = true; removeEventListener("scroll", ajeno); } };
  addEventListener("scroll", ajeno, { passive: true });
  const destino = () => {
    const tarjeta = posicion.ancla != null && document.querySelector(`#grid .card-link[href="?pieza=${posicion.ancla}"]`);
    return tarjeta ? window.scrollY + tarjeta.parentElement.getBoundingClientRect().top - posicion.desfase : posicion.y;
  };
  const restaurar = () => {
    if (solicitud !== ruta || tocado) return;
    const y = destino();
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: "instant" });
    puesto = window.scrollY;
    if (cuadros++ < 180) requestAnimationFrame(restaurar);
    else removeEventListener("scroll", ajeno);
  };
  restaurar();
}

function iniciarRuta() {
  const url = new URL(location.href);
  if (url.searchParams.has("pieza") && !history.state?.fichas) {
    const portada = new URL(url);
    portada.searchParams.delete("pieza");
    portada.searchParams.delete("vista");
    const catalogo = { y: 0, fG, fB, fT };
    history.replaceState({ catalogo }, "", portada);
    history.pushState({ catalogo, fichas: 1 }, "", url);
  }
  window.addEventListener("popstate", aplicarRuta);
  window.addEventListener("pagehide", () => {
    if (!new URLSearchParams(location.search).has("pieza")) {
      history.replaceState({ ...history.state, catalogo: posicionCatalogo() }, "");
    }
  });
  aplicarRuta();
}

// E27 — causa del bloqueo en iPhone: la ficha es una capa fija con su propio scroll, pero el catálogo de atrás
// seguía siendo desplazable. Tras varias aperturas, Safari dejaba de reconocer la capa como zona de scroll y mandaba
// el gesto al catálogo (abrir y cerrar el visor recomponía las capas y lo «arreglaba» un rato). Ahora, mientras la
// ficha está abierta, el documento de fondo queda fijo en su sitio y el único scroll posible es el de la ficha; al
// cerrar vuelve exactamente a la misma posición.
let bloqueoY = null;
function bloquearFondo() {
  if (bloqueoY !== null) return;
  bloqueoY = window.scrollY;
  Object.assign(document.body.style, { position: "fixed", top: `-${bloqueoY}px`, left: "0", right: "0", width: "100%" });
  document.documentElement.classList.add("ficha-abierta");
}
function soltarFondo() {
  if (bloqueoY === null) return;
  const y = bloqueoY;
  bloqueoY = null;
  Object.assign(document.body.style, { position: "", top: "", left: "", right: "", width: "" });
  document.documentElement.classList.remove("ficha-abierta");
  window.scrollTo({ top: y, behavior: "instant" });
}

function showPage(name) {
  // ── Arquitectura OVERLAY (arregla el botón "Volver" de raíz) ──
  // El detalle se abre como una CAPA FIJA encima del home. El home NUNCA se
  // oculta (display:none) ni se le toca el scroll. Por eso, al cerrar el
  // detalle, el usuario queda EXACTAMENTE en el mismo punto donde estaba
  // mirando las prendas — ya no salta arriba al hero. El scroll del propio
  // detalle vive dentro del overlay, no en el window.
  const detail = document.getElementById("page-detail");
  if (name === "detail") {
    bloquearFondo();
    detail.classList.add("active");
    detail.scrollTop = 0;            // el detalle siempre arranca arriba
    document.querySelector(".nav-back").style.display = "flex";
  } else {
    detail.classList.remove("active");   // cerrar overlay; el home sigue intacto
    soltarFondo();
    document.querySelector(".nav-back").style.display = "none";
  }
}

function goHome() {
  if (history.state?.fichas) history.go(-history.state.fichas - Number(Boolean(history.state.desdeCarrito)));
  else showPage("home");
}

function scrollCatalog() {
  document.getElementById("catalog").scrollIntoView({ behavior: "smooth" });
}

function filterGender(g) {
  fG = g; fB = "all";
  document.querySelectorAll("[data-g]").forEach(b => b.classList.remove("on"));
  const tab = document.querySelector(`[data-g="${g}"]`);
  if (tab) tab.classList.add("on");
  document.querySelectorAll("[data-b]").forEach(b => b.classList.remove("on"));
  document.querySelector('[data-b="all"]').classList.add("on");
  render();
  setTimeout(() => document.getElementById("catalog").scrollIntoView({ behavior: "smooth" }), 80);
}

function filterBrand(b, btn) {
  fB = b;
  document.querySelectorAll("[data-b]").forEach(el => el.classList.remove("on"));
  const tab = btn || document.querySelector(`[data-b="${b}"]`);
  if (tab) tab.classList.add("on");
  render();
  setTimeout(() => document.getElementById("catalog").scrollIntoView({ behavior: "smooth" }), 80);
}

function setG(v, btn) {
  fG = v;
  document.querySelectorAll("[data-g]").forEach(b => b.classList.remove("on"));
  btn.classList.add("on");
  render();
}

function setB(v, btn) {
  fB = v;
  document.querySelectorAll("[data-b]").forEach(b => b.classList.remove("on"));
  btn.classList.add("on");
  render();
}

function setT(v) {
  fT = v;
  render();
}

// Sección: género, Kids o Conjuntos (hombre, mujer o niño).
function enSeccion(p) {
  return fG === "all" || (fG === "conjuntos" ? p.conjunto : p.genero === fG);
}

// La talla del filtro es la que de verdad queda: el calce real si está registrado; si no, la etiqueta.
// Las tallas de niño solo cuentan dentro de Kids, para que nadie confunda una M de niño con una de adulto.
function tieneTalla(p, talla) {
  return (p.genero !== "kids" || fG === "kids") &&
    p.variantes.some(v => tallasDe(v.efectiva || v.talla).includes(talla));
}

function filtroTallas(prendas, oculto) {
  const control = $("talla-filtro");
  if (!control) return;
  control.closest(".talla-control").hidden = oculto;
  control.innerHTML = '<option value="all">Todas las tallas</option>' + TALLAS_FILTRO.map(t => {
    const n = prendas.filter(p => tieneTalla(p, t)).length;
    return `<option value="${t}"${n || t === fT ? "" : " disabled"}>${t} (${n})</option>`;
  }).join("");
  control.value = fT;
  control.closest(".talla-control").classList.toggle("on", fT !== "all");
  // E27: el mismo dato, en chips táctiles (el select queda para accesibilidad y como respaldo).
  const panel = $("talla-panel");
  if (panel) {
    const opciones = [["all", "Todas", prendas.length], ...TALLAS_FILTRO.map(t => [t, t, prendas.filter(p => tieneTalla(p, t)).length])];
    panel.innerHTML = opciones.map(([v, texto, n], i) =>
      `<button type="button" role="option" class="talla-chip${v === fT ? " sel" : ""}" style="--i:${i}" aria-selected="${v === fT}"` +
      `${n || v === fT ? "" : " disabled"} onclick="filtrarTalla('${v}',this)"><b>${texto}</b><small>${n}</small></button>`).join("");
    $("talla-valor").textContent = fT === "all" ? "Todas" : fT;
  }
}

function abrirFiltroTalla(abrir) {
  const caja = $("talla-control");
  if (!caja) return;
  const abierto = abrir ?? !caja.classList.contains("abierto");
  caja.classList.toggle("abierto", abierto);
  $("talla-btn").setAttribute("aria-expanded", String(abierto));
}

function filtrarTalla(valor, chip) {
  document.querySelectorAll(".talla-chip.sel").forEach(c => { c.classList.remove("sel"); c.setAttribute("aria-selected", "false"); });
  chip.classList.add("sel", "pulso");
  chip.setAttribute("aria-selected", "true");
  $("talla-filtro").value = valor;
  setTimeout(() => { abrirFiltroTalla(false); setT(valor); }, 170);  // se ve la elección antes de cerrar
}

document.addEventListener("click", e => {
  const caja = $("talla-control");
  if (caja?.classList.contains("abierto") && !caja.contains(e.target)) abrirFiltroTalla(false);
});
document.addEventListener("keydown", e => { if (e.key === "Escape") abrirFiltroTalla(false); });

// E30: el toque al botón de WhatsApp es un contacto, no una intención de compra ni una venta.
document.addEventListener("click", e => {
  if (e.target.closest?.('a[href*="wa.me/"]') && typeof fbq === "function") fbq("track", "Contact");
});

// ═══ RENDER GRID ═══
function badge(b) {
  if (b === "new")  return '<div class="card-badge b-new">★ Nuevo</div>';
  if (b === "last") return '<div class="card-badge b-last">Última talla</div>';
  if (b === "out")  return '<div class="card-badge b-out">Agotado</div>';
  if (b === "dp")   return '<div class="card-badge b-dp">De Primera</div>';
  return "";
}

// E24: el código sale del inventario central, igual que en el Manager y el vendedor.
function uidOf(p) { return p.codigo; }

// Porcentaje de descuento (0 si no hay precio_antes válido)
function priceNum(s) { return parseInt(String(s).replace(/[^0-9]/g, ""), 10) || 0; }
function discPct(p) {
  if (!p.precio_antes) return 0;
  const n = priceNum(p.precio), o = priceNum(p.precio_antes);
  if (!o || o <= n) return 0;
  return Math.round((1 - n / o) * 100);
}

// En redes móviles bolivianas una petición se cae de vez en cuando y la foto
// queda en blanco para siempre. Reintentamos hasta 3 veces antes de rendirnos.
function retryImg(img) {
  const n = (parseInt(img.dataset.try, 10) || 0) + 1;
  if (n > 3) return;
  img.dataset.try = n;
  const base = img.src.split("?")[0];
  setTimeout(() => {
    // E11: un reintento de la ficha anterior no debe restaurar una foto obsoleta.
    if (img.getAttribute("src") && img.src.split("?")[0] === base) img.src = base + "?r=" + n;
  }, 400 * n);
}

// La grilla usa una miniatura liviana (-thumb) para que cargue rápido en
// datos móviles. Si esa miniatura no existe (prenda cargada sin generarla),
// caemos a la foto completa antes de entrar al reintento genérico.
function thumbOf(src) {
  // E27: la grilla usa la miniatura de 720 px; la ficha y el visor siguen con la foto completa.
  return /\/api\/fotos\/[a-f0-9]{64}\.jpg$/.test(src) ? src + "?mini=1" : src.replace(/\.webp$/i, "-thumb.webp");
}
function cardImgFallback(img, fullSrc) {
  if (!img.dataset.completa) { img.dataset.completa = "1"; img.src = fullSrc; return; }
  retryImg(img);
}

// E11: mantener el clic de la tarjeta y permitir abrir su enlace individual.
function abrirEnlace(evento, id) {
  if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
  evento.preventDefault();
  openDetail(id);
}

function cardHTML(p, i) {
  const pct = discPct(p);
  const foto = p.fotos[0];
  return `
    <article class="card" style="--i:${i || 0}">
      <a class="card-link" href="?pieza=${p.id}" style="display:contents;color:inherit;text-decoration:none"
         onclick="abrirEnlace(event,${p.id})">
      <div class="card-img">
        ${foto ? `<img src="${html(thumbOf(foto))}" alt="${html(p.nombre)}" decoding="async" onerror="cardImgFallback(this,'${html(foto)}')">` : ""}
        ${badge(p.badge)}
        ${pct ? `<div class="card-off">−${pct}%</div>` : ""}
        <div class="card-uid">${uidOf(p)}</div>
        <div class="card-cta">Ver producto →</div>
      </div>
      <div class="card-body">
        <div class="card-brand">${html(p.marca)}</div>
        <div class="card-name">${html(p.nombre)}</div>
        <div class="card-foot">
          <span class="card-price${p.precio_antes ? " on-sale" : ""}">${html(p.precio)}${p.precio_antes ? `<span class="price-was">${html(p.precio_antes)}</span>` : ""}</span>
          <span class="card-gen">${html(p.genero)}</span>
        </div>
      </div>
      </a>
    </article>`;
}

function render() {
  const isSold = fB === "sold";
  const enVista = isSold
    ? ITEMS.filter(p => p.stock === false && enSeccion(p))
    : ITEMS.filter(p =>
        p.stock !== false && enSeccion(p) &&
        (fB === "all" || p.marca_id === fB)
      );
  filtroTallas(enVista, isSold);
  const list = isSold || fT === "all" ? enVista : enVista.filter(p => tieneTalla(p, fT));
  // Más nuevo primero: el NK más alto encabeza la grilla. Las prendas recién
  // subidas tienen id más grande, así suben solas al tope sin reordenar a mano.
  list.sort((a, b) => numeroDe(b) - numeroDe(a) || b.id - a.id);
  const grid = document.getElementById("grid");
  document.getElementById("cat-count").textContent =
    `${list.length} ${list.length === 1 ? "pieza" : "piezas"}`;
  document.getElementById("dp-banner").classList.toggle("show", fB === "deprimera");
  document.getElementById("catalog").classList.toggle("sold-view", isSold);

  // E11: distinguir un fallo de inventario de un catálogo vacío.
  if (catalogoEstado === "error") {
    grid.innerHTML = '<p class="empty" role="status" style="grid-column:1/-1">' + CATALOGO_ERROR + '</p>';
    return;
  }
  if (!list.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1">
      <div class="empty-h">Nada por ahora</div>
      <div class="empty-p">Probá otro filtro o escribinos al WhatsApp.</div>
    </div>`;
    return;
  }
  grid.innerHTML = list.map(cardHTML).join("");
}

// ═══ DETAIL ═══
// E11: verificar visibilidad y reutilizar el render y la galería de la ficha original.
async function cargarDetalle(id, solicitud) {
  piezaMostrada = null;
  cur = null;
  closeLightbox();
  const estado = $("d-status");
  $("d-content").style.display = "none";
  $("d-main").removeAttribute("src");
  $("d-compra-status").hidden = true;
  recomendaciones([]);
  estado.hidden = false;
  estado.textContent = "Cargando prenda…";
  showPage("detail");

  try {
    const respuesta = /^\d+$/.test(id) ? await pedirAPI("piezas/" + id) : null;
    if (solicitud !== ruta) return;
    if (!respuesta || [404, 410, 422].includes(respuesta.status)) {
      estado.textContent = "Esta prenda ya no está disponible";
      if (ITEMS.some(p => p.unidades.some(u => String(u.id) === id))) {
        actualizarDisponibles(agruparUnidades(ITEMS.flatMap(p => p.unidades).filter(u => String(u.id) !== id)));
      }
      const vigentes = await cargarCatalogo().catch(() => null);
      if (solicitud === ruta && vigentes) {
        actualizarDisponibles(vigentes);
        recomendaciones(vigentes.filter(p => p.stock).slice(0, 4));
      }
      return;
    }
    if (!respuesta.ok) throw new Error("Ficha no disponible");
    const ficha = await respuesta.json();
    if (solicitud !== ruta) return;
    renderDetalle(agruparUnidades((ficha.unidades || [ficha]).map(fichaWeb))[0]);
    recomendaciones(agruparUnidades(ficha.recomendaciones.map(fichaWeb)));
    piezaMostrada = id;
    estado.hidden = true;
    $("d-content").style.display = "";
  } catch (_) {
    if (solicitud === ruta) estado.textContent = "No pudimos cargar la ficha. Volvé a intentarlo.";
  }
}

// E11: reutilizar las tarjetas originales para sugerencias del inventario.
function recomendaciones(fichas) {
  $("d-related-grid").innerHTML = fichas.map(cardHTML).join("");
  $("d-related").hidden = fichas.length === 0;
}

function renderDetalle(pieza) {
  cur = pieza;
  curImg = 0;
  curSize = null;

  // Pixel
  if (typeof fbq === "function") {
    const price = (cur.costoCarrito || 0) / 100;
    fbq("track", "ViewContent", {
      content_name: cur.nombre,
      content_ids: [String(cur.id)],
      content_type: "product",
      value: price, currency: "BOB",
      content_category: cur.marca
    });
  }

  // Brand tag
  const tag = document.getElementById("d-brand");
  tag.textContent = cur.marca.toUpperCase();
  tag.className = "d-brand-tag" + (cur.marca_id === "deprimera" ? " dp" : "");

  document.getElementById("d-gen").textContent = cur.genero.toUpperCase();
  const dUid = document.getElementById("d-uid");
  if (dUid) dUid.textContent = uidOf(cur);
  document.getElementById("d-name").textContent = cur.nombre;
  const dPrice = document.getElementById("d-price");
  const dFomo = document.getElementById("d-fomo");
  if (cur.precio_antes) {
    const pct = discPct(cur);
    const save = priceNum(cur.precio_antes) - priceNum(cur.precio);
    dPrice.classList.add("is-sale");
    dPrice.innerHTML =
      `<span class="d-price-now">${cur.precio}</span>` +
      `<span class="d-price-was">${cur.precio_antes}</span>` +
      `<span class="d-off-pill">−${pct}% OFF</span>`;
    if (dFomo) {
      dFomo.innerHTML = `🔥 <strong>¡Oferta!</strong> Ahorrás Bs. ${save} — precio de remate, <strong>solo mientras dure el stock</strong>.`;
      dFomo.classList.add("show");
    }
  } else {
    dPrice.classList.remove("is-sale");
    dPrice.textContent = cur.precio;
    if (dFomo) dFomo.classList.remove("show");
  }
  document.getElementById("d-desc").textContent = cur.desc;

  // Notes
  document.getElementById("dp-note").classList.toggle("show", cur.badge === "dp");
  document.getElementById("new-note").classList.toggle("show", cur.badge === "new");

  // Notas de producto (detalles técnicos)
  const dNotas = document.getElementById("d-notas");
  if (dNotas) {
    const ns = (cur.notas || []).filter(n => n && !n.startsWith("⚠️"));
    const warn = (cur.notas || []).filter(n => n && n.startsWith("⚠️"));
    const allNotas = [...ns, ...warn];
    if (allNotas.length) {
      dNotas.innerHTML = allNotas.map(n => `<span class="nota-line">✦ ${html(n)}</span>`).join("");
      dNotas.classList.add("show");
    } else {
      dNotas.classList.remove("show");
      dNotas.innerHTML = "";
    }
  }

  // Gallery
  if (cur.fotos[0]) $("d-main").src = cur.fotos[0];
  const thumbs = document.getElementById("d-thumbs");
  thumbs.innerHTML = cur.fotos.map((f, i) =>
    `<img class="d-thumb${i === 0 ? " on" : ""}" src="${f}" onclick="setImg(${i})" onerror="retryImg(this)" alt="">`
  ).join("");

  // Sizes
  const sz = document.getElementById("d-sizes");
  sz.innerHTML = cur.variantes.map((v, i) =>
    `<button class="d-sz" onclick="pickSize(cur.variantes[${i}],this)">${html(v.rotulo || v.talla)}${
      calce(v) && !v.dichoCalce ? `<small> · calza ${html(calce(v))}</small>` : ""}</button>`
  ).join("");

  // Buy button
  const buy = document.getElementById("d-buy");
  if (!cur.stock) {
    buy.textContent = "Agotado";
    buy.classList.add("agotado");
  } else {
    buy.innerHTML = `<svg viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg> Comprar por WhatsApp`;
    buy.classList.remove("agotado");
  }

  $("d-add-cart").style.display = cur.stock ? "" : "none";
}

function setImg(i) {
  curImg = i;
  document.getElementById("d-main").src = cur.fotos[i];
  document.querySelectorAll(".d-thumb").forEach((t, k) => t.classList.toggle("on", k === i));
}

function navImg(dir) {
  if (!cur?.fotos.length) return;
  curImg = (curImg + dir + cur.fotos.length) % cur.fotos.length;
  setImg(curImg);
}

function pickSize(t, btn) {
  curSize = t;
  document.querySelectorAll(".d-sz").forEach(b => b.classList.remove("on"));
  btn.classList.add("on");
}

// E11: conservar el efecto de talla y de agregado con un carrito por pieza.
function elegirTalla() {
  if (!cur?.stock) return false;
  if (curSize || !cur.variantes.length) return true;
  const sz = $("d-sizes");
  sz.style.animation = "shakeX .4s";
  setTimeout(() => sz.style.animation = "", 400);
  return false;
}

// La unidad física de la talla elegida; con varias iguales, la primera que no esté ya en el carrito.
function unidadElegida() {
  const ids = curSize ? curSize.ids : [cur.id];
  return ids.find(id => !cart.includes(id)) ?? ids[0];
}

function addToCart() {
  if (!cur?.stock || !elegirTalla()) return;
  const unidad = unidadElegida();
  if (cart.includes(unidad)) return;
  if (cart.length >= 30) {
    openCart();
    avisoCarrito("Podés pedir hasta 30 prendas a la vez.");
    return;
  }
  cart.push(unidad);
  guardarCarrito();

  if (typeof fbq === "function") {
    const price = cur.costoCarrito / 100;
    fbq("track", "AddToCart", {
      content_name: cur.nombre,
      content_ids: [String(cur.id)],
      content_type: "product",
      value: price, currency: "BOB",
      contents: [{ id: String(cur.id), quantity: 1, item_price: price }]
    });
  }

  const btn = document.getElementById("d-add-cart");
  btn.classList.add("added");
  btn.querySelector("span").textContent = "✓ Agregado";
  setTimeout(() => {
    btn.classList.remove("added");
    btn.querySelector("span").textContent = "Agregar al carrito";
  }, 1600);
}

// E11: poder volver del carrito y conservar el drawer al recargar.
function mostrarCarrito(abierto) {
  $("cart-drawer").classList.toggle("open", abierto);
  $("cart-overlay").classList.toggle("show", abierto);
}

function openCart() {
  const url = new URL(location.href);
  if (url.searchParams.get("vista") === "carrito") return;
  url.searchParams.set("vista", "carrito");
  history.pushState({ ...history.state, desdeCarrito: true }, "", url);
  mostrarCarrito(true);
}

function closeCart() {
  if (history.state?.desdeCarrito) {
    history.back();
    return;
  }
  const url = new URL(location.href);
  url.searchParams.delete("vista");
  history.replaceState(history.state, "", url);
  mostrarCarrito(false);
}

// E11: reutilizar la verificación de E8 y exigir el pedido registrado antes de WhatsApp.
function prendasCarrito(ids = cart) {
  const disponibles = new Map(ITEMS.filter(p => p.stock).flatMap(p => p.unidades).map(u => [u.id, u]));
  return ids.map(id => disponibles.get(id)).filter(Boolean);
}

function totalCarrito(prendas) {
  return prendas.reduce((total, p) => total + p.costoCarrito, 0);
}

function avisoCarrito(mensaje = "") {
  $("cart-status").textContent = mensaje;
  $("cart-status").hidden = !mensaje;
}

function updateCartUI() {
  const prendas = prendasCarrito();
  document.querySelector(".cart-fab").classList.toggle("has-items", prendas.length > 0);
  $("cart-badge").textContent = prendas.length;
  $("cart-badge").classList.toggle("show", prendas.length > 0);
  $("cart-empty").style.display = prendas.length ? "none" : "flex";
  $("cart-footer-bar").style.display = prendas.length ? "block" : "none";
  $("cart-items").querySelectorAll(".cart-item").forEach(it => it.remove());
  $("cart-items").insertAdjacentHTML("beforeend", prendas.map(p => `
    <div class="cart-item">
      <img class="cart-item-img" src="${html(p.fotos[0])}" alt="">
      <div class="cart-item-info">
        <div class="cart-item-name">${html(p.nombre)}</div>
        <div class="cart-item-meta">${html(p.marca)} · T ${html(p.talla)}</div>
        <div class="cart-item-price">${bolivianos(p.costoCarrito)}</div>
      </div>
      <button class="cart-item-remove" onclick="removeFromCart(${p.id})" aria-label="Quitar">×</button>
    </div>
  `).join(""));
  $("cart-total").textContent = bolivianos(totalCarrito(prendas));
}

function removeFromCart(id) {
  if (enviando) return;
  cart = cart.filter(p => p !== id);
  avisoCarrito();
  guardarCarrito();
}

function buyWA() {
  if (elegirTalla()) enviarWhatsApp([curSize ? curSize.ids[0] : cur.id], $("d-compra-status"));
}

function cartCheckoutWA() {
  enviarWhatsApp([...cart]);
}

// Otra persona se llevó esa unidad: si queda una igual (misma talla, detalles y precio), se usa esa.
function unidadesVigentes(ids, antes) {
  const ahora = ITEMS.filter(p => p.stock).flatMap(p => p.unidades);
  const clave = u => [u.codigo, u.genero, u.talla, u.efectiva, u.costoCarrito, ...u.notas].join("|");
  const usados = new Set(ids);
  return ids.map(id => {
    if (ahora.some(u => u.id === id)) return id;
    const previa = antes.find(u => u.id === id);
    const igual = previa?.codigo && ahora.find(u => !usados.has(u.id) && clave(u) === clave(previa));
    if (igual) usados.add(igual.id);
    return igual ? igual.id : id;
  });
}

function actualizarDisponibles(catalogo) {
  const antes = ITEMS.filter(p => p.stock).flatMap(p => p.unidades);
  ITEMS = catalogo;
  cart = unidadesVigentes(cart, antes);
  catalogoEstado = "listo";
  actualizarConteos();
  const anteriores = cart.length;
  cart = prendasCarrito().map(p => p.id);
  guardarCarrito();
  render();
  return cart.length !== anteriores;
}

async function enviarWhatsApp(ids, estado = $("cart-status")) {
  if (enviando || !ids.length) return;
  enviando = true;
  function informar(mensaje = "") {
    estado.textContent = mensaje;
    estado.hidden = !mensaje;
  }
  const boton = estado.id === "cart-status" ? document.querySelector(".cart-wa-btn") : $("d-buy");
  boton.disabled = true;
  informar("Verificando disponibilidad…");
  try {
    const previas = ITEMS.filter(p => p.stock).flatMap(p => p.unidades);
    const antes = new Map(prendasCarrito(ids).map(p => [p.id, p.costoCarrito]));
    actualizarDisponibles(await cargarCatalogo());
    ids = unidadesVigentes(ids, previas);
    const prendas = prendasCarrito(ids);
    if (prendas.length !== ids.length) {
      informar("Hay prendas que ya no están disponibles. Revisá tu selección.");
      return;
    }
    if (prendas.some(p => antes.has(p.id) && antes.get(p.id) !== p.costoCarrito)) {
      informar("Cambió un precio. Revisá el total actualizado antes de enviar.");
      return;
    }

    const total = totalCarrito(prendas);
    const respuesta = await pedirAPI("pedidos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ piezas: ids })
    });
    if (respuesta.status === 409) {
      actualizarDisponibles(await cargarCatalogo());
      informar("No pudimos registrar el pedido. Revisá la disponibilidad e intentá de nuevo.");
      return;
    }
    if (!respuesta.ok) throw new Error("Pedido no registrado");
    const { codigo, total: totalPedido } = await respuesta.json();
    if (!codigo || centavos(totalPedido) !== total) {
      actualizarDisponibles(await cargarCatalogo());
      informar("El total cambió durante el pedido. Revisá el precio actualizado antes de enviar.");
      return;
    }
    const lineas = prendas.map(p =>
      `• ${p.codigo} — ${p.nombre} (Talla ${p.talla}) — ${bolivianos(p.costoCarrito)}`).join("\n");
    const mensaje = `Hola ${TIENDA}, quiero pedir con el código ${codigo}:\n\n${lineas}\n\nTotal: ${bolivianos(total)}`;
    const contents = prendas.map(p => ({ id: String(p.id), quantity: 1 }));
    if (typeof fbq === "function") {
      fbq("track", "InitiateCheckout", { value: total / 100, currency: "BOB",
        contents, content_type: "product", num_items: prendas.length });
    }
    if (typeof window.ttq?.track === "function") {
      try {
        ttq.track("Contact", { value: total / 100, currency: "BOB",
          contents: contents.map(p => ({ content_id: p.id, quantity: 1, content_type: "product" })) });
      } catch (_) {}
    }
    informar();
    location.assign(`https://wa.me/${WA_NUM}?text=${encodeURIComponent(mensaje)}`);
  } catch (_) {
    informar("No pudimos verificar o registrar el pedido. Volvé a intentarlo.");
  } finally {
    enviando = false;
    boton.disabled = false;
  }
}

// ═══ LIGHTBOX ═══
// E27: visor con zoom propio. El zoom de la página entera dentro de la ficha (capas fijas, desenfoques y fotos de
// 1800 px) podía agotar la memoria de Safari y recargar la página. Ahora el visor captura los gestos (touch-action:
// none): pellizcar amplía la foto (1×–4×) hacia los dedos, con un dedo se recorre la foto ampliada, doble toque
// alterna 1× y 2,5×, deslizar cambia de foto y deslizar hacia abajo cierra. Cerrar devuelve a la misma ficha.
const visor = { s: 1, x: 0, y: 0, punteros: new Map(), inicio: null, toque: 0 };
function visorImg() { return document.getElementById("lightbox-img"); }
function pintarVisor(animado) {
  const img = visorImg();
  img.style.transition = animado ? "transform .25s cubic-bezier(.2,.8,.2,1)" : "none";
  img.style.transform = `translate3d(${visor.x}px,${visor.y}px,0) scale(${visor.s})`;
  document.getElementById("gallery-lightbox").classList.toggle("ampliado", visor.s > 1.01);
}
function limitesVisor() {
  const img = visorImg();
  const ancho = img.offsetWidth * visor.s, alto = img.offsetHeight * visor.s;
  const mx = Math.max(0, (ancho - window.innerWidth) / 2), my = Math.max(0, (alto - window.innerHeight) / 2);
  visor.x = Math.min(mx, Math.max(-mx, visor.x));
  visor.y = Math.min(my, Math.max(-my, visor.y));
}
function zoomVisor(escala, cx, cy, animado) {
  const nueva = Math.min(4, Math.max(1, escala));
  const ox = cx - window.innerWidth / 2, oy = cy - window.innerHeight / 2;
  visor.x = ox - (ox - visor.x) * (nueva / visor.s);
  visor.y = oy - (oy - visor.y) * (nueva / visor.s);
  visor.s = nueva;
  if (nueva === 1) visor.x = visor.y = 0;
  limitesVisor();
  pintarVisor(animado);
}
function mostrarFotoVisor() {
  visor.s = 1; visor.x = visor.y = 0;
  visorImg().src = cur.fotos[curImg];
  pintarVisor(false);
  document.getElementById("lightbox-counter").textContent = `${curImg + 1} / ${cur.fotos.length}`;
}
function openLightbox() {
  if (!cur?.fotos.length) return;
  mostrarFotoVisor();
  document.getElementById("gallery-lightbox").classList.add("active");
}
function closeLightbox() {
  const lb = document.getElementById("gallery-lightbox");
  if (!lb) return;
  lb.classList.remove("active", "ampliado");
  visor.punteros.clear();
  visor.s = 1; visor.x = visor.y = 0;
}
function lightboxNav(dir) {
  if (!cur?.fotos.length) return;
  curImg = (curImg + dir + cur.fotos.length) % cur.fotos.length;
  setImg(curImg);
  mostrarFotoVisor();
}
(function gestosVisor() {
  const lb = document.getElementById("gallery-lightbox");
  if (!lb) return;
  const distancia = () => { const [a, b] = [...visor.punteros.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const centro = () => { const [a, b] = [...visor.punteros.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  lb.addEventListener("pointerdown", e => {
    if (e.target.closest("button")) return;
    lb.setPointerCapture?.(e.pointerId);
    visor.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (visor.punteros.size === 2) visor.inicio = { s: visor.s, d: distancia(), x: visor.x, y: visor.y, c: centro() };
    else visor.inicio = { s: visor.s, px: e.clientX, py: e.clientY, x: visor.x, y: visor.y, t: Date.now() };
  });
  lb.addEventListener("pointermove", e => {
    if (!visor.punteros.has(e.pointerId) || !visor.inicio) return;
    visor.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (visor.punteros.size === 2 && visor.inicio.d) {
      const c = centro();
      visor.s = visor.inicio.s; visor.x = visor.inicio.x + (c.x - visor.inicio.c.x); visor.y = visor.inicio.y + (c.y - visor.inicio.c.y);
      zoomVisor(visor.inicio.s * distancia() / visor.inicio.d, c.x, c.y, false);
    } else if (visor.punteros.size === 1 && visor.s > 1.01) {
      visor.x = visor.inicio.x + e.clientX - visor.inicio.px;
      visor.y = visor.inicio.y + e.clientY - visor.inicio.py;
      limitesVisor();
      pintarVisor(false);
    } else if (visor.punteros.size === 1) {
      visor.y = Math.max(0, e.clientY - visor.inicio.py) * 0.6;  // anticipa el cierre al deslizar hacia abajo
      pintarVisor(false);
    }
  });
  const soltar = e => {
    if (!visor.punteros.has(e.pointerId)) return;
    visor.punteros.delete(e.pointerId);
    const ini = visor.inicio;
    if (visor.punteros.size === 1) {  // de dos dedos a uno: sigue arrastrando desde aquí
      const [p] = visor.punteros.values();
      visor.inicio = { s: visor.s, px: p.x, py: p.y, x: visor.x, y: visor.y, t: Date.now(), pellizco: true };
      return;
    }
    visor.inicio = null;
    if (!ini || ini.d || ini.pellizco || e.type === "pointercancel") { if (visor.s < 1.05) zoomVisor(1, 0, 0, true); return; }
    const dx = e.clientX - ini.px, dy = e.clientY - ini.py, rapido = Date.now() - ini.t < 300;
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && rapido) {
      if (Date.now() - visor.toque < 320) {  // doble toque
        visor.toque = 0;
        zoomVisor(visor.s > 1.01 ? 1 : 2.5, e.clientX, e.clientY, true);
      } else visor.toque = Date.now();
      if (visor.s <= 1.01) { visor.y = 0; pintarVisor(true); }
      return;
    }
    if (ini.s > 1.01) return;
    if (dy > 110 && Math.abs(dy) > Math.abs(dx)) { closeLightbox(); return; }
    visor.y = 0; pintarVisor(true);
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) lightboxNav(dx < 0 ? 1 : -1);
  };
  lb.addEventListener("pointerup", soltar);
  lb.addEventListener("pointercancel", soltar);
  lb.addEventListener("wheel", e => { e.preventDefault(); zoomVisor(visor.s * (e.deltaY < 0 ? 1.15 : 0.87), e.clientX, e.clientY, false); },
    { passive: false });
})();

// ═══ SCROLL — paper transition + reveals ═══
let ticking = false;
function onScroll() {
  if (ticking || bloqueoY !== null) return;  // con la ficha abierta el fondo no se mueve
  ticking = true;
  requestAnimationFrame(() => {
    const cat = document.getElementById("catalog");
    const fb = document.getElementById("filter-bar");
    if (cat) {
      const r = cat.getBoundingClientRect();
      const lit = r.top < window.innerHeight * 0.5;
      cat.classList.toggle("lit", lit);
      if (fb) fb.classList.toggle("lit", lit);
    }
    // Cart FAB appears after scrolling past 50% of page
    const cartFab = document.querySelector(".cart-fab");
    if (cartFab) {
      const scrolled = window.scrollY + window.innerHeight;
      const halfway = document.documentElement.scrollHeight * 0.5;
      cartFab.classList.toggle("scroll-shown", scrolled > halfway);
    }
    document.querySelectorAll(".reveal").forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.92) el.classList.add("in");
    });
    ticking = false;
  });
}
window.addEventListener("scroll", onScroll, { passive: true });

// Engagement tracking (internal only — no Meta signal)
let scrollTracked = false;
window.addEventListener("scroll", () => {
  if (!scrollTracked && window.scrollY > 500) scrollTracked = true;
}, { passive: true });

// Keyboard
document.addEventListener("keydown", e => {
  if (document.getElementById("gallery-lightbox").classList.contains("active")) {
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") lightboxNav(-1);
    if (e.key === "ArrowRight") lightboxNav(1);
  }
});

// ═══ COVERFLOW 3D DE MARCAS ═══
// Manejado por TRANSFORMS (no por scroll). Por eso anima siempre en iOS
// Safari / Android gama baja, se auto-rota solo y responde al swipe.
// Solo transform/opacity → fluido en cualquier celular de Bolivia.
let _bcCards = [], _bcActive = 0;
let _bcDir = 1, _bcAutoTimer = null, _bcIdleTimer = null, _bcVisible = false;
const BC_INTERVAL = 2200;   // gira cada 2.2s (legible pero dinámico)
const BC_RESUME   = 3500;   // retoma 3.5s después de que sueltes

function bcLayout() {
  if (!_bcCards.length) return;
  const cw = _bcCards[0].offsetWidth || 280;
  const n = _bcCards.length;
  _bcCards.forEach((card, i) => {
    let off = i - _bcActive;
    const a = Math.abs(off);
    const cl = Math.max(-3, Math.min(3, off));
    const x  = cl * cw * 0.68;
    const ry = -cl * 32;
    const tz = -Math.min(a, 3) * 200;
    const sc = Math.max(1 - a * 0.13, 0.65);
    const op = a >= 3.2 ? 0 : Math.max(1 - a * 0.28, 0.30);
    card.style.transform =
      `translateX(${x.toFixed(1)}px) translateZ(${tz}px) rotateY(${ry}deg) scale(${sc.toFixed(3)})`;
    card.style.opacity = op.toFixed(3);
    card.style.zIndex = String(60 - a);
    card.style.pointerEvents = a >= 3.2 ? "none" : "auto";
    card.classList.toggle("is-active", i === _bcActive);
  });
  const dots = document.querySelectorAll("#brands-dots .bc-dot");
  dots.forEach((d, i) => d.classList.toggle("on", i === _bcActive));
}

function bcGo(i) {
  const n = _bcCards.length;
  if (!n) return;
  _bcActive = Math.max(0, Math.min(n - 1, i));
  bcLayout();
}

function bcAutoStep() {
  if (_bcCards.length < 2) return;
  let next = _bcActive + _bcDir;
  if (next > _bcCards.length - 1) { _bcDir = -1; next = _bcActive - 1; }
  else if (next < 0) { _bcDir = 1; next = _bcActive + 1; }
  bcGo(next);
}
function bcAutoStart() {
  if (_bcAutoTimer || !_bcVisible || _bcCards.length < 2) return;
  _bcAutoTimer = setInterval(bcAutoStep, BC_INTERVAL);
}
function bcAutoStop() {
  if (_bcAutoTimer) { clearInterval(_bcAutoTimer); _bcAutoTimer = null; }
}
// El usuario interactuó → pausa y retoma solo tras inactividad
function bcUserTouch() {
  bcAutoStop();
  const h = document.getElementById("bc-hint");
  if (h) h.classList.add("gone");
  if (_bcIdleTimer) clearTimeout(_bcIdleTimer);
  _bcIdleTimer = setTimeout(() => { if (_bcVisible) bcAutoStart(); }, BC_RESUME);
}

function buildBrandsCarousel() {
  const track = document.getElementById("brands-track");
  const dots = document.getElementById("brands-dots");
  const stage = document.getElementById("brands-carousel");
  if (!track || !stage) return;

  track.innerHTML = BRANDS.map((b, i) => `
    <article class="bc-card" data-bid="${b.id}" data-i="${i}">
      <div class="bc-img" style="background-image:url('${b.img}')"></div>
      <div class="bc-overlay"></div>
      <div class="bc-info">
        <span class="bc-tag">Ver colección →</span>
        <div class="bc-wordmark wm-${b.id}">${b.wordmark}</div>
        <div class="bc-count">${ITEMS.filter(it => it.marca_id === b.id).length} piezas</div>
      </div>
    </article>`).join("");

  dots.innerHTML = BRANDS.map((b, i) =>
    `<button class="bc-dot${i === 0 ? " on" : ""}" aria-label="Ir a ${b.name}" data-i="${i}"></button>`
  ).join("");

  _bcCards = Array.from(track.children);
  _bcActive = 0;

  // Snap instantly to initial positions — disable CSS transition so cards
  // don't slowly drift in from center on first render.
  _bcCards.forEach(c => { c.style.transition = "none"; });
  bcLayout();
  // Force reflow so the browser commits the "no-transition" state, then restore.
  if (_bcCards[0]) _bcCards[0].getBoundingClientRect();
  requestAnimationFrame(() => _bcCards.forEach(c => { c.style.transition = ""; }));

  dots.querySelectorAll(".bc-dot").forEach(d => {
    d.addEventListener("click", () => { bcUserTouch(); bcGo(parseInt(d.dataset.i, 10)); });
  });

  // Tap en card: si es la activa → abre la colección; si no → la trae al centro
  let _sx = 0, _sy = 0, _st = 0, _moved = false;
  stage.addEventListener("touchstart", e => {
    bcUserTouch();
    const t = e.touches[0]; _sx = t.clientX; _sy = t.clientY; _st = Date.now(); _moved = false;
  }, { passive: true });
  stage.addEventListener("touchmove", e => {
    const t = e.touches[0];
    if (Math.abs(t.clientX - _sx) > 8 || Math.abs(t.clientY - _sy) > 8) _moved = true;
  }, { passive: true });
  stage.addEventListener("touchend", e => {
    const t = e.changedTouches[0];
    const dx = t.clientX - _sx, dy = t.clientY - _sy;
    if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy)) {
      bcGo(_bcActive + (dx < 0 ? 1 : -1));
    } else if (!_moved) {
      bcCardTap(e.target);
    }
  });
  // Click (desktop / sin touch)
  stage.addEventListener("click", e => {
    if (_moved) return;
    if (e.pointerType === "touch" || ("ontouchstart" in window)) return;
    bcUserTouch(); bcCardTap(e.target);
  });

  ["pointerdown", "wheel", "keydown"].forEach(ev =>
    stage.addEventListener(ev, bcUserTouch, { passive: true })
  );
  document.addEventListener("keydown", e => {
    if (!_bcVisible) return;
    if (e.key === "ArrowRight") { bcUserTouch(); bcGo(_bcActive + 1); }
    if (e.key === "ArrowLeft")  { bcUserTouch(); bcGo(_bcActive - 1); }
  });

  window.addEventListener("resize", () => requestAnimationFrame(bcLayout), { passive: true });

  // Arranca el autoplay YA — el usuario quiere movimiento desde el primer
  // segundo, no esperar a que IO dispare. IO solo lo pausa cuando estás muy
  // lejos del carrusel (ahorro de batería).
  _bcVisible = true;
  bcAutoStart();

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      const e = entries[0];
      _bcVisible = e.isIntersecting;
      if (_bcVisible) { bcLayout(); bcAutoStart(); } else bcAutoStop();
    }, { rootMargin: "200% 0px 200% 0px", threshold: 0 }).observe(stage);
  }

  // Layout pass al ratito por si la fuente o las imágenes cambian tamaños.
  [80, 300, 700, 1500].forEach(t => setTimeout(bcLayout, t));

  // "Teaser" en el primer segundo para que se note que se puede deslizar:
  // avanza una, vuelve, avanza otra. Suficiente para que el usuario vea el
  // movimiento aunque todavía no haya scrolleado.
  setTimeout(() => { if (_bcCards.length > 1) bcGo(1); }, 900);
  setTimeout(() => { if (_bcCards.length > 1) bcGo(0); }, 2100);
}

function bcCardTap(targetEl) {
  const card = targetEl.closest ? targetEl.closest(".bc-card") : null;
  if (!card) return;
  const idx = parseInt(card.dataset.i, 10);
  if (idx === _bcActive) {
    const bid = card.dataset.bid;
    const tab = document.querySelector(`[data-b='${bid}']`);
    filterBrand(bid, tab);
  } else {
    bcGo(idx);
  }
}

// ═══ INIT ═══
// El carrusel de marcas se construye lo antes posible (no espera a la intro)
// para que la animación ya esté corriendo cuando el usuario llegue a esa
// sección. El catálogo principal sí espera al intro reveal por performance.
function _bootCarouselEarly() {
  if (window.__LS_CAROUSEL_BUILT) return;
  if (typeof BRANDS === "undefined") return;
  if (!document.getElementById("brands-track")) return;
  window.__LS_CAROUSEL_BUILT = true;
  buildBrandsCarousel();
}

// E11: actualizar las cantidades sin reiniciar el carrusel original.
function actualizarConteos() {
  for (const tarjeta of _bcCards) {
    const cantidad = ITEMS.filter(p => p.marca_id === tarjeta.dataset.bid).length;
    tarjeta.querySelector(".bc-count").textContent = cantidad + " piezas";
  }
}

function init() {
  if (!window.__LS_CAROUSEL_BUILT) buildBrandsCarousel();
  render();
  updateCartUI();
  initDropVideos();
  onScroll();
}

// ═══ DROP SECTION VIDEOS (Columbia + TNF) ═══
// Carga los videos solo cuando se acercan al viewport. Respeta Save-Data:
// si el usuario lo tiene activo, se queda con la foto y no descarga el mp4.
function initDropVideos() {
  const videos = document.querySelectorAll(".drop-video[data-src]");
  if (!videos.length) return;

  // Save-Data: usuario en plan de datos limitado → no descargar videos
  const conn = navigator.connection || navigator.webkitConnection;
  if (conn && (conn.saveData || conn.effectiveType === "slow-2g" || conn.effectiveType === "2g")) {
    return;
  }

  if (!("IntersectionObserver" in window)) return;

  // La clase "video-playing" (que muestra el video encima de la foto) SOLO se
  // añade cuando el video realmente está reproduciéndose. Si el autoplay falla
  // (iOS en Modo Bajo Consumo bloquea autoplay aunque esté muted), la foto-
  // poster se queda visible y NUNCA se ve el fondo gris.
  videos.forEach(v => {
    v.addEventListener("playing", () => v.parentElement.classList.add("video-playing"));
    // Si el video se pausa, vacía o falla, volvemos a mostrar la foto.
    ["pause", "emptied", "error", "stalled", "waiting"].forEach(ev =>
      v.addEventListener(ev, () => {
        if (v.paused || v.readyState < 3) v.parentElement.classList.remove("video-playing");
      })
    );
  });

  function tryPlay(v) {
    if (!v.src && v.dataset.src) { v.src = v.dataset.src; v.load(); }
    const p = v.play();
    if (p && p.catch) p.catch(() => {
      // Autoplay bloqueado → la foto queda visible (sin gris).
      v.parentElement.classList.remove("video-playing");
    });
  }

  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const v = entry.target;
      if (entry.isIntersecting) {
        tryPlay(v);
      } else {
        v.pause();
      }
    });
  }, { rootMargin: "150px 0px 150px 0px", threshold: 0.1 });

  videos.forEach(v => io.observe(v));

  // Reintento global: si el usuario toca/scrollea la página (gesto que iOS
  // acepta para desbloquear media), reintentamos reproducir los visibles.
  let retried = false;
  function retryVisible() {
    if (retried) return;
    retried = true;
    videos.forEach(v => {
      const r = v.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) tryPlay(v);
    });
  }
  ["touchstart", "click", "scroll"].forEach(ev =>
    window.addEventListener(ev, () => { retried = false; retryVisible(); }, { passive: true })
  );
}

// ═══ ARRANQUE DEL CATÁLOGO ═══
// El catálogo NO se construye durante la intro: en el celular, armar las
// tarjetas + decodificar imágenes mientras corre la animación pesada de la
// intro ahoga al iPhone y la congela justo en el logo. Lo construimos recién
// cuando la intro terminó (el hero se ve primero; el catálogo está más abajo).
// E11: poblar ITEMS desde la API antes del arranque original.
async function _bootCatalog(){
  if (window.__LS_BOOTED) return;
  window.__LS_BOOTED = true;
  try {
    await catalogoInicial;
    const anteriores = cart.length;
    cart = prendasCarrito().map(p => p.id);
    guardarCarrito();
    if (cart.length !== anteriores) avisoCarrito("Quitamos del carrito las prendas que ya no están disponibles.");
  } catch (_) {
    catalogoEstado = "error";
    avisoCarrito(CATALOGO_ERROR);
  }
  init();
  actualizarConteos();
  iniciarRuta();
}

// Arranque temprano del carrusel: en cuanto el DOM esté listo, no esperamos
// la intro. La sección está debajo del fold y no compite con la animación
// inicial — solo asegura que cuando el usuario scrollee, ya está moviéndose.
// E11: pedir las fichas durante la intro antes de construir el carrusel y el catálogo.
const catalogoInicial = cargarCatalogo().then(catalogo => {
  ITEMS = catalogo;
  catalogoEstado = "listo";
});
catalogoInicial.then(_bootCarouselEarly, _bootCarouselEarly);
if (window.__LS_REVEALED) {
  // La intro ya terminó antes de que cargaran estos JS → armar ya mismo.
  _bootCatalog();
} else {
  // Esperar al reveal de la intro (lo dispara el <script> inline del HTML).
  window.__LS_ON_REVEAL = _bootCatalog;
}
// Salvaguarda: si por alguna razón el reveal no lo disparó, armar en load.
window.addEventListener("load", () => {
  if (window.__LS_REVEALED) setTimeout(_bootCatalog, 50);
});
