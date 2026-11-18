-- Demo de RAG para text-to-SQL.
-- Parte 1: la mini tienda (los datos sobre los que se pregunta).
-- Parte 2: la base de conocimiento (lo que el RAG busca).
-- Parte 3: la ejecución de solo lectura del SQL generado.
-- Se puede correr más de una vez: borra y vuelve a crear todo lo de este demo.

create extension if not exists vector;

-- ───────────────────────── Parte 1: mini tienda ─────────────────────────

drop table if exists ventas_items, ventas, productos, clientes cascade;

create table clientes (
  id int primary key,
  nombre text not null,
  ciudad text not null,
  provincia text not null,
  email text,
  fecha_alta date not null
);

create table productos (
  id int primary key,
  nombre text not null,
  categoria text not null,
  precio numeric(12,2) not null,
  stock int not null,
  stock_minimo int not null
);

create table ventas (
  id int primary key,
  cliente_id int not null references clientes(id),
  fecha date not null,
  total numeric(12,2) not null default 0
);

create table ventas_items (
  id int generated always as identity primary key,
  venta_id int not null references ventas(id),
  producto_id int not null references productos(id),
  cantidad int not null,
  precio_unitario numeric(12,2) not null
);

insert into clientes (id, nombre, ciudad, provincia, email, fecha_alta) values
  (1, 'Ferretería El Tornillo', 'Córdoba',      'Córdoba',      'compras@eltornillo.com',  '2023-03-10'),
  (2, 'María Gómez',            'Córdoba',      'Córdoba',      'maria.gomez@mail.com',    '2023-07-22'),
  (3, 'Construcciones Sur SRL', 'Río Cuarto',   'Córdoba',      'admin@consur.com',        '2024-01-15'),
  (4, 'Juan Pérez',             'Rosario',      'Santa Fe',     'juanperez@mail.com',      '2024-02-03'),
  (5, 'Pinturería Colores',     'Rosario',      'Santa Fe',     'ventas@colores.com',      '2024-05-19'),
  (6, 'Lucía Fernández',        'Mendoza',      'Mendoza',      'lucia.f@mail.com',        '2024-08-30'),
  (7, 'Obras del Litoral SA',   'Santa Fe',     'Santa Fe',     'obras@litoral.com',       '2025-01-11'),
  (8, 'Carlos Ruiz',            'Buenos Aires', 'Buenos Aires', 'cruiz@mail.com',          '2025-04-02');

insert into productos (id, nombre, categoria, precio, stock, stock_minimo) values
  (1, 'Taladro percutor 13 mm',     'Herramientas eléctricas', 185000.00, 12, 5),
  (2, 'Amoladora angular 115 mm',   'Herramientas eléctricas', 142000.00,  3, 5),
  (3, 'Martillo carpintero',        'Herramientas manuales',    18500.00, 40, 10),
  (4, 'Juego de destornilladores',  'Herramientas manuales',    24000.00,  8, 10),
  (5, 'Látex interior 20 L',        'Pinturas',                 96000.00, 15, 6),
  (6, 'Rodillo de lana 22 cm',      'Pinturas',                  9800.00,  2, 12),
  (7, 'Cemento portland 50 kg',     'Construcción',             14500.00, 80, 30),
  (8, 'Caja de tornillos 6x40',     'Ferretería',                7200.00, 60, 20);

-- Fechas relativas a hoy, para que "ventas del mes" siempre devuelva algo.
insert into ventas (id, cliente_id, fecha) values
  (1,  1, current_date - 1),
  (2,  2, current_date - 2),
  (3,  3, current_date - 3),
  (4,  4, current_date - 5),
  (5,  1, current_date - 12),
  (6,  5, current_date - 20),
  (7,  6, current_date - 35),
  (8,  2, current_date - 48),
  (9,  7, current_date - 60),
  (10, 8, current_date - 75);

