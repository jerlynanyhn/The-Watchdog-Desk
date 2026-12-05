-- The Watchdog Desk: duel rules enforced by the database.
-- The browser sends only its round score. The database decides the target, the win and the bonus.
-- Safe to run more than once.

-- 1. No self-duels (applies to new rows)
alter table public.press_duels drop constraint if exists press_duels_no_self;
alter table public.press_duels
  add constraint press_duels_no_self check (challenger_id <> opponent_id) not valid;

-- 2. Safety net: one bonus per challenger, rival and edition
create unique index if not exists press_duels_one_bonus_per_pair_edition
  on public.press_duels (challenger_id, opponent_id, edition_id)
  where bonus_awarded;

-- 3. Notification messages stay short
alter table public.notifications drop constraint if exists notifications_message_len;
alter table public.notifications
  add constraint notifications_message_len check (char_length(message) <= 200) not valid;

-- 4. On create: the server sets the target and throttles spam
create or replace function public.press_duels_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.challenger_id = new.opponent_id then
    raise exception 'cannot duel yourself';
  end if;

  if exists (
    select 1 from public.press_duels d
    where d.challenger_id = new.challenger_id
      and d.opponent_id   = new.opponent_id
      and d.created_at > now() - interval '30 seconds'
  ) then
    raise exception 'slow down';
  end if;

  new.target_score := greatest(250, coalesce(
    (select p.best_round_score from public.profiles p where p.id = new.opponent_id), 0));
  new.status := 'pending';
  new.challenger_score := 0;
  new.bonus_awarded := false;
  return new;
end;
$$;

drop trigger if exists press_duels_bi on public.press_duels;
create trigger press_duels_bi before insert on public.press_duels
for each row execute function public.press_duels_before_insert();

-- 5. On finish: the server decides win/lose and the bonus
create or replace function public.press_duels_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status <> 'pending' then
    raise exception 'duel already resolved';
  end if;

  new.challenger_id := old.challenger_id;
  new.opponent_id   := old.opponent_id;
  new.edition_id    := old.edition_id;
  new.target_score  := old.target_score;
  new.created_at    := old.created_at;

  if new.challenger_score is null or new.challenger_score < 0 or new.challenger_score > 1210 then
    raise exception 'invalid score';
  end if;

  new.status := case when new.challenger_score > old.target_score then 'won' else 'lost' end;

  new.bonus_awarded :=
    new.status = 'won'
    and old.target_score >= 500
    and not exists (
      select 1 from public.press_duels d
      where d.challenger_id = old.challenger_id
        and d.opponent_id   = old.opponent_id
        and d.edition_id    = old.edition_id
        and d.status = 'won')
    and (select count(*) from public.press_duels d
         where d.challenger_id = old.challenger_id and d.bonus_awarded) < 4;

  return new;
end;
$$;

drop trigger if exists press_duels_bu on public.press_duels;
create trigger press_duels_bu before update on public.press_duels
for each row execute function public.press_duels_before_update();

-- Check: this should return two rows (press_duels_bi, press_duels_bu)
select tgname from pg_trigger where tgname like 'press_duels_b%';
