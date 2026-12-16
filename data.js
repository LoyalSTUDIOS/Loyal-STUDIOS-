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
    id: ficha.id, codigo: ficha.codigo, genero: normalizar(ficha.categoria),
    marca: ficha.marca, marca_id, badge: vendida ? "out" : marca_id === "deprimera" ? "dp" : "",
    nombre: ficha.nombre, costoCarrito: vendida ? null : centavos(ficha.precio),
    precio: vendida ? "Vendida" : bolivianos(centavos(ficha.precio)),
    talla: ficha.talla, tallas: ficha.talla ? [ficha.talla] : [], desc: ficha.descripcion || "", notas: [ficha.calce, ficha.defectos].filter(Boolean),
    fotos: ficha.fotos.filter(f => /^\/api\/fotos\/[a-f0-9]{64}\.jpg$/.test(f))
      .map(f => new URL(f, apiBase).href),
    stock: !vendida
  };
}

async function cargarCatalogo() {
  const respuesta = await pedirAPI("catalogo");
  if (!respuesta.ok) throw new Error("Catálogo no disponible");
  const { disponibles, vendidas } = await respuesta.json();
  return [...disponibles, ...vendidas].map(fichaWeb);
}
