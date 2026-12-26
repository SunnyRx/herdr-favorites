import {View,div} from 'gpui-kit';
import {h_flex,v_flex} from 'gpui-base';
import {agents,appHome,checking,closeOverlay,exec,focused,nextCommand,props,readTextFile,watchFolder} from 'herdr';
import {pluginId} from './id.js';
import {languageButton,uiText} from './language.js';
import {compatible,favoritesFiles,favoritesIds,parseJson} from './companion.js';

const states={idle:'空闲',done:'已完成',working:'工作中',blocked:'等待操作',error:'异常',unknown:'未知'};
export const statusName=(state,tr)=>tr(states[state] || state || '未知');
export const location=(row,tr)=>{
  const address=row.terminal || row.address;
  return [address.includes('/')?address.split('/')[0]:tr('本机'),row.space_name,row.app].filter(Boolean).join('  ·  ');
};
export const report=(a,byAddress)=>(byAddress.get(a.address)?.report?.title || a.title || a.address).replace(/^OC\s*\|\s*/, '').trim();

// mod commands require an open view. A versioned marker lets AutoTidy call
// Favorites on demand without opening a tab, polling, or persisting an action.
async function discover() {
  let unavailable=false;
  for (const id of favoritesIds) {
    try {
      const root=appHome()+'/mods/'+id;
      const marker=await readTextFile(root+'/favorites.json');
      if(marker===null)continue;
      const files=await Promise.all(favoritesFiles.map(f=>readTextFile(root+'/'+f)));
      if(compatible(id,marker,files))return {id};
      unavailable=true;
    } catch { unavailable=true; }
  }
  return {unavailable};
}

