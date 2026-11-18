import type { SupabaseClient } from "@supabase/supabase-js";
import { embeberPregunta } from "./embeddings.js";

export type Recuperado = {
  id: number;
  tipo: "tabla" | "ejemplo";
  titulo: string;
  contenido: string;
  sql: string | null;
  similitud: number;
};

/**
 * El paso que hace que esto sea RAG y no context stuffing:
 * pregunta → vector → las piezas más parecidas por significado.
 */
export async function recuperar(
  supabase: SupabaseClient,
  pregunta: string,
  kTablas: number,
  kEjemplos: number,
) {
  // En este servidor: el modelo de embeddings corre local.
  const t0 = Date.now();
  const vector = await embeberPregunta(pregunta);
  const msEmbedding = Date.now() - t0;

  // En Supabase: pgvector ordena por distancia coseno (<=>).
  const buscar = async (tipo: string, k: number) => {
    const { data, error } = await supabase.rpc("buscar_conocimiento", {
      query_embedding: vector,
      filtro_tipo: tipo,
      match_count: k,
    });
    if (error) throw new Error(`buscar_conocimiento falló: ${error.message}`);
    return (data ?? []) as Recuperado[];
  };

  const t1 = Date.now();
  const [tablas, ejemplos] = await Promise.all([
    buscar("tabla", kTablas),
    buscar("ejemplo", kEjemplos),
  ]);
  return { tablas, ejemplos, vector, msEmbedding, msBusqueda: Date.now() - t1 };
}
