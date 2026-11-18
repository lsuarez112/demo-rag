import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Codigo } from "@/components/lugar";

type Props = {
  claveInicial: string;
  /** Devuelve el mensaje de error, o vacío si la clave sirvió. */
  alEntrar: (clave: string) => Promise<string>;
};

export function Login({ claveInicial, alEntrar }: Props) {
  const [clave, setClave] = useState(claveInicial);
  const [visible, setVisible] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState("");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEntrando(true);
    setError(await alEntrar(clave));
    setEntrando(false);
  }

  return (
    <Card className="mx-auto mt-10 max-w-sm">
      <CardHeader>
        <CardTitle>Clave del demo</CardTitle>
        <CardDescription>
          Es el <Codigo>DEMO_TOKEN</Codigo> del <Codigo>.env</Codigo>. Se pide porque cada pregunta
          gasta crédito de Anthropic.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={enviar} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="clave">Clave</Label>
            <div className="relative">
              <Input
                id="clave"
                type={visible ? "text" : "password"}
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                autoComplete="current-password"
                autoFocus
                required
                className="pr-9"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute top-0.5 right-0.5"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? "Ocultar la clave" : "Ver la clave"}
                aria-pressed={visible}
              >
                {visible ? <EyeOff /> : <Eye />}
              </Button>
            </div>
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" disabled={entrando}>
            {entrando ? "Entrando…" : "Entrar"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
