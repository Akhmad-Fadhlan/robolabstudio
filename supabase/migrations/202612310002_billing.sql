begin;
create table rl_classroom.admins(uid uuid primary key references auth.users);
create table rl_classroom.invoices(
 id uuid primary key default gen_random_uuid(),customer uuid not null references auth.users,
 plan text not null, school text not null, seats int not null check(seats between 1 and 5000),
 amount int not null, issued timestamptz default now(), paid timestamptz, cancelled timestamptz,
 expires timestamptz, receipt text unique, issuer uuid not null, verifier uuid);
create table rl_classroom.seats(
 owner_id uuid not null references auth.users,member uuid primary key references auth.users,
 kind text not null check(kind in ('Guru','Siswa')),added timestamptz default now());
create table rl_classroom.billing_log(
 actor uuid,action text,subject uuid,stamp timestamptz default now());
alter table rl_classroom.admins enable row level security;
alter table rl_classroom.invoices enable row level security;
alter table rl_classroom.seats enable row level security;
alter table rl_classroom.billing_log enable row level security;
revoke all on all tables in schema rl_classroom from public,anon,authenticated;

create function public.rl_billing_v1(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); root boolean; target uuid; inv rl_classroom.invoices;
 org rl_classroom.invoices; p text:=args->>'plan'; n int; price int;
 ref text:=lower(btrim(args->>'receipt')); last_end timestamptz;
begin
 if u is null then raise exception 'Login diperlukan'; end if;
 root:=exists(select from rl_classroom.admins where uid=u);
 if op in ('add','remove','pay','cancel') then
  perform pg_advisory_xact_lock(76241045);
 end if;
 select * into org from rl_classroom.invoices where customer=u and plan in ('School','School Premium') and expires>now() order by expires desc limit 1;
 if op='status' then
  select a.* into inv from rl_classroom.invoices a where a.expires>now() and
  (a.customer=u or (a.plan in ('School','School Premium') and exists(select from rl_classroom.seats b where b.owner_id=a.customer and b.member=u))) order by a.expires desc limit 1;
  return jsonb_build_object('root',root,'plan',coalesce(inv.plan,'Free'),'expires',inv.expires,'school',inv.school,
   'owner',org.id is not null,'seats',org.seats);
 elsif op='invoices' then
  return coalesce((select jsonb_agg((to_jsonb(a)-'customer'-'issuer'-'verifier'-'receipt')||jsonb_build_object('email',b.email) order by a.issued desc)
   from rl_classroom.invoices a join auth.users b on b.id=a.customer where root or a.customer=u),'[]');
 elsif op='members' and org.id is not null then
  return coalesce((select jsonb_agg(jsonb_build_object('id',b.member,'email',c.email,'kind',b.kind,
   'classes',(select count(*) from rl_classroom.rooms r where r.owner_id=b.member and not r.archived)) order by b.added)
   from rl_classroom.seats b join auth.users c on c.id=b.member where b.owner_id=u),'[]');
 elsif op='stats' and root then
  return jsonb_build_object('users',(select count(*) from auth.users),'classes',(select count(*) from rl_classroom.rooms where not archived),
   'events',(select coalesce(jsonb_agg(e),'[]') from (select * from rl_classroom.billing_log order by stamp desc limit 50) e));
 elsif op in ('issue','add') then
  if not ((op='issue' and root) or (op='add' and org.id is not null)) then raise exception 'Akses ditolak'; end if;
  select id into target from auth.users where lower(email)=lower(btrim(args->>'email')) and email_confirmed_at is not null and deleted_at is null;
  if target is null then raise exception 'Email belum terdaftar atau belum terverifikasi'; end if;
  if op='issue' then
   price:=case p when 'Student Pro' then 19000 when 'Teacher Pro' then 49000 when 'School' then 3500000 when 'School Premium' then 7500000 when 'Workshop' then 1500000 end;
   if price is null then raise exception 'Paket tidak valid'; end if;
   n:=case when p in ('School','School Premium') then (args->>'seats')::int else 1 end;
   if p in ('School','School Premium') and coalesce(length(btrim(args->>'school')),0) not between 1 and 100 then raise exception 'Nama sekolah diperlukan'; end if;
   insert into rl_classroom.invoices(customer,plan,school,seats,amount,issuer) values(target,p,case when p in ('School','School Premium') then btrim(args->>'school') else '' end,n,price,u) returning id into target;
  else
   if target=u or (select count(*) from rl_classroom.seats where owner_id=u)>=org.seats then raise exception 'Periksa anggota dan kuota'; end if;
   insert into rl_classroom.seats(owner_id,member,kind) values(u,target,args->>'kind');
  end if;
 elsif op='remove' and org.id is not null then
  target:=(args->>'id')::uuid;
  delete from rl_classroom.seats where owner_id=u and member=target;
  if not found then raise exception 'Anggota tidak ditemukan'; end if;
 elsif root and op in ('pay','cancel') then
  target:=(args->>'id')::uuid;
  select * into inv from rl_classroom.invoices where id=target and paid is null and cancelled is null for update;
  if not found then raise exception 'Invoice sudah diproses atau tidak ditemukan'; end if;
  if op='cancel' then
   update rl_classroom.invoices set cancelled=now() where id=target;
  else
   if coalesce(length(ref),0) not between 4 and 100 then raise exception 'Referensi pembayaran diperlukan'; end if;
   if inv.plan in ('School','School Premium') and (select count(*) from rl_classroom.seats where owner_id=inv.customer)>inv.seats then raise exception 'Kuota di bawah jumlah anggota'; end if;
   select max(expires) into last_end from rl_classroom.invoices where customer=inv.customer and plan=inv.plan;
   if inv.plan<>'Workshop' and exists(select from rl_classroom.invoices where customer=inv.customer and expires>now() and plan<>inv.plan) then raise exception 'Paket berbeda masih aktif'; end if;
   update rl_classroom.invoices set paid=now(),receipt=ref,verifier=u,expires=case when inv.plan='Workshop' then null else greatest(now(),last_end)+case when inv.plan in ('School','School Premium') then interval '1 year' else interval '1 month' end end where id=target;
  end if;
 else raise exception 'Akses ditolak'; end if;
 insert into rl_classroom.billing_log values(u,op,target);
 return to_jsonb(target);
end $$;
revoke all on function public.rl_billing_v1(text,jsonb) from public,anon;
grant execute on function public.rl_billing_v1(text,jsonb) to authenticated;
commit;