insert into ventas_items (venta_id, producto_id, cantidad, precio_unitario) values
  (1, 1, 2, 185000.00), (1, 8, 10, 7200.00),
  (2, 5, 1, 96000.00),  (2, 6, 2, 9800.00),
  (3, 7, 40, 14500.00), (3, 3, 4, 18500.00),
  (4, 2, 1, 142000.00),
  (5, 4, 5, 24000.00),  (5, 8, 20, 7200.00), (5, 3, 6, 18500.00),
  (6, 5, 6, 96000.00),  (6, 6, 12, 9800.00),
  (7, 1, 1, 185000.00),
  (8, 3, 1, 18500.00),  (8, 8, 2, 7200.00),
  (9, 7, 60, 14500.00), (9, 2, 2, 142000.00),
  (10, 4, 1, 24000.00);

update ventas v
set total = (
  select sum(i.cantidad * i.precio_unitario) from ventas_items i where i.venta_id = v.id
);

-- ───────────────────── Parte 2: base de conocimiento ─────────────────────
-- Cada fila es una pieza de conocimiento: la descripción de una tabla o un
-- par pregunta → SQL. El embedding se calcula sobre "busqueda" (escrita con
-- las palabras de quien pregunta); al prompt llega "contenido".
-- vector(384) = dimensiones de multilingual-e5-small. Si cambiás de modelo de
-- embeddings, cambia este número y hay que volver a ingestar todo.

drop table if exists conocimiento cascade;

create table conocimiento (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('tabla', 'ejemplo')),
  titulo text not null unique,
  busqueda text not null,    -- lo que se convierte en vector
  contenido text not null,   -- lo que llega al prompt
  sql text,                  -- solo en los ejemplos: la consulta de referencia
  embedding vector(384) not null
);

-- Con 8 filas no hace falta índice; con miles conviene este:
-- create index on conocimiento using hnsw (embedding vector_cosine_ops);

-- La búsqueda por similitud. <=> es la distancia coseno: 0 = igual, 2 = opuesto.
-- similitud = 1 - distancia.
create or replace function buscar_conocimiento(
  query_embedding vector(384),
  filtro_tipo text,
  match_count int default 3
)
returns table (
  id bigint,
  tipo text,
  titulo text,
  contenido text,
  sql text,
  similitud double precision
)
language sql stable
as $$
  select c.id, c.tipo, c.titulo, c.contenido, c.sql,
         (1 - (c.embedding <=> query_embedding))::double precision as similitud
  from conocimiento c
  where c.tipo = filtro_tipo
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- ─────────────────── Parte 3: ejecutar el SQL generado ───────────────────
-- El SQL lo escribe un LLM, así que no se le da permiso de escritura:
--  · solo acepta una sentencia que empiece con SELECT o WITH
--  · la función es STABLE: Postgres rechaza INSERT/UPDATE/DELETE dentro de ella

create or replace function ejecutar_consulta(consulta text)
returns jsonb
language plpgsql stable
as $$
declare
  limpia text := regexp_replace(btrim(consulta), '[\s;]+$', '');
  resultado jsonb;
begin
  if limpia !~* '^(select|with)\M' then
    raise exception 'Solo se permiten consultas SELECT';
  end if;
  if position(';' in limpia) > 0 then
    raise exception 'Solo se permite una sentencia';
  end if;
  execute format('select coalesce(jsonb_agg(t), ''[]''::jsonb) from (%s) t', limpia)
    into resultado;
  return resultado;
end;
$$;

-- ───────────────────────────── Permisos ─────────────────────────────
-- En Supabase todo lo de "public" queda expuesto por la API a la clave anónima.
-- Se cierra: RLS sin políticas en las tablas, y las funciones solo para service_role.

alter table clientes      enable row level security;
alter table productos     enable row level security;
alter table ventas        enable row level security;
alter table ventas_items  enable row level security;
alter table conocimiento  enable row level security;

revoke execute on function ejecutar_consulta(text) from public, anon, authenticated;
revoke execute on function buscar_conocimiento(vector, text, int) from public, anon, authenticated;
grant execute on function ejecutar_consulta(text) to service_role;
grant execute on function buscar_conocimiento(vector, text, int) to service_role;
