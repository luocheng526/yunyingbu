export class MobileApiError extends Error {
  constructor(status,message){super(message);this.status=status;}
}

export async function api(path,{body,signal}={}){
  const headers={Accept:'application/json'};
  if(body!==undefined)headers['Content-Type']='application/json';
  const response=await fetch(path,{credentials:'same-origin',cache:'no-store',headers,signal,
    ...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data||data.ok===false)throw new MobileApiError(response.status,
    data?.error||'暂时无法读取系统数据，请重试。');
  return data;
}

export const capabilities={
  '/home':['/home'], '/data/overview':['/data','/data/overview'], '/data/shops':['/data','/data/shops'],
  '/data/goods':['/data','/data/goods'], '/work':['/work'], '/hr':['/hr'], '/me':['/me'],
};

export function allowedRoute(grants,route){
  return Boolean(capabilities[route]?.every(path=>grants[path]?.see===true&&grants[path]?.enter===true));
}

export async function session(){
  const [user,access]=await Promise.all([api('/api/auth/me'),api('/api/people/org/site-acl/me')]);
  return {user,grants:access.nav??{}};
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
  if(route==='/work')return request('/api/work/center?'+new URLSearchParams({from:state.workDate,to:state.workDate}));
  if(route==='/hr'){
    const home=await request('/api/hr/home?range=7');
    const board=await request('/api/hr/board?date='+encodeURIComponent(today())).catch(error=>{
      if(error.status===401||signal.aborted)throw error;
      return {};
    });
    return {...home,board:board.saved?board.board:null};
  }
  if(route==='/me')return state.user;
  const query=new URLSearchParams(state.archive);
  if(route==='/data/goods')return api('/api/data/goods/catalog',{body:{...state.archive,page:state.goodsPage,pageSize:20},signal});
  if(route==='/data/shops'&&!allowedRoute(state.grants,'/data/overview'))return request('/api/data/overview/options');
  const report=await request('/api/data/overview/channel?'+query);
  if(route!=='/data/overview'||state.archive.from===state.archive.to)return report;
  const history=await request('/api/data/bi/history?'+query).catch(error=>{
    if(error.status===401||signal.aborted)throw error;
    return {};
  });
  return {...report,history:(history.records??[]).filter(row=>row.name>=state.archive.from&&row.name<=state.archive.to)};
}
