-- Class membership is scoped to one classroom. Only the creator grades.
begin;
create schema rl_classroom;
revoke all on schema rl_classroom from public,anon,authenticated;
create table rl_classroom.rooms(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 80),
 invite text unique default replace(gen_random_uuid()::text,'-',''),
 archived boolean not null default false, created timestamptz default now());
create table rl_classroom.students(
 room uuid references rl_classroom.rooms on delete cascade,
 student uuid references auth.users on delete cascade,
 display_name text not null check(length(btrim(display_name)) between 1 and 60),
 primary key(room,student));
create table rl_classroom.tasks(
 id uuid primary key default gen_random_uuid(),room uuid not null references rl_classroom.rooms on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 120),
 instructions text not null check(length(btrim(instructions)) between 1 and 5000),
 due timestamptz not null, rubric jsonb not null, starter jsonb,
 max_versions int not null check(max_versions between 1 and 10), created timestamptz default now());
create table rl_classroom.submissions(
 id uuid primary key default gen_random_uuid(),task uuid not null references rl_classroom.tasks on delete cascade,
 student uuid not null references auth.users on delete cascade,version int not null,project jsonb not null,
 sent timestamptz default now(),unique(task,student,version));
create table rl_classroom.marks(
 submission uuid primary key references rl_classroom.submissions on delete cascade,
 scores jsonb not null, total int not null check(total between 0 and 100),
 feedback text not null check(length(feedback)<=3000), published boolean not null, marked timestamptz default now());
alter table rl_classroom.rooms enable row level security;
alter table rl_classroom.students enable row level security;
alter table rl_classroom.tasks enable row level security;
alter table rl_classroom.submissions enable row level security;
alter table rl_classroom.marks enable row level security;
revoke all on all tables in schema rl_classroom from public,anon,authenticated;

create function public.rl_classroom_v1(op text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); r rl_classroom.rooms; t rl_classroom.tasks; s rl_classroom.submissions;
 teacher boolean; i int; total_points int:=0; point int; config jsonb; payload jsonb;
