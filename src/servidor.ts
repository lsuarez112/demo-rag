// Servidor web del demo, pensado para el KVM: sirve la app de React ya
// compilada (web/dist) y unos pocos endpoints bajo /api.
// Cada pregunta gasta crédito de Anthropic, así que todo /api pide una clave.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { timingSafeEqual } from "node:crypto";
import path from "node:path";
import { responder, supabase } from "./responder.js";
import { embeberDocumentos, embeberPregunta, MODELO_EMBEDDINGS } from "./embeddings.js";
import { K_EJEMPLOS, K_TABLAS, MODELO_SQL } from "./config.js";

const PUERTO = Number(process.env.PORT ?? 3000);
const CLAVE = process.env.DEMO_TOKEN;
if (!CLAVE) throw new Error("Falta DEMO_TOKEN: la clave que se pide en la página (ver .env.example)");

function claveCorrecta(recibida: string | undefined) {
  const a = Buffer.from(recibida ?? "");
  const b = Buffer.from(CLAVE!);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Error con el código HTTP que le corresponde. */
class ErrorHttp extends Error {
  constructor(
    public estado: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

type Cuerpo = Record<string, unknown>;

async function leerJson(req: IncomingMessage): Promise<Cuerpo> {
  let cuerpo = "";
  for await (const parte of req) {
    cuerpo += parte;
    if (cuerpo.length > 20_000) throw new ErrorHttp(413, "Pedido demasiado largo.");
  }
  try {
    return JSON.parse(cuerpo);
  } catch {
    throw new ErrorHttp(400, "El cuerpo no es JSON válido.");
  }
}

function texto(valor: unknown, campo: string, obligatorio = true) {
  const t = String(valor ?? "").trim();
  if (obligatorio && !t) throw new ErrorHttp(400, `Falta ${campo}.`);
  if (t.length > 120) throw new ErrorHttp(400, `${campo} es demasiado largo.`);
  return t;
}

function numero(valor: unknown, campo: string, { entero = false, max = 1e9 } = {}) {
  const n = Number(valor);
  if (valor === "" || valor == null || !Number.isFinite(n) || n < 0 || n > max) {
    throw new ErrorHttp(400, `${campo} tiene que ser un número entre 0 y ${max}.`);
  }
  if (entero && !Number.isInteger(n)) throw new ErrorHttp(400, `${campo} tiene que ser entero.`);
  return n;
}

const hoy = () => new Date().toISOString().slice(0, 10);

/** Las tablas de la tienda usan ids numéricos sin secuencia: se toma el siguiente. */
async function siguienteId(tabla: "clientes" | "productos" | "ventas") {
  const { data, error } = await supabase
    .from(tabla)
    .select("id")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`);
  return (data?.id ?? 0) + 1;
}

/** Lo que el panel necesita para dibujarse: configuración, datos y el conocimiento cargado. */
async function estado() {
  const [clientes, productos, ventas, conocimiento] = await Promise.all([
    supabase.from("clientes").select("id, nombre, ciudad, provincia, email, fecha_alta").order("id"),
    supabase
      .from("productos")
      .select("id, nombre, categoria, precio, stock, stock_minimo")
      .order("id"),
    supabase
      .from("ventas")
      .select("id, fecha, total, clientes(nombre), ventas_items(cantidad, productos(nombre))")
      .order("id", { ascending: false })
      .limit(200),
    supabase.from("conocimiento").select("id, tipo, titulo, busqueda, sql").order("id"),
  ]);
  const error = clientes.error ?? productos.error ?? ventas.error ?? conocimiento.error;
  if (error) throw new Error(`No se pudo leer Supabase: ${error.message}`);
  return {
    config: {
      modeloEmbeddings: MODELO_EMBEDDINGS,
      modeloSql: MODELO_SQL,
      kTablas: K_TABLAS,
      kEjemplos: K_EJEMPLOS,
    },
    clientes: clientes.data,
    productos: productos.data,
    ventas: ventas.data,
    conocimiento: conocimiento.data,
  };
}

// ── DATOS de la tienda: ninguna de estas funciones calcula embeddings, porque
// los vectores describen el esquema y los ejemplos, no las filas. ──

/** Crea un cliente, o lo modifica si viene el id. */
async function guardarCliente(cuerpo: Cuerpo, id?: number) {
  const campos = {
    nombre: texto(cuerpo.nombre, "el nombre"),
    ciudad: texto(cuerpo.ciudad, "la ciudad"),
    provincia: texto(cuerpo.provincia, "la provincia"),
    email: texto(cuerpo.email, "el email", false) || null,
  };
  if (id === undefined) {
    const fila = { id: await siguienteId("clientes"), ...campos, fecha_alta: hoy() };
    const { error } = await supabase.from("clientes").insert(fila);
    if (error) throw new Error(`No se pudo crear el cliente: ${error.message}`);
    return fila;
  }
  const { data, error } = await supabase
    .from("clientes")
    .update(campos)
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) throw new Error(`No se pudo modificar el cliente: ${error.message}`);
  if (!data) throw new ErrorHttp(404, "Ese cliente no existe.");
  return data;
}

/** Crea un producto, o lo modifica si viene el id. */
async function guardarProducto(cuerpo: Cuerpo, id?: number) {
  const campos = {
    nombre: texto(cuerpo.nombre, "el nombre"),
    categoria: texto(cuerpo.categoria, "la categoría"),
    precio: numero(cuerpo.precio, "El precio"),
    stock: numero(cuerpo.stock, "El stock", { entero: true, max: 1e6 }),
    stock_minimo: numero(cuerpo.stockMinimo, "El stock mínimo", { entero: true, max: 1e6 }),
  };
  if (id === undefined) {
    const fila = { id: await siguienteId("productos"), ...campos };
    const { error } = await supabase.from("productos").insert(fila);
    if (error) throw new Error(`No se pudo crear el producto: ${error.message}`);
    return fila;
  }
  const { data, error } = await supabase
    .from("productos")
    .update(campos)
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) throw new Error(`No se pudo modificar el producto: ${error.message}`);
  if (!data) throw new ErrorHttp(404, "Ese producto no existe.");
  return data;
}

async function agregarVenta(cuerpo: Cuerpo) {
  const clienteId = Number(cuerpo.clienteId);
  const productoId = Number(cuerpo.productoId);
  const cantidad = Number(cuerpo.cantidad);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 1000) {
    throw new ErrorHttp(400, "La cantidad tiene que ser un entero entre 1 y 1000.");
  }

  const { data: producto } = await supabase
    .from("productos")
    .select("nombre, precio")
    .eq("id", productoId)
    .maybeSingle();
  const { data: cliente } = await supabase
    .from("clientes")
    .select("nombre")
    .eq("id", clienteId)
    .maybeSingle();
  if (!producto || !cliente) throw new ErrorHttp(400, "Cliente o producto inexistente.");

  const id = await siguienteId("ventas");
  const total = Number(producto.precio) * cantidad;

  const { error: errorVenta } = await supabase
    .from("ventas")
    .insert({ id, cliente_id: clienteId, fecha: hoy(), total });
  if (errorVenta) throw new Error(`No se pudo crear la venta: ${errorVenta.message}`);

  const { error: errorItem } = await supabase.from("ventas_items").insert({
    venta_id: id,
    producto_id: productoId,
    cantidad,
    precio_unitario: producto.precio,
  });
  if (errorItem) throw new Error(`No se pudo crear el detalle: ${errorItem.message}`);

  return { id, cliente: cliente.nombre, producto: producto.nombre, cantidad, total };
}

/**
 * CONOCIMIENTO: crea un ejemplo pregunta → SQL, o lo modifica si viene el id.
 * Acá sí hay que vectorizar, pero solo esta pieza: las otras filas no se tocan.
 */
async function guardarEjemplo(cuerpo: Cuerpo, id?: number) {
  const pregunta = String(cuerpo.pregunta ?? "").trim();
  const sql = String(cuerpo.sql ?? "")
    .trim()
    .replace(/;+\s*$/, "");
  if (!pregunta || !sql) throw new ErrorHttp(400, "Faltan la pregunta o el SQL.");
  if (pregunta.length > 300) throw new ErrorHttp(400, "La pregunta es demasiado larga.");

  // Un ejemplo con SQL roto le enseña errores al modelo: se prueba antes de guardarlo.
  const { error: errorSql } = await supabase.rpc("ejecutar_consulta", { consulta: sql });
  if (errorSql) throw new ErrorHttp(400, `El SQL del ejemplo no corre: ${errorSql.message}`);

  const t0 = Date.now();
  const [embedding] = await embeberDocumentos([pregunta]);
  const msEmbedding = Date.now() - t0;

  const fila = {
    tipo: "ejemplo",
    titulo: pregunta.slice(0, 80),
    busqueda: pregunta,
    contenido: pregunta,
    sql,
    embedding,
  };
  if (id === undefined) {
    const { error } = await supabase.from("conocimiento").upsert(fila, { onConflict: "titulo" });
    if (error) throw new Error(`No se pudo guardar el ejemplo: ${error.message}`);
  } else {
    const { data, error } = await supabase
      .from("conocimiento")
      .update(fila)
      .eq("id", id)
      .eq("tipo", "ejemplo")
      .select("id")
      .maybeSingle();
    if (error) throw new Error(`No se pudo modificar el ejemplo: ${error.message}`);
    if (!data) throw new ErrorHttp(404, "Ese ejemplo no existe.");
  }
  return { titulo: fila.titulo, msEmbedding, dimensiones: embedding.length };
}

// ── Archivos de la app de React ──

const DIST = path.resolve("web/dist");
const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

async function servirApp(url: string, res: ServerResponse) {
  const pedido = path.join(DIST, decodeURIComponent(url.split("?")[0]));
  const dentro = pedido === DIST || pedido.startsWith(DIST + path.sep);
  // Lo que no es un archivo con extensión conocida recibe la app.
  const archivo = dentro && TIPOS[path.extname(pedido)] ? pedido : path.join(DIST, "index.html");
  try {
    const contenido = await readFile(archivo);
    const esAsset = archivo.includes(`${path.sep}assets${path.sep}`);
    res.writeHead(200, {
      "content-type": TIPOS[path.extname(archivo)],
      // Los assets llevan un hash en el nombre: se pueden guardar para siempre.
      "cache-control": esAsset ? "public, max-age=31536000, immutable" : "no-cache",
    });
    res.end(contenido);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end(
      archivo.endsWith("index.html")
        ? "Falta compilar el panel: npm run build"
        : "No existe.",
    );
  }
}

async function rutaApi(req: IncomingMessage, url: string) {
  if (!claveCorrecta(req.headers["x-demo-token"] as string | undefined)) {
    throw new ErrorHttp(401, "Clave incorrecta.");
  }
  // /api/<recurso>[/<id>]
  const [recurso, idTexto] = url.slice("/api/".length).split("/");
  const id = idTexto === undefined ? undefined : Number(idTexto);
  if (id !== undefined && !Number.isInteger(id)) throw new ErrorHttp(400, "Id inválido.");
  const accion = `${req.method} ${recurso}${id === undefined ? "" : "/:id"}`;

  switch (accion) {
    case "GET estado":
      return estado();
    case "POST preguntar": {
      const pregunta = String((await leerJson(req)).pregunta ?? "").trim();
      if (!pregunta) throw new ErrorHttp(400, "Falta la pregunta.");
      return responder(pregunta);
    }
    case "POST cliente":
    case "PUT cliente/:id":
      return guardarCliente(await leerJson(req), id);
    case "POST producto":
    case "PUT producto/:id":
      return guardarProducto(await leerJson(req), id);
    case "POST venta":
      return agregarVenta(await leerJson(req));
    case "POST ejemplo":
    case "PUT ejemplo/:id":
      return guardarEjemplo(await leerJson(req), id);
    default:
      throw new ErrorHttp(404, "No existe.");
  }
}

const servidor = createServer(async (req, res) => {
  const url = req.url ?? "/";
  // Para el healthcheck del contenedor: no toca Supabase ni gasta crédito.
  if (url === "/health") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    res.end('{"ok":true}');
    return;
  }
  if (!url.startsWith("/api/")) {
    if (req.method === "GET") return servirApp(url, res);
    res.writeHead(405).end();
    return;
  }

  const json = (codigo: number, cuerpo: unknown) => {
    res.writeHead(codigo, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(cuerpo));
  };
  try {
    json(200, await rutaApi(req, url));
  } catch (error) {
    if (error instanceof ErrorHttp) return json(error.estado, { error: error.message });
    console.error(error);
    json(500, { error: error instanceof Error ? error.message : "Error interno." });
  }
});

// Carga el modelo de embeddings antes de aceptar pedidos, para que la primera
// pregunta no tarde de más.
await embeberPregunta("hola");
servidor.listen(PUERTO, () => console.log(`Demo en http://localhost:${PUERTO}`));
