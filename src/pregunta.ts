// Uso por consola: npm run pregunta -- "¿a quién le vendimos más en Córdoba?"
import { responder } from "./responder.js";
import type { Recuperado } from "./recuperar.js";

const pregunta = process.argv.slice(2).join(" ");
if (!pregunta) {
  console.error('Uso: npm run pregunta -- "¿a quién le vendimos más en Córdoba?"');
  process.exit(1);
}

function mostrar(titulo: string, filas: Recuperado[]) {
  console.log(`\n${titulo}`);
  for (const f of filas) console.log(`  ${f.similitud.toFixed(3)}  ${f.titulo}`);
}

const r = await responder(pregunta);

console.log(`Pregunta: ${r.pregunta}`);
mostrar("Tablas recuperadas (similitud):", r.tablas);
mostrar("Ejemplos recuperados (similitud):", r.ejemplos);
if (process.env.VER_PROMPT) console.log(`\n── Prompt ──\n${r.prompt}\n────────────`);

console.log(`\nSQL generado (${r.modelo}):\n${r.sql ?? "(ninguno)"}`);
console.log(`\n(${r.tokens.entrada} tokens de entrada · ${r.tokens.salida} de salida)`);

if (r.sql === null) {
  console.log("\nCon las tablas recuperadas no se puede responder esa pregunta.");
} else if (r.errorSql) {
  console.error(`\nEl SQL falló al ejecutarse: ${r.errorSql}`);
  process.exitCode = 1;
} else {
  console.log(`\nResultado (${r.filas.length} filas):`);
  if (r.filas.length) console.table(r.filas);
}
