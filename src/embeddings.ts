import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

// Embeddings locales: el modelo corre en tu máquina, sin API ni costo.
// La primera vez descarga ~120 MB y los guarda en caché.
// multilingual-e5-small: 384 dimensiones, funciona bien en español.
export const MODELO_EMBEDDINGS = "Xenova/multilingual-e5-small";
export const DIMENSIONES = 384;

let extractor: Promise<FeatureExtractionPipeline> | null = null;

function cargar() {
  extractor ??= pipeline("feature-extraction", MODELO_EMBEDDINGS, { dtype: "q8" });
  return extractor;
}

async function embeber(textos: string[]): Promise<number[][]> {
  const modelo = await cargar();
  const salida = await modelo(textos, { pooling: "mean", normalize: true });
  return salida.tolist() as number[][];
}

// Los modelos e5 se entrenaron con un prefijo distinto según el rol del texto:
// "passage: " para lo que se guarda y "query: " para lo que se pregunta.
// Sin los prefijos la búsqueda funciona peor.

/** Para la ingesta: el conocimiento que se guarda. */
export function embeberDocumentos(textos: string[]) {
  return embeber(textos.map((t) => `passage: ${t}`));
}

/** Para la consulta: la pregunta del usuario. Mismo modelo que la ingesta. */
export async function embeberPregunta(pregunta: string) {
  const [vector] = await embeber([`query: ${pregunta}`]);
  return vector;
}
