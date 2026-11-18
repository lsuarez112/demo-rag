import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Conocimiento } from "@/components/conocimiento";
import { Datos } from "@/components/datos";
import { Login } from "@/components/login";
import { Codigo, Lugar } from "@/components/lugar";
import { Preguntar } from "@/components/preguntar";
import { api, usarClave, type Estado } from "@/lib/api";

// La clave se recuerda en este navegador para no pedirla en cada visita.
function claveGuardada() {
  try {
    return localStorage.getItem("clave") ?? "";
  } catch {
    return "";
  }
}

function guardarClave(clave: string) {
  try {
    if (clave) localStorage.setItem("clave", clave);
    else localStorage.removeItem("clave");
  } catch {
    // Sin almacenamiento disponible, la clave se pide de nuevo la próxima vez.
  }
}

export default function App() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [comprobando, setComprobando] = useState(() => claveGuardada() !== "");

  async function entrar(clave: string) {
    usarClave(clave);
    try {
      setEstado(await api<Estado>("estado"));
      guardarClave(clave);
      return "";
    } catch (err) {
      return err instanceof Error ? err.message : "No se pudo entrar.";
    }
  }

  // Si hay una clave guardada, se prueba al abrir la página.
  useEffect(() => {
    const clave = claveGuardada();
    if (clave) entrar(clave).finally(() => setComprobando(false));
  }, []);

  const recargar = async () => setEstado(await api<Estado>("estado"));

  function salir() {
    guardarClave("");
    usarClave("");
    setEstado(null);
  }

  return (
    <main className="mx-auto grid max-w-4xl gap-10 px-4 pt-6 pb-20">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">RAG para text-to-SQL</h1>
          <p className="text-muted-foreground">
            Una pregunta en español se convierte en SQL sobre una mini tienda. Esta página muestra
            cada paso, dónde se ejecuta y cuánto tarda.
          </p>
        </div>
        {estado && (
          <Button variant="outline" size="sm" onClick={salir}>
            <LogOut data-icon="inline-start" />
            Salir
          </Button>
        )}
      </header>

      {!estado && !comprobando && <Login claveInicial={claveGuardada()} alEntrar={entrar} />}

      {estado && (
        <>
          <section className="grid gap-4">
            <h2 className="text-lg font-semibold">Dónde corre cada cosa</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Card size="sm">
                <CardHeader>
                  <CardTitle>
                    <Lugar sitio="servidor" />
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground">
                  El proceso de Node (tu PC o el KVM). Calcula los embeddings con un modelo local,{" "}
                  <Codigo>{estado.config.modeloEmbeddings}</Codigo>, y arma el prompt. No gasta
                  crédito.
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>
                    <Lugar sitio="supabase" />
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground">
                  Postgres con pgvector. Guarda los datos de la tienda y la tabla{" "}
                  <Codigo>conocimiento</Codigo> con sus vectores. Hace la búsqueda por similitud y
                  ejecuta el SQL.
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader>
                  <CardTitle>
                    <Lugar sitio="anthropic" />
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground">
                  El modelo <Codigo>{estado.config.modeloSql}</Codigo> escribe el SQL. Es el único
                  paso que gasta crédito. Nunca ve los datos de la tienda, solo el prompt.
                </CardContent>
              </Card>
            </div>
          </section>

          <Preguntar config={estado.config} />
          <Datos estado={estado} recargar={recargar} />
          <Conocimiento estado={estado} recargar={recargar} />
        </>
      )}
    </main>
  );
}
