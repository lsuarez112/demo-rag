import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DataTable, type Columna } from "@/components/data-table";
import { Campo, FormDialog } from "@/components/form-dialog";
import { Codigo, Lugar } from "@/components/lugar";
import { api, type EjemploGuardado, type Estado, type Pieza } from "@/lib/api";

export function Conocimiento({ estado, recargar }: { estado: Estado; recargar: () => Promise<void> }) {
  /** "nuevo" es alta; una pieza es edición; null es cerrado. */
  const [modal, setModal] = useState<Pieza | "nuevo" | null>(null);
  const [aviso, setAviso] = useState("");
  const ejemplo = modal && modal !== "nuevo" ? modal : null;

  const columnas: Columna<Pieza>[] = [
    {
      accessorKey: "tipo",
      header: "Tipo",
      className: "w-24",
      cell: (c) => (
        <Badge variant={c.getValue() === "tabla" ? "secondary" : "outline"}>{c.getValue()}</Badge>
      ),
    },
    {
      accessorKey: "busqueda",
      header: "Texto que se vectoriza",
      className: "max-w-72 whitespace-normal",
    },
    {
      accessorKey: "sql",
      header: "SQL de referencia",
      enableSorting: false,
      className: "max-w-72",
      cell: (c) =>
        c.getValue() ? (
          <div className="truncate font-mono text-xs" title={c.getValue()}>
            {c.getValue()}
          </div>
        ) : (
          <span className="text-muted-foreground">no lleva</span>
        ),
    },
    {
      id: "acciones",
      header: "",
      enableSorting: false,
      className: "w-10",
      cell: ({ row }) =>
        row.original.tipo === "ejemplo" && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setModal(row.original)}
            aria-label={`Editar el ejemplo ${row.original.titulo}`}
          >
            <Pencil />
          </Button>
        ),
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2.5 text-lg">
          Base de conocimiento
          <Lugar sitio="servidor" />
          <Lugar sitio="supabase" />
          <span className="text-xs font-normal text-muted-foreground">
            vectoriza solo la pieza nueva o editada
          </span>
        </CardTitle>
        <CardDescription>
          Esto es lo que busca el RAG: las descripciones de las tablas y los ejemplos pregunta → SQL.
          Un ejemplo nuevo le enseña al sistema un tipo de pregunta. Al guardarlo se calcula un
          embedding para esa pieza y se inserta; las demás no se tocan.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 grid-cols-1 gap-3">
        <DataTable
          columnas={columnas}
          filas={estado.conocimiento}
          buscar="Buscar en el conocimiento…"
          acciones={
            <Button size="sm" onClick={() => setModal("nuevo")}>
              <Plus data-icon="inline-start" />
              Agregar ejemplo
            </Button>
          }
        />
        <p className="text-xs text-muted-foreground">
          Las descripciones de tablas se editan en <Codigo>src/conocimiento.ts</Codigo> y se cargan con{" "}
          <Codigo>npm run ingesta</Codigo>, que no borra los ejemplos agregados desde acá.
        </p>
        {aviso && (
          <Alert>
            <AlertDescription>{aviso}</AlertDescription>
          </Alert>
        )}
      </CardContent>

      <FormDialog
        key={`ejemplo-${ejemplo?.id ?? "nuevo"}`}
        abierto={modal !== null}
        alCerrar={() => setModal(null)}
        titulo={ejemplo ? "Editar ejemplo" : "Agregar ejemplo"}
        descripcion="Antes de guardar se verifica que el SQL corra. Después se vectoriza la pregunta con el modelo local y se guarda en Supabase."
        boton={ejemplo ? "Guardar cambios" : "Guardar ejemplo"}
        ocupado="Vectorizando…"
        className="sm:max-w-xl"
        alGuardar={async (campos) => {
          const r = await api<EjemploGuardado>(
            ejemplo ? `ejemplo/${ejemplo.id}` : "ejemplo",
            ejemplo ? "PUT" : "POST",
            campos,
          );
          await recargar();
          setAviso(
            `Ejemplo ${ejemplo ? "modificado" : "guardado"}. Embeddings calculados: 1 (${r.dimensiones} números, ${r.msEmbedding} ms). Las otras piezas no se tocaron.`,
          );
        }}
      >
        <Campo etiqueta="Pregunta" htmlFor="e-pregunta">
          <Input
            id="e-pregunta"
            name="pregunta"
            defaultValue={ejemplo?.busqueda}
            placeholder="¿Cuántos clientes hay por provincia?"
            required
            maxLength={300}
          />
        </Campo>
        <Campo etiqueta="SQL (un solo SELECT)" htmlFor="e-sql">
          <Textarea
            id="e-sql"
            name="sql"
            defaultValue={ejemplo?.sql ?? ""}
            placeholder={"select provincia, count(*) as clientes\nfrom clientes\ngroup by provincia\norder by clientes desc"}
            required
            className="min-h-36 font-mono text-xs"
          />
        </Campo>
      </FormDialog>
    </Card>
  );
}
