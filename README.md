# RAG para text-to-SQL

Demo mínima: una pregunta en español se convierte en SQL sobre una mini tienda. El RAG decide qué descripciones de tablas y qué ejemplos pregunta → SQL llegan al prompt.

- **Base de conocimiento:** 4 descripciones de tablas y 4 pares pregunta → SQL, en la tabla `conocimiento` de Supabase (pgvector).
- **Embeddings:** locales, con `multilingual-e5-small` (384 dimensiones). Sin API y sin costo.
- **LLM:** Claude por la API de Anthropic. Es lo único que gasta crédito.

## Flujo

```
Ingesta (una vez):  texto → embedding → tabla conocimiento
Consulta:           pregunta → embedding → búsqueda por similitud (<=>)
                    → prompt con las tablas y ejemplos recuperados
                    → Claude escribe el SQL → se ejecuta en solo lectura
```

| Paso | Archivo |
|---|---|
| Tablas de la tienda, tabla `conocimiento`, búsqueda y ejecución | `supabase/migrations/001_init.sql` |
| El contenido de la base de conocimiento | `src/conocimiento.ts` |
| Embeddings locales | `src/embeddings.ts` |
| Ingesta | `src/ingesta.ts` |
| Búsqueda por similitud | `src/recuperar.ts` |
| Prompt, llamada a Claude y ejecución | `src/responder.ts` |
| Consola | `src/pregunta.ts` |
| Servidor: endpoints `/api` y archivos del panel | `src/servidor.ts` |
| Panel (React, Tailwind, shadcn) | `web/` |

## Puesta en marcha en tu PC

1. `npm install`
2. `npm run prueba-local`: prueba la recuperación en memoria, sin claves. La primera vez descarga el modelo (unos 120 MB).
3. En Supabase, SQL Editor: pegá y corré `supabase/migrations/001_init.sql`.
4. Completá `.env` (ver `.env.example`).
5. `npm run ingesta`
6. `npm run pregunta -- "¿a quién le vendimos más en Córdoba?"`
   Con `VER_PROMPT=1` adelante, muestra el prompt completo.
7. `npm run build` compila el panel; después `npm run servidor` y abrí http://localhost:3000.

Para modificar el panel con recarga automática, usá dos terminales: `npm run dev` (servidor, puerto 3000) y `npm run dev:web` (Vite, http://localhost:5173, que reenvía `/api` al servidor).

El panel pide el `DEMO_TOKEN`. Además de preguntar, permite cargar y editar clientes y productos y registrar ventas (sin calcular embeddings) y agregar o editar ejemplos de la base de conocimiento (vectoriza solo esa pieza).

## Subirlo al KVM

Se publica en `https://lsuarez-tools.com/demos/rag`, detrás del Traefik compartido del repo `infraHostinger` (en el KVM: `/srv/infra`). Esta app es un contenedor más en la red Docker `proxy`; no publica puertos.

- La ruta pública sale de `DEMO_SLUG` en `.env`. El compose se la pasa al build (`BASE_PATH=/demos/<slug>/`) para que Vite arme bien las URLs de los assets y de `/api`. Traefik saca el prefijo antes de pasarle el pedido al servidor, que sigue creyendo que está en `/`.
- No lleva basic auth de Traefik: la app pide su propia clave (`DEMO_TOKEN`). Sí lleva el rate limit de demos.
- `/health` responde sin tocar Supabase; lo usa el healthcheck del contenedor.

El deploy lo hace `.github/workflows/deploy.yml` en cada push a `main` (o a mano desde la pestaña Actions): sube el código por rsync a `/srv/demos/rag-ingenieria`, escribe el `.env` del servidor con los secrets del repo y reconstruye el contenedor. Las claves viven solo en los secrets de GitHub; para rotar una, se cambia el secret y se vuelve a correr el workflow.

| Secret | Qué es |
|---|---|
| `KVM_HOST`, `KVM_USER` | IP del KVM y usuario (`deploy`) |
| `KVM_SSH_KEY` | clave privada con acceso al KVM |
| `KVM_KNOWN_HOSTS` | línea `known_hosts` del KVM |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | proyecto de Supabase |
| `ANTHROPIC_API_KEY` | clave exclusiva para demos, con tope de gasto |
| `DEMO_TOKEN` | la clave que pide la página |

La carpeta `infra/` de este repo es un Traefik mínimo anterior a `infraHostinger`: no se usa en el KVM.

## Qué mirar para entenderlo

- En `src/conocimiento.ts` cada pieza tiene `busqueda` (lo que se vectoriza) y `contenido` (lo que llega al prompt). Vectorizar la lista de columnas recupera mal, porque no se parece a ninguna pregunta; `busqueda` está escrita con las palabras de quien pregunta.
- Indexar y consultar usan el mismo modelo. Si lo cambiás, cambia `vector(384)` en el SQL y hay que volver a ingestar.
- `K_TABLAS` y `K_EJEMPLOS` en `.env` controlan cuánto se recupera. Con `K_TABLAS=4` deja de ser RAG para las tablas: es context stuffing.
- El SQL lo escribe un LLM: `ejecutar_consulta` solo acepta un `SELECT` y corre en una función `STABLE`, que no puede escribir.
