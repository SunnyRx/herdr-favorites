import {agents,props,terminals,theme} from 'herdr';
import {Panel,location,report,statusName} from './panel.js';

export default class Favorites extends Panel {
  render() {
    const t=theme(),bare=props()?.bare===true;
    const {text,button,heading,row,body,page,tr}=this.controls(t,bare);
    if(this.loading)return page.child(body.child(text(tr('读取收藏中…'))));
    const byAddress=new Map(terminals().map(t=>[t.address,t]));
    const live=agents().filter(a=>!this.items.some(i=>i.terminal===a.address && i.can_resume && (i.live_title??i.title)===report(a,byAddress)));
    body.child(heading(tr('已收藏'),this.items.length));
    if(!this.items.length)body.child(text(tr('点击下方的「收藏」保存对话。')).py(6));
    for(const i of this.items) {
      body.child(row('saved-'+i.id,i.title,location(i,tr),tr(i.can_resume?'可恢复原会话':'仅限当前进程'),
        'open',i.id,tr('打开'),button('unstar',i.id,tr('取消收藏'),t.dim)));
    }
    body.child(heading(tr('可收藏的对话'),live.length));
    if(!live.length)body.child(text(tr('当前没有其他可收藏的对话。')).py(6));
    for(const a of live) {
      const retry=this.items.some(i=>i.terminal===a.address && !i.can_resume);
      body.child(row('live-'+a.address,report(a,byAddress),location(a,tr),statusName(a.status,tr),
        'star',a.address,tr(retry?'重新识别':'收藏')));
    }
    return page.child(body);
  }
}
