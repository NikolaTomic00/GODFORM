import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('Supabase migration, owner isolation, retries, drafts and previous sets', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const a = '10000000-0000-0000-0000-000000000001';
  const b = '20000000-0000-0000-0000-000000000002';
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${a}'), ('${b}');
    create function auth.uid() returns uuid language sql stable as
      $$ select current_setting('app.uid', true)::uuid $$;
    grant usage on schema auth to authenticated;
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/202612220001_ascension.sql', import.meta.url), 'utf8'));
  const query = async (sql, args) => (await db.query(sql, args)).rows;
  const load = async () => (await query('select load_tracker() as state'))[0].state;
  const save = async (rev, id, changes) =>
    (await query('select save_tracker($1,$2,$3) as revision', [rev, id, JSON.stringify(changes)]))[0].revision;
  await db.exec('set role anon');
  await assert.rejects(load, /permission denied/);
  await assert.rejects(save(0,'x',{}), /permission denied/);
  await assert.rejects(query('select * from workout_sets'), /permission denied/);
  await db.exec(`set role authenticated; set app.uid = '${a}'`);
  assert.equal(await load(), null);
  const init = {templates: [{id:'upper',exercises:[]}],goals:[{id:'bench',goalReps:8}],draft:{started:1},muted:true};
  assert.equal(await save(0,'r1',init),1);
  assert.equal(await save(0,'r1',init),1);
  await assert.rejects(save(0,'other',{}), /tracker_conflict/);
  assert.deepEqual(await load(), {...init,revision:1,history:[]});
  const workout = (n) => ({id: 'w'+n,completedAt:'2026-12-0'+n+'T12:00:00Z',
    exerciseData:[{name:'Bench',sets:[{position:0,kg:'42,5',reps:n+5,rir:n,claimed:true,type:'W'}]}]});
  await save(1,'r2',{draft:null,history:[workout(1),workout(2)]});
  assert.deepEqual((await load()).history,[workout(2),workout(1)]);
  assert.equal((await load()).draft,null);
  const previous = () => query("select previous_reps,previous_rir from workout_sets where workout_id='w2'");
  assert.deepEqual(await previous(),[{previous_reps:'6',previous_rir:1}]);
  const edit = workout(1);
  edit.exerciseData[0].sets[0].reps = 12;
  await save(2,'r3',{history:[edit],templates:[]});
  assert.deepEqual(await previous(),[{previous_reps:'12',previous_rir:1}]);
  await assert.rejects(save(3,'r4',{goals:[],history:[{}]}));
  assert.deepEqual((await load()).goals,init.goals);
  await db.exec(`set app.uid = '${b}'`);
  assert.equal(await load(),null);
  assert.deepEqual(await query('select * from workout_sets'),[]);
  assert.deepEqual(await query('update workouts set data=data returning id'),[]);
  await assert.rejects(query('insert into tracker_settings(user_id) values ($1)',[a]), /row-level security/);
  await save(0,'r1',{templates:[],goals:[]});
  assert.deepEqual((await load()).history,[]);
});
