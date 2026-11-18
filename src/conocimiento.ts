// La base de conocimiento: esto es el CONTENIDO. El RAG es lo que decide
// qué parte de esto llega al prompt en cada pregunta.

export type Pieza = {
  tipo: "tabla" | "ejemplo";
  titulo: string;
  /**
   * Texto que se convierte en vector. Se escribe con las palabras que usaría
   * alguien al preguntar, no con las del esquema: una lista de columnas no se
   * parece a ninguna pregunta. En los ejemplos es la pregunta misma.
   */
  busqueda: string;
  /** Texto que llega al prompt si la pieza es recuperada. */
  contenido: string;
  /** Solo en los ejemplos: la consulta de referencia. */
  sql?: string;
};

export const TABLAS: Pieza[] = [
  {
    tipo: "tabla",
    titulo: "clientes",
    busqueda:
      "Clientes: quiénes nos compran, a quién le vendemos, personas y empresas, en qué ciudad o provincia están, de dónde son, datos de contacto, clientes nuevos.",
    contenido: `Tabla clientes: las personas y empresas que nos compran. Sirve para saber quién es un cliente, dónde está (ciudad, provincia) y desde cuándo es cliente.
Columnas:
- id (int, clave primaria)
- nombre (text): nombre de la persona o razón social
- ciudad (text): por ejemplo 'Córdoba', 'Rosario', 'Río Cuarto'
- provincia (text): por ejemplo 'Córdoba', 'Santa Fe', 'Mendoza'
- email (text)
- fecha_alta (date): cuándo se dio de alta`,
  },
  {
    tipo: "tabla",
    titulo: "productos",
    busqueda:
      "Productos: artículos del catálogo, precios de lista, categorías, stock, existencias, inventario, faltantes, qué hay que reponer, qué se está por agotar.",
    contenido: `Tabla productos: el catálogo de artículos que vendemos, con su precio de lista y sus existencias en depósito. Sirve para inventario, stock, faltantes y reposición.
Columnas:
- id (int, clave primaria)
- nombre (text)
- categoria (text): por ejemplo 'Herramientas eléctricas', 'Pinturas', 'Construcción'
- precio (numeric): precio de lista actual
- stock (int): unidades disponibles hoy
- stock_minimo (int): por debajo de este número hay que reponer`,
  },
  {
    tipo: "tabla",
    titulo: "ventas",
    busqueda:
      "Ventas: facturación, ingresos, plata que entró, cuánto vendimos o facturamos en un día, mes o año, importe total de cada venta, fecha de la venta, cuánto compró cada cliente.",
    contenido: `Tabla ventas: una fila por cada venta o factura hecha a un cliente (la cabecera). Sirve para facturación, ingresos, cuánto se vendió en un período y cuánto le vendimos a cada cliente.
Columnas:
- id (int, clave primaria)
- cliente_id (int): referencia a clientes.id
- fecha (date): día de la venta
- total (numeric): importe total de la venta en pesos`,
  },
  {
    tipo: "tabla",
    titulo: "ventas_items",
    busqueda:
      "Detalle de ventas: qué productos se vendieron en cada venta, cuántas unidades, renglones de la factura, productos más vendidos, lo que más sale.",
    contenido: `Tabla ventas_items: el detalle de cada venta, una fila por producto vendido (los renglones de la factura). Sirve para saber qué productos se vendieron, cuántas unidades y cuáles son los más vendidos.
Columnas:
- id (int, clave primaria)
- venta_id (int): referencia a ventas.id
- producto_id (int): referencia a productos.id
- cantidad (int): unidades vendidas en ese renglón
- precio_unitario (numeric): precio al que se vendió cada unidad`,
  },
];

export const EJEMPLOS: Pieza[] = [
  {
    tipo: "ejemplo",
    titulo: "ventas del mes",
    busqueda: "¿Cuánto vendimos este mes?",
    contenido: "¿Cuánto vendimos este mes?",
    sql: `select count(*) as cantidad_ventas, coalesce(sum(total), 0) as total_vendido
from ventas
where fecha >= date_trunc('month', current_date)`,
  },
  {
    tipo: "ejemplo",
    titulo: "stock bajo",
    busqueda: "¿Qué productos tienen stock bajo y hay que reponer?",
    contenido: "¿Qué productos tienen stock bajo y hay que reponer?",
    sql: `select nombre, stock, stock_minimo
from productos
where stock < stock_minimo
order by stock`,
  },
  {
    tipo: "ejemplo",
    titulo: "compras de un cliente",
    busqueda: "¿Qué le vendimos al cliente Ferretería El Tornillo y cuánto gastó en total?",
    contenido: "¿Qué le vendimos al cliente Ferretería El Tornillo y cuánto gastó en total?",
    sql: `select v.id as venta, v.fecha, v.total
from ventas v
join clientes c on c.id = v.cliente_id
where c.nombre ilike '%Ferretería El Tornillo%'
order by v.fecha desc`,
  },
  {
    tipo: "ejemplo",
    titulo: "top 5 productos",
    busqueda: "¿Cuáles son los 5 productos más vendidos?",
    contenido: "¿Cuáles son los 5 productos más vendidos?",
    sql: `select p.nombre, sum(i.cantidad) as unidades_vendidas
from ventas_items i
join productos p on p.id = i.producto_id
group by p.nombre
order by unidades_vendidas desc
limit 5`,
  },
];

export const CONOCIMIENTO: Pieza[] = [...TABLAS, ...EJEMPLOS];