export class Panel extends View {
  init(_props,cx) {
    this.tidy=pluginId==='auto-tidy';
    this.items=[]; this.parked=[]; this.loading=true;
    this.focus=cx.focus_handle();
    if(checking())return;
    this.dir=appHome()+'/data/attic';
    const watch=async (cx,dir,filter)=>{
      for (;;) {
        const paths=await watchFolder(dir);
        if(!paths.length)break;
        if(paths.some(p=>p===dir || filter(p.replace(/\\/g,'/'))))await this.load(cx);
      }
    };
    cx.spawn(async cx=>{
      await this.load(cx);
      try { await watch(cx,this.dir,p=>p.endsWith('.json') || p.endsWith('/attic')); }
      catch {
        // On first install neither helper has created data/attic yet.
        try { await watch(cx,appHome()+'/data',p=>/(?:^|\/)attic(?:\/|$)/.test(p)); } catch { /* Use Refresh. */ }
      }
    });
    if(this.tidy)cx.spawn(async cx=>{
      try { await watch(cx,appHome()+'/mods',p=>/(?:^|\/)(?:attic|favorites)(?:\/|$)/.test(p)); } catch { /* Use Refresh. */ }
    });
    cx.spawn(async cx=>{
      for (;;) {
        const command=await nextCommand();
        this.handleCommand?.(command,cx);
        if(command==='focus')this.focus.focus();
        if(command==='star' && (!this.tidy || this.companion)) {
          const address=focused()?.terminal;
          if(agents().some(a=>a.address===address))this.act('star',address,cx);
          else {this.note='请在列表中选择要收藏的对话';cx.notify();}
        }
      }
    });
  }
  async load(cx) {
    const generation=this.generation=(this.generation||0)+1;
    const read=name=>readTextFile(`${this.dir}/${name}.json`);
    try {
      const [archive,state,health,companion]=await Promise.all([read('archive'),this.tidy?read('reaper-state'):null,
        this.tidy?read('health'):null,this.tidy?discover():null]);
      if(generation!==this.generation)return;
      const data=archive===null && state===null?{version:1,items:{}}:parseJson(archive);
      const cleanup=parseJson(state);
      if(data?.version!==1 || !data.items || (cleanup && cleanup.version!==2))throw Error();
      this.items=Object.values(data.items).filter(i=>i?.starred).sort((a,b)=>b.snapshot_at-a.snapshot_at);
      for(const item of this.items)if(item.app==='pi' && !item.pi_id)item.can_resume=false;
      this.parked=Object.values(cleanup?.parked??{}).filter(p=>p?.address);
      this.schedule=cleanup?.schedule;
      this.companion=companion?.id;
      this.integrationNote=companion?.unavailable?'Favorites 暂不可用，已有收藏仍受保护。':'';
      try { this.health=parseJson(health); } catch { this.health=null; }
      this.problem=null;
    } catch {if(generation===this.generation)this.problem='无法读取存档。请检查文件后刷新。';}
    if(generation===this.generation){this.loading=false;cx.notify();}
  }
  act(action,target,cx) {
    if(this.busy || this.loading || this.review || this.editor || checking())return;
    const overlay=props()?.overlay;
    this.busy=target || action;this.note='';cx.notify();
    cx.spawn(async cx=>{
      let dismiss=false;
      try {
        if(action!=='refresh') {
          const id=this.tidy && action==='star'?(await discover()).id:pluginId;
          if(!id)throw Error('Favorites 不可用，请刷新');
          const result=await exec('node',[`${appHome()}/mods/${id}/action.mjs`,action,target||''],{timeout:90000});
          if(result.code!==0)throw Error('操作未确认，请检查 Node.js 和 Herdr');
          const reply=JSON.parse(result.stdout);
          this.note=reply.message || '';
          dismiss=reply.ok && ['focus','resume'].includes(reply.action);
        }
      } catch(e) { this.note=String(e?.message??e); }
      finally { await this.load(cx);this.busy=null;cx.notify(); }
      if(dismiss && typeof overlay==='string' && overlay.length>0)closeOverlay(overlay);
    });
  }
  controls(t,bare) {
    const tr=uiText();
    const click=(action,id)=>(_,cx)=>{cx.stop_propagation();this.act(action,id,cx);};
    const text=(value,color=t.muted,size=12)=>div().min_w(0).truncate().text_color(color).text_size(size).child(value || '');
    const button=(action,id,label,color=t.accent)=>div().id(`${action}-${id}`).flex_none().rounded(5).px(bare?5:8).py(5).cursor_pointer()
      .text_color(color).text_size(12).hover(s=>s.bg(t.hover)).on_click(click(action,id))
      .child(this.busy===(id||action)?tr('处理中…'):label);
    const heading=(label,count,tools)=>h_flex().flex_none().h(38).items_center().gap(7)
      .child(text(label,t.foreground,13).font_semibold()).child(text(String(count),t.dim))
      .when(!!tools?.toolbar,el=>el.child(div().flex_1()).child(tools.toolbar));
    const row=(id,title,info,status,action,target,label,extra,tools)=>{
      const summary=info+'  ·  '+status;
      const closable=!!tools?.available.has(target);
      const primary=v_flex().id('item-'+target).flex_1().min_w(0).gap(3)
        .cursor_pointer().on_click(click(action,target)).accessibility_label(`${label} ${title}`)
        .when(bare,el=>el.tooltip(`${title} · ${summary}`))
        .child(text(title,t.foreground,13)).child(text(bare?info:summary,t.muted,11));
      const actions=h_flex().flex_none().items_center().gap(2)
        .child(button(action,target,label)).when(!!extra,el=>el.child(extra))
        .when(closable,el=>el.child(tools.single(target)));
      const top=h_flex().min_w(0).items_center().gap(6).when(closable,el=>el.child(tools.box(target)))
        .child(primary).when(!bare,el=>el.child(actions));
      return v_flex().id(id).flex_none().min_w(0).h(bare?78:54).justify_center().px(5).gap(2).rounded(6)
        .when(closable && tools.picked.has(target),el=>el.bg(t.selected)).hover(s=>s.bg(t.hover)).child(top)
        .when(bare,el=>el.child(h_flex().min_w(0).items_center().gap(4).child(text(status,t.dim,11).flex_1()).child(actions)));
    };
    const body=v_flex().id(pluginId+'-scroll').flex_1().min_h(0).px(bare?10:16).overflow_y_scrollbar();
    const title=this.tidy?'AutoTidy':'Favorites';
    const page=v_flex().id(pluginId).track_focus(this.focus).size_full().min_h(0).text_size(13)
      .when(!bare,el=>el.bg(t.popover))
      .child(h_flex().h(bare?32:52).px(bare?14:16).gap(10).flex_none().items_center()
        .when(bare,el=>el.child(text(title,t.foreground,12.5).font_medium()))
        .when(!bare,el=>el.child(text(tr(this.tidy?'会话整理':'对话收藏'),t.foreground,16).font_semibold())
          .when(tr.zh,e=>e.child(text(title,t.dim))))
        .child(div().flex_1()).child(languageButton(t,tr)).child(button('refresh','',tr('刷新'),t.muted)))
      .when(!bare,el=>el.child(div().flex_none().h(1).bg(t.border)))
      .when(!!(this.note||this.problem||this.integrationNote),el=>el.child(div().text_color(this.problem?t.blocked:t.accent)
        .text_size(12).px(14).py(8).flex_none().child(tr(this.problem||this.note||this.integrationNote))));
    return {text,button,heading,row,body,page,tr};
  }
}
