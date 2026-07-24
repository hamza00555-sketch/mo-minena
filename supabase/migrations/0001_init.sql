-- =============================================================================
-- مو مننا — مخطط قاعدة البيانات
-- Mo Menna — database schema
--
-- مبدأ الأمان:
--   * الجداول العامة (rooms, players) لا تحتوي أي أسرار، ويُسمح بقراءتها للجميع
--     ويُبثّ تغييرها عبر Realtime لمزامنة كل الأجهزة.
--   * الأسرار (الأدوار، حركات الليل، الأصوات) في جداول خاصة مقفلة تمامًا أمام
--     مفتاح anon، ولا يصل إليها إلا Edge Function عبر مفتاح service_role.
--   * كل عمليات التعديل تمرّ عبر Edge Function باسم «game»، فلا يملك أي لاعب
--     (ولا حتى المضيف) نسخة من أدوار بقية اللاعبين على جهازه.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- الغرف
-- ---------------------------------------------------------------------------
create table if not exists public.rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text unique not null,
  status      text not null default 'lobby',   -- lobby | playing | ended
  phase       text not null default 'lobby',   -- lobby|role_reveal|night|day|vote|reveal|gameover
  round       int  not null default 0,
  theme       text not null default 'classic',
  settings    jsonb not null default '{}'::jsonb,
  -- حالة عامة قابلة للعرض للجميع (إعلانات، نتائج التصويت، ترتيب الليل، مؤقتات)
  state       jsonb not null default '{}'::jsonb,
  winner      text,                            -- menna | mo_menna | neutral | null
  phase_ends_at timestamptz,                   -- نهاية مؤقّت المرحلة الحالية
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- اللاعبون (بيانات عامة فقط — بلا أدوار ولا رموز سرية)
-- ---------------------------------------------------------------------------
create table if not exists public.players (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  name        text not null,
  alive       boolean not null default true,
  is_host     boolean not null default false,
  seat        int not null default 0,
  connected   boolean not null default true,
  -- علامات عامة لحالة المرحلة الحالية (بلا كشف للاختيار): هل أرسل حركته/صوته
  acted       boolean not null default false,
  joined_at   timestamptz not null default now()
);
create index if not exists players_room_idx on public.players(room_id);

-- ---------------------------------------------------------------------------
-- أسرار اللاعبين (مقفلة تمامًا)
-- ---------------------------------------------------------------------------
create table if not exists public.player_secrets (
  player_id   uuid primary key references public.players(id) on delete cascade,
  room_id     uuid not null references public.rooms(id) on delete cascade,
  device_id   text not null,                   -- رمز سرّي يُنشأ على جهاز اللاعب
  role        text,                            -- يُعيّن عند بدء اللعبة
  team        text,
  -- نتائج خاصة تظهر لهذا اللاعب فقط (مثل نتيجة تحقيق المحقق)
  private_log jsonb not null default '[]'::jsonb
);
create index if not exists player_secrets_device_idx on public.player_secrets(room_id, device_id);

-- ---------------------------------------------------------------------------
-- حركات الليل (مقفلة)
-- ---------------------------------------------------------------------------
create table if not exists public.night_actions (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  round       int not null,
  actor_id    uuid not null references public.players(id) on delete cascade,
  type        text not null,                   -- kill | protect | investigate
  target_id   uuid references public.players(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (room_id, round, actor_id)
);

-- ---------------------------------------------------------------------------
-- الأصوات (مقفلة)
-- ---------------------------------------------------------------------------
create table if not exists public.votes (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  round       int not null,
  voter_id    uuid not null references public.players(id) on delete cascade,
  target_id   uuid references public.players(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (room_id, round, voter_id)
);

-- ---------------------------------------------------------------------------
-- أمان مستوى الصفوف
-- ---------------------------------------------------------------------------
alter table public.rooms          enable row level security;
alter table public.players        enable row level security;
alter table public.player_secrets enable row level security;
alter table public.night_actions  enable row level security;
alter table public.votes          enable row level security;

-- الجداول العامة: قراءة فقط لأي زائر (anon/authenticated). كل الكتابة عبر service_role.
drop policy if exists "rooms_public_read" on public.rooms;
create policy "rooms_public_read" on public.rooms
  for select to anon, authenticated using (true);

drop policy if exists "players_public_read" on public.players;
create policy "players_public_read" on public.players
  for select to anon, authenticated using (true);

-- الجداول الخاصة: لا سياسات = لا وصول لـ anon مطلقًا (service_role يتجاوز RLS).

-- ---------------------------------------------------------------------------
-- تحديث updated_at تلقائيًا
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists rooms_touch on public.rooms;
create trigger rooms_touch before update on public.rooms
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- بثّ التغييرات عبر Realtime للجداول العامة فقط
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.players;
