let worker, idleTimer, queue=Promise.resolve();
const masks=new Map();

function canvas(width,height){
  const c=document.createElement("canvas");c.width=width;c.height=height;return c;
}
function infer(pixels,width,height,task="matte",trimap){
  const run=()=>new Promise((resolve,reject)=>{
    clearTimeout(idleTimer);
    worker??=new Worker(new URL("./worker.js",import.meta.url));
    const finish=()=>{
      worker.onmessage=null;worker.onerror=null;
      idleTimer=setTimeout(()=>{worker?.terminate();worker=null;},45000);
    };
    worker.onmessage=({data})=>{finish();if(data.error)reject(Error(data.error));else resolve(data);};
    worker.onerror=()=>{finish();worker.terminate();worker=null;reject(Error("人像抠图组件加载失败，请重新打开预览"));};
    worker.postMessage({pixels,width,height,task,trimap},trimap?[pixels.buffer,trimap.buffer]:[pixels.buffer]);
  });
  const result=queue.then(run);queue=result.catch(()=>{});return result;
}

function encodeMask(alpha,width,height){
  const c=canvas(width,height), ctx=c.getContext("2d");
  const frame=ctx.createImageData(width,height);
  for(let i=0;i<alpha.length;i++){
    frame.data[4*i]=frame.data[4*i+1]=frame.data[4*i+2]=alpha[i];frame.data[4*i+3]=255;
  }
  ctx.putImageData(frame,0,0);
  for(const q of [.94,.83,.68,.48]){
    const data=c.toDataURL("image/jpeg",q);if(data.length<=30000)return data;
  }
  const small=canvas(Math.max(1,Math.round(width/2)),Math.max(1,Math.round(height/2)));
  small.getContext("2d").drawImage(c,0,0,small.width,small.height);
  return small.toDataURL("image/jpeg",.70);
}

async function extract(image){
  const scale=Math.min(1,768/Math.max(image.width,image.height));
  const size=n=>Math.max(32,Math.round(n*scale/32)*32);
  const w=size(image.width),h=size(image.height),c=canvas(w,h);
  const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h).data;
  // Preserve artist-supplied transparency when a cutout is uploaded.
  let clear=0;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]<240)clear++;
  if(clear>w*h*.001){
    const alpha=Uint8Array.from({length:w*h},(_,i)=>pixels[4*i+3]);
    return encodeMask(alpha,w,h);
  }
  const base=await infer(pixels,w,h);
  const face=await faceFrame(image);
  // Full-length photos allocate few model pixels to fine hair. Resolve the head
  // again with the surrounding background in view, then feather at the shoulders.
  if(face && face.height<image.height*.32){
    const fh=face.height;
    const left=Math.max(0,Math.floor(face.x-fh*1.85)),top=Math.max(0,Math.floor(face.y-fh*1.35));
    const right=Math.min(image.width,Math.ceil(face.x+fh*1.85)),bottom=Math.min(image.height,Math.ceil(face.y+fh*2.35));
    const rw=right-left,rh=bottom-top,s=640/Math.max(rw,rh);
    const cw=Math.max(32,Math.round(rw*s/32)*32),ch=Math.max(32,Math.round(rh*s/32)*32);
    const roi=canvas(cw,ch),rc=roi.getContext("2d",{willReadFrequently:true});
    rc.drawImage(image,left,top,rw,rh,0,0,cw,ch);
    const head=await infer(rc.getImageData(0,0,cw,ch).data,cw,ch);
    const dc=canvas(cw,ch),dcx=dc.getContext("2d"),data=dcx.createImageData(cw,ch);
    for(let i=0;i<head.alpha.length;i++){
      data.data[i*4]=head.alpha[i];data.data[i*4+3]=255;
    }
    dcx.putImageData(data,0,0);
    ctx.clearRect(0,0,w,h);ctx.drawImage(dc,left*w/image.width,top*h/image.height,rw*w/image.width,rh*h/image.height);
    const detail=ctx.getImageData(0,0,w,h).data;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const u=(i+.5)*image.width/w,v=(j+.5)*image.height/h;
      const side=Math.min((u-left)/fh,(right-u)/fh);
      const weight=Math.max(0,Math.min(1,side*6,(bottom-v)/fh*2.4,(v-top)/fh*7));
      const k=j*w+i;
      if(!weight)continue;
      const core=Math.abs(u-face.x)<fh*.56 && v>face.y-fh*.73 && v<face.y+fh*.78;
      // Two different contexts can miss the temple or a glasses arm. Preserve the
      // stronger estimate across the face; use the detailed edge around the hair.
      const local=core?Math.max(base.alpha[k],detail[k*4]):detail[k*4];
      base.alpha[k]+=weight*(local-base.alpha[k]);
    }
  }
  const coarse=new Uint8Array(w*h*4);
  for(let i=0;i<base.alpha.length;i++)coarse[i*4]=base.alpha[i];
  const toForeground=distanceTo(coarse,w,h,true),toBackground=distanceTo(coarse,w,h,false);
  const radius=Math.max(5,Math.round(Math.max(w,h)*.014));
  const trimap=Uint8Array.from(base.alpha,(_,i)=>toForeground[i]>radius?0:toBackground[i]>radius?255:128);
  ctx.clearRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
  const detail=await infer(ctx.getImageData(0,0,w,h).data,w,h,"detail",trimap);
  return encodeMask(detail.alpha,w,h);
}
export function maskFor(image){
  const key=image.src;
  if(!masks.has(key)){
    const result=extract(image).catch(e=>{masks.delete(key);throw e;});
    masks.set(key,result);if(masks.size>24)masks.delete(masks.keys().next().value);
  }
  return masks.get(key);
}

