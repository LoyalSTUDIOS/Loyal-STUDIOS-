/* ═══ LOYAL STUDIOS — DATA ═══ */
const WA_NUM = "59178758899";
const TIENDA = "Loyal Studios™";

const BRANDS = [
  { id:"nike",       name:"Nike",           wordmark:"NIKE",           img:"assets/brand-nike.webp" },
  { id:"jordan",     name:"Air Jordan",     wordmark:"AIR JORDAN",     img:"assets/brand-jordan.webp" },
  { id:"adidas",     name:"Adidas",         wordmark:"adidas",         img:"assets/brand-adidas.webp" },
  { id:"newbalance", name:"New Balance",    wordmark:"New Balance",    img:"assets/brand-newbalance.webp" },
  { id:"tommy",      name:"Tommy Hilfiger", wordmark:"TOMMY HILFIGER", img:"assets/brand-tommy.webp" },
  { id:"calvin",     name:"Calvin Klein",   wordmark:"Calvin Klein",   img:"assets/brand-calvin.webp" },
  { id:"guess",      name:"GUESS",          wordmark:"GUESS",          img:"assets/brand-guess-v2.webp" },
  { id:"deprimera",  name:"De Primera",     wordmark:"De Primera ✦",   img:"assets/brand-deprimera.webp" },
  { id:"columbia",   name:"Columbia",       wordmark:"Columbia",       img:"assets/odp-2025-sportchek-lp-wk43-columbia-3tile-outerwearv2.webp" },
  { id:"northface",  name:"The North Face", wordmark:"THE NORTH FACE", img:"assets/brand-northface.webp" }
];

// E11: adaptar el inventario vivo a la forma del catálogo original.
let ITEMS = [];
const apiBase = new URL(document.querySelector('meta[name="loyal-api"]').content, location.href);

async function pedirAPI(ruta, opciones) {
  const controlador = new AbortController();
  const limite = setTimeout(() => controlador.abort(), 8000);
  try {
    return await fetch(new URL(ruta, apiBase), {
      ...opciones, cache: "no-store", signal: controlador.signal
    });
  } finally {
    clearTimeout(limite);
  }
}

function normalizar(texto) {
  return (texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function centavos(precio) {
  const [entero, decimal = ""] = String(precio).split(".");
  return Number(entero) * 100 + Number(decimal.padEnd(2, "0"));
}

function bolivianos(valor) {
  const precio = (valor / 100).toFixed(2).replace(/\.00$/, "");
  return "Bs. " + precio;
}

function fichaWeb(ficha) {
  const vendida = ficha.estado === "vendida";
  const marca = normalizar(ficha.marca).replace(/[^a-z0-9]/g, "");
  const marca_id = BRANDS.find(b => [b.id, normalizar(b.name).replace(/[^a-z0-9]/g, "")].includes(marca))?.id;
  return {
    id: ficha.id, codigo: ficha.codigo || "", genero: normalizar(ficha.categoria),
    conjunto: ["conjunto", "set"].includes(normalizar(ficha.tipo).trim()),
    marca: ficha.marca, marca_id, badge: vendida ? "out" : marca_id === "deprimera" ? "dp" : "",
    nombre: ficha.nombre, costoCarrito: vendida ? null : centavos(ficha.precio),
    precio: vendida ? "Vendida" : bolivianos(centavos(ficha.precio)),
    talla: ficha.talla, efectiva: ficha.talla_efectiva || "", desc: ficha.descripcion || "", notas: [ficha.calce, ficha.defectos].filter(Boolean),
    fotos: ficha.fotos.filter(f => /^\/api\/fotos\/[a-f0-9]{64}\.jpg$/.test(f))
      .map(f => new URL(f, apiBase).href),
    stock: !vendida
  };
}

// E24: una prenda con varias tallas o unidades es una sola ficha; cada botón de talla apunta a su unidad física.
const ORDEN_TALLAS = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL"];
const TALLAS_FILTRO = ["XS", "S", "M", "L", "XL", "2XL"];

function tallasDe(texto) {
  return String(texto || "").toUpperCase().split("/").map(t => t.trim().replace(/^XXL$/, "2XL").replace(/^XXXL$/, "3XL"));
}

function ordenTalla(texto) {
  const orden = ORDEN_TALLAS.indexOf(tallasDe(texto)[0]);
  return orden < 0 ? ORDEN_TALLAS.length : orden;
}

function calce(unidad) {
  if (!unidad.efectiva || tallasDe(unidad.efectiva).join() === tallasDe(unidad.talla).join()) return "";
  const tallas = tallasDe(unidad.efectiva);
  return tallas.length > 1 ? `${tallas.slice(0, -1).join(", ")} o ${tallas.at(-1)}` : tallas[0];
}

function numeroDe(prenda) {
  return Number(/^NK-(\d+)/.exec(prenda.codigo)?.[1] || 0);
}

function agruparUnidades(unidades) {
  const grupos = new Map();
  for (const unidad of unidades) {
    const clave = [unidad.codigo || "id" + unidad.id, unidad.codigo ? unidad.genero : "", unidad.stock].join("|");
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(unidad);
  }
  const prendas = [...grupos.values()].map(grupo => {
    grupo.sort((a, b) => a.id - b.id);
    const tallas = new Map();
    for (const u of grupo) {
      const clave = [u.talla, u.efectiva, ...u.notas].join("|");
      if (!tallas.has(clave)) tallas.set(clave, { talla: u.talla, efectiva: u.efectiva, notas: u.notas, ids: [] });
      tallas.get(clave).ids.push(u.id);
    }
    const variantes = [...tallas.values()].filter(v => v.talla).sort((a, b) => ordenTalla(a.talla) - ordenTalla(b.talla));
    // E27: sin repetir lo que el dueño ya escribió. Si su detalle dice cómo calza, no se agrega «calza como»;
    // «Talla XL oversize» se muestra junto a la talla («XL oversize») y no otra vez como nota suelta.
    for (const v of variantes) {
      v.dichoCalce = v.notas.some(n => /calza/i.test(n));
      const over = v.notas.find(n => new RegExp(`^talla ${v.talla} oversize`, "i").test(n));
      v.rotulo = over ? `${v.talla} oversize` : v.talla;
      v.notas = v.notas.filter(n => n.toLowerCase() !== `talla ${v.talla} oversize`.toLowerCase());
    }
    const comunes = variantes.length ? variantes[0].notas.filter(n => variantes.every(v => v.notas.includes(n))) : [];
    const propias = variantes.flatMap(v => [
      ...(calce(v) && !v.dichoCalce ? [`Etiqueta ${v.talla}: calza como ${calce(v)}`] : []),
      ...v.notas.filter(n => !comunes.includes(n)).map(n => `Talla ${v.talla}: ${n}`)
    ]);
    return { ...grupo[0], unidades: grupo, variantes, notas: [...comunes, ...new Set(propias)] };
  });
  // Si queda al menos una unidad, la prenda no está agotada.
  const vivas = new Set(prendas.filter(p => p.stock && p.codigo).map(p => p.codigo + p.genero));
  return prendas.filter(p => p.stock || !vivas.has(p.codigo + p.genero));
}

async function cargarCatalogo() {
  const respuesta = await pedirAPI("catalogo");
  if (!respuesta.ok) throw new Error("Catálogo no disponible");
  const { disponibles, vendidas } = await respuesta.json();
  return agruparUnidades([...disponibles, ...vendidas].map(fichaWeb));
}
