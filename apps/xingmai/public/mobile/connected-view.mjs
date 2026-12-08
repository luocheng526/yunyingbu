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

export function shopRows(state){
  const live=state.live;
  const shops=scopeRows(state.data.records??[],live.scope).filter(row=>(!live.status||connection(row)===live.status)
    &&String(row.shop).includes(live.query.trim())&&(!live.fee||feeCategory(row,state.data.goals)===live.fee));
  if(!shops.length)return empty('没有符合条件的店铺。');
  return `<div class="card-list">${shops.map(row=>{
    const category=feeCategory(row,state.data.goals);
    const goal=category?state.data.goals[row.shop]:null;
    const details=[['deal','成交金额',cash(row.liveAmount)],['spend','推广花费',cash(row.paidAmount)],['fee','实时费比',rate(row.feeRate)]];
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

function profitTrend(history){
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
    <div class="chart-meta"><output class="chart-value" aria-live="polite">点按查看分段数据</output></div></div></section>`;
}

export function archive(state,allowed){
  const {from,to}=state.archive, data=state.data;
  const heading=`<div class="market-archive-periods"><div class="chips date-chips">${presetLabels.map(([key,label])=>button(label,'preset',key,'',`aria-pressed="${state.preset===key}"`)).join('')}</div><output>${esc(from===to?from:from+' 至 '+to)}</output></div>`;
  if(state.route==='/data/goods'){
    const list=(data.records??[]).map(row=>({title:row.productName||row.skuName||row.skuId,note:row.skuId?`SKU ${row.skuId}`:'',value:cash(row.payAmount),tone:'up'}));
    const page=Number(data.pagination?.page)||state.goodsPage, before=page>1, after=page<Number(data.pagination?.pages);
    return heading+section('商品数据',rows(list))+`<div class="inline-actions">${before?button('上一页','product-page',page-1):''}${after?button('下一页','product-page',page+1):''}</div>`;
  }
  const records=[...(data.records??data.shops??[])].sort((a,b)=>(number(b.payAmount)??-1)-(number(a.payAmount)??-1));
  const list=rows(records.map(row=>({title:row.shopName,note:row.companyName,value:cash(row.payAmount),tone:'up'})));
  if(state.route==='/data/shops')return heading+section('店铺数据',list);
  const metrics=[['成交额',cash(data.values?.payAmount)],['预估利润',cash(data.values?.profit)],['大毛利率',rate(data.values?.profitRate)],
    ['推广花费',cash(data.values?.promotionCost)],['推广费比',rate(data.values?.promotionRate)]];
  const card=`<section class="hero market-summary" aria-label="经营指标"><dl class="market-summary-grid">${metrics.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    ${allowed('/data/shops')?button('查看店铺数据 ›','open','/data/shops','hero-link'):''}</section>`;
  return heading+card+profitTrend(data.history??[])+section('店铺成交排行',list);
}

