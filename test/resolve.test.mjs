import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {agent} from '../mods/favorites/lib.js';
import {resolveSession, resume, protectedBy,verifyNative,explicitId,identifySession} from '../mods/favorites/session.js';
import {findLive,launch} from '../mods/favorites/action.mjs';

const id='12345678-abcd-4321-abcd-123456789abc';
function terminal(app='opencode',args=[]) {
  return {address:'t7',core:'core',state:'live',reported:true,cwd:'/wrong',status:{app,state:'idle',title:'Same title'},
    title:'window',foreground:{name:app,argv:[app,...args],cwd:'/repo',pid:7}};
}
test('production Python metadata query respects session_v2, directory, duplicate and absent titles',ctx=>{
  const dir=mkdtempSync(join(tmpdir(),'attic-resolve-'));
  ctx.after(()=>rmSync(dir,{force:true,recursive:true}));
  mkdirSync(join(dir,'opencode'));
  const db=new DatabaseSync(join(dir,'opencode','opencode.db'));
  db.exec(`CREATE TABLE session_v2 (id TEXT,directory TEXT,title TEXT,parent_id TEXT);
    CREATE TABLE session (id TEXT,directory TEXT,title TEXT,parent_id TEXT);
    INSERT INTO session VALUES ('ses_old','/repo','Wrong',NULL);
    INSERT INTO session_v2 VALUES ('ses_a','/repo','Same title',NULL),('ses_b','/elsewhere','Same title',NULL),('ses_child','/repo','Same title','ses_a');`);
  const run=(t,[bin,...args])=>execFileSync(bin,args,{encoding:'utf8',env:{...process.env,XDG_DATA_HOME:dir}});
  const t=terminal();
  try {
    assert.equal(resolveSession(t,run),'ses_a');
    assert.equal(resolveSession(t,run,true),null);
    db.exec("CREATE TABLE session_message (session_id TEXT); INSERT INTO session_message VALUES ('ses_a')");
    assert.equal(resolveSession(t,run,true),'ses_a');
    db.exec("INSERT INTO session_v2 VALUES ('ses_dup','/repo','Same title',NULL)");
    assert.equal(resolveSession(t,run),null);
    assert.equal(resolveSession(t,run,true),null);
    assert.equal(resolveSession(terminal('opencode',['--session','ses_a']),run,true),'ses_a');
    t.records={ses_a:{app:'opencode',title:'Same title'}};
    assert.equal(resolveSession(t,run,true),null);assert.equal(explicitId(t),null);
    delete t.records;
    t.status.title='Missing';assert.equal(resolveSession(t,run),null);
    t.status.session_id='ses_a';assert.equal(resolveSession(t,run,true),'ses_a');
    const item={cwd:'/repo',app:'opencode',terminal:'t1',session_id:'ses_a'};
    assert.equal(verifyNative(item,run),true);assert.equal(verifyNative({...item,cwd:'/other'},run),false);
    assert.equal(verifyNative({...item,session_id:'ses_dup'},run),false);
    assert.equal(verifyNative({...item,machine:'remote'},run),false);
  } finally {db.close();}
});
test('both Python lookup attempts isolate imports from the project and user site',()=>{
  const calls=[];
  const result=resolveSession(terminal(),(_t,argv)=>{
    calls.push(argv);
    return calls.length===1?null:'["ses_demo"]';
  },true);
  assert.equal(result,'ses_demo');assert.equal(calls.length,2);
  for(const args of calls) {
    assert.deepEqual(args.slice(1,4),['-I','-S','-c']);
    assert.equal(JSON.parse(args.at(-1))[1],'/repo');
  }
});
test('a Claude process pointer alone does not prove there is a transcript',ctx=>{
  const dir=mkdtempSync(join(tmpdir(),'attic-claude-'));
  ctx.after(()=>rmSync(dir,{force:true,recursive:true}));
  mkdirSync(join(dir,'sessions'));mkdirSync(join(dir,'projects','demo'),{recursive:true});
  writeFileSync(join(dir,'sessions','7.json'),JSON.stringify({pid:7,cwd:'/repo',sessionId:id}));
  const run=(t,[bin,...args])=>execFileSync(bin,args,{encoding:'utf8',env:{...process.env,CLAUDE_CONFIG_DIR:dir}});
  const t=terminal('claude');assert.equal(resolveSession(t,run),id);assert.equal(resolveSession(t,run,true),null);
  writeFileSync(join(dir,'projects','demo',id+'.jsonl'),'{"type":"user"}\n');
  assert.equal(resolveSession(t,run,true),id);
  rmSync(join(dir,'sessions','7.json'));
  assert.equal(verifyNative({cwd:'/repo',app:'claude',terminal:'t1',session_id:id},run),true);
});
test('title or timestamp alone cannot authorize save and close for Antigravity or Pi',()=>{
  const row=`${id}  1.0 MB  2026-12-01 19:01  idle  Same title\n`;
  assert.equal(resolveSession(terminal('antigravity'),()=>row,true),null);
  assert.equal(resolveSession(terminal('antigravity',['--conversation',id]),()=>row,true),id);
  assert.equal(resolveSession(terminal('pi'),()=>'["/tmp/example.jsonl"]',true),null);
});
test('Pi checks its current reported UUID against the session file header',ctx=>{
  const dir=mkdtempSync(join(tmpdir(),'attic-pi-'));ctx.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'active.jsonl'),t=terminal('pi',['--session',file]);
  writeFileSync(file,JSON.stringify({type:'session',id,cwd:'/repo'})+'\n{"type":"message"}\n');
  const run=(_t,[exe,...args])=>execFileSync(exe,args,{encoding:'utf8'});
  t.status.session_id=id;assert.deepEqual(identifySession(t,run,true),{session_id:file,pi_id:id});
  t.status.session_id='23456789-abcd-4321-abcd-123456789abc';
  assert.equal(resolveSession(t,run,true),null);assert.equal(resolveSession(t,run),null);
  const item={app:'pi',terminal:'t7',cwd:'/repo',session_id:file,pi_id:id};
  assert.ok(verifyNative(item,run));
  writeFileSync(file,JSON.stringify({type:'session',id:t.status.session_id,cwd:'/repo'})+'\n{"type":"message"}\n');
  assert.equal(verifyNative(item,run),false);assert.equal(verifyNative({...item,pi_id:undefined},run),false);
});
test('fork commands do not treat the parent ID as the current session',()=>{
  for(const t of [terminal('claude',['--resume',id,'--fork-session']),terminal('opencode',['-s','ses_a','--fork'])]) {
    assert.equal(explicitId(t),null);assert.equal(resolveSession(t,()=>JSON.stringify([t.foreground.argv[2]]),true),null);
  }
  const codex=terminal('codex',['--no-daemon','fork',id]);codex.status.session_id=id;
  assert.equal(explicitId(codex),null);assert.equal(resolveSession(codex,()=>JSON.stringify([id]),true),null);
});
test('conflicting CLI and current reports on a renamed Claude block duplicate launch',()=>{
  const t=terminal('claude',['--resume','23456789-abcd-4321-abcd-123456789abc']);t.status.session_id=id;
  const item={terminal:'t3',app:'claude',title:'Other',cwd:'/repo',session_id:id};
  assert.throws(()=>findLive(item,{terminals:new Map([[t.address,t]])},{identify:()=>null}),/核实/);
});
test('a Pi file with a verified header matches across Windows path casing and title changes',()=>{
  const t=terminal('pi',['--session','C:\\work\\Session.jsonl']);
  const item={terminal:'t3',app:'pi',title:'Other',cwd:'/repo',session_id:'c:/work/session.jsonl',pi_id:id};
  const io={identify:()=>({session_id:t.foreground.argv[2],pi_id:id})};
  assert.equal(findLive(item,{terminals:new Map([[t.address,t]])},io),t);
});
test('a Codex thread needs its non-empty rollout on disk before save and close',ctx=>{
  const dir=mkdtempSync(join(tmpdir(),'attic-codex-'));
  ctx.after(()=>rmSync(dir,{force:true,recursive:true}));
  const transcript=join(dir,'rollout.jsonl');
  const db=new DatabaseSync(join(dir,'state_5.sqlite'));
  db.exec('CREATE TABLE threads (id TEXT,cwd TEXT,title TEXT,rollout_path TEXT)');
  db.prepare('INSERT INTO threads VALUES (?,?,?,?)').run(id,'/repo','Same title',transcript);db.close();
  const run=(t,[bin,...args])=>execFileSync(bin,args,{encoding:'utf8',env:{...process.env,CODEX_HOME:dir}});
  const t=terminal('codex');assert.equal(resolveSession(t,run),id);assert.equal(resolveSession(t,run,true),null);
  writeFileSync(transcript,'');assert.equal(resolveSession(t,run,true),null);
  writeFileSync(transcript,'{"type":"response_item"}\n');assert.equal(resolveSession(t,run,true),id);
  assert.equal(verifyNative({cwd:'/repo',app:'codex',terminal:'t1',session_id:id},run),true);
});
test('explicit IDs override ambiguity but never a contradictory result',()=>{
  const t=terminal('opencode',['--session','ses_a']);
  assert.equal(resolveSession(t,()=>null),'ses_a');
  assert.equal(resolveSession(t,()=>null,true),null);
  assert.equal(resolveSession(t,()=>'["ses_a"]',true),'ses_a');
  assert.equal(resolveSession(t,()=> '["ses_b"]'),null);
  t.records={ses_c:{title:'Same title',app:'opencode'}};
  assert.equal(resolveSession(t,()=> '["ses_a"]'),null);
});
test('all occurrences of session selectors must agree, including mixed spellings',()=>{
  for(const args of [['--session','ses_a','--session','ses_b'],['-s','ses_a','-s','ses_b'],['--session=ses_a','-s','ses_b']]) {
    for(const strict of [false,true])assert.equal(resolveSession(terminal('opencode',args),()=>'["ses_a","ses_b"]',strict),null);
  }
  assert.equal(resolveSession(terminal('opencode',['--session','ses_a','--session','ses_a']),()=>'["ses_a"]',true),'ses_a');
});
test('known resume arguments and unsupported or ambiguous sessions',()=>{
  assert.deepEqual(resume('codex',id),['codex','--no-daemon','resume',id]);
  assert.deepEqual(resume('claude-code',id),['claude','--resume',id]);
  assert.deepEqual(resume('agy',id),['agy','--conversation',id]);
  assert.deepEqual(resume('pi','/a/b.jsonl'),['pi','--session','/a/b.jsonl']);
  assert.equal(resume('pi','-i'),null);assert.equal(resume('opencode','--command'),null);
  for(const app of ['codex','pi','claude-code','aside-tui']) assert.equal(resolveSession(terminal(app),()=> '[]'),null);
  const row=`${id}  1.0 MB  2026-12-01 19:01  idle  Same title\n`;
  assert.equal(resolveSession(terminal('antigravity'),()=>row),id);
  assert.equal(resolveSession(terminal('antigravity'),()=>row+row),null);
});
test('ordinary scripts inside agent projects cannot qualify as agents',()=>{
  const t=terminal();t.foreground.name='node.exe';t.foreground.argv=['node','D:\\work\\opencode\\scripts\\server.js'];
  assert.equal(agent(t),false);t.foreground.argv[1]='C:/programs/node_modules/opencode-ai/bin/opencode';
  assert.equal(agent(t),true);t.foreground.name='pwsh.exe';assert.equal(agent(t),false);
});
test('a new address with the saved native ID is protected even if its title changes',()=>{
  const t=terminal('opencode',['--session','ses_a']);
  assert.equal(protectedBy(t,{items:{x:{terminal:'t5',app:'opencode',session_id:'ses_a',core:'core',starred:true}}}),true);
});
test('missing workspace recreates the correct machine and ignores arbitrary stored commands',()=>{
  const item={app:'opencode',session_id:'ses_a',machine:'m',space:'m/sp1',cwd:'/repo',title:'Book',resume_argv:['wrong']};
  const [cmd,args]=launch(item,[{id:'sp1',machine:null}]);assert.equal(cmd,'space.new');assert.equal(args.machine,'m');
  assert.deepEqual(args.argv,['opencode','--session','ses_a']);
  assert.equal(launch(item,[{id:'m/sp1',machine:'m'}])[0],'tab.new');
  assert.throws(()=>launch({...item,session_id:null},[]));
});

