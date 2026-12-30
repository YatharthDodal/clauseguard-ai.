-- Run once in the target Supabase SQL editor. No public reads.
create table public.clauseguard_reviews (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 payload jsonb not null
);
alter table public.clauseguard_reviews enable row level security;
revoke all on public.clauseguard_reviews from public,anon,authenticated;
grant select,insert,delete on public.clauseguard_reviews to authenticated;
create policy "Manage personal snapshots" on public.clauseguard_reviews
 for all to authenticated using ((select auth.uid())=owner_id)
 with check ((select auth.uid())=owner_id);
create index clauseguard_reviews_owner on public.clauseguard_reviews(owner_id,created_at desc);
