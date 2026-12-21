'use strict';
// Disposable PostgreSQL instance. No network, real credentials, customer details or private data.
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const ids=Object.freeze(Object.fromEntries(
  ['admin','alice','bob','banned','unconfirmed','missingProfile','bannedAdmin','noUser']
  .map((name,i)=>[name,'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0')])
));
const init=`
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
grant usage on schema auth, public, extensions to anon,authenticated,service_role;
create table auth.users (id uuid primary key,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function auth.role() returns text language sql stable as $$
 select nullif(current_setting('request.jwt.claim.role',true),'')
$$;
create function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 is_admin boolean not null default false,
 is_banned boolean not null default false
);
create function public.is_admin() returns boolean
 language sql stable security definer set search_path=public as $$
 select coalesce((select is_admin from public.profiles where id=auth.uid()),false)
$$;
create table public.memberships (
 id uuid primary key default gen_random_uuid(),
 member_id uuid references public.profiles(id),
 plan text, amount_pence int, paid_on date, starts_on date, ends_on date,
 method text, note text
);
alter table public.profiles enable row level security;
grant select on public.profiles to anon,authenticated;
create policy view_profiles on public.profiles for select using(true);
alter table public.memberships enable row level security;
grant select,insert,delete on public.memberships to authenticated;
create policy admin_memberships on public.memberships for all to authenticated
 using (public.is_admin()) with check (public.is_admin());
-- Mimic existing projects where future public-schema objects have broad default grants.
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;
alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
`;
async function createFixture(){
  const db=new PGlite();
  const query=async(sql,params=[])=>(await db.query(sql,params)).rows;
  const one=async(sql,params=[])=>{
    const rows=await query(sql,params);
    assert.equal(rows.length,1,'Expected one result row');
    return rows[0];
  };
  const val=async(sql,params=[])=>Object.values(await one(sql,params))[0];
  const as=async(name='owner')=>{
    const role=name==='owner'?'':name==='anon'?'anon':name==='service_role'?'service_role':'authenticated';
    if(role==='authenticated'&&!Object.hasOwn(ids,name))throw new Error('Unknown test role');
    const sub=ids[name]||'';
    const claims={role,...(sub?{sub}:{})};
    await db.exec('reset role');
    await query(`select set_config('request.jwt.claim.sub',$1,false),
      set_config('request.jwt.claim.role',$2,false),
      set_config('request.jwt.claims',$3,false)`,[sub,role,JSON.stringify(claims)]);
    if(role)await db.exec('set role '+role);
  };
  const close=()=>db.close();
  try{
    await db.waitReady;
    await db.exec(init);
    for(const [name,id] of Object.entries(ids)){
      if(name==='noUser')continue;
      await query('insert into auth.users values ($1,case when $2 then null else now() end)',[id,name==='unconfirmed']);
      if(name==='missingProfile')continue;
      await query('insert into public.profiles values ($1,$2,$3)',[id,['admin','bannedAdmin'].includes(name),['banned','bannedAdmin'].includes(name)]);
    }
    return {db,ids,as,query,one,val,close};
  }catch(e){await close();throw e;}
}
module.exports={createFixture,ids};