test('a reported Pi UUID resolves only one verified file in the right directory',ctx=>{
  const dir=mkdtempSync(join(tmpdir(),'herdr-pi-'));ctx.after(()=>rmSync(dir,{recursive:true,force:true}));
  const folder=join(dir,'sessions','demo');mkdirSync(folder,{recursive:true});
  const file=join(folder,'date_'+id+'.jsonl'),t=terminal('pi');t.status.session_id=id;
  const data=JSON.stringify({type:'session',id,cwd:'/repo'})+'\n{"type":"message"}\n';writeFileSync(file,data);
  const run=(_t,[exe,...args])=>execFileSync(exe,args,{encoding:'utf8',env:{...process.env,PI_CODING_AGENT_DIR:dir}});
  assert.deepEqual(identifySession(t,run,true),{session_id:file,pi_id:id});
  writeFileSync(join(folder,'copy_'+id+'.jsonl'),data);assert.equal(identifySession(t,run,true),null);
});

test('Pi without a UUID can still suggest a unique timestamp match for bookmarks only',ctx=>{
  const dir=mkdtempSync(join(tmpdir(),'herdr-pi-'));ctx.after(()=>rmSync(dir,{recursive:true,force:true}));
  const folder=join(dir,'sessions','demo');mkdirSync(folder,{recursive:true});
  const file=join(folder,'date_'+id+'.jsonl'),t=terminal('pi');
  writeFileSync(file,JSON.stringify({type:'session',id,cwd:'/repo'})+'\n{}\n');
  t.status_ms=statSync(file).mtimeMs;
  const run=(_t,[exe,...args])=>execFileSync(exe,args,{encoding:'utf8',env:{...process.env,PI_CODING_AGENT_DIR:dir}});
  assert.deepEqual(identifySession(t,run),{session_id:file,pi_id:id});assert.equal(identifySession(t,run,true),null);
});
