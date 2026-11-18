import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type Props = {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  descripcion: React.ReactNode;
  boton: string;
  /** Texto del botón mientras se guarda. */
  ocupado?: string;
  /** Recibe los campos del formulario por su atributo name. Si falla, el error se muestra en el modal. */
  alGuardar: (campos: Record<string, string>) => Promise<void>;
  className?: string;
  children: React.ReactNode;
};

/** Modal con un formulario: maneja el envío, el estado de guardado y el error. */
export function FormDialog(p: Props) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = Object.fromEntries(
      [...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]),
    );
    setGuardando(true);
    setError("");
    try {
      await p.alGuardar(campos);
      p.alCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Dialog
      open={p.abierto}
      onOpenChange={(abierto) => {
        if (!abierto && !guardando) {
          setError("");
          p.alCerrar();
        }
      }}
    >
      <DialogContent className={cn("sm:max-w-md", p.className)}>
        <form onSubmit={enviar} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{p.titulo}</DialogTitle>
            <DialogDescription>{p.descripcion}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">{p.children}</div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={p.alCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando}>
              {guardando ? (p.ocupado ?? "Guardando…") : p.boton}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Etiqueta arriba, control abajo. */
export function Campo({
  etiqueta,
  htmlFor,
  children,
  className,
}: {
  etiqueta: string;
  htmlFor: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{etiqueta}</Label>
      {children}
    </div>
  );
}

/**
 * Desplegable de shadcn para usar dentro de un FormDialog: viaja en el
 * formulario con su name y arranca con la primera opción elegida.
 */
export function Selector({
  id,
  name,
  opciones,
}: {
  id: string;
  name: string;
  opciones: { value: string; label: string }[];
}) {
  return (
    <Select name={name} items={opciones} defaultValue={opciones[0]?.value} required>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opciones.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
