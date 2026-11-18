// Tipos y llamadas al servidor de Node. La clave viaja en cada pedido.

export type Cliente = {
  id: number;
  nombre: string;
  ciudad: string;
  provincia: string;
  email: string | null;
  fecha_alta: string;
};

export type Producto = {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
  stock: number;
  stock_minimo: number;
};

export type Venta = {
  id: number;
  fecha: string;
  total: number;
  clientes: { nombre: string } | null;
  ventas_items: { cantidad: number; productos: { nombre: string } | null }[];
};

export type Pieza = {
  id: number;
  tipo: "tabla" | "ejemplo";
  titulo: string;
  busqueda: string;
  sql: string | null;
};

export type Estado = {
  config: { modeloEmbeddings: string; modeloSql: string; kTablas: number; kEjemplos: number };
  clientes: Cliente[];
  productos: Producto[];
  ventas: Venta[];
  conocimiento: Pieza[];
};

export type Recuperado = { id: number; titulo: string; similitud: number };

export type Respuesta = {
  pregunta: string;
  tablas: Recuperado[];
  ejemplos: Recuperado[];
  prompt: string;
  modelo: string;
  tokens: { entrada: number; salida: number };
  sql: string | null;
  filas: Record<string, unknown>[];
  errorSql: string | null;
  vector: { dimensiones: number; muestra: number[] };
  ms: { embedding: number; busqueda: number; llm: number; ejecucion: number };
};

export type VentaCreada = {
  id: number;
  cliente: string;
  producto: string;
  cantidad: number;
  total: number;
};

export type EjemploGuardado = { titulo: string; msEmbedding: number; dimensiones: number };

let clave = "";
export function usarClave(nueva: string) {
  clave = nueva;
}

export async function api<T>(ruta: string, metodo = "GET", cuerpo?: unknown): Promise<T> {
  // BASE_URL es "/" en tu PC y "/demos/<slug>/" en el KVM (ver vite.config.ts).
  const res = await fetch(`${import.meta.env.BASE_URL}api/${ruta}`, {
    method: metodo,
    headers: { "content-type": "application/json", "x-demo-token": clave },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const datos = await res.json().catch(() => ({ error: `El servidor respondió ${res.status}.` }));
  if (!res.ok) throw new Error(datos.error ?? `El servidor respondió ${res.status}.`);
  return datos as T;
}

export const pesos = (n: number) =>
  Number(n).toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

export const fecha = (iso: string) => iso.split("-").reverse().join("/");
