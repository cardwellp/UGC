-- Golden Hour Academy platform: database setup
-- Paste this whole file into Supabase > SQL Editor > New query, then click Run.
-- Built "multi-school" from day one: every course, product and student belongs to a school.
-- Golden Hour UGC Academy is school #1.

create extension if not exists pgcrypto;

-- Schools (one per creator who hosts on the platform)
create table if not exists schools (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  owner_id uuid references auth.users(id),
  created_at timestamptz default now()
);

-- Courses
create table if not exists courses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  slug text not null,
  title text not null,
  created_at timestamptz default now(),
  unique (school_id, slug)
);

-- What can be bought (Essentials, Complete, Upgrade)
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  code text not null,                 -- essentials | complete | upgrade
  name text not null,
  price_cents int not null,
  grants_tier text not null check (grants_tier in ('essentials','complete')),
  unique (course_id, code)
);

-- Instagram avatars (each has a short code used in its link: ?a=CODE)
create table if not exists avatars (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  code text not null,
  name text not null,
  instagram text,
  created_at timestamptz default now(),
  unique (school_id, code)
);

-- Who has access. Keyed by email so a buyer can pay first and sign in after.
create table if not exists enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  email text not null,
  tier text not null check (tier in ('essentials','complete')),
  avatar_code text,
  amount_cents int default 0,
  stripe_session_ids text[] default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (course_id, email)
);

-- Every sale, one row each (for the avatar dashboard and refunds)
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  email text not null,
  product_code text not null,
  amount_cents int not null,
  avatar_code text,
  stripe_session_id text unique not null,
  created_at timestamptz default now()
);

-- Course progress, one row per student per course
create table if not exists progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  state jsonb not null default '{}',
  updated_at timestamptz default now(),
  primary key (user_id, course_id)
);

-- ---------- Security rules (Row Level Security) ----------
alter table schools enable row level security;
alter table courses enable row level security;
alter table products enable row level security;
alter table avatars enable row level security;
alter table enrollments enable row level security;
alter table orders enable row level security;
alter table progress enable row level security;

-- Public catalog info anyone can read
drop policy if exists "read schools" on schools;
create policy "read schools" on schools for select using (true);
drop policy if exists "read courses" on courses;
create policy "read courses" on courses for select using (true);
drop policy if exists "read products" on products;
create policy "read products" on products for select using (true);

-- A signed-in student sees only their own enrollments
drop policy if exists "own enrollments" on enrollments;
create policy "own enrollments" on enrollments for select
  using (lower(email) = lower(auth.jwt() ->> 'email'));

-- A signed-in student reads and saves only their own progress
drop policy if exists "own progress" on progress;
create policy "own progress" on progress for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- School owners can see their own school's sales, students and avatars
drop policy if exists "owner enrollments" on enrollments;
create policy "owner enrollments" on enrollments for select
  using (exists (select 1 from schools s where s.id = school_id and s.owner_id = auth.uid()));
drop policy if exists "owner orders" on orders;
create policy "owner orders" on orders for select
  using (exists (select 1 from schools s where s.id = school_id and s.owner_id = auth.uid()));
drop policy if exists "owner avatars" on avatars;
create policy "owner avatars" on avatars for all
  using (exists (select 1 from schools s where s.id = school_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from schools s where s.id = school_id and s.owner_id = auth.uid()));
-- (Purchases are written only by the server using the secret key, which skips these rules.)


-- ---------- Let the website's public and signed-in roles use these tables ----------
grant usage on schema public to anon, authenticated;
grant select on schools, courses, products to anon, authenticated;
grant select on enrollments, orders to authenticated;
grant select, insert, update on progress to authenticated;
grant select, insert, update, delete on avatars to authenticated;
grant all on all tables in schema public to service_role;

-- ---------- School #1: Golden Hour UGC Academy ----------
insert into schools (slug, name) values ('golden-hour', 'Golden Hour UGC Academy')
  on conflict (slug) do nothing;

insert into courses (school_id, slug, title)
  select id, 'golden-hour-ugc-academy', 'Golden Hour UGC Academy' from schools where slug = 'golden-hour'
  on conflict (school_id, slug) do nothing;

insert into products (school_id, course_id, code, name, price_cents, grants_tier)
  select c.school_id, c.id, p.code, p.name, p.cents, p.tier
  from courses c,
  (values ('essentials','Essentials',19700,'essentials'),
          ('complete','Complete',49700,'complete'),
          ('upgrade','Upgrade to Complete',30000,'complete')) as p(code,name,cents,tier)
  where c.slug = 'golden-hour-ugc-academy'
  on conflict (course_id, code) do nothing;

-- After you sign in once yourself, run this (with your email) to make you the owner:
-- update schools set owner_id = (select id from auth.users where email = 'YOUR@EMAIL.com') where slug = 'golden-hour';
