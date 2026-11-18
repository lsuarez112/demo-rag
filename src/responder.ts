// CONSULTA: pregunta → embedding → búsqueda por similitud → prompt con lo
// recuperado → el LLM escribe el SQL → se ejecuta en modo solo lectura.
import Anthropic from "@anthropic-ai/sdk";
import { crearAnthropic, crearSupabase, K_EJEMPLOS, K_TABLAS, MODELO_SQL } from "./config.js";
import { recuperar, type Recuperado } from "./recuperar.js";

const SISTEMA = `Convertís preguntas de negocio en una consulta SQL para PostgreSQL.

Reglas:
- Usá solo las tablas y columnas descritas en el mensaje. Si con eso no alcanza para responder, devolvé exactamente: NO_SE_PUEDE
- Escribí una sola sentencia SELECT, sin punto y coma final.
- Los ejemplos muestran el estilo y los joins habituales de esta base; adaptalos a la pregunta, no los copies.
- Para comparar textos que escribe el usuario (nombres, ciudades) usá ilike.
- Respondé únicamente con el SQL, sin explicación y sin bloque de código.`;

export type Respuesta = {
  pregunta: string;
  tablas: Recuperado[];
  ejemplos: Recuperado[];
  prompt: string;
  modelo: string;
  tokens: { entrada: number; salida: number };
  /** null si el modelo dijo que con lo recuperado no se puede responder. */
  sql: string | null;
  filas: Record<string, unknown>[];
  /** Mensaje de Postgres si el SQL generado falló al ejecutarse. */
  errorSql: string | null;
  /** Para el panel: los primeros números del vector de la pregunta y su largo. */
  vector: { dimensiones: number; muestra: number[] };
  /** Milisegundos de cada paso. */
  ms: { embedding: number; busqueda: number; llm: number; ejecucion: number };
};

export const supabase = crearSupabase();
const anthropic = crearAnthropic();

function armarPrompt(pregunta: string, tablas: Recuperado[], ejemplos: Recuperado[]) {
  const esquema = tablas.map((t) => t.contenido).join("\n\n");
  const fewShot = ejemplos.map((e) => `Pregunta: ${e.contenido}\nSQL:\n${e.sql}`).join("\n\n");
  return `Tablas disponibles:\n\n${esquema}\n\nEjemplos:\n\n${fewShot}\n\nPregunta: ${pregunta}`;
}

async function generarSql(prompt: string) {
  try {
    return await anthropic.beta.messages.create({
      model: MODELO_SQL,
      max_tokens: 16000,
      output_config: { effort: "low" },
      // Si el modelo rechaza el pedido, la API lo reintenta en otro modelo.
      // Haiku no admite este parámetro.
      ...(MODELO_SQL.includes("haiku")
        ? {}
        : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      system: SISTEMA,
      messages: [{ role: "user", content: prompt }],
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      throw new Error("ANTHROPIC_API_KEY inválida.");
    } else if (error instanceof Anthropic.RateLimitError) {
      throw new Error("Límite de pedidos de Anthropic alcanzado; probá de nuevo en un minuto.");
    } else if (error instanceof Anthropic.APIError) {
      throw new Error(`Error de la API de Anthropic (${error.status}): ${error.message}`);
    }
    throw error;
  }
}

export async function responder(pregunta: string): Promise<Respuesta> {
  // 1. Recuperación
  const { tablas, ejemplos, vector, msEmbedding, msBusqueda } = await recuperar(
    supabase,
    pregunta,
    K_TABLAS,
    K_EJEMPLOS,
  );

  // 2. Generación
  const prompt = armarPrompt(pregunta, tablas, ejemplos);
  const t0 = Date.now();
  const mensaje = await generarSql(prompt);
  const msLlm = Date.now() - t0;
  if (mensaje.stop_reason === "refusal") throw new Error("El modelo rechazó el pedido.");

  const texto = mensaje.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();
  // Por si el modelo igual envuelve la respuesta en un bloque de código.
  const sql = texto.replace(/^```(?:sql)?\s*/i, "").replace(/\s*```$/, "").trim();

  const base = {
    pregunta,
    tablas,
    ejemplos,
    prompt,
    modelo: mensaje.model,
    tokens: { entrada: mensaje.usage.input_tokens, salida: mensaje.usage.output_tokens },
    vector: { dimensiones: vector.length, muestra: vector.slice(0, 6) },
  };
  const ms = { embedding: msEmbedding, busqueda: msBusqueda, llm: msLlm, ejecucion: 0 };
  if (!sql || sql === "NO_SE_PUEDE") return { ...base, ms, sql: null, filas: [], errorSql: null };

  // 3. Ejecución (solo lectura, ver ejecutar_consulta en la migración)
  const t1 = Date.now();
  const { data, error } = await supabase.rpc("ejecutar_consulta", { consulta: sql });
  ms.ejecucion = Date.now() - t1;
  if (error) return { ...base, ms, sql, filas: [], errorSql: error.message };
  return { ...base, ms, sql, filas: data as Record<string, unknown>[], errorSql: null };
}