const frames=new Map();
export async function faceFrame(image){
  if(frames.has(image.src))return frames.get(image.src);
  const job=(async()=>{
    const size=640,scale=size/Math.max(image.width,image.height);
    const c=canvas(size,size),ctx=c.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(image,0,0,image.width*scale,image.height*scale);
    const {face}=await infer(ctx.getImageData(0,0,size,size).data,size,size,"frame");
    return face?{x:face.eyeX/scale,y:face.eyeY/scale,height:face.h/scale}:null;
  })().catch(()=>null);
  frames.set(image.src,job);if(frames.size>24)frames.delete(frames.keys().next().value);
  return job;
}

// Signed distance to the uncertain band lets confident skin, clothing, and
// distant background pass through untouched. Distances are in source pixels.
function distanceTo(matte,w,h,foreground){
  const d=new Float32Array(w*h);
  for(let i=0;i<d.length;i++)d[i]=(foreground?matte[i*4]>65:matte[i*4]<190)?0:1e5;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    if(x)d[i]=Math.min(d[i],d[i-1]+1);
    if(y)d[i]=Math.min(d[i],d[i-w]+1);
    if(x && y)d[i]=Math.min(d[i],d[i-w-1]+1.414);
  }
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
    const i=y*w+x;
    if(x+1<w)d[i]=Math.min(d[i],d[i+1]+1);
    if(y+1<h)d[i]=Math.min(d[i],d[i+w]+1);
    if(x+1<w && y+1<h)d[i]=Math.min(d[i],d[i+w+1]+1.414);
  }
  return d;
}

