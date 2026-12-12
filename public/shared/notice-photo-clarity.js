import {faceFrame} from "./portrait-matting/portrait.js";

export async function enhanceUpload(image,maxLength){
  const face=await faceFrame(image);
  if(!face || face.height<40)return null;
  const left=Math.max(0,Math.floor(face.x-face.height*1.07));
  const top=Math.max(0,Math.floor(face.y-face.height*1.16));
  const w=Math.min(image.width-left,Math.ceil(face.x+face.height*1.07)-left);
  const h=Math.min(image.height-top,Math.ceil(face.y+face.height*1.36)-top);
  const canvas=document.createElement("canvas");canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(image,0,0);
  const frame=ctx.getImageData(left,top,w,h);
  const worker=new Worker(new URL("./portrait-matting/clarity-worker.js",import.meta.url),{type:"module"});
  try{
    const pixels=await new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.pixels);
      worker.onerror=()=>reject(Error("人像增强失败，请重新选择照片"));
      worker.postMessage({pixels:frame.data,w,h,face:{...face,x:face.x-left,y:face.y-top}},[frame.data.buffer]);
    });
    if(!pixels)return null;
    ctx.putImageData(new ImageData(pixels,w,h),left,top);
    for(const q of [.96,.93,.90,.86,.82]){
      const photo=canvas.toDataURL("image/jpeg",q);
      if(photo.length<=maxLength)return {photo,face};
    }
    return null;
  }finally{worker.terminate();}
}

export async function compareUpload(pair,applied,onChoose){
  const photos=await Promise.all([pair.before,pair.after].map(async src=>{
    const image=new Image();image.src=src;await image.decode();return image;
  }));
  const d=document.createElement("dialog");
  d.className="nt-clarity-dialog";d.setAttribute("aria-label","人像清晰度对比");
  d.innerHTML='<header><h2>人像清晰度对比</h2><button type="button" data-close aria-label="关闭">×</button></header>'+
    '<div class="nt-clarity-tools"><span>同一张照片 · 同一区域</span><label>查看倍率 <select aria-label="查看倍率"><option value="fit">全脸</option><option value="1">原尺寸</option><option value="2">2 倍</option></select></label></div>'+
    '<div class="nt-clarity-pair"><figure><figcaption>上传照片 · 增强前</figcaption><canvas aria-label="原图局部"></canvas></figure><figure><figcaption>自动增强后</figcaption><canvas aria-label="增强后局部"></canvas></figure></div>'+
    '<footer><button type="button" data-original>使用原图</button><button type="button" data-enhanced>使用增强照片</button></footer>';
  document.body.appendChild(d);d.showModal();
  const view=d.querySelector("select"),surfaces=[...d.querySelectorAll("canvas")];
  function draw(){
    const w=surfaces[0].clientWidth,h=surfaces[0].clientHeight;
    if(!w||!h)return;
    const scale=view.value==="fit"?Math.min(w/(pair.face.height*1.50),h/(pair.face.height*1.56)):Number(view.value);
    const img=photos[0],sw=w/scale,sh=h/scale;
    const bound=(v,size,limit)=>size>=limit?(limit-size)/2:Math.max(0,Math.min(limit-size,v));
    const cx=bound(pair.face.x-sw/2,sw,img.width);
    const cy=bound(pair.face.y+(view.value==="fit"?.10:0)*pair.face.height-sh/2,sh,img.height);
    surfaces.forEach((c,i)=>{
      const ratio=window.devicePixelRatio||1;
      c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
      const ctx=c.getContext("2d");ctx.imageSmoothingQuality="high";
      ctx.drawImage(photos[i],cx,cy,sw,sh,0,0,c.width,c.height);
    });
  }
  const observer=new ResizeObserver(draw);observer.observe(d.querySelector(".nt-clarity-pair"));
  view.onchange=draw;draw();
  d.querySelector("[data-close]").onclick=()=>d.close();
  for(const [key,src] of [["original",pair.before],["enhanced",pair.after]]){
    const button=d.querySelector("[data-"+key+"]");
    if(src===applied)button.classList.add("nt-current-photo");
    button.onclick=()=>{onChoose(src);d.close();};
  }
  d.addEventListener("close",()=>{observer.disconnect();d.remove();},{once:true});
}
