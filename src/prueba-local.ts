// Prueba solo la RECUPERACIÓN, en memoria: sin Supabase, sin LLM y sin claves.
// Sirve para ver qué elegiría el RAG ante una pregunta y ajustar las descripciones.
import { CONOCIMIENTO } from "./conocimiento.js";
import { embeberDocumentos, embeberPregunta } from "./embeddings.js";

const preguntas = process.argv.slice(2).length
  ? [process.argv.slice(2).join(" ")]
  : [
      "¿a quién le vendimos más en Córdoba?",
      "¿qué artículos se están por agotar?",
      "¿cuánta plata entró en noviembre?",
      "¿qué es lo que más sale?",
    ];

// Los vectores están normalizados, así que el producto punto es la similitud coseno
// (lo mismo que 1 - (a <=> b) en pgvector).
const coseno = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

const vectores = await embeberDocumentos(CONOCIMIENTO.map((p) => p.busqueda));

for (const pregunta of preguntas) {
  const q = await embeberPregunta(pregunta);
  const ranking = CONOCIMIENTO.map((p, i) => ({ ...p, similitud: coseno(q, vectores[i]) })).sort(
    (a, b) => b.similitud - a.similitud,
  );
  console.log(`\n${pregunta}`);
  for (const tipo of ["tabla", "ejemplo"] as const) {
    console.log(`  ${tipo}s:`);
    for (const r of ranking.filter((r) => r.tipo === tipo)) {
      console.log(`    ${r.similitud.toFixed(3)}  ${r.titulo}`);
    }
  }
}