function refinePortrait(subject,matte,w,h){
  const rgb=subject.data,src=new Uint8ClampedArray(rgb);
  const fgDist=distanceTo(matte,w,h,true),bgDist=distanceTo(matte,w,h,false);
  const scale=Math.max(.75,Math.max(w,h)/850);
  const band=7*scale,inner=2.6*scale;
  const rays=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
  const steps=[2,4,7,11,16,24,36].map(d=>d*scale);
  // On a saturated poster, residual low-opacity background becomes visible as a
  // coloured veil. Attenuate the uncertain fringe after recovering its colour.
  function coverage(alpha){
    if(alpha>.97)return alpha;
    const t=Math.max(0,(alpha-.055)/.915);
    return .97*t**1.72;
  }
  const fg=[],bg=[];
  for(let i=0;i<w*h;i++){
    const k=i*4,prior=matte[k]/255;
    if(prior<.008 || bgDist[i]>band || fgDist[i]>band){rgb[k+3]=255*coverage(prior);continue;}
    const x=i%w,y=Math.floor(i/w);
    fg.length=0;bg.length=0;
    for(const [ux,uy] of rays){
      let hasFg=false,hasBg=false;
      for(const r of steps){
        const xx=Math.round(x+ux*r),yy=Math.round(y+uy*r);
        if(xx<0||xx>=w||yy<0||yy>=h)break;
        const n=yy*w+xx;
        if(!hasFg && bgDist[n]>=inner && matte[n*4]>=242){fg.push([n*4,r]);hasFg=true;}
        if(!hasBg && fgDist[n]>=inner && matte[n*4]<=13){bg.push([n*4,r]);hasBg=true;}
        if(hasFg && hasBg)break;
      }
    }
    let alpha=prior,best=Infinity,colour=-1,back=-1;
    for(const [f,fd] of fg)for(const [b,bd] of bg){
      const r=src[f]-src[b],g=src[f+1]-src[b+1],blue=src[f+2]-src[b+2];
      const norm=r*r+g*g+blue*blue;
      if(norm<180)continue;
      const dr=src[k]-src[b],dg=src[k+1]-src[b+1],db=src[k+2]-src[b+2];
      const a=Math.min(1,Math.max(0,(dr*r+dg*g+db*blue)/norm));
      // Select samples whose mixture actually explains this original pixel.
      const cost=(dr-a*r)**2+(dg-a*g)**2+(db-a*blue)**2+
        125*(a-prior)**2+.25*(fd*a+bd*(1-a))/scale;
      if(cost<best){best=cost;alpha=a;colour=f;back=b;}
    }
    if(colour>=0){
      const fgDelta=Math.hypot(src[k]-src[colour],src[k+1]-src[colour+1],src[k+2]-src[colour+2]);
      const bgDelta=Math.hypot(src[k]-src[back],src[k+1]-src[back+1],src[k+2]-src[back+2]);
      // For a clearly background-coloured gap between strands, honour the photo
      // even when the low-resolution matte has bridged the gap.
      const spill=alpha<.35 && fgDelta>45 && bgDelta<fgDelta*.35;
      const confidence=(spill?.86:.15)*Math.min(1,150/(best+1));
      alpha=alpha*confidence+prior*(1-confidence);
      for(let j=0;j<3;j++){
        const recovered=(src[k+j]-(1-alpha)*src[back+j])/Math.max(.08,alpha);
        const trust=Math.min(1,alpha*1.25);
        rgb[k+j]=trust*Math.max(0,Math.min(255,recovered))+(1-trust)*src[colour+j];
      }
    }
    rgb[k+3]=255*coverage(alpha);
  }
}

// Restore mid-frequency detail on opaque pixels, leaving the matte and hue intact.
function sharpenInterior(pixels,w,h){
  const lum=new Uint8Array(w*h);
  for(let i=0;i<lum.length;i++){
    const k=4*i;
    lum[i]=(54*pixels[k]+183*pixels[k+1]+19*pixels[k+2])>>8;
  }
  const r=Math.max(1,Math.round(Math.max(w,h)/1250)),row=r*w;
  for(let y=r;y<h-r;y++)for(let x=r;x<w-r;x++){
    const i=y*w+x,k=i*4;
    if(pixels[k+3]<252 || pixels[4*(i-r)+3]<252 || pixels[4*(i+r)+3]<252 ||
       pixels[4*(i-row)+3]<252 || pixels[4*(i+row)+3]<252)continue;
    const blur=(4*lum[i]+2*(lum[i-r]+lum[i+r]+lum[i-row]+lum[i+row])+
      lum[i-row-r]+lum[i-row+r]+lum[i+row-r]+lum[i+row+r])/16;
    const detail=lum[i]-blur;
    if(Math.abs(detail)<1.8)continue;
    const gain=Math.max(-9,Math.min(9,detail*.8));
    pixels[k]+=gain;pixels[k+1]+=gain;pixels[k+2]+=gain;
  }
}

