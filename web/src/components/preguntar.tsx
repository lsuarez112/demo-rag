import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablaConScroll } from "@/components/data-table";
import { BORDE, Codigo, Lugar, type Sitio } from "@/components/lugar";
import { api, type Estado, type Recuperado, type Respuesta } from "@/lib/api";
import { cn } from "@/lib/utils";

const SUGERENCIAS = [
  "¿A quién le vendimos más en Córdoba?",
  "¿Qué artículos se están por agotar?",
  "¿Cuánta plata entró este mes?",
  "¿Qué es lo que más sale?",
];

function Paso(p: {
  titulo: string;
  sitio: Sitio;
  ms?: number;
  explica: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Card className={cn("border-l-4", BORDE[p.sitio])}>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2.5">
          {p.titulo}
          <Lugar sitio={p.sitio} />
          {p.ms !== undefined && (
            <span className="text-xs font-normal text-muted-foreground tabular-nums">{p.ms} ms</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-muted-foreground">{p.explica}</p>
        {p.children}
      </CardContent>
    </Card>
  );
}

function Bloque({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="flex max-h-96 flex-col rounded-lg bg-muted">
      <pre className="p-3 font-mono text-[0.8rem] whitespace-pre-wrap">{children}</pre>
    </ScrollArea>
  );
}

function Piezas({ titulo, lista }: { titulo: string; lista: Recuperado[] }) {
  return (
    <div>
      <div className="font-medium">{titulo}</div>
      {lista.map((p) => (
        <div key={p.id} className="my-1.5 flex items-center gap-2.5">
          <span className="w-11 text-muted-foreground tabular-nums">{p.similitud.toFixed(3)}</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            {/* Las similitudes de este modelo se mueven entre 0,75 y 0,90: se amplía ese rango. */}
            <div
              className="h-full bg-supabase"
              style={{ width: `${Math.max(4, Math.min(100, ((p.similitud - 0.7) / 0.2) * 100))}%` }}
            />
          </div>
          <span className="max-w-[55%] truncate" title={p.titulo}>
            {p.titulo}
          </span>
        </div>
      ))}
    </div>
  );
}

function Resultado({ filas }: { filas: Record<string, unknown>[] }) {
  if (!filas.length) return <p>La consulta no devolvió filas.</p>;
  const columnas = Object.keys(filas[0]);
  return (
    <TablaConScroll>
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow>
            {columnas.map((c) => (
              <TableHead key={c}>{c}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {filas.map((f, i) => (
            <TableRow key={i}>
              {columnas.map((c) => (
                <TableCell key={c}>{f[c] == null ? "" : String(f[c])}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
    </TablaConScroll>
  );
}

export function Preguntar({ config }: { config: Estado["config"] }) {
  const [pregunta, setPregunta] = useState("");
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState("");
  const [r, setR] = useState<Respuesta | null>(null);

  async function preguntar(texto: string) {
    if (!texto.trim() || pensando) return;
    setPregunta(texto);
    setPensando(true);
    setError("");
    try {
      setR(await api<Respuesta>("preguntar", "POST", { pregunta: texto }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo responder.");
    } finally {
      setPensando(false);
    }
  }

  return (
    <section className="grid gap-4">
      <h2 className="text-lg font-semibold">Hacé una pregunta</h2>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          preguntar(pregunta);
        }}
      >
        <Input
          value={pregunta}
          onChange={(e) => setPregunta(e.target.value)}
          placeholder="¿A quién le vendimos más en Córdoba?"
          aria-label="Pregunta"
          required
          className="min-w-64 flex-1"
        />
        <Button type="submit" disabled={pensando}>
          {pensando ? "Pensando…" : "Preguntar"}
        </Button>
      </form>
      <div className="flex flex-wrap gap-1.5">
        {SUGERENCIAS.map((s) => (
          <Button key={s} variant="secondary" size="sm" disabled={pensando} onClick={() => preguntar(s)}>
            {s}
          </Button>
        ))}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {r && (
        <div className="grid gap-4">
          <Paso
            titulo="1 · La pregunta se convierte en vector"
            sitio="servidor"
            ms={r.ms.embedding}
            explica="El mismo modelo que se usó en la ingesta transforma la pregunta en una lista de números que representa su significado. Preguntas con sentido parecido dan vectores cercanos, aunque usen otras palabras."
          >
            <Bloque>
              [{r.vector.muestra.map((x) => x.toFixed(4)).join(", ")}, …] {"  "}
              {r.vector.dimensiones} números en total
            </Bloque>
          </Paso>

          <Paso
            titulo="2 · Búsqueda por similitud"
            sitio="supabase"
            ms={r.ms.busqueda}
            explica={
              <>
                pgvector compara ese vector con los de la tabla <Codigo>conocimiento</Codigo> usando{" "}
                <Codigo>order by embedding &lt;=&gt; vector_pregunta limit k</Codigo> y devuelve las
                piezas más cercanas. Este filtro es lo que lo hace RAG: al prompt llegan{" "}
                {config.kTablas} tablas y {config.kEjemplos} ejemplos, no todo.
              </>
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Piezas titulo="Tablas" lista={r.tablas} />
              <Piezas titulo="Ejemplos" lista={r.ejemplos} />
            </div>
            <p className="text-xs text-muted-foreground">
              El número es la similitud coseno: 1 sería idéntico. Con este modelo casi todo cae entre
              0,75 y 0,90; importa el orden, no el valor.
            </p>
          </Paso>

          <Paso
            titulo="3 · Se arma el prompt"
            sitio="servidor"
            explica="Se pega el texto de las tablas recuperadas, los ejemplos pregunta → SQL (el few-shot dinámico) y la pregunta. Es texto plano: los vectores no viajan al modelo."
          >
            <Collapsible>
              <CollapsibleTrigger className="group flex items-center gap-1 text-muted-foreground hover:text-foreground">
                <ChevronRight className="size-4 transition-transform group-data-panel-open:rotate-90" />
                Ver el prompt completo
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2">
                <Bloque>{r.prompt}</Bloque>
              </CollapsibleContent>
            </Collapsible>
          </Paso>

          <Paso
            titulo="4 · El modelo escribe el SQL"
            sitio="anthropic"
            ms={r.ms.llm}
            explica="Claude recibe el prompt y devuelve una consulta. Solo conoce las tablas que le llegaron en el paso 2."
          >
            <Bloque>
              {r.sql ?? "El modelo indicó que con las tablas recuperadas no se puede responder."}
            </Bloque>
            <p className="text-xs text-muted-foreground">
              {r.modelo} · {r.tokens.entrada} tokens de entrada · {r.tokens.salida} de salida
            </p>
          </Paso>

          <Paso
            titulo="5 · Se ejecuta la consulta"
            sitio="supabase"
            ms={r.sql ? r.ms.ejecucion : undefined}
            explica={
              <>
                La función <Codigo>ejecutar_consulta</Codigo> solo acepta un <Codigo>SELECT</Codigo> y
                corre en modo de solo lectura, porque el SQL lo escribió un modelo.
              </>
            }
          >
            {r.errorSql ? (
              <Alert variant="destructive">
                <AlertDescription>El SQL falló al ejecutarse: {r.errorSql}</AlertDescription>
              </Alert>
            ) : r.sql ? (
              <Resultado filas={r.filas} />
            ) : (
              <p>No se ejecutó nada.</p>
            )}
          </Paso>
        </div>
      )}
    </section>
  );
}
