// Estimate edge spread through the eyes and cheeks at the stored photo's native resolution.
export function edgeSpread(luma,w,h,face){
  const left=Math.max(2,Math.floor(face.x-face.height*.42));
  const right=Math.min(w-2,Math.ceil(face.x+face.height*.42));
  const top=Math.max(2,Math.floor(face.y-face.height*.25));
  const bottom=Math.min(h-2,Math.ceil(face.y+face.height*.36));
  let gradient=0,curvature=0,edges=0;
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=y*w+x, g=Math.hypot(luma[i+1]-luma[i-1],luma[i+w]-luma[i-w])*.5;
    if(g<5)continue;
    gradient+=g;edges++;
    curvature+=Math.abs(luma[i-1]+luma[i+1]-2*luma[i])+Math.abs(luma[i-w]+luma[i+w]-2*luma[i]);
  }
  return edges>=36?curvature/gradient:null;
}

function convolve(input,tmp,out,w,h,kernel){
  const r=kernel.length>>1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let sum=0;
    for(let k=-r;k<=r;k++)sum+=input[y*w+Math.min(w-1,Math.max(0,x+k))]*kernel[k+r];
    tmp[y*w+x]=sum;
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let sum=0;
    for(let k=-r;k<=r;k++)sum+=tmp[Math.min(h-1,Math.max(0,y+k))*w+x]*kernel[k+r];
    out[y*w+x]=sum;
  }
}

export function restoreFace(pixels,w,h,face){
  const n=w*h,original=new Float32Array(n);
  for(let i=0;i<n;i++)original[i]=(54*pixels[4*i]+183*pixels[4*i+1]+19*pixels[4*i+2])/256;
  const score=edgeSpread(original,w,h,face);
  if(score===null || score>=.64)return false;
  // Regularized iterative deblurring of luminance. Keep measured colours and cap the
  // correction at each pixel to avoid white rims around strong edges or amplified grain.
  const sigma=Math.min(2.1,Math.max(1,.76/score));
  const radius=Math.ceil(2*sigma),kernel=Array.from({length:2*radius+1},(_,i)=>Math.exp(-.5*((i-radius)/sigma)**2));
  const sum=kernel.reduce((a,b)=>a+b,0);
  for(let i=0;i<kernel.length;i++)kernel[i]/=sum;
  const estimate=original.slice(),tmp=new Float32Array(n),blurred=new Float32Array(n);
  // Back-project low-pass residuals to keep JPEG grain out of the correction.
  const residualBlur=[.25,.5,.25];
  const amount=Math.min(1,(.64-score)/.18);
  for(let pass=0;pass<5;pass++){
    convolve(estimate,tmp,blurred,w,h,kernel);
    for(let i=0;i<n;i++)blurred[i]=original[i]-blurred[i];
    convolve(blurred,tmp,blurred,w,h,residualBlur);
    for(let i=0;i<n;i++){
      const residual=blurred[i];
      if(Math.abs(residual)<.55)continue;
      estimate[i]=Math.max(original[i]-28,Math.min(original[i]+28,estimate[i]+residual*.86));
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    const distance=((x-face.x)/(face.height*1.06))**2+((y-face.y-face.height*.10)/(face.height*1.25))**2;
    const weight=Math.min(1,Math.max(0,(1-distance)/.36));
    const delta=(estimate[i]-original[i])*amount*weight;
    pixels[4*i]+=delta;pixels[4*i+1]+=delta;pixels[4*i+2]+=delta;
  }
  return true;
}

self.onmessage=({data:{pixels,w,h,face}})=>{
  try{
    const changed=restoreFace(pixels,w,h,face);
    self.postMessage({pixels:changed?pixels:null},changed?[pixels.buffer]:[]);
  }catch(error){self.postMessage({error:String(error.message||error)});}
};