export async function cutout(image,stored){
  const mask=new Image();mask.src=stored||await maskFor(image);await mask.decode();
  const c=canvas(image.width,image.height),ctx=c.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(mask,0,0,c.width,c.height);
  const matte=ctx.getImageData(0,0,c.width,c.height).data;
  ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(image,0,0);
  const subject=ctx.getImageData(0,0,c.width,c.height);
  refinePortrait(subject,matte,c.width,c.height);
  sharpenInterior(subject.data,c.width,c.height);
  ctx.putImageData(subject,0,0);return c;
}

// A close portrait sometimes ends through a shoulder at either side of the file.
export function blendCroppedShoulders(photo,face){
  const w=photo.width,h=photo.height,ctx=photo.getContext("2d");
  const top=Math.max(0,Math.floor(face.y+face.height*.4)),height=h-top;
  if(height<=0)return;
  const edge=Math.max(1,Math.round(w*.15));
  for(const left of [true,false]){
    const x0=left?0:w-edge,strip=ctx.getImageData(x0,top,edge,height);
    for(let y=0;y<height;y++){
      const depth=Math.min(1,y/Math.max(1,face.height*.36));
      for(let x=0;x<edge;x++){
        const u=(left?x:edge-1-x)/edge;
        strip.data[(y*edge+x)*4+3]*=1-depth*(1-u*u*(3-2*u));
      }
    }
    ctx.putImageData(strip,x0,top);
  }
}

/** Frame the actual silhouette, then taper only its lower edge into the silk. */
export async function posterSubject(image, stored){
  const subject=await cutout(image,stored);
  const ctx=subject.getContext("2d");
  const {width:w,height:h}=subject;
  const pixels=ctx.getImageData(0,0,w,h);
  const columns=new Uint32Array(w), rows=new Uint32Array(h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(pixels.data[(y*w+x)*4+3]>75){columns[x]++;rows[y]++;}
  }
  const x0=columns.findIndex(n=>n>=Math.max(1,h*.004));
  const y0=rows.findIndex(n=>n>=Math.max(1,w*.004));
  if(x0<0 || y0<0)return subject;
  const right=columns.findLastIndex(n=>n>=Math.max(1,h*.004))+1;
  const bottom=rows.findLastIndex(n=>n>=Math.max(1,w*.004))+1;
  const margin=Math.ceil(Math.min(w,h)*.025);
  // Lower-body furniture can touch the matte; use the shoulders to size tall portraits.
  const tall=(bottom-y0)>(right-x0)*1.65;
  let cropLeft=x0,cropRight=right;
  if(tall){
    const upper=new Uint32Array(w);
    for(let y=y0;y<y0+(bottom-y0)*.53;y++)for(let x=x0;x<right;x++)
      if(pixels.data[(y*w+x)*4+3]>160)upper[x]++;
    const minCount=Math.max(1,Math.ceil((bottom-y0)*.025));
    const l=upper.findIndex(n=>n>=minCount),r=upper.findLastIndex(n=>n>=minCount);
    if(l>=0 && r>l){cropLeft=Math.max(x0,l-margin);cropRight=Math.min(right,r+margin+1);}
  }
  const left=Math.max(0,cropLeft-margin),top=Math.max(0,y0-margin);
  const sw=Math.min(w,cropRight+margin)-left;
  // A tall full-length snapshot reads as a waist-up portrait at poster size.
  const frameBottom=Math.min(bottom,top+Math.ceil(sw*1.55));
  const sh=Math.min(h,frameBottom+margin)-top;
  const result=canvas(sw,sh);
  // Vary the falloff with the outline, so clothing dissolves without a straight hem.
  for(let x=left;x<left+sw;x++){
    const u=(x-left+.5)/sw;
    const end=frameBottom-sh*(.005+.045*(2*u-1)**2);
    const depth=sh*(.13+.04*Math.sin(u*Math.PI));
    for(let y=Math.max(top,Math.floor(end-depth));y<top+sh;y++){
      const t=Math.max(0,Math.min(1,(end-y)/depth));
      pixels.data[(y*w+x)*4+3]*=t*t*(3-2*t);
    }
  }
  ctx.putImageData(pixels,0,0);
  result.getContext("2d").drawImage(subject,left,top,sw,sh,0,0,sw,sh);
  return result;
}
