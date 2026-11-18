import { useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** Una columna de TanStack más la clase que llevan su encabezado y sus celdas. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Columna<T> = ColumnDef<T, any> & { className?: string };

/**
 * Tabla dentro de un ScrollArea de shadcn, con tope de altura. Se usa <table>
 * directo y no el Table de shadcn porque ese trae su propio contenedor con
 * scroll, que impediría dejar fijo el encabezado.
 */
export function TablaConScroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="flex max-h-96 flex-col rounded-lg border">
      <table className="w-full caption-bottom text-sm">{children}</table>
    </ScrollArea>
  );
}

type Props<T> = {
  columnas: Columna<T>[];
  filas: T[];
  /** Texto del buscador. Si no se pasa, no hay buscador. */
  buscar?: string;
  /** Botones que van a la derecha del buscador. */
  acciones?: React.ReactNode;
  vacio?: string;
};

export function DataTable<T>({ columnas, filas, buscar, acciones, vacio }: Props<T>) {
  const [orden, setOrden] = useState<SortingState>([]);
  const [filtro, setFiltro] = useState("");

  const tabla = useReactTable({
    data: filas,
    columns: columnas,
    state: { sorting: orden, globalFilter: filtro },
    onSortingChange: setOrden,
    onGlobalFilterChange: setFiltro,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const clase = (def: ColumnDef<T, unknown>) => (def as Columna<T>).className;
  const visibles = tabla.getRowModel().rows;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {(buscar || acciones) && (
        <div className="flex flex-wrap items-center gap-2">
          {buscar && (
            <Input
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder={buscar}
              aria-label={buscar}
              className="max-w-xs"
            />
          )}
          <div className="ml-auto flex gap-2">{acciones}</div>
        </div>
      )}

      <TablaConScroll>
          <TableHeader className="sticky top-0 z-10 bg-card">
            {tabla.getHeaderGroups().map((grupo) => (
              <TableRow key={grupo.id}>
                {grupo.headers.map((h) => {
                  const sentido = h.column.getIsSorted();
                  const Icono = sentido === "asc" ? ArrowUp : sentido === "desc" ? ArrowDown : ChevronsUpDown;
                  return (
                    <TableHead key={h.id} className={clase(h.column.columnDef)}>
                      {h.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={h.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          <Icono className={cn("size-3.5", !sentido && "opacity-40")} />
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {visibles.length ? (
              visibles.map((fila) => (
                <TableRow key={fila.id}>
                  {fila.getVisibleCells().map((celda) => (
                    <TableCell key={celda.id} className={clase(celda.column.columnDef)}>
                      {flexRender(celda.column.columnDef.cell, celda.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columnas.length} className="h-20 text-center text-muted-foreground">
                  {filtro ? "Nada coincide con la búsqueda." : (vacio ?? "Sin filas.")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
      </TablaConScroll>
    </div>
  );
}
