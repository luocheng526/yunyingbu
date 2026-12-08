import {cash,feeCategory,homeSnapshot,number,rate,totals} from './connected-api.mjs';

export const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const attrs=(action,value='')=>`data-action="${esc(action)}" data-value="${esc(value)}"`;
export const button=(name,action,value='',style='section-action',extra='')=>`<button type="button" class="${style}" ${attrs(action,value)} ${extra}>${esc(name)}</button>`;
const tag=(name,tone='info')=>`<span class="tag ${tone}">${esc(name)}</span>`;
const section=(name,content)=>`<section class="app-section"><h4>${esc(name)}</h4>${content}</section>`;
const empty=message=>`<p class="empty-note">${esc(message)}</p>`;
const stats=rows=>`<div class="stats">${rows.map(([label,value])=>`<div class="stat"><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('')}</div>`;
export function rows(items){
  if(!items.length)return empty('当前范围暂无记录。');
  return `<div class="card-list">${items.map(({title,note,value,tone,action,id})=>{
    const copy=`<span class="row-copy"><b>${esc(title)}</b>${note?`<small>${esc(note)}</small>`:''}</span>${value?tag(value,tone):''}`;
    return action?`<button type="button" class="row" ${attrs(action,id)}>${copy}<span class="row-chevron" aria-hidden="true">›</span></button>`:`<div class="row">${copy}</div>`;
  }).join('')}</div>`;
}
export const liveMetrics={deal:['实时总成交金额',cash],spend:['推广总花费',cash],fee:['实时费比',rate]};
const feeLabels={hot:['费比超标','高于店铺上限'],cold:['费比低','低于店铺下限']};
export const connection=row=>row.online?'在线':row.offline||row.loginExpired?'掉线':row.partialData?'部分采集':row.pendingCollect?'待采集':'未接入店铺';
export const scopeRows=(records,scope)=>records.filter(row=>!scope||scope==='shop:'+row.shop||scope==='team:'+row.team);
const shopAmount=row=>number(typeof row.liveAmount==='string'?row.liveAmount.replaceAll(',',''):row.liveAmount);

export function shopRows(state){
  const live=state.live;
  const shops=scopeRows(state.data.records??[],live.scope).filter(row=>(!live.status||connection(row)===live.status)
    &&String(row.shop).includes(live.query.trim())&&(!live.fee||feeCategory(row,state.data.goals)===live.fee))
    .sort((left,right)=>(shopAmount(right)??0)-(shopAmount(left)??0));
  if(!shops.length)return empty('没有符合条件的店铺。');
  return `<div class="card-list">${shops.map(row=>{
    const category=feeCategory(row,state.data.goals);
    const goal=category?state.data.goals[row.shop]:null;
    const details=[['deal','成交金额',cash(shopAmount(row))],['spend','推广花费',cash(row.paidAmount)],['fee','实时费比',rate(row.feeRate)]];
    return `<button type="button" class="live-shop" ${attrs('shop','shop:'+row.shop)}><span class="live-shop-head"><b>${esc(row.shop)}</b>${tag(connection(row),row.online?'up':'warn')}</span>
      <span class="live-shop-data">${details.filter(([key])=>live.columns.has(key)).map(([,name,value])=>`<span><small>${name}</small><b>${esc(value)}</b></span>`).join('')}</span>
      ${goal?`<span class="live-shop-fee ${category}">${feeLabels[category][0]} · 当前 ${esc(rate(row.feeRate))} / ${category==='hot'?'上限 '+esc(goal.hi):'下限 '+esc(goal.lo)}%</span>`:''}</button>`;
  }).join('')}</div>`;
}

export function liveChart(snapshot,expanded=false){
  const hasPoints=[...snapshot.today,...snapshot.yesterday].some(point=>point.deal!==null);
  if(!hasPoints)return empty('当前范围暂无可对比的分时采样。');
  return `<div class="live-plot${expanded?' live-plot-expanded':''}"><canvas data-live-chart width="684" height="${expanded?380:244}"
    tabindex="0" role="group" aria-label="今天和昨天的走势。点按图表，或按左右方向键选择时段。"></canvas><div class="live-plot-value" data-live-value role="status" hidden></div></div>`;
}

export function home(state){
  const live=state.live, data=state.data, records=data.records??[];
  const shops=scopeRows(records,live.scope), snapshot=homeSnapshot(shops);
  const [title,format]=liveMetrics[live.metric];
  const deal=totals(shops,'liveAmount'), spend=totals(shops,'paidAmount');
  const withBoth=shops.filter(row=>number(row.liveAmount)!==null&&number(row.paidAmount)!==null);
  const feeBase=totals(withBoth,'liveAmount');
  const values={deal,spend,fee:feeBase?totals(withBoth,'paidAmount')/feeBase:null};
  const comparison=snapshot.comparison;
  const change=comparison.yesterday>0?(comparison.deal/comparison.yesterday-1)*100:null;
  const option=(value,name)=>`<option value="${esc(value)}"${live.scope===value?' selected':''}>${esc(name)}</option>`;
  const teams=[...new Set(records.map(row=>row.team).filter(Boolean))];
  const feeShops=shops.filter(row=>(!live.status||connection(row)===live.status)&&row.shop?.includes(live.query.trim()));
  return `<div class="live-home"><div class="live-heading"><span class="live-tag">实时</span><time>${data.publishedAt?'更新时间 '+esc(data.publishedAt):''}</time></div>
    <label class="live-scope">责权归属<select data-field="scope" aria-label="责权归属">${option('','全部店铺')}
    ${teams.length?`<optgroup label="责权团队">${teams.map(team=>option('team:'+team,team)).join('')}</optgroup>`:''}
    <optgroup label="店铺">${records.map(row=>option('shop:'+row.shop,row.shop)).join('')}</optgroup></select></label>
    <div class="live-metrics" role="group" aria-label="切换实时指标">${Object.entries(liveMetrics).map(([key,[name,fmt]])=>`<button type="button" ${attrs('metric',key)} aria-pressed="${key===live.metric}"><span>${name}</span><strong>${esc(fmt(values[key]))}</strong></button>`).join('')}</div>
    <section class="live-hero" aria-label="${title}"><div class="live-hero-heading"><h4>${title}</h4>${live.metric==='deal'?'<div class="live-legend"><span class="live-yesterday">昨天</span><span class="live-today">今天</span></div>':''}</div>
    <strong>${esc(format(values[live.metric]))}</strong>${live.metric==='deal'?`<div class="live-reference">昨日同段 ${esc(cash(comparison.yesterday))}${change!==null?` <span class="live-change ${change>=0?'good':'alert'}">${change>0?'+':''}${change.toFixed(1)}%</span>`:''}</div>${liveChart(snapshot)}
    <div class="live-chart-footer"><small>同段可比 ${comparison.count} 家店铺</small>${snapshot.today.some(point=>point.deal!==null)?button('放大对比','expand','','text-button'):''}</div>`:''}</section>
    <section class="live-fee-cards" aria-label="费比监控">${Object.entries(feeLabels).map(([key,[name,description]])=>`<button type="button" class="live-fee-card ${key}" ${attrs('fee',key)} aria-pressed="${live.fee===key}"><span class="live-fee-title">${name}<span aria-hidden="true">›</span></span><span class="live-fee-number"><strong data-fee-count="${key}">${feeShops.filter(row=>feeCategory(row,data.goals)===key).length}</strong> 家店铺</span><small>${description}</small></button>`).join('')}</section>
    <section class="live-store-section"><div class="records-head"><h4 tabindex="-1">店铺列表</h4>${button('刷新','reload','','text-button')}</div>
    ${live.fee?`<div class="live-active-fee"><b>${feeLabels[live.fee][0]}</b>${button('清除费比筛选','fee',live.fee,'text-button')}</div>`:''}
    <details class="live-columns"><summary>表头设置</summary><div>${Object.entries(liveMetrics).map(([key,[name]])=>`<label><input type="checkbox" data-column="${key}" ${live.columns.has(key)?'checked':''}> ${name}</label>`).join('')}</div></details>
    <div class="chips" role="group" aria-label="店铺连接状态">${['','在线','掉线','未接入店铺'].map(value=>button(value||'全部','live-status',value,'',`aria-pressed="${live.status===value}"`)).join('')}</div>
    <input type="search" class="record-search" data-field="shop-search" aria-label="搜索店铺" placeholder="搜索店铺" value="${esc(live.query)}"><div data-live-stores>${shopRows(state)}</div></section></div>`;
}

export const presetLabels=[['day','昨天'],['week','近7天'],['month','近30天'],['custom','日期筛选']];

export function profitTrend(history,expanded=false){
  const data=history.filter(row=>number(row.profit)!==null).sort((a,b)=>a.name.localeCompare(b.name));
  if(data.length<2)return '';
  const count=Math.min(7,data.length);
  const columns=Array.from({length:count},(_,index)=>{
    const group=data.slice(Math.floor(index*data.length/count),Math.floor((index+1)*data.length/count));
    const from=group[0].name, to=group.at(-1).name;
    return {label:from===to?from:from+' 至 '+to,axis:from.slice(5).replace('-','/'),value:totals(group,'profit')};
  });
  const min=Math.min(0,...columns.map(point=>point.value));
  const max=Math.max(0,...columns.map(point=>point.value));
  const span=max-min||1;
  return `<section class="hero market-profit-trend"><p class="archive-trend-caption">${data.length>7?'区间利润趋势 · 按日期分段':'每日预估利润趋势'}</p>
    <div class="chart interactive-chart archive-chart connected-profit-chart" style="--chart-point-count:${count};--zero:${-min/span*100}%"><div class="bar-grid" role="group" aria-label="日期利润">${columns.map(point=>{
      const label=`${point.label} · ${cash(point.value)}`;
      return `<button type="button" ${attrs('profit-point',label)} aria-label="${esc(label)}" aria-pressed="false"><span class="${point.value<0?'negative':''}"
        style="--h:${Math.abs(point.value)/span*100}%;--bottom:${(Math.min(0,point.value)-min)/span*100}%"></span></button>`;
    }).join('')}</div><div class="chart-labels" aria-hidden="true">${columns.map(point=>`<span>${esc(point.axis)}</span>`).join('')}</div>
    <div class="chart-meta"><output class="chart-value" aria-live="polite">点按查看分段数据</output>${expanded?'':button('放大趋势','archive-trend','','text-button')}</div></div></section>`;
}

export function archiveDates(state){
  const {from,to}=state.archive;
  return `<div class="market-archive-periods"><div class="chips date-chips" role="group" aria-label="归档日期">${presetLabels.map(([key,label])=>button(label,'preset',key,'',`aria-pressed="${state.preset===key}"`)).join('')}</div><output aria-label="归档日期范围">${esc(from===to?from:from+' 至 '+to)}</output></div>`;
}

const marketMetrics=record=>[['成交额',cash(record.payAmount)],['预估利润',cash(record.profit)],['大毛利率',rate(record.profitRate)],
  ['推广花费',cash(record.promotionCost)],['推广费比',rate(record.promotionRate)]];
const marketFields=metrics=>metrics.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
const recordType=state=>state.route==='/data/goods'?'goods':'shops';
const marketRecords=state=>state.data?.records??[];
export function archiveList(state,allowed){
  const goods=recordType(state)==='goods', market=state.market;
  const filter=market.query.trim().toLocaleLowerCase();
  const found=marketRecords(state).map((row,index)=>({row,index})).filter(({row})=>[
    row.shopName,row.companyName,row.productName,row.productId,row.skuId,
  ].some(value=>String(value??'').toLocaleLowerCase().includes(filter)));
  if(!goods)found.sort((a,b)=>(number(b.row.payAmount)??-1)-(number(a.row.payAmount)??-1));
  const visible=found.slice(0,market.limit);
  const listing=rows(visible.map(({row,index})=>({
    title:goods?row.productName||'商品 '+(row.productId||row.skuId):row.shopName,
    note:goods?[row.shopName,row.productId?'商品 '+row.productId:''].filter(Boolean).join(' · '):row.companyName,
    value:cash(row.payAmount),tone:'up',
    action:goods?'archive-detail':state.route==='/data/overview'?(allowed('/data/shops')?'archive-store':''):'archive-detail',id:index,
  })));
  return `<div class="market-native-list">${listing}${found.length>visible.length?button('查看更多','archive-more','','section-action market-more'):''}</div>`;
}

function marketListSection(state,allowed){
  const goods=recordType(state)==='goods', overview=state.route==='/data/overview', market=state.market;
  const title=goods?'商品列表':overview?'店铺成交排行':'店铺列表';
  const label=goods?'搜索本页商品名称或编号':'搜索店铺';
  const pagination=goods?state.data.pagination:null;
  return `<section class="app-section market-records"><div class="records-head"><h4>${title}</h4>
    ${!goods?'<span class="market-sort-note">成交额从高到低</span>':''}</div>
    <input class="record-search" type="search" data-field="archive-search" aria-label="${label}" placeholder="${label}" value="${esc(market.query)}">
    <div data-archive-list>${archiveList(state,allowed)}</div>
    ${pagination?.pages>1?`<div class="market-pages">${button('上一页','archive-page',market.goodsPage-1,'section-action',market.goodsPage<=1?'disabled':'')}
      <span>第 ${market.goodsPage} / ${esc(pagination.pages)} 页</span>
      ${button('下一页','archive-page',market.goodsPage+1,'section-action',market.goodsPage>=pagination.pages?'disabled':'')}</div>`:''}
  </section>`;
}

export function archive(state,allowed){
  const {from,to}=state.archive, data=state.data;
  const market=state.market, goods=recordType(state)==='goods';
  const heading=archiveDates(state);
  const list=marketListSection(state,allowed);
  if(state.route==='/data/shops')return heading+list;
  if(goods)return heading+(market.shop?`<div class="market-shop-scope"><span>${esc(market.shopName||'选定店铺')}</span>
    ${button('查看全部商品','archive-all-goods','','section-action')}</div>`:'')+
    stats([['动销商品',data.pagination?.count??marketRecords(state).length]])+list;
  const card=`<section class="hero market-summary" aria-label="经营指标"><dl class="market-summary-grid">${marketFields(marketMetrics(data.values??{}))}</dl>
    ${allowed('/data/shops')?button('查看店铺数据 ›','open','/data/shops','hero-link'):''}</section>`;
  return heading+card+(from!==to?profitTrend(data.history??[]):'')+list;
}

export function archiveDetail(record,product,allowed){
  const label=product?record.productName:record.shopName;
  const note=product?[record.shopName,record.productId?'商品 '+record.productId:'',record.skuId?'SKU '+record.skuId:'']: [record.companyName];
  return `<p class="sheet-copy">${esc(note.filter(Boolean).join(' · '))}</p>
    <dl class="market-detail-grid">${marketFields(marketMetrics(record))}</dl>
    ${!product&&allowed('/data/goods')&&record.erpShopId?button('查看该店商品','archive-shop-goods',record.erpShopId,'primary'):''}`;
}

const canWork=grant=>grant?.see===true&&grant.enter===true;
const shanghaiDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const taskDay=date=>String(date??'').endsWith('Z')?shanghaiDay.format(new Date(date)):String(date??'').slice(0,10);
const workFilters=(items,selection,action)=>`<div class="mobile-work-filters" role="group" aria-label="明细状态">${items.map(([key,label])=>
  button(label,action,key,'',`aria-pressed="${selection===key}"`)).join('')}</div>`;
const percentage=value=>value==null?'—':esc(value)+'%';
const progress=value=>value==null?'':`<progress class="mobile-work-progress" max="100" value="${esc(value)}"></progress>`;
const workCardStats=(action,items,unit)=>`<div class="mobile-work-counts">${items.map(([key,label,value])=>
  `<button class="mobile-work-count" type="button" ${attrs(action,key)}><span>${label}</span><b>${esc(value)}<small>${unit}</small></b></button>`).join('')}</div>`;

export function work(state){
  const {data,workDate,workLimit}=state;
  const tasks=data.taskCenter;
  const permissions=data.permissions??tasks?.permissions??{};
  const reportGrant=data.permissions?.['work.reports'];
  const canReport=canWork(reportGrant);
  const canTask=canWork(tasks?.permissions?.['work.tasks']);
  const canReview=canWork(tasks?.permissions?.['work.acceptance']);
  if(!canReport&&!canTask)return '';
  const counts=data.counts??{}, taskCounts=tasks?.counts??{};
  const people=data.people??[];
  const shared=people.some(person=>String(person.id)!==String(data.me?.id));
  const submitted=person=>['已提交','迟交'].includes(person.reportStatus);
  const should=counts.should??people.filter(person=>person.required).length;
  const reported=counts.reported??people.filter(person=>person.required&&submitted(person)).length;
  const missing=counts.missing??should-reported;
  const mine=data.currentDaily;
  const myStatus=mine?.submittedAt?'已提交':mine?'草稿':'未提交';
  const reportCard=canReport?`<article class="mobile-work-card mobile-work-report">
    <div class="mobile-work-card-head"><div><h4>${shared?'日报提交':'我的日报'}</h4>
      <p>${shared?'应交 '+esc(should)+' 人':''}${data.settings?.deadline?' · '+esc(data.settings.deadline)+' 截止':''}</p></div>
      ${shared?`<strong>${percentage(counts.reportRate)} <small>提交率</small></strong>`:tag(myStatus,mine?.submittedAt?'up':'warn')}</div>
    ${shared?progress(counts.reportRate)+workCardStats('report-filter',[['submitted','已提交',reported],['missing','未提交',missing]],'人'):''}
  </article>`:'';
  const taskCard=canTask?`<article class="mobile-work-card mobile-task-completion">
    <div class="mobile-work-card-head"><div><h4>任务完成</h4><p>当日到期 ${esc(taskCounts.due??0)} 项</p></div>
      <strong>${percentage(taskCounts.completionRate)} <small>完成率</small></strong></div>
    ${progress(taskCounts.completionRate)}
    ${workCardStats('work-task-summary',[['done','已完成',taskCounts.completed??0],['open','未完成',(taskCounts.due??0)-(taskCounts.completed??0)],
      ...(canReview?[['review','待验收',taskCounts.pending??0]]:[])],'项')}
    ${canReview?'<p class="mobile-metric-note">待验收包含其他日期到期的可见任务</p>':''}
  </article>`:'';
  const view=canTask&&(state.workSection==='tasks'||!canReport)?'tasks':'reports';
  const date=`<div class="mobile-work-heading page-heading"><h3 tabindex="-1">工作中心</h3>
    <input type="date" aria-label="查看日期" data-field="work-date" max="${esc(data.today||workDate)}" value="${esc(workDate)}"></div>`;
  const sectionItems=[...(canReport?[['reports','日报明细']]:[]),...(canTask?[['tasks','任务清单']]:[])];
  const sectionSwitch=`<div class="mobile-work-switch" role="group" aria-label="工作明细">${sectionItems.map(([key,label])=>
    button(label,'work-section',key,'',`aria-pressed="${view===key}"`)).join('')}</div>`;
  const reportRecords=new Map((data.dailies??[]).filter(report=>report.date===workDate&&report.submittedAt).map(report=>[String(report.personId),report]));
  let choices,list;
  if(view==='reports'){
    choices=workFilters([['','全部'],['missing','未提交'],['submitted','已提交']],state.reportFilter,'report-filter');
    list=people.filter(person=>!state.reportFilter||(person.required&&(state.reportFilter==='submitted'?submitted(person):!submitted(person))))
      .sort((a,b)=>Number(submitted(a))-Number(submitted(b))).map(person=>{
        const report=reportRecords.get(String(person.id));
        return {title:person.name,note:person.teamName,value:person.reportStatus,tone:submitted(person)?'up':'warn',action:report?'report':'',id:report?.id};
      });
  }else{
    choices=workFilters([['','当日到期'],['open','未完成'],...(canReview?[['review','待验收']]:[]),['done','已完成']],state.taskFilter,'work-task-summary');
    const done=task=>task.status==='已完成'&&taskDay(task.completed_at)<=workDate;
    list=(tasks?.tasks??[]).filter(task=>task.status!=='已取消'&&(state.taskFilter==='review'&&canReview?task.status==='待检查':
      taskDay(task.due_at)===workDate&&(state.taskFilter==='done'?done(task):state.taskFilter==='open'?!done(task):true)))
      .sort((a,b)=>Number(done(a))-Number(done(b))||String(a.due_at).localeCompare(String(b.due_at))).map(task=>({
        title:task.title,note:[task.assigneeName,task.due_at?.slice(0,16).replace('T',' ')].filter(Boolean).join(' · '),
        value:task.status==='已完成'&&!done(task)?'后续完成':task.state||task.status,tone:done(task)?'up':task.status==='待检查'?'warn':'info',
        action:'open-work-task',id:task.id,
      }));
  }
  const links=[['overview','团队总览'],['acceptance','任务验收'],['settings','工作设置'],['records','登记工作'],['messages','工作消息']]
    .filter(([key])=>canWork(permissions['work.'+key]));
  const actions=`<div class="inline-actions work-actions">
    ${canReport&&reportGrant.edit===true?button(mine?.submittedAt?'修改日报':'写日报','edit-report','','primary'):''}
    ${canReport&&mine?.submittedAt?button('我的日报','own-report'):''}
    ${data.canPublish&&permissions['work.publish']?.edit?button('发布任务','work-feature','publish'):''}
    ${canTask?button('任务管理','work-feature','tasks'):''}
  </div>`;
  return `<section class="mobile-work-summary">${date+reportCard+taskCard+actions}
    <section id="mobile-work-details">${sectionSwitch}<div class="mobile-work-filterline">${choices}<span>${list.length} ${view==='reports'?'人':'项'}</span></div>
      ${rows(list.slice(0,workLimit))}${list.length>workLimit?button('查看更多','work-more','','work-more'):''}</section>
    ${links.length?`<section class="app-section mobile-work-tools"><h4>工作功能</h4><div class="inline-actions">${links
      .map(([key,label])=>button(label,'work-feature',key)).join('')}</div></section>`:''}
  </section>`;
}

export function hr(data){
  const punched=number(data.board?.punched), expected=number(data.board?.expected);
  const attendance=punched!==null&&expected!==null?`<section class="hero attendance-hero"><div><span>今日出勤</span><strong>${punched}<small> / ${expected} 人</small></strong><span class="muted">实际打卡 / 应出勤${data.boardTime?' · '+esc(data.boardTime.slice(11,16))+' 归档':''}</span></div>
    ${expected>0?`<div class="attendance-ring" style="--attendance:${Math.min(punched/expected*100,100)}%" aria-label="打卡比例"><b>${(punched/expected*100).toFixed(1)}%</b></div>`:''}</section>`:'';
  const counts=[['leave','今日请假'],['late','今日迟到']].map(([id,name])=>{
    const names=(data.todos??[]).find(item=>item.kind===id)?.names;
    return `<button type="button" class="stat stat-link mobile-hr-${id}" ${attrs('attendance',id)}><span>${name}</span><b>${Array.isArray(names)?names.length:'—'}</b><small>人</small><span class="mobile-metric-note">查看名单 ›</span></button>`;
  }).join('');
  const {lunch,birthday,active,hired,left}=data.kpis??{};
  const todos=(data.todos??[]).filter(item=>!['leave','late'].includes(item.kind));
  const lunchNote=lunch?.delta==null?'':lunch.delta===0?'与昨日持平':'较昨日 '+(lunch.delta>0?'+':'')+lunch.delta+' 人';
  const people=`<section class="app-section mobile-hr-people"><h4>人员概况</h4>
  <div class="stats mobile-hr-headcounts">${[['在职人数',active],['本月入职',hired],['本月离职',left]].map(([label,metric])=>
    `<div class="stat"><span>${label}</span><b>${esc(metric?.value??'—')}</b><small>人</small></div>`).join('')}</div>
  <div class="stats">
    ${lunch?`<div class="stat mobile-hr-lunch"><span>今天午餐人数</span><b>${esc(lunch.value)}</b><small>人</small><span class="mobile-metric-note">${esc(lunchNote)}</span></div>`:''}
    ${birthday?`<button class="stat stat-link mobile-hr-birthday" type="button" ${attrs('hr-birthday')} aria-label="查看本月生日明细"><span>本月生日</span>
      <b>${esc(birthday.value)}</b><small>人</small><span class="mobile-metric-note">${esc(birthday.next?'最近 '+birthday.next.name+' '+birthday.next.date:'查看明细')}</span></button>`:''}
  </div></section>`;
  return `<section class="mobile-hr-overview">${attendance}<div class="stats mobile-hr-status">${counts}</div>
    ${section('人事待办',rows(todos.map(item=>({title:item.title,note:item.when,action:item.names?.length?'attendance':'',id:item.kind}))))}
    ${people}${button('人员趋势与部门分析','hr-insights','','section-action')}</section>`;
}

export function reportDetail(report){
  const items=Object.entries(report?.notes??{}).filter(([,value])=>typeof value==='string'&&value.trim());
  return `<p class="sheet-copy">${esc(report?.personName)} ${esc(report?.date)}</p>${items.length?items.map(([label,value])=>`<section class="detail-summary daily-read-section"><b>${esc(label)}</b><p class="sheet-copy">${esc(value)}</p></section>`).join(''):empty('没有可显示的日报内容。')}`;
}
