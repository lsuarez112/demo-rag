# Etapa 1: compila el panel de React. Solo el resultado (web/dist) pasa a la imagen final.
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web ./
# Ruta pública desde la que se sirve la app (con barra al final). El compose
# pasa /demos/<slug>/; sin el argumento queda en /.
ARG BASE_PATH=/
ENV BASE_PATH=$BASE_PATH
RUN npm run build

# Etapa 2: el servidor. Imagen basada en Debian: onnxruntime (los embeddings
# locales) no corre en Alpine.
FROM node:22-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# Descarga el modelo de embeddings durante el build, para que el contenedor
# arranque sin depender de internet.
RUN node -e "import('@huggingface/transformers').then(m => m.pipeline('feature-extraction', 'Xenova/multilingual-e5-small', { dtype: 'q8' }))"

COPY tsconfig.json ./
COPY src ./src
COPY --from=web /web/dist ./web/dist

# El contenedor corre sin root y con el disco en solo lectura (ver compose):
# lo único escribible es /tmp, donde tsx guarda su caché.
ENV PORT=3000 HOME=/tmp
USER node
EXPOSE 3000
CMD ["node_modules/.bin/tsx", "src/servidor.ts"]
