import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, type Columna } from "@/components/data-table";
import { Campo, FormDialog, Selector } from "@/components/form-dialog";
import { Lugar } from "@/components/lugar";
import {
  api,
  fecha,
  pesos,
  type Cliente,
  type Estado,
  type Producto,
  type Venta,
  type VentaCreada,
} from "@/lib/api";

/** Qué modal está abierto. "nuevo" es alta; un objeto es edición de esa fila. */
type Modal =
  | { tipo: "cliente"; fila: Cliente | "nuevo" }
  | { tipo: "producto"; fila: Producto | "nuevo" }
  | { tipo: "venta" }
  | null;

const SIN_EMBEDDINGS = " Embeddings calculados: 0.";

function BotonEditar({ nombre, alHacerClic }: { nombre: string; alHacerClic: () => void }) {
  return (
    <Button variant="ghost" size="icon-sm" onClick={alHacerClic} aria-label={`Editar ${nombre}`}>
      <Pencil />
    </Button>
  );
}

export function Datos({ estado, recargar }: { estado: Estado; recargar: () => Promise<void> }) {
  const [modal, setModal] = useState<Modal>(null);
  const [aviso, setAviso] = useState("");

  const columnasClientes: Columna<Cliente>[] = [
    { accessorKey: "id", header: "#", className: "w-12 text-right tabular-nums" },
    { accessorKey: "nombre", header: "Nombre" },
    { accessorKey: "ciudad", header: "Ciudad" },
    { accessorKey: "provincia", header: "Provincia" },
    { accessorKey: "email", header: "Email", cell: (c) => c.getValue() ?? "" },
    { accessorKey: "fecha_alta", header: "Alta", cell: (c) => fecha(c.getValue()) },
    {
      id: "acciones",
      header: "",
      enableSorting: false,
      className: "w-10",
      cell: ({ row }) => (
        <BotonEditar
          nombre={row.original.nombre}
          alHacerClic={() => setModal({ tipo: "cliente", fila: row.original })}
        />
      ),
    },
  ];

  const columnasProductos: Columna<Producto>[] = [
    { accessorKey: "id", header: "#", className: "w-12 text-right tabular-nums" },
    { accessorKey: "nombre", header: "Nombre" },
    { accessorKey: "categoria", header: "Categoría" },
    {
      accessorKey: "precio",
      header: "Precio",
      className: "text-right tabular-nums",
      cell: (c) => pesos(c.getValue()),
    },
    {
      accessorKey: "stock",
      header: "Stock",
      className: "text-right tabular-nums",
      cell: ({ row }) =>
        row.original.stock < row.original.stock_minimo ? (
          <span className="font-semibold text-destructive">{row.original.stock}</span>
        ) : (
          row.original.stock
        ),
    },
    { accessorKey: "stock_minimo", header: "Mínimo", className: "text-right tabular-nums" },
    {
      id: "acciones",
      header: "",
      enableSorting: false,
      className: "w-10",
      cell: ({ row }) => (
        <BotonEditar
          nombre={row.original.nombre}
          alHacerClic={() => setModal({ tipo: "producto", fila: row.original })}
        />
      ),
    },
  ];

  const columnasVentas: Columna<Venta>[] = [
    { accessorKey: "id", header: "#", className: "w-12 text-right tabular-nums" },
    { accessorKey: "fecha", header: "Fecha", cell: (c) => fecha(c.getValue()) },
    { id: "cliente", header: "Cliente", accessorFn: (v) => v.clientes?.nombre ?? "" },
    {
      id: "detalle",
      header: "Detalle",
      enableSorting: false,
      className: "min-w-56 whitespace-normal",
      accessorFn: (v) =>
        v.ventas_items.map((i) => `${i.cantidad} × ${i.productos?.nombre ?? "?"}`).join(", "),
    },
    {
      accessorKey: "total",
      header: "Total",
      className: "text-right tabular-nums",
      cell: (c) => pesos(c.getValue()),
    },
  ];

  const cliente = modal?.tipo === "cliente" && modal.fila !== "nuevo" ? modal.fila : null;
  const producto = modal?.tipo === "producto" && modal.fila !== "nuevo" ? modal.fila : null;

  async function guardado(mensaje: string) {
    await recargar();
    setAviso(mensaje + SIN_EMBEDDINGS);
  }

  const agregar = (texto: string, abrir: Modal) => (
    <Button size="sm" onClick={() => setModal(abrir)}>
      <Plus data-icon="inline-start" />
      {texto}
    </Button>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2.5 text-lg">
          Datos de la tienda
          <Lugar sitio="supabase" />
          <span className="text-xs font-normal text-muted-foreground">
            cargar datos no calcula embeddings
          </span>
        </CardTitle>
        <CardDescription>
          Estas son las filas sobre las que se pregunta. Los vectores describen el esquema y los
          ejemplos, no las filas: al cargar o editar un cliente, un producto o una venta no hay nada
          que recalcular. Cargá algo y repetí una pregunta para ver el cambio.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 grid-cols-1 gap-3">
        <Tabs defaultValue="clientes" className="min-w-0">
          <TabsList>
            <TabsTrigger value="clientes">Clientes ({estado.clientes.length})</TabsTrigger>
            <TabsTrigger value="productos">Productos ({estado.productos.length})</TabsTrigger>
            <TabsTrigger value="ventas">Ventas ({estado.ventas.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="clientes">
            <DataTable
              columnas={columnasClientes}
              filas={estado.clientes}
              buscar="Buscar cliente…"
              acciones={agregar("Agregar cliente", { tipo: "cliente", fila: "nuevo" })}
            />
          </TabsContent>
          <TabsContent value="productos">
            <DataTable
              columnas={columnasProductos}
              filas={estado.productos}
              buscar="Buscar producto…"
              acciones={agregar("Agregar producto", { tipo: "producto", fila: "nuevo" })}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              En rojo, el stock que está por debajo del mínimo.
            </p>
          </TabsContent>
          <TabsContent value="ventas">
            <DataTable
              columnas={columnasVentas}
              filas={estado.ventas}
              buscar="Buscar venta…"
              acciones={agregar("Registrar venta", { tipo: "venta" })}
            />
          </TabsContent>
        </Tabs>

        {aviso && (
          <Alert>
            <AlertDescription>{aviso}</AlertDescription>
          </Alert>
        )}
      </CardContent>

      <FormDialog
        key={`cliente-${cliente?.id ?? "nuevo"}`}
        abierto={modal?.tipo === "cliente"}
        alCerrar={() => setModal(null)}
        titulo={cliente ? "Editar cliente" : "Agregar cliente"}
        descripcion="Se guarda en la tabla clientes de Supabase."
        boton={cliente ? "Guardar cambios" : "Agregar cliente"}
        alGuardar={async (campos) => {
          const c = await api<Cliente>(
            cliente ? `cliente/${cliente.id}` : "cliente",
            cliente ? "PUT" : "POST",
            campos,
          );
          await guardado(
            `Cliente #${c.id} ${cliente ? "modificado" : "agregado"}: ${c.nombre}, ${c.ciudad} (${c.provincia}).`,
          );
        }}
      >
        <Campo etiqueta="Nombre o razón social" htmlFor="c-nombre">
          <Input id="c-nombre" name="nombre" defaultValue={cliente?.nombre} required maxLength={120} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Ciudad" htmlFor="c-ciudad">
            <Input id="c-ciudad" name="ciudad" defaultValue={cliente?.ciudad} required maxLength={120} />
          </Campo>
          <Campo etiqueta="Provincia" htmlFor="c-provincia">
            <Input
              id="c-provincia"
              name="provincia"
              defaultValue={cliente?.provincia}
              required
              maxLength={120}
            />
          </Campo>
        </div>
        <Campo etiqueta="Email (opcional)" htmlFor="c-email">
          <Input id="c-email" name="email" type="email" defaultValue={cliente?.email ?? ""} maxLength={120} />
        </Campo>
      </FormDialog>

      <FormDialog
        key={`producto-${producto?.id ?? "nuevo"}`}
        abierto={modal?.tipo === "producto"}
        alCerrar={() => setModal(null)}
        titulo={producto ? "Editar producto" : "Agregar producto"}
        descripcion="Se guarda en la tabla productos de Supabase."
        boton={producto ? "Guardar cambios" : "Agregar producto"}
        alGuardar={async (campos) => {
          const p = await api<Producto>(
            producto ? `producto/${producto.id}` : "producto",
            producto ? "PUT" : "POST",
            campos,
          );
          await guardado(
            `Producto #${p.id} ${producto ? "modificado" : "agregado"}: ${p.nombre}, ${pesos(p.precio)}, stock ${p.stock}.`,
          );
        }}
      >
        <Campo etiqueta="Nombre" htmlFor="p-nombre">
          <Input id="p-nombre" name="nombre" defaultValue={producto?.nombre} required maxLength={120} />
        </Campo>
        <Campo etiqueta="Categoría" htmlFor="p-categoria">
          <Input
            id="p-categoria"
            name="categoria"
            defaultValue={producto?.categoria}
            required
            maxLength={120}
            list="categorias"
          />
          <datalist id="categorias">
            {[...new Set(estado.productos.map((p) => p.categoria))].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Campo>
        <div className="grid grid-cols-3 gap-3">
          <Campo etiqueta="Precio" htmlFor="p-precio">
            <Input
              id="p-precio"
              name="precio"
              type="number"
              min={0}
              step="0.01"
              defaultValue={producto?.precio}
              required
            />
          </Campo>
          <Campo etiqueta="Stock" htmlFor="p-stock">
            <Input id="p-stock" name="stock" type="number" min={0} step={1} defaultValue={producto?.stock} required />
          </Campo>
          <Campo etiqueta="Stock mínimo" htmlFor="p-minimo">
            <Input
              id="p-minimo"
              name="stockMinimo"
              type="number"
              min={0}
              step={1}
              defaultValue={producto?.stock_minimo}
              required
            />
          </Campo>
        </div>
      </FormDialog>

      <FormDialog
        abierto={modal?.tipo === "venta"}
        alCerrar={() => setModal(null)}
        titulo="Registrar venta"
        descripcion="Crea una fila en ventas y otra en ventas_items, con fecha de hoy y el precio de lista."
        boton="Registrar venta"
        alGuardar={async (campos) => {
          const v = await api<VentaCreada>("venta", "POST", campos);
          await guardado(
            `Venta #${v.id} registrada: ${v.cantidad} × ${v.producto} a ${v.cliente}, ${pesos(v.total)}.`,
          );
        }}
      >
        <Campo etiqueta="Cliente" htmlFor="v-cliente">
          <Selector
            id="v-cliente"
            name="clienteId"
            opciones={estado.clientes.map((c) => ({
              value: String(c.id),
              label: `${c.nombre} (${c.ciudad})`,
            }))}
          />
        </Campo>
        <Campo etiqueta="Producto" htmlFor="v-producto">
          <Selector
            id="v-producto"
            name="productoId"
            opciones={estado.productos.map((p) => ({
              value: String(p.id),
              label: `${p.nombre} · ${pesos(p.precio)}`,
            }))}
          />
        </Campo>
        <Campo etiqueta="Cantidad" htmlFor="v-cantidad" className="max-w-32">
          <Input id="v-cantidad" name="cantidad" type="number" min={1} max={1000} step={1} defaultValue={1} required />
        </Campo>
      </FormDialog>
    </Card>
  );
}