export function work(state){
  const data=state.data;
  const reports=data.permissions?.['work.reports']??{}, tasks=data.permissions?.['work.tasks']??{};
  const showReports=reports.see===true&&reports.enter===true, showTasks=tasks.see===true&&tasks.enter===true;
  if(!showReports&&!showTasks)return empty('当前账号暂无日报和任务查看权限。');
  const tab=showTasks&&(!showReports||state.workTab==='tasks')?'tasks':'reports';
  const tabs=`<div class="content-tabs"><div class="chips">${showReports?button('日报','work-tab','reports','',`aria-pressed="${tab==='reports'}"`):''}${showTasks?button('任务','work-tab','tasks','',`aria-pressed="${tab==='tasks'}"`):''}</div></div>`;
  const date=`<label class="work-report-date">${tab==='tasks'?'任务日期':'日报日期'}<input type="date" data-field="work-date" max="${esc(data.today||state.workDate)}" value="${esc(state.workDate)}"></label>`;
  if(tab==='tasks')return tabs+date+section('任务列表',rows((data.tasks??[]).map(task=>({title:task.title,note:task.assigneeName,value:task.status||task.statusText||task.state,action:'task',id:task.id}))));
  const direct=(data.people??[]).filter(person=>data.me?.id&&String(person.parentId||person.supervisorId||'')===String(data.me.id)&&person.id!==data.me.id);
  const submitted=person=>['已提交','迟交'].includes(person.reportStatus);
  const roster=direct.filter(person=>!state.reportFilter||(person.required&&(state.reportFilter==='submitted'?submitted(person):!submitted(person))));
  const summary=direct.length?`<section class="hero work-report-summary"><div class="hero-line"><h4>${state.workDate===data.today?'今日日报':'日报提交情况'}</h4><span>直属下属 · 应提交 ${direct.filter(person=>person.required).length} 人</span></div><div class="work-report-counts">
    ${[['submitted','已提交',direct.filter(person=>person.required&&submitted(person)).length],['missing','未提交',direct.filter(person=>person.required&&!submitted(person)).length]].map(([key,name,count])=>`<button type="button" ${attrs('report-filter',key)} aria-pressed="${state.reportFilter===key}"><span>${name}</span><b>${count}</b><small>人</small></button>`).join('')}</div></section>`:'';
  const mine=data.currentDaily;
  const own=`<section class="app-section personal-daily"><div class="records-head"><h4>我的日报</h4>${tag(mine?.submittedAt?'已提交':mine?'草稿':'未提交',mine?.submittedAt?'up':'warn')}</div><div class="inline-actions work-actions">
    ${reports.edit===true?button(mine?.submittedAt?'修改日报':'写工作汇报','edit-report'):''}${mine?.submittedAt?button('查看日报','own-report'):''}</div></section>`;
  const reportsList=direct.length?section('直属日报',rows(roster.map(person=>{
    const record=(data.dailies??[]).find(report=>report.personId===person.id&&report.date===state.workDate&&report.submittedAt);
    return {title:person.name,note:person.teamName,value:person.reportStatus,tone:submitted(person)?'up':'warn',action:record?'report':'',id:record?.id};
  }))):'';
  return tabs+date+summary+own+reportsList;
}

export function hr(data){
  const punched=number(data.board?.punched), expected=number(data.board?.expected);
  const attendance=punched!==null&&expected!==null?`<section class="hero attendance-hero"><div><span>今日出勤</span><strong>${punched}<small>/${expected}</small></strong><span class="muted">实际打卡 / 应出勤</span></div>
    ${expected>0?`<div class="attendance-ring" style="--attendance:${Math.min(punched/expected*100,100)}%" aria-label="打卡比例"><b>${(punched/expected*100).toFixed(1)}%</b></div>`:''}</section>`:'';
  const counts=[['leave','今日请假'],['late','今日迟到']].map(([id,name])=>{
    const names=(data.todos??[]).find(item=>item.kind===id)?.names;
    return `<button type="button" class="stat stat-link" ${attrs('attendance',id)}><span>${name}</span><b>${Array.isArray(names)?names.length:'—'}</b><small>人</small></button>`;
  }).join('');
  return attendance+(attendance?`<div class="stats">${counts}</div>`:section('今日考勤',`<div class="stats">${counts}</div>`));
}

export function reportDetail(report){
  const items=Object.entries(report?.notes??{}).filter(([,value])=>typeof value==='string'&&value.trim());
  return `<p class="sheet-copy">${esc(report?.personName)} ${esc(report?.date)}</p>${items.length?items.map(([label,value])=>`<section class="detail-summary daily-read-section"><b>${esc(label)}</b><p class="sheet-copy">${esc(value)}</p></section>`).join(''):empty('没有可显示的日报内容。')}`;
}

export function reportFields(data){
  const settings=data.settings?.reportFields??{};
  const fields=settings[data.me?.orgRole]??settings[data.me?.role];
  return [...new Set([...(Array.isArray(fields)?fields:[]),...Object.keys(data.currentDaily?.notes??{})])].filter(value=>typeof value==='string').slice(0,30);
}

export const editingReport=data=>{
  const fields=reportFields(data);
  return fields.length?`<form class="form" data-form="report">${fields.map((label,index)=>`<label>${esc(label)}<textarea name="field-${index}">${esc(data.currentDaily?.notes?.[label])}</textarea></label>`).join('')}
    <div class="inline-actions">${!data.currentDaily?.submittedAt?'<button type="submit" class="section-action" value="draft">保存草稿</button>':''}<button type="submit" class="primary" value="submit">提交日报</button></div><p class="connected-error" data-form-error role="alert" hidden></p></form>`:empty('当前账号暂无可填写的日报模板。');
};
