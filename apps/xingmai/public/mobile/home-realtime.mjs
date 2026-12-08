export function chartGeometry(canvas){
  return {left:7,right:canvas.width/2-7,top:9,bottom:canvas.height/2-18};
}

export function drawLiveLines(canvas,snapshot,metric,selectedHour){
  const context=canvas.getContext('2d');
  if(!context)return;
  const {left,right,top,bottom}=chartGeometry(canvas);
  const values=[...snapshot.yesterday,...snapshot.today].map(point=>point[metric]).filter(value=>value!=null);
  const ceiling=Math.max(...values,1)*1.07;
  const floor=metric==='fee'&&values.length?Math.max(0,Math.min(...values)-5):0;
  const x=hour=>left+(right-left)*hour/23;
  const y=value=>bottom-(bottom-top)*(value-floor)/(ceiling-floor);
  context.setTransform(2,0,0,2,0,0);
  context.clearRect(0,0,canvas.width/2,canvas.height/2);
  context.lineWidth=.75;
  context.strokeStyle='#a4c3f03d';
  for(let i=0;i<4;i++){
    const guide=top+(bottom-top)*i/3;
    context.beginPath();context.moveTo(left,guide);context.lineTo(right,guide);context.stroke();
  }
  if(selectedHour!=null&&values.length){
    context.setLineDash([3,3]);context.strokeStyle='#c8dcf491';context.beginPath();
    context.moveTo(x(selectedHour),top);context.lineTo(x(selectedHour),bottom);context.stroke();context.setLineDash([]);
  }
  for(const [day,color] of [['yesterday','#91c8ff'],['today','#ff9f96']]){
    context.strokeStyle=color;context.fillStyle=color;context.lineWidth=2.25;context.lineJoin='round';context.lineCap='round';
    if(day==='yesterday')context.setLineDash([5,3]);
    let active=false;
    context.beginPath();
    snapshot[day].forEach((point,hour)=>{
      if(point[metric]==null){active=false;return;}
      if(active)context.lineTo(x(hour),y(point[metric]));
      else context.moveTo(x(hour),y(point[metric]));
      active=true;
    });
    context.stroke();context.setLineDash([]);
    const value=snapshot[day][selectedHour]?.[metric];
    if(value!=null){context.beginPath();context.arc(x(selectedHour),y(value),3,0,2*Math.PI);context.fill();}
  }
  context.font='10px sans-serif';context.fillStyle='#c5d9f5';context.textAlign='center';
  for(const hour of [0,4,8,12,16,20,23])context.fillText(String(hour).padStart(2,'0'),x(hour),bottom+14);
}
