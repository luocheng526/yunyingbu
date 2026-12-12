// MODNet (Xenova/modnet, onnx/model_quantized.onnx) and ONNX Runtime Web 1.17.3.
// Run in a local worker so the original photo stays in the app.
importScripts("ort.wasm.min.js");
ort.env.wasm.numThreads=1;
ort.env.wasm.simd=true;
ort.env.wasm.wasmPaths={ "ort-wasm-simd.wasm":new URL("/api/notices/assets/ort-wasm-simd.wasm",self.location.href).href };
let session;

// YuNet's MIT-licensed OpenCV Zoo model supplies geometry only; nothing is sent off device.
let detector;
async function detectFace(pixels,width,height){
  detector??=await ort.InferenceSession.create(new URL("framing-yunet.onnx",self.location.href).href,{executionProviders:["wasm"]});
  const count=width*height, bgr=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    bgr[i]=pixels[i*4+2];bgr[count+i]=pixels[i*4+1];bgr[2*count+i]=pixels[i*4];
  }
  const out=await detector.run({[detector.inputNames[0]]:new ort.Tensor("float32",bgr,[1,3,height,width])});
  let best=null, bestScore=.70;
  for(const stride of [8,16,32]){
    const cls=out["cls_"+stride].data, obj=out["obj_"+stride].data;
    const bbox=out["bbox_"+stride].data, points=out["kps_"+stride].data, cols=width/stride;
    for(let i=0;i<cls.length;i++){
      const score=Math.sqrt(Math.max(0,cls[i]*obj[i]));
      if(score<=bestScore)continue;
      const col=i%cols,row=Math.floor(i/cols);
      const eyeX=(col+(points[i*10]+points[i*10+2])/2)*stride;
      const eyeY=(row+(points[i*10+1]+points[i*10+3])/2)*stride;
      const h=Math.exp(bbox[i*4+3])*stride;
      if(h<16 || !Number.isFinite(h))continue;
      best={eyeX,eyeY,h};bestScore=score;
    }
  }
  return best;
}


// ViTMatte-S, Apache-2.0: hustvl/vitmatte-small-composition-1k, Xenova INT8 export.
let detailSession;
async function detailMatte(pixels,width,height,trimap){
  detailSession??=await ort.InferenceSession.create(new URL("/api/notices/assets/vitmatte-int8.onnx",self.location.href).href,{executionProviders:["wasm"]});
  const count=width*height, input=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    for(let j=0;j<3;j++)input[j*count+i]=pixels[i*4+j]/127.5-1;
    input[3*count+i]=trimap[i]/255;
  }
  const output=await detailSession.run({[detailSession.inputNames[0]]:new ort.Tensor("float32",input,[1,4,height,width])});
  const alpha=output[detailSession.outputNames[0]].data;
  if(alpha.length!==count)throw Error("发丝精细抠图尺寸异常");
  return Uint8ClampedArray.from(alpha,(v,i)=>trimap[i]===128?Math.max(0,Math.min(255,v*255)):trimap[i]);
}

self.onmessage=async({data:{pixels,width,height,task,trimap}})=>{
  try{
    if(task==="detail"){const alpha=await detailMatte(pixels,width,height,trimap);self.postMessage({alpha,width,height},[alpha.buffer]);return;}
    if(task==="frame"){self.postMessage({face:await detectFace(pixels,width,height)});return;}
    session??=await ort.InferenceSession.create(new URL("/api/notices/assets/modnet.onnx",self.location.href).href,{executionProviders:["wasm"]});
    const count=width*height;
    const values=new Float32Array(count*3);
    for(let i=0;i<count;i++){
      for(let c=0;c<3;c++)values[c*count+i]=pixels[4*i+c]/127.5-1;
    }
    const tensor=new ort.Tensor("float32",values,[1,3,height,width]);
    const output=await session.run({[session.inputNames[0]]:tensor});
    const matte=output[session.outputNames[0]];
    const alpha=Uint8ClampedArray.from(matte.data,v=>255*Math.min(1,Math.max(0,(v-.012)/.976)));
    self.postMessage({alpha,width:matte.dims[3],height:matte.dims[2]},[alpha.buffer]);
  }catch(e){self.postMessage({error:String(e.message||e)});}
};
