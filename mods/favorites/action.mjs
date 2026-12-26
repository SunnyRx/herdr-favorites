import {agent,app,detail,hc,isMain,layout,sameConversation,sameLiveAgent,sameProcess,snapshot,store} from './lib.js';
import {identifySession,verifyNative} from './session.js';
import {jsonReply} from './i18n.js';
import {bookmark,hold,reopen,restore} from './bookmarks.js';
export {launch,findLive} from './bookmarks.js';

const system = {snapshot,layout,detail,app,hc,identify:identifySession,verify:verifyNative,now:Date.now};

// One explicit action per invocation. Persisted tab props are never commands.
export function perform(action, target, files=store(), io=system) {
  if (!['star','unstar','open'].includes(action)) throw Error('未知收藏操作');
  return files.locked(() => {
    files.setupFavorites();
    const archive = files.readArchive();
    const item = archive.items[target];
    if (action === 'unstar') {
      if (item?.starred && item.id === target) { delete archive.items[target]; files.writeArchive(archive); }
      return {action,message:'已取消收藏'};
    }
    const world = io.snapshot();
    const t = world.terminals.get(target);
    if (action === 'star') {
      if (!agent(t)) throw Error('当前终端没有可确认的前台 Agent');
      const pane = io.layout().panes.get(target);
      const state = pane ? null : files.readState();
      const p = state?.parked[target];
      if (!pane && !(p && sameProcess(t,p))) throw Error('找不到原工作空间');
      const session = io.identify(t);
      const current = io.snapshot().terminals.get(target);
      if (!sameLiveAgent(current,t)) throw Error('会话已变化，请重新收藏');
      const saved = bookmark(t,pane ?? p,session,io.now());
      if (p && state.schedule?.protectFavorites!==false) hold(files,state,target,io.now());
      for (const old of Object.values(archive.items)) {
        if (old.terminal === target && !old.session_id && sameConversation(t,old)) delete archive.items[old.id];
      }
      archive.items[saved.id] = saved;
      files.writeArchive(archive);
      return {action, message:saved.can_resume ? '已收藏，恢复前会核实原生历史' : '已收藏当前进程。未确认会话 ID，退出后无法自动恢复'};
    }
    if (action !== 'open' || !item?.starred || item.id !== target) throw Error('找不到该收藏');
    return reopen(item,world,io,()=>files.writeArchive(archive),live=>{
      const state=files.readState();
      return restore(live,state.parked[live.address],files,state,io);
    });
  });
}

if (isMain(import.meta.url)) {
  try { console.log(jsonReply({ok:true, ...perform(...process.argv.slice(2,4))})); }
  catch (e) {
    const message = e.status != null || e.code ? '操作未确认，请检查 Herdr 窗口、机器连接和存档文件' : e.message;
    console.log(jsonReply({ok:false,message}));
  }
}
