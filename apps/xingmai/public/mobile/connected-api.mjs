export class MobileApiError extends Error {
  constructor(status,message){super(message);this.status=status;}
}

export async function api(path,{body,signal,method=body===undefined?'GET':'POST'}={}){
  const headers={Accept:'application/json'};
  if(body!==undefined)headers['Content-Type']='application/json';
  const response=await fetch(path,{credentials:'same-origin',cache:'no-store',headers,signal,method,
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data||data.ok===false)throw new MobileApiError(response.status,
    data?.error||'暂时无法读取系统数据，请重试。');
  return data;
}

export async function session(){
  const user=await api('/api/auth/me');
  const acl=user.siteAcl;
  const access=acl?.paths&&Array.isArray(acl.catalog)?
    {configured:acl.configured,nav:acl.paths,catalog:acl.catalog}:
    await api('/api/people/org/site-acl/me');
  return {user,modules:mobileModules(access,user)};
}

const moduleAliases={shopkeep:'stores',agent:'agents',profile:'me'};
const presentations={
  home:['首页','⌂'],data:['数据','▥'],work:['工作','☷'],hr:['人事','◉'],me:['我的','●'],
  bound:['边界','◈'],stores:['店铺','▤'],academy:['学院','▧'],people:['组织','♧'],
  feedback:['反馈','◇'],releases:['发布','⇧'],notices:['公告','◌'],
};
const grouped={
  bound:[['overview','经营数据'],['market','边界市场分析']],
  data:[['overview'],['shops'],['goods']],
  shen:[['jingcang'],['product'],['paid'],['recharge-rules',null,'recharge'],['training'],['tasks']],
  han:[['selection'],['goods'],['paid'],['recharge-rules',null,'recharge'],['training']],
  academy:[['courses'],['exams'],['handbook']],
};
const canEnter=capability=>capability?.see===true&&capability.enter===true;

export function mobileModules(access,user){
  const grants=access.nav??{};
  const legacyHr=access.configured===false&&user.desk==='hr';
  return (access.catalog??[]).flatMap(({id,name,features=[]})=>{
    if(!/^[a-z][a-z0-9-]*$/.test(id))return [];
    const key=moduleAliases[id]??id, root='/'+key;
    if(legacyHr&&!['/hr','/me'].includes(root))return [];
    if(!canEnter(grants[root]))return [];
    const children=grouped[key];
    const pages=children?children.flatMap(([slug,label,feature=slug])=>{
      const href=root+'/'+slug;
      if(!canEnter(grants[href]??(key==='bound'?grants[root]:null)))return [];
      return [{href,label:label??features.find(row=>row.id===id+'.'+feature)?.name??name}];
    }):[{href:root,label:name}];
    if(!pages.length)return [];
    const [short,icon]=presentations[key]??[String(name).slice(0,4),'▦'];
    return [{key,name,short,icon,pages}];
  });
}

export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const shiftDay=(day,amount)=>new Date(Date.parse(day+'T00:00:00Z')+amount*86400000).toISOString().slice(0,10);
export const archiveFloor='2026-10-01';
export const cash=value=>number(value)==null?'—':'¥'+new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(value);
export const rate=value=>number(value)==null?'—':(Number(value)*100).toFixed(2)+'%';
export function number(value){
  return value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?Number(value):null;
}

export function totals(rows,key){
  const amounts=rows.map(row=>number(row[key])).filter(value=>value!==null);
  return amounts.length?amounts.reduce((sum,value)=>sum+value,0):null;
}

export function homeSnapshot(records){
  const pairs=Object.fromEntries(['today','yesterday'].map(day=>{
    const byHour=Array.from({length:24},()=>[]);
    for(const row of records){
      const last=new Map();
      for(const sample of row.salesTrend?.[day]??[]){
        const second=number(sample.second), amount=number(sample.amount);
        if(second!==null&&second>=0&&second<86400&&amount!==null)last.set(Math.floor(second/3600),amount);
      }
      for(const [hour,amount] of last)byHour[hour].push(amount);
    }
    return [day,byHour.map(list=>({deal:list.length?list.reduce((sum,value)=>sum+value,0):null}))];
  }));
  const comparable=records.filter(row=>number(row.salesTrend?.todayAmount)!==null&&number(row.salesTrend?.yesterdayAmount)!==null);
  return {...pairs,comparison:{deal:totals(comparable.map(row=>row.salesTrend),'todayAmount'),
    yesterday:totals(comparable.map(row=>row.salesTrend),'yesterdayAmount'),count:comparable.length}};
}

export function feeCategory(row,goals){
  const goal=Object.hasOwn(goals,row.shop)?goals[row.shop]:null;
  const fee=number(row.feeRate);
  if(fee===null||!goal)return '';
  const lo=number(goal.lo), hi=number(goal.hi);
  if(hi!==null&&fee*100>hi)return 'hot';
  return lo!==null&&fee*100<lo?'cold':'';
}

export function validArchive(from,to,last){
  const valid=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&shiftDay(value,0)===value;
  return valid(from)&&valid(to)&&from>=archiveFloor&&from<=to&&to<=last;
}

export async function loadRoute(route,state,signal){
  const request=path=>api(path,{signal});
  if(route==='/home'){
    const [board,goals]=await Promise.all([request('/api/home/live2'),request('/api/home/fee-goals').catch(error=>{
      if(error.status===401||signal.aborted)throw error;
      return {goals:{}};
    })]);
    return {...board,goals:goals.goals??{}};
  }
  if(route==='/work'){
    const rights=state.user?.siteAcl;
    const canRead=feature=>!rights?.configured||canEnter(rights.modules?.work?.features?.['work.'+feature]);
    const work=view=>request('/api/work/center?'+new URLSearchParams({
      from:state.workDate,to:state.workDate,view,...(view==='reports'?{detail:'1'}:{}),
    }));
    const [reports,tasks]=await Promise.all([
      canRead('reports')?work('reports'):null,canRead('tasks')?work('tasks'):null,
    ]);
    return reports?{...reports,taskCenter:tasks}:{today:tasks?.today,taskCenter:tasks};
  }
  if(route==='/hr'){
    const rights=state.user?.siteAcl;
    const clockAllowed=!rights?.configured||canEnter(rights.modules?.hr?.features?.['hr.clock']);
    const [home,board]=await Promise.all([request('/api/hr/home?range=30'),clockAllowed?
      request('/api/hr/board?date='+encodeURIComponent(today())).catch(error=>{
        if(error.status===401||signal.aborted)throw error;
        return {};
      }):{}]);
    return {...home,board:board.saved?board.board:null,boardTime:board.saved?board.updatedAt:''};
  }
  if(route==='/data/goods')return request('/api/data/goods/catalog?'+new URLSearchParams({
    ...state.archive,page:String(state.market.goodsPage),pageSize:'20',dimension:'spu',sort:'payAmount',direction:'desc',
    ...(state.market.shop?{erpShopId:state.market.shop}:{}),
  }));
  return request('/api/data/overview/channel?'+new URLSearchParams(state.archive));
}

export async function loadArchiveHistory(archive,signal){
  const ranges=[];
  for(let from=archive.from;from<=archive.to;from=shiftDay(ranges.at(-1).to,1)){
    const end=shiftDay(from,29);
    ranges.push({from,to:end<archive.to?end:archive.to});
  }
  const records=[];
  for(const range of ranges){
    const history=await api('/api/data/bi/history?'+new URLSearchParams(range),{signal});
    records.push(...(history.records??[]).filter(row=>row.name>=range.from&&row.name<=range.to));
  }
  return records;
}
