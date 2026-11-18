// INGESTA: texto → modelo de embeddings → vector → tabla conocimiento.
// Se corre una vez, y de nuevo cada vez que cambia src/sql/conocimiento.ts.
import { crearSupabase } from "./config.js";
import { CONOCIMIENTO } from "./conocimiento.js";
import { embeberDocumentos, MODELO_EMBEDDINGS } from "./embeddings.js";

const supabase = crearSupabase();

console.log(`Calculando ${CONOCIMIENTO.length} embeddings con ${MODELO_EMBEDDINGS}...`);
const vectores = await embeberDocumentos(CONOCIMIENTO.map((p) => p.busqueda));

// Upsert por título: actualiza las piezas de este archivo y deja intactas las
// que se agregaron desde el panel. Una pieza que se saca de conocimiento.ts
// no se borra sola de la tabla.
const { error } = await supabase.from("conocimiento").upsert(
  CONOCIMIENTO.map((p, i) => ({
    tipo: p.tipo,
    titulo: p.titulo,
    busqueda: p.busqueda,
    contenido: p.contenido,
    sql: p.sql ?? null,
    embedding: vectores[i],
  })),
  { onConflict: "titulo" },
);
if (error) throw new Error(`No se pudo insertar el conocimiento: ${error.message}`);

for (const p of CONOCIMIENTO) console.log(`✔ ${p.tipo.padEnd(7)} ${p.titulo}`);
console.log(`\nListo: ${CONOCIMIENTO.length} piezas en la tabla conocimiento.`);
