-- Розіграш Алли Панечко. Виконати в Supabase: SQL Editor -> New query -> Run

create extension if not exists pgcrypto;

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  surname text not null,
  phone text unique not null,
  tg_id bigint,
  allowed int not null default 1,   -- скільки карт можна стерти всього (без ліміту: +1 за кожну подругу)
  used int not null default 0,
  best_prize text,
  ref_by text,                      -- код того, хто запросив
  prize_given boolean not null default false,  -- відмітка, що подарунок використано
  created_at timestamptz not null default now()
);

create table if not exists spins (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  device_id text not null,
  participant_id uuid references participants(id),
  prize_key text not null,
  is_free boolean not null default true,
  ref_code text,
  created_at timestamptz not null default now()
);
create index if not exists spins_dev_idx on spins(device_id) where is_free;

create table if not exists bot_users (
  tg_id bigint primary key,
  username text,
  first_name text,
  code text,
  created_at timestamptz not null default now()
);

-- Знижки видаються по черзі (sort), без ліміту. given рахує, скільки кожної видано.
create table if not exists prizes (
  key text primary key,
  title text not null,
  sort int not null,
  given int not null default 0
);
insert into prizes (key, title, sort) values
  ('face10',  'Догляд «Обличчя відпочило» -10% + холодна парафінотерапія рук: 1170 грн замість 1300', 1),
  ('clean15', 'Чистка обличчя -15%: 850 грн замість 1000', 2),
  ('wax',     'Бікіні + пахви воском, знижка на пахви: 550 грн замість 650', 3),
  ('elos25',  'ELOS-епіляція обох пахв -25%: 285 грн замість 380', 4)
on conflict (key) do nothing;

create sequence if not exists prize_seq;

-- Наступна знижка по колу: 1, 2, 3, 4, 1, 2... Атомарно, без повторів при одночасних запитах.
create or replace function next_prize() returns text
language plpgsql as $$
declare n bigint; cnt int; k text;
begin
  select count(*) into cnt from prizes;
  n := nextval('prize_seq');
  select key into k from prizes order by sort offset ((n - 1) % cnt) limit 1;
  update prizes set given = given + 1 where key = k;
  return k;
end $$;

-- Шанси на головний подарунок: 1 за власну реєстрацію + 1 за кожну подругу, яка зареєструвалась за посиланням.
create or replace view draw_tickets as
select p.code, p.name, p.surname, p.phone, p.created_at,
       1 + (select count(*) from participants f where f.ref_by = p.code) as tickets
from participants p;

-- Розіграш головного подарунка 6 грудня: select * from pick_winner();
-- Зважений рандом: у кого більше шансів, у того більша ймовірність.
create or replace function pick_winner()
returns table(code text, name text, surname text, phone text, tickets bigint)
language sql volatile as $$
  with t as (
    select d.*, sum(d.tickets) over (order by d.created_at, d.code) as cum,
           sum(d.tickets) over () as total
    from draw_tickets d
  ), r as (select random() * (select max(total) from t) as x)
  select t.code, t.name, t.surname, t.phone, t.tickets
  from t, r where t.cum > r.x order by t.cum limit 1
$$;

-- Доступ лише через service key із сервера
alter table participants enable row level security;
alter table spins enable row level security;
alter table bot_users enable row level security;
alter table prizes enable row level security;