begin
 if u is null then raise exception 'Silakan login'; end if;
 if op='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'teacher',a.owner_id=u,'archived',a.archived) order by a.created desc)
   from rl_classroom.rooms a where a.owner_id=u or exists(select from rl_classroom.students b where b.room=a.id and b.student=u)),'[]');
 elsif op='create' then
  insert into rl_classroom.rooms(owner_id,title) values(u,btrim(args->>'title')) returning * into r;
  return to_jsonb(r.id);
 elsif op='join' then
  select * into r from rl_classroom.rooms where invite=lower(btrim(args->>'invite')) and not archived for share;
  if not found or r.owner_id=u then raise exception 'Undangan tidak berlaku'; end if;
  insert into rl_classroom.students values(r.id,u,btrim(args->>'name')) on conflict do nothing;
  return to_jsonb(r.id);
 end if;
 select * into r from rl_classroom.rooms where id=(args->>'room')::uuid for update;
 if not found then raise exception 'Kelas tidak tersedia'; end if;
 teacher:=r.owner_id=u;
 if not teacher and not exists(select from rl_classroom.students where room=r.id and student=u) then raise exception 'Akses ditolak'; end if;
 if op='read' then
  return jsonb_build_object('teacher',teacher,'archived',r.archived,'invite',case when teacher then r.invite end,
   'students',coalesce((select jsonb_agg(b order by b.display_name) from rl_classroom.students b where b.room=r.id and (teacher or b.student=u)),'[]'),
   'tasks',coalesce((select jsonb_agg((to_jsonb(a)-'starter')||jsonb_build_object('hasStarter',a.starter is not null) order by a.created desc) from rl_classroom.tasks a where a.room=r.id),'[]'),
   'work',coalesce((select jsonb_agg((to_jsonb(b)-'project')||jsonb_build_object('grade',case when teacher or m.published then to_jsonb(m) end) order by b.sent desc,b.version desc)
   from rl_classroom.submissions b join rl_classroom.tasks a on b.task=a.id left join rl_classroom.marks m on m.submission=b.id where a.room=r.id and (teacher or b.student=u)),'[]'));
 elsif op='archive' and teacher then
  update rl_classroom.rooms set archived=not archived where id=r.id;
 elsif op='rotate' and teacher and not r.archived then
  update rl_classroom.rooms set invite=default where id=r.id;
 elsif op='assign' and teacher and not r.archived then
  config:=args->'rubric';
  if jsonb_typeof(config) is distinct from 'array' or jsonb_array_length(config) not between 1 and 12 then raise exception 'Rubrik tidak valid'; end if;
  for i in 0..jsonb_array_length(config)-1 loop
   point:=(config->i->>'max')::int;
   if point is null or point not between 1 and 100 or length(btrim(coalesce(config->i->>'label',''))) not between 1 and 80 then raise exception 'Periksa rubrik'; end if;
   total_points:=total_points+point;
  end loop;
  if total_points<>100 or (args->>'due')::timestamptz<=now() then raise exception 'Periksa tenggat dan bobot rubrik'; end if;
  payload:=nullif(args->'project','null'::jsonb);
  if octet_length(payload::text)>2000000 then raise exception 'Proyek melebihi 2 MB'; end if;
  insert into rl_classroom.tasks(room,title,instructions,due,rubric,starter,max_versions)
  values(r.id,args->>'title',args->>'instructions',(args->>'due')::timestamptz,config,payload,(args->>'versions')::int);
 elsif op in ('starter','submit') then
  select * into t from rl_classroom.tasks where room=r.id and id=(args->>'task')::uuid;
  if not found then raise exception 'Tugas tidak tersedia'; end if;
  if op='starter' then return t.starter; end if;
  if teacher or r.archived or clock_timestamp()>t.due then raise exception 'Pengumpulan ditutup'; end if;
  select count(*)+1 into i from rl_classroom.submissions where task=t.id and student=u;
  if i>t.max_versions or i is distinct from (args->>'version')::int then raise exception 'Batas versi tercapai atau muat ulang kelas'; end if;
  payload:=args->'project';
  if jsonb_typeof(payload->'files') is distinct from 'object' or octet_length(payload::text)>2000000 then raise exception 'Periksa proyek (maks. 2 MB)'; end if;
  insert into rl_classroom.submissions(task,student,version,project) values(t.id,u,i,payload);
 elsif op in ('open','grade') then
  select b.* into s from rl_classroom.submissions b join rl_classroom.tasks a on a.id=b.task where a.room=r.id and b.id=(args->>'submission')::uuid and (teacher or b.student=u);
  if not found then raise exception 'Kiriman tidak tersedia'; end if;
  if op='open' then return s.project; end if;
  if not teacher or r.archived then raise exception 'Akses ditolak'; end if;
  select * into t from rl_classroom.tasks where id=s.task;
  config:=args->'scores';
  if jsonb_typeof(config) is distinct from 'array' or jsonb_array_length(config)<>jsonb_array_length(t.rubric) then raise exception 'Rubrik tidak lengkap'; end if;
  for i in 0..jsonb_array_length(config)-1 loop
   point:=(config->>i)::int;
   if point is null or point<0 or point>(t.rubric->i->>'max')::int then raise exception 'Nilai di luar rentang'; end if;
   total_points:=total_points+point;
  end loop;
  insert into rl_classroom.marks values(s.id,config,total_points,args->>'feedback',(args->>'published')::boolean,now())
   on conflict(submission) do update set scores=excluded.scores,total=excluded.total,feedback=excluded.feedback,published=excluded.published,marked=now();
 else raise exception 'Akses ditolak'; end if;
 return 'true'::jsonb;
end $$;
revoke all on function public.rl_classroom_v1(text,jsonb) from public,anon;
grant execute on function public.rl_classroom_v1(text,jsonb) to authenticated;
commit;
