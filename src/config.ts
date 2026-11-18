import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import Anthropic from "@anthropic-ai/sdk";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name} (ver .env.example)`);
  return v;
}

export function crearSupabase() {
  return createClient(need("SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"));
}

export function crearAnthropic() {
  return new Anthropic({ apiKey: need("ANTHROPIC_API_KEY") });
}

export const MODELO_SQL = process.env.SQL_MODEL ?? "claude-opus-5-5";

// Cuántas piezas de cada tipo llegan al prompt. Con 4 tablas, traer 3 filtra
// poco; con 200 tablas es la diferencia entre un prompt de 2 mil tokens y uno de 80 mil.
export const K_TABLAS = Number(process.env.K_TABLAS ?? 3);
export const K_EJEMPLOS = Number(process.env.K_EJEMPLOS ?? 2);
