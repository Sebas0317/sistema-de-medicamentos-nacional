-- SNSDM — Esquema relacional PostgreSQL listo para Supabase (Auth + RLS + Realtime)
-- Alineado con el Diagrama de Clases/Paquetes del proyecto y principios de Ley 1581 de 2012.

create extension if not exists "pgcrypto";

-- 1. Entidades base
create table if not exists public.eps (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  nit text unique not null,
  telefono text,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.farmacias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  direccion text not null,
  telefono text,
  horario text,
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  documento text unique,
  email text unique not null,
  telefono text,
  rol text not null check (rol in ('paciente', 'eps', 'farmacia', 'proveedor', 'admin')),
  eps_id uuid references public.eps(id),
  entidad_id uuid,
  entidad_nombre text,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Catálogo de medicamentos (compatible con INVIMA CUM / ATC)
create table if not exists public.medicamentos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text,
  codigo_atc text not null,
  codigo_cum text,
  registro_invima text,
  categoria text not null,
  presentacion text,
  laboratorio text,
  requiere_autorizacion boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Inventario con reserva atómica (stock_reservado <= stock)
create table if not exists public.inventario (
  id uuid primary key default gen_random_uuid(),
  farmacia_id uuid not null references public.farmacias(id) on delete cascade,
  medicamento_id uuid not null references public.medicamentos(id) on delete cascade,
  stock integer not null default 0 check (stock >= 0),
  stock_reservado integer not null default 0 check (stock_reservado >= 0 and stock_reservado <= stock),
  stock_minimo integer not null default 10 check (stock_minimo >= 0),
  ultima_actualizacion timestamptz not null default now(),
  unique (farmacia_id, medicamento_id)
);

-- 4. Reservas con código QR verificable
create table if not exists public.reservas (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.profiles(id),
  medicamento_id uuid not null references public.medicamentos(id),
  farmacia_id uuid not null references public.farmacias(id),
  cantidad integer not null default 1 check (cantidad >= 1),
  codigo_qr text unique not null,
  fecha_reclamacion date not null,
  hora_reclamacion time not null,
  estado text not null check (estado in ('pendiente', 'confirmada', 'entregada', 'cancelada')),
  es_a_domicilio boolean not null default false,
  direccion text,
  notas text,
  created_at timestamptz not null default now()
);

-- 5. Autorizaciones EPS
create table if not exists public.autorizaciones (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid references public.reservas(id) on delete set null,
  paciente_id uuid not null references public.profiles(id),
  medicamento_id uuid not null references public.medicamentos(id),
  eps_id uuid not null references public.eps(id),
  tipo text not null default 'medicamento' check (tipo in ('medicamento', 'extension_formula')),
  estado text not null check (estado in ('pendiente', 'aprobada', 'rechazada', 'cancelada')),
  cobertura text default 'Pendiente',
  motivo_rechazo text,
  observaciones text,
  fecha_solicitud timestamptz not null default now(),
  fecha_respuesta timestamptz
);

-- 6. Entregas (con soporte para entregas parciales / "pendientes")
create table if not exists public.entregas (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid not null references public.reservas(id) on delete cascade,
  farmacia_id uuid not null references public.farmacias(id),
  paciente_id uuid not null references public.profiles(id),
  medicamento_id uuid not null references public.medicamentos(id),
  cantidad_solicitada integer not null default 1 check (cantidad_solicitada >= 1),
  cantidad_entregada integer not null default 0 check (cantidad_entregada >= 0),
  cantidad_pendiente integer not null default 1 check (cantidad_pendiente >= 0),
  estado text not null check (estado in ('pendiente', 'lista', 'parcial', 'entregada', 'fallida')),
  firma_digital text,
  motivo_fallo text,
  es_a_domicilio boolean not null default false,
  direccion text,
  fecha_asignacion timestamptz not null default now(),
  fecha_entrega timestamptz
);

-- 7. Lista de espera inteligente ("Avísame cuando llegue")
create table if not exists public.lista_espera (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.profiles(id) on delete cascade,
  medicamento_id uuid not null references public.medicamentos(id) on delete cascade,
  farmacia_id uuid not null references public.farmacias(id) on delete cascade,
  estado text not null default 'esperando' check (estado in ('esperando', 'notificada', 'cancelada')),
  created_at timestamptz not null default now(),
  notified_at timestamptz
);

-- 8. Suministros de proveedores
create table if not exists public.suministros (
  id uuid primary key default gen_random_uuid(),
  proveedor_id uuid not null references public.profiles(id),
  farmacia_id uuid not null references public.farmacias(id),
  medicamento_id uuid not null references public.medicamentos(id),
  cantidad integer not null check (cantidad >= 1),
  numero_lote text not null,
  fecha_vencimiento date not null,
  condiciones_transporte text,
  observaciones text,
  created_at timestamptz not null default now()
);

-- 9. Auditoría centralizada (sumidero transversal)
create table if not exists public.auditoria (
  id uuid primary key default gen_random_uuid(),
  accion text not null,
  detalle text not null,
  usuario_id uuid references public.profiles(id),
  usuario_rol text not null,
  created_at timestamptz not null default now()
);

-- === ROW LEVEL SECURITY (RLS) ===
alter table public.profiles enable row level security;
alter table public.inventario enable row level security;
alter table public.reservas enable row level security;
alter table public.autorizaciones enable row level security;
alter table public.entregas enable row level security;
alter table public.lista_espera enable row level security;
alter table public.auditoria enable row level security;

-- Políticas mínimas de ejemplo por rol
create policy "Usuarios ven su propio perfil" on public.profiles
  for select using (auth.uid() = id);

create policy "Inventario legible por autenticados" on public.inventario
  for select using (auth.role() = 'authenticated');

create policy "Pacientes ven y crean sus reservas" on public.reservas
  for select using (auth.uid() = paciente_id);

create policy "Pacientes gestionan su lista de espera" on public.lista_espera
  for all using (auth.uid() = paciente_id);

-- === REALTIME ===
alter publication supabase_realtime add table public.inventario;
alter publication supabase_realtime add table public.reservas;
alter publication supabase_realtime add table public.autorizaciones;
alter publication supabase_realtime add table public.entregas;
alter publication supabase_realtime add table public.lista_espera;
