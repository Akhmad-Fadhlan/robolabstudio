-- Run only against a disposable Supabase test database after migration.
begin;
do $$
declare
 teacher uuid:=gen_random_uuid(); student uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
 args jsonb; room_id uuid; invite text; task jsonb; item jsonb; result jsonb;
begin
 insert into auth.users(id) values(teacher),(student),(stranger);
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 room_id:=(public.rl_classroom_v1('create','{"title":"Demo"}')#>>'{}')::uuid;
 args:=jsonb_build_object('room',room_id);
 invite:=public.rl_classroom_v1('read',args)->>'invite';
 perform public.rl_classroom_v1('assign',args||jsonb_build_object('title','LED','instructions','Blink','versions',2,'due',now()+interval '1 day','rubric','[{"label":"Code","max":100}]'::jsonb));
 task:=public.rl_classroom_v1('read',args)->'tasks'->0;
 perform set_config('request.jwt.claim.sub',student::text,true);
 perform public.rl_classroom_v1('join',jsonb_build_object('invite',invite,'name','Siswa'));
 perform public.rl_classroom_v1('submit',args||jsonb_build_object('task',task->>'id','version',1,'project','{"files":{"main.ino":"hello"}}'::jsonb));
 item:=public.rl_classroom_v1('read',args)->'work'->0;
 args:=args||jsonb_build_object('submission',item->>'id','scores','[90]'::jsonb,'published',false,'feedback','OK');
 begin
  perform public.rl_classroom_v1('grade',args);
  raise exception using errcode='XX000',message='student graded work';
 exception when sqlstate 'P0001' then null;end;
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 perform public.rl_classroom_v1('grade',args);
 perform set_config('request.jwt.claim.sub',student::text,true);
 if public.rl_classroom_v1('read',args)#>>'{work,0,grade}' is not null then raise exception 'draft exposed';end if;
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 perform public.rl_classroom_v1('grade',args||'{"published":true}'::jsonb);
 perform set_config('request.jwt.claim.sub',student::text,true);
 if public.rl_classroom_v1('read',args)#>>'{work,0,grade,total}' is distinct from '90' then raise exception 'grade unavailable';end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 begin
  perform public.rl_classroom_v1('open',args);
  raise exception using errcode='XX000',message='outsider accessed submission';
 exception when sqlstate 'P0001' then null;end;
end $$;
rollback;
