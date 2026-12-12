(function () {
  const groups = {promotion:"员工晋升",regular:"伙伴转正",welcome:"新人介绍"};
  const layoutNames={
    people:{bulletin:"鎏金人事喜报",classic:"红金喜报",album:"团队相册",journey:"成长时间线",spotlight:"人物特刊"},
    notice:{classic:"经典横幅",memo:"公文笺",brief:"侧栏简报",letter:"团队来信"}
  };
  const serif = '"Noto Serif CJK SC","Source Han Serif SC","SimSun",serif';
  const sans = '"Microsoft YaHei","PingFang SC",sans-serif';
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const imageData = value => typeof value==="string" && value.startsWith("data:image/jpeg;base64,") ? value : "";
  function loadImage(src) {
    return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("无法读取图片，请重新选择"));img.src=src;});
  }
  async function importImage(file, portrait, withMatte=false, review=false) {
    if(!file || !["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("请选择 JPG、PNG 或 WebP 图片");
    const url=URL.createObjectURL(file);
    try {
      const img=await loadImage(url), canvas=document.createElement("canvas");
      const pixelLimit=portrait?2048:3600;
      const dataLimit=portrait?640000:2700000;
      async function result(photo,maskImage=img){
        if(!portrait)return photo;
        let enhanced=null;
        try{
          const {enhanceUpload}=await import("/shared/notice-photo-clarity.js");
          enhanced=await enhanceUpload(await loadImage(photo),dataLimit);
        }catch(error){
          console.warn("人像增强未完成，已保留上传照片",error);
        }
        const output=enhanced?.photo||photo;
        if(!withMatte && !review)return output;
        let matte="";
        if(withMatte){
          const {maskFor}=await import("/shared/portrait-matting/portrait.js");
          matte=await maskFor(maskImage);
        }
        return {photo:output,matte,comparison:review && enhanced?{before:photo,after:output,face:enhanced.face}:null};
      }
      // Keep a suitable source JPEG intact, including its original colour and detail.
      if(portrait && file.type==="image/jpeg" && Math.max(img.width,img.height)<=pixelLimit &&
         4*Math.ceil(file.size/3)+23<=dataLimit){
        const original=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(Error("读取照片失败，请重新选择"));
          reader.readAsDataURL(file);
        });
        if(original.startsWith("data:image/jpeg;base64,/9j/"))return await result(original);
      }
      let sx=0,sy=0,sw=img.width,sh=img.height;
      if(withMatte && Math.max(sw,sh)>pixelLimit){
        const {faceFrame}=await import("/shared/portrait-matting/portrait.js");
        const face=await faceFrame(img);
        if(face){
          // Keep the head, shoulders and waist in original pixels before resizing a distant subject.
          const cw=Math.min(sw,Math.ceil(face.height*3.8)),ch=Math.min(sh,Math.ceil(face.height*5.4));
          if(Math.max(cw,ch)<Math.max(sw,sh)*.75){
            sx=Math.max(0,Math.min(sw-cw,Math.round(face.x-cw/2)));
            sy=Math.max(0,Math.min(sh-ch,Math.round(face.y-face.height*1.55)));
            sw=cw;sh=ch;
          }
        }
      }
      let longest=pixelLimit;
      const ctx=canvas.getContext("2d");
      while(longest>=240){
        const scale=Math.min(1,longest/Math.max(sw,sh));
        canvas.width=Math.max(1,Math.round(sw*scale));
        canvas.height=Math.max(1,Math.round(sh*scale));
        ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.imageSmoothingQuality="high";ctx.drawImage(img,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
        for(const quality of (portrait?[.94,.90,.86,.82]:[.90,.83,.74,.64,.48])){
          const data=canvas.toDataURL("image/jpeg",quality);
          if(data.length<=dataLimit){
            if(sw===img.width && sh===img.height)return await result(data);
            // Matting uses the same crop as the colour image, including uploaded transparency.
            ctx.clearRect(0,0,canvas.width,canvas.height);
            ctx.drawImage(img,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
            const crop=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
            if(!crop)throw Error("照片取景失败，请重新选择原图");
            const cropUrl=URL.createObjectURL(crop);
            try{return await result(data,await loadImage(cropUrl));}
            finally{URL.revokeObjectURL(cropUrl);}
          }
        }
        if(!portrait)break;
        longest=Math.floor(longest*.75);
      }
      throw Error("图片细节过多，请缩小图片后再试");
    } finally {URL.revokeObjectURL(url);}
  }
  function lines(ctx,text,width,font) {
    ctx.font=font;
    return String(text||"").split("\n").flatMap(paragraph=>{
      const result=[];let line="";
      for(const ch of paragraph){if(line && ctx.measureText(line+ch).width>width){result.push(line);line="";}line+=ch;}
      result.push(line);return result;
    });
  }
  async function editorialPoster(item,layout) {
    const canvas=document.createElement("canvas");
    canvas.width=1080;
    const ctx=canvas.getContext("2d");
    const album=layout==="album", timeline=layout==="journey";
    const colors=album?{paper:"#edf1e8",ink:"#213c36",accent:"#385f4e",line:"#afc3af"}:
      timeline?{paper:"#fff7ed",ink:"#512f3b",accent:"#9c4b50",line:"#d5b4a6"}:
      {paper:"#f1f3ff",ink:"#202850",accent:"#3849a6",line:"#b2bae0"};
    const titleFont="bold "+(album?60:66)+"px "+(timeline?serif:sans);
    const title=lines(ctx,item.title||"本期人事动态",952,titleFont);
    const introText=[item.summary,item.body!==item.summary?item.body:""].filter(Boolean).join("\n");
    const intro=introText?lines(ctx,introText,948,"23px "+sans):[];
    const header=146+title.length*80+intro.length*36;
    const people=Object.keys(groups).flatMap(kind=>item.presentation.people.filter(p=>p.kind===kind));
    const cols=album?Math.min(3,people.length):1;
    const gap=18,cardWidth=(964-(cols-1)*gap)/cols;
    const portraitH=album?Math.min(350,cardWidth*.94):0;
    const cards=[];
    let y=header+36;
    for(let i=0;i<people.length;i+=cols){
      const row=people.slice(i,i+cols).map((person,j)=>{
        const textWidth=album?cardWidth-40:timeline?578:490;
        const nameFont="bold "+(album?34:44)+"px "+(timeline?serif:sans);
        const name=lines(ctx,person.name||"成员姓名",textWidth,nameFont);
        const department=person.department?lines(ctx,person.department,textWidth,"22px "+sans):[];
        const role=person.role?lines(ctx,person.role,textWidth,"24px "+sans):[];
        const textHeight=name.length*54+department.length*32+role.length*37;
        const height=album?portraitH+94+textHeight:Math.max(timeline?212:320,(timeline?46:112)+textHeight);
        return {person,name,nameFont,department,role,height,x:58+j*(cardWidth+gap),y,index:i+j};
      });
      const height=Math.max(...row.map(c=>c.height));
      cards.push(...row.map(c=>({...c,height})));
      y+=height+(timeline?10:22);
    }
    if(y+76>16000)throw Error("海报文字过长，请精简正文或拆分为两期");
    canvas.height=Math.ceil(y+76);
    function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
    function label(value,x,y,font,color=colors.ink){ctx.fillStyle=color;ctx.font=font;ctx.fillText(value,x,y);}
    function circle(x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
    async function portrait(person,x,y,w,h,round=false){
      ctx.save();ctx.beginPath();
      if(round)ctx.arc(x+w/2,y+h/2,w/2,0,Math.PI*2);else ctx.rect(x,y,w,h);
      ctx.clip();rect(x,y,w,h,colors.line);
      if(imageData(person.photo)){
        const img=await loadImage(person.photo),ratio=Math.max(w/img.width,h/img.height);
        ctx.drawImage(img,x+(w-img.width*ratio)/2,y+(h-img.height*ratio)*.32,img.width*ratio,img.height*ratio);
      }else{
        ctx.textAlign="center";label(Array.from(person.name||"人")[0],x+w/2,y+h/2+22,"bold 68px "+serif);ctx.textAlign="left";
      }
      ctx.restore();
    }
    rect(0,0,1080,canvas.height,colors.paper);
    if(!timeline)rect(0,0,1080,header,colors.ink);
    const headInk=timeline?colors.ink:"#fbfcf5";
    ctx.textAlign=timeline?"center":"left";
    const hx=timeline?540:58;
    label("甄选未来   /   组织中心",hx,58,"22px "+sans,headInk);
    if(!timeline){
      ctx.textAlign="right";label(people.length+" 位伙伴",1022,58,"22px "+sans,headInk);ctx.textAlign="left";
    }
    rect(58,82,964,timeline?2:1,timeline?colors.line:"#ffffff60");
    title.forEach((s,i)=>label(s,hx,165+i*80,titleFont,headInk));
    intro.forEach((s,i)=>label(s,hx,152+title.length*80+i*36,"23px "+sans,headInk));
    ctx.textAlign="left";
    if(timeline)rect(269,header+40,3,Math.max(0,y-header-66),colors.line);
    for(const card of cards){
      const {person,x,y:top,height,index}=card;
      let tx,base;
      if(album){
        rect(x,top,cardWidth,height,"#fffef8");
        await portrait(person,x+10,top+10,cardWidth-20,portraitH-10);
        rect(x+20,top+portraitH+18,104,34,"#deead9");
        label(groups[person.kind],x+30,top+portraitH+43,"20px "+sans,colors.accent);
        tx=x+20;base=top+portraitH+96;
      }else if(timeline){
        const mid=top+height/2;
        label(groups[person.kind],72,mid+8,"bold 30px "+serif,colors.accent);
        circle(270,mid,10,colors.accent);circle(270,mid,4,colors.paper);
        await portrait(person,306,mid-61,122,122,true);
        tx=451;base=mid-(card.name.length*54+card.department.length*32+card.role.length*37)/2+40;
        rect(tx,top+height,570,1,colors.line);
      }else{
        const right=index%2===1,px=right?x+574:x;
        rect(x,top,964,height,index%2===0?"#fffdfa":"#e2e6ff");
        await portrait(person,px,top,390,height);
        tx=right?x+35:x+429;
        label(groups[person.kind],tx,top+47,"bold 23px "+sans,colors.accent);
        rect(tx,top+62,78,4,colors.accent);base=top+132;
      }
      for(const s of card.name){label(s,tx,base,card.nameFont);base+=54;}
      for(const s of card.department){label(s,tx,base-5,"22px "+sans,colors.accent);base+=32;}
      for(const s of card.role){label(s,tx,base,"24px "+sans);base+=37;}
    }
    rect(58,y+8,964,1,colors.line);
    label(item.author||"组织中心",58,y+48,"20px "+sans);
    ctx.textAlign="right";label("甄选未来",1022,y+48,"bold 20px "+serif);
    return posterUrl(canvas);
  }

  async function posterUrl(canvas) {
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    if(!blob)throw Error("生成海报失败");
    return URL.createObjectURL(blob);
  }
  async function classicPoster(item, compact) {
    const members=Object.keys(groups).flatMap(kind=>item.presentation.people.filter(p=>p.kind===kind));
    const canvas=document.createElement("canvas");
    const width=compact?640:1440;
    const scale=1.5;
    const ctx=canvas.getContext("2d");
    const margin=compact?30:54, gap=compact?14:26;
    const columns=compact?1:Math.min(members.length<=3?3:4,members.length||1);
    const cardW=(width-2*margin-(columns-1)*gap)/columns;
    const sideBySide=compact||columns===1;
    const photoW=sideBySide?(compact?165:cardW*.41):cardW;
    const photoH=sideBySide?(compact?165:310):Math.min(308,cardW*.79);
    const contentW=sideBySide?cardW-photoW-55:cardW-12;
    const titleFont="bold "+(compact?48:70)+"px "+serif;
    const nameFont="bold "+(compact?32:39)+"px "+serif;
    const bodyFont=(compact?"23":"24")+"px "+sans;
    const title=lines(ctx,item.title||"本期人事动态",width-2*margin,titleFont);
    const introText=[item.summary,item.body!==item.summary?item.body:""].filter(Boolean).join("\n");
    const intro=introText?lines(ctx,introText,width-2*margin,bodyFont):[];
    const titleY=compact?109:142,titleStep=compact?59:81;
    const introY=titleY+(title.length-1)*titleStep+(compact?41:47);
    const cardsTop=introY+(intro.length?((intro.length-1)*34+31):0);
    const rows=[];
    let y=cardsTop;
    for(let start=0;start<members.length;start+=columns){
      const row=members.slice(start,start+columns).map((person,i)=>{
        const name=lines(ctx,person.name||"成员姓名",contentW,nameFont);
        const dept=person.department?lines(ctx,person.department,contentW,"22px "+sans):[];
        let role=person.role?lines(ctx,person.role,contentW,bodyFont):[];
        if(role.length===2 && role[1].length<=3 && !person.role.includes("\n")){
          const phrases=person.role.match(/^(.+[，；、])(.+)$/u);
          if(phrases && phrases.slice(1).every(s=>ctx.measureText(s).width<=contentW)){
            role=phrases.slice(1);
          }else{
            const balanced=lines(ctx,person.role,Math.ceil(ctx.measureText(person.role).width/2)+24,bodyFont);
            if(balanced.length===2 && balanced.every(s=>ctx.measureText(s).width<=contentW))role=balanced;
          }
        }
        const textH=48*name.length+30*dept.length+34*role.length;
        return {person,x:margin+i*(cardW+gap),top:y,name,dept,role,textH};
      });
      const textH=Math.max(...row.map(c=>c.textH));
      const h=sideBySide?Math.max(photoH,textH+32):photoH+textH+30;
      rows.push(...row.map(c=>({...c,h})));
      y+=h+gap;
    }
    const height=y+38;
    if(height*scale>16000)throw Error("海报内容过长，请精简正文或拆分为两期");
    canvas.width=width*scale;canvas.height=Math.ceil(height*scale);ctx.scale(scale,scale);
    const wine="#661e2b",gold="#d9b781",paper="#fff9ed",ink="#3e2426";
    function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
    function text(value,x,y,font,color){ctx.font=font;ctx.fillStyle=color;ctx.fillText(value,x,y);}
    rect(0,0,width,height,paper);
    const topH=sideBySide?cardsTop-13:cardsTop+photoH*.43;
    const grad=ctx.createLinearGradient(0,0,width,topH);
    grad.addColorStop(0,"#501825");grad.addColorStop(.65,"#7d2637");grad.addColorStop(1,"#591b29");
    rect(0,0,width,topH,grad);
    ctx.save();ctx.beginPath();ctx.rect(0,0,width,topH);ctx.clip();
    for(let i=0;i<9;i++){
      ctx.beginPath();ctx.strokeStyle=i%3===0?"#eac59b40":"#eac59b20";ctx.lineWidth=1;
      ctx.ellipse(width*.98,-topH*.38,85+i*29,topH*(.72+i*.07),.8,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
    text("甄选未来",margin,compact?39:47,"bold 22px "+serif,"#ffe5b8");
    const brandWidth=ctx.measureText("甄选未来").width;
    rect(margin+brandWidth+15,compact?21:29,1,20,gold);
    text(item.author||"组织中心",margin+brandWidth+30,compact?38:46,"20px "+sans,"#edd8c4");
    title.forEach((l,i)=>text(l,margin,titleY+i*titleStep,titleFont,"#fff2d9"));
    intro.forEach((l,i)=>text(l,margin,introY+i*34,bodyFont,"#f1dacd"));
    for(const c of rows){
      const {person,x,top,h}=c,ph=sideBySide?h:photoH;
      rect(x-1,top-1,photoW+2,ph+2,gold);
      ctx.save();ctx.beginPath();ctx.rect(x,top,photoW,ph);ctx.clip();
      rect(x,top,photoW,ph,"#ead9c3");
      if(imageData(person.photo)){
        const image=await loadImage(person.photo),factor=Math.max(photoW/image.width,ph/image.height);
        ctx.drawImage(image,x+(photoW-image.width*factor)/2,top+(ph-image.height*factor)*.30,image.width*factor,image.height*factor);
      }else{
        ctx.textAlign="center";text(Array.from(person.name||"人")[0],x+photoW/2,top+ph/2+27,"bold 80px "+serif,wine);ctx.textAlign="left";
      }
      ctx.restore();
      const tag=groups[person.kind];
      ctx.font="bold 20px "+sans;
      const tagW=ctx.measureText(tag).width+34;
      rect(x,top+ph-36,tagW,36,wine);rect(x,top+ph-36,3,36,gold);
      text(tag,x+17,top+ph-10,"bold 20px "+sans,"#fff0d5");
      const tx=sideBySide?x+photoW+25:x+2;
      let base=sideBySide?top+(h-c.textH)/2+36:top+photoH+51;
      for(const s of c.name){text(s,tx,base,nameFont,ink);base+=48;}
      for(const s of c.dept){text(s,tx,base-8,"22px "+sans,"#876044");base+=30;}
      for(const s of c.role){text(s,tx,base-6,bodyFont,"#4c4340");base+=34;}
    }
    rect(margin,y+3,width-margin*2,1,"#cfbca3");
    return posterUrl(canvas);
  }

  // Isolate a photographed fold from the backdrop to drape in front of the waist.
  function foldedSilk(silk,width,height){
    const band=document.createElement("canvas");
    band.width=Math.ceil(width);band.height=Math.ceil(height);
    const g=band.getContext("2d"), w=band.width, h=band.height;
    // The source fold rises along the lower-right corner of the photograph.
    const sx=.70*silk.width, sy=.54*silk.height;
    const sw=.30*silk.width, sh=.46*silk.height;
    const stops=[[.70,.831],[.725,.801],[.75,.784],[.78,.773],[.82,.766],[.86,.766],[.89,.76],[.91,.728],[.927,.683],[.947,.625],[.972,.586],[1,.553]];
    const arc=g.createLinearGradient(0,0,0,h);
    arc.addColorStop(0,"#fff");arc.addColorStop(.68,"#fff");arc.addColorStop(1,"transparent");
    g.save();g.beginPath();
    for(const [i,[x,y]] of stops.entries()){
      const u=(x-.70)/.30*w, v=(y-.54)/.46*h;
      if(i===0)g.moveTo(u,v);else g.lineTo(u,v);
    }
    g.lineTo(w,h);g.lineTo(0,h);g.closePath();g.clip();
    g.drawImage(silk,sx,sy,sw,sh,0,0,w,h);g.restore();
    g.globalCompositeOperation="destination-in";g.fillStyle=arc;g.fillRect(0,0,w,h);
    if(width<400){
      const ends=g.createLinearGradient(0,0,w,0);
      ends.addColorStop(0,"transparent");ends.addColorStop(.22,"#fff");ends.addColorStop(.85,"#fff");ends.addColorStop(1,"transparent");
      g.fillStyle=ends;g.fillRect(0,0,w,h);
    }
    return band;
  }

  async function peopleBulletin(item,compact) {
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    const width=compact?650:1440, margin=compact?12:22, gap=compact?7:7;
    const brush='"XmCelebration","KaiTi","STKaiti",serif';
    const headline='"XmBulletinHeadline","KaiTi",serif';
    const [, ,silk,brand]=await Promise.all([
      document.fonts.load("64px "+brush),
      document.fonts.load("88px "+headline,item.title||"人事喜报").catch(()=>null),
      loadImage("/shared/notice-art/ceremony-silk.jpg").catch(()=>null),
      loadImage("/login-logo.png").catch(()=>null)
    ]);
    const people=Object.keys(groups).flatMap(kind=>item.presentation.people.filter(p=>p.kind===kind));
    const groupPortrait=people.length>=6;
    const columns=groupPortrait?(people.length%3===0 && people.length%4!==0?3:4):(people.length===4?2:3);
    const cols=compact?(groupPortrait?2:1):Math.min(columns,Math.max(1,people.length));
    const sameKind=groupPortrait && people.every(p=>p.kind===people[0].kind);
    const cardW=Math.min(compact?width:700,(width-2*margin-gap*(cols-1))/cols);
    const headPad=compact?26:44;
    const brandWidth=compact?123:168;
    // The existing white brand lockup includes transparent export padding.
    const brandHeight=brandWidth*156/572;
    const brandRight=width-(compact?70:72);
    const brandArea=compact?0:260;
    const titleSize=groupPortrait?(compact?48:76):(compact?66:96);
    const textWidth=width-headPad*2-brandArea;
    const titleLines=lines(ctx,item.title||"人事喜报",textWidth,titleSize+"px "+headline);
    const intro=[item.summary,item.body!==item.summary?item.body:""].filter(Boolean).join("\n");
    const introSize=compact?21:24;
    const introLines=intro?lines(ctx,intro,textWidth-8,introSize+"px "+sans):[];
    const creditSize=compact?16:17;
    const creditW=compact?width-headPad-brandWidth-100:230;
    const byline=[sameKind?groups[people[0].kind]:"",item.author].filter(Boolean).join(" · ");
    const credit=byline?lines(ctx,byline,creditW,creditSize+"px "+sans):[];
    const compactBrandRow=Math.max(brandHeight,credit.length*(creditSize+4));
    const titleTop=compact?compactBrandRow+25:12;
    const titleEnd=titleTop+titleLines.length*(titleSize+3);
    const brandBlock=brandHeight+(credit.length?12+credit.length*(creditSize+4):0);
    const headerH=Math.max(titleEnd+introLines.length*(introSize+10)+(compact?18:27),compact?0:brandBlock+32);
    const nameSize=groupPortrait?42:(compact?49:57),jobSize=groupPortrait?24:(compact?28:30),copySize=compact?21:20;
    const textW=cardW*(compact?.51:.51)-18;
    const labels={promotion:"职务晋升",regular:"伙伴转正",welcome:"新人入职"};
    const panels=people.map(p=>{
      const name=lines(ctx,p.name||"成员姓名",textW,nameSize+"px "+brush);
      const job=p.position?lines(ctx,p.position,textW,jobSize+"px "+serif):[];
      const dept=p.department?lines(ctx,p.department,textW,"19px "+sans):[];
      const copy=p.role && p.role!==p.position?lines(ctx,p.role,cardW-44,copySize+"px "+sans):[];
      const textH=name.length*(nameSize+3)+job.length*(jobSize+4)+dept.length*24;
      return {p,name,job,dept,copy,textH};
    });
    const rows=[];
    let y=headerH;
    for(let i=0;i<panels.length;i+=cols){
      const cards=panels.slice(i,i+cols);
      const photoMin=groupPortrait?(compact?225:280):(compact?234:430);
      const photoH=Math.max(photoMin,...cards.map(c=>c.textH+(groupPortrait||compact?82:165)));
      const footH=Math.max(...cards.map(c=>c.copy.length))*(copySize+7)+(groupPortrait?10:20);
      rows.push({cards,photoH,footH,y});y+=photoH+footH+gap;
    }
    const height=y+margin-gap;
    if(height*1.5>16000)throw Error("海报文字过长，请分期发布");
    const density=Math.min(4,16000/height,Math.sqrt(24000000/(width*height)));
    canvas.width=Math.round(width*density);canvas.height=Math.ceil(height*density);ctx.scale(density,density);
    ctx.imageSmoothingQuality="high";
    function text(value,x,y,size,font,color){ctx.fillStyle=color;ctx.font=size+"px "+font;ctx.fillText(value,x,y);}
    function gold(y,size){
      const g=ctx.createLinearGradient(0,y-size,0,y+3);
      g.addColorStop(0,"#fff8d4");g.addColorStop(.48,"#ffe0a1");g.addColorStop(1,"#eeb258");return g;
    }
    const paper=ctx.createLinearGradient(0,0,width,height);
    paper.addColorStop(0,"#380e1b");paper.addColorStop(.62,"#641a27");paper.addColorStop(1,"#3f1020");
    ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
    if(groupPortrait && silk){
      ctx.save();
      ctx.globalAlpha=.36;
      const scale=Math.max(width/silk.width,height/silk.height);
      ctx.drawImage(silk,(width-silk.width*scale)/2,(height-silk.height*scale)/2,silk.width*scale,silk.height*scale);
      ctx.restore();
    }
    if(silk && !groupPortrait){
      ctx.save();ctx.beginPath();ctx.rect(0,0,width,headerH);ctx.clip();
      ctx.globalAlpha=.23;ctx.translate(width,0);ctx.scale(-1,1);
      const scale=width/silk.width;ctx.drawImage(silk,0,0,width,silk.height*scale);ctx.restore();
    }
    ctx.textAlign="left";
    titleLines.forEach((v,i)=>{
      const base=titleTop+(i+1)*(titleSize+3);
      text(v,headPad,base,titleSize,headline,gold(base,titleSize));
    });
    introLines.forEach((v,i)=>text(v,headPad+3,titleEnd+(i+1)*(introSize+10),introSize,sans,"#f5e6d4"));
    const brandX=compact?headPad:brandRight-brandWidth;
    const brandY=compact?11:(headerH-brandBlock)/2;
    if(brand)ctx.drawImage(brand,73,25,572,156,brandX,brandY,brandWidth,brandHeight);
    else text("星脉甄选",brandX,brandY+brandHeight,compact?24:34,sans,"#fff4df");
    ctx.textAlign=compact?"left":"right";
    credit.forEach((v,i)=>{
      const y=compact?11+(compactBrandRow-credit.length*(creditSize+4))/2+creditSize:brandY+brandHeight+12+creditSize;
      text(v,compact?brandX+brandWidth+17:brandRight,y+i*(creditSize+4),creditSize,sans,"#e4cdb5");
    });
    ctx.textAlign="left";
    ctx.fillStyle="#cda77e";ctx.fillRect(margin,headerH-2,width-2*margin,1);
    const matting=await import("/shared/portrait-matting/portrait.js");
    for(const row of rows){
      let x=(width-(row.cards.length*cardW+(row.cards.length-1)*gap))/2;
      for(const card of row.cards){
        const {p}=card, h=row.photoH, foot=row.footH;
        ctx.save();ctx.translate(x,row.y);
        ctx.beginPath();ctx.rect(0,0,cardW,h+foot);ctx.clip();
        if(!groupPortrait){ctx.fillStyle="#880e19";ctx.fillRect(0,0,cardW,h+foot);}
        if(silk && !groupPortrait){
          // Keep the photographed folds in their original proportions.
          const scale=Math.max(cardW/silk.width,(h+foot)/silk.height);
          const sw=silk.width*scale;
          const offset={promotion:.37,regular:.52,welcome:.66}[p.kind];
          ctx.drawImage(silk,-(sw-cardW)*offset,0,sw,silk.height*scale);
          ctx.fillStyle="#510f24a6";ctx.fillRect(0,0,cardW,h+foot);
        }
        if(imageData(p.photo)){
          const image=await loadImage(p.photo);
          const face=await matting.faceFrame(image);
          const photo=face?await matting.cutout(image,p.matte):await matting.posterSubject(image,p.matte);
          const closePortrait=face && face.height>image.height*.32;
          const cx=cardW*(groupPortrait?.69:compact?.77:.725),eyeY=h*(groupPortrait?.39:closePortrait?.405:compact?.40:.34);
          let scale=face?(groupPortrait?.42:compact?.38:.344)*h/face.height:Math.min(cardW*.69/photo.width,h*.94/photo.height);
          if(closePortrait){
            // A close portrait needs enough presence to reach the foreground silk.
            const fill=(h-eyeY)/Math.max(1,photo.height-face.y);
            scale=Math.max(scale,Math.min(fill,cardW*.72/photo.width));
            scale=Math.min(scale,(eyeY-h*.025)/Math.max(1,face.y));
            matting.blendCroppedShoulders(photo,face);
          }
          // Keep hair in frame even for a tight portrait with a tall hairstyle.
          if(face && face.y>0)scale=Math.min(scale, (eyeY+h*.28)/face.y);
          const dx=face?cx-face.x*scale:cx-photo.width*scale/2;
          const dy=face?eyeY-face.y*scale:h-photo.height*scale;
          const layer=document.createElement("canvas");layer.width=Math.ceil(cardW*density);layer.height=Math.ceil((h+foot)*density);
          const lc=layer.getContext("2d");lc.scale(density,density);lc.imageSmoothingQuality="high";
          lc.drawImage(photo,dx,dy,photo.width*scale,photo.height*scale);
          const hem=Math.min(groupPortrait?h:h+foot*.55,dy+photo.height*scale);
          const fade=lc.createLinearGradient(0,hem-h*(groupPortrait?.29:.18),0,hem);
          fade.addColorStop(0,"#000");fade.addColorStop(1,"transparent");
          lc.globalCompositeOperation="destination-in";lc.fillStyle=fade;lc.fillRect(0,0,cardW,h+foot);
          if(groupPortrait){
            const sides=lc.createLinearGradient(0,0,cardW,0);
            sides.addColorStop(0,"transparent");sides.addColorStop(.11,"#000");
            sides.addColorStop(.87,"#000");sides.addColorStop(1,"transparent");
            lc.fillStyle=sides;lc.fillRect(0,0,cardW,h+foot);
          }
          ctx.drawImage(layer,0,0,cardW,h+foot);
        }else{
          ctx.textAlign="center";
          text(Array.from(p.name||"人")[0],cardW*.76,h*.63,compact?74:102,brush,"#f7d698");
        }
        // Retain the lit face and shade only the reading area beside the portrait.
        if(!groupPortrait){
          const shade=ctx.createLinearGradient(0,0,cardW*.62,0);
          shade.addColorStop(0,"#510713ba");shade.addColorStop(.60,"#62061488");shade.addColorStop(1,"#60081800");
          ctx.fillStyle=shade;ctx.fillRect(0,0,cardW,h+foot);
          if(silk){
            const ribbon=foldedSilk(silk,cardW,(compact?.17:.21)*h);
            ctx.globalAlpha=.74;ctx.drawImage(ribbon,0,h-ribbon.height*.78,cardW,ribbon.height);ctx.globalAlpha=1;
          }
          const lower=ctx.createLinearGradient(0,h-8,0,h+foot);
          lower.addColorStop(0,"#5a091400");lower.addColorStop(.50,"#620c17d9");lower.addColorStop(1,"#570b15");
          ctx.fillStyle=lower;ctx.fillRect(0,h-8,cardW,foot+8);
        }
        ctx.textAlign="left";
        const pad=compact?19:24;
        const catSize=compact?20:23, catY=compact?39:55;
        const legend=labels[p.kind];
        const labelWidth=Array.from(legend).length*(catSize+3);
        if(!sameKind){
          ctx.fillStyle="#d6b18a";ctx.fillRect(pad,catY+12,labelWidth-3,1);
          Array.from(legend).forEach((ch,i)=>text(ch,pad+i*(catSize+3),catY,catSize,serif,"#ffdfaa"));
        }
        let base=groupPortrait?Math.max(sameKind?8:catY+16,h*.64-card.textH/2):compact?Math.max(catY+12,(h-card.textH)*.8):Math.max(catY+28,h*.64-card.textH/2);
        for(const v of card.name){base+=nameSize+3;text(v,pad,base,nameSize,brush,gold(base,nameSize));}
        for(const v of card.job){base+=jobSize+4;text(v,pad,base,jobSize,serif,"#ffddb0");}
        for(const v of card.dept){base+=24;text(v,pad,base,19,sans,"#fff0d9");}
        card.copy.forEach((v,i)=>text(v,pad,h+copySize+3+i*(copySize+7),copySize,sans,"#fff3dd"));
        ctx.restore();x+=cardW+gap;
      }
      if(groupPortrait && silk && row===rows[rows.length-1]){
        const band=foldedSilk(silk,width,row.photoH*.26);
        ctx.save();ctx.globalAlpha=.72;
        ctx.beginPath();ctx.rect(0,row.y,width,row.photoH);ctx.clip();
        ctx.drawImage(band,0,row.y+row.photoH-band.height*.72,width,band.height);
        ctx.restore();
      }
    }
    return posterUrl(canvas);
  }

  async function poster(item,compact=false) {
    const layout=item.presentation.layout;
    if(layout==="bulletin")return peopleBulletin(item,compact);
    if(item.presentation.people.some(p=>p.position)){
      const people=item.presentation.people.map(p=>({...p,role:[p.position,p.role!==p.position?p.role:""].filter(Boolean).join("\n")}));
      item={...item,presentation:{...item.presentation,people}};
    }
    if(layout && layout!=="classic" && Object.hasOwn(layoutNames.people,layout))return editorialPoster(item,layout);
    return classicPoster(item,compact);
  }

  function show(item,{preview=false,compare=false,onLayout,openNotice}={}) {
    const type=item.presentation?.type||"standard", isPoster=["people","image"].includes(type);
    const dialog=document.createElement("dialog");dialog.className="nt-dialog nt-"+type;
    dialog.dataset.layout=item.presentation?.layout||"classic";
    dialog.setAttribute("aria-label",(preview?"预览 · ":"")+(item.title||"公告"));
    const label=type==="action"?"办理提醒":item.level==="important"?"重要通知":"日常通知";
    const author=[item.author,item.audience==="team"?"团队可见":item.audience==="company"?"全员可见":""].filter(Boolean).join(" · ");
    dialog.innerHTML=`<header class="nt-bar"><strong>${preview?"发布预览":isPoster?"人事海报":"公告提醒"}</strong><button type="button" aria-label="关闭" data-close>×</button></header>
      <div class="nt-scroll">${isPoster?'<div class="nt-art" aria-live="polite">正在排版海报…</div>':`<section class="nt-card"><div class="nt-kicker"><span class="nt-mark" aria-hidden="true">${type==="action"?"◷":"✉"}</span>${esc(label)}</div><h2>${esc(item.title||"公告标题")}</h2><div class="nt-by">${esc(author)}</div></section>
        <div class="nt-copy">${type==="action"?`<div class="nt-due"><b>办理时限</b><span>${esc(item.presentation?.due||"待填写")}</span></div>`:""}
        ${item.summary&&item.body&&item.summary!==item.body?`<p class="nt-lead">${esc(item.summary)}</p>`:""}<p>${esc(item.body||item.summary||"暂无正文")}</p></div>`}</div>
      <footer>${isPoster?'<a class="nt-save" hidden>保存海报</a><button type="button" data-zoom hidden>放大查看</button>':""}${openNotice?'<button type="button" data-open>查看公告</button>':""}<button type="button" class="nt-ok" data-close autofocus>${preview?"返回编辑":"我知道了"}</button></footer>`;
    if((preview||compare) && type!=="image"){
      const field=document.createElement("label");
      field.className="nt-layout-switch";
      field.textContent="试看版式";
      const select=document.createElement("select");
      const options=layoutNames[type==="people"?"people":"notice"];
      for(const [value,name] of Object.entries(options))select.add(new Option(name,value));
      select.value=item.presentation?.layout||"classic";
      field.appendChild(select);dialog.querySelector("footer").prepend(field);
      select.onchange=()=>{
        const layout=select.value;
        onLayout?.(layout);
        dialog.close();
        const next=show({...item,presentation:{...item.presentation,layout}},{preview,compare,onLayout,openNotice});
        next.dialog.querySelector(".nt-layout-switch select").focus({preventScroll:true});
      };
    }
    document.body.appendChild(dialog);dialog.showModal();
    let owned="";
    if(isPoster){
      const holder=dialog.querySelector(".nt-art"), viewport=dialog.querySelector(".nt-scroll");
      const zoom=dialog.querySelector("[data-zoom]"),save=dialog.querySelector(".nt-save");
      const header=dialog.querySelector(".nt-bar"),footer=dialog.querySelector("footer");
      const narrow=matchMedia("(max-width: 600px)");
      let image=null, revision=0;
      function fit(){
        if(!image || !dialog.open)return;
        const ratio=image.naturalWidth/image.naturalHeight;
        const maxW=Math.min(1160,innerWidth-20),maxH=innerHeight-Math.min(44,innerHeight*.05);
        const headerH=getComputedStyle(header).position==="absolute"?0:header.offsetHeight;
        const chrome=footer.offsetHeight+headerH+2;
        const w=Math.min(maxW-2,(maxH-chrome)*ratio);
        dialog.style.width=Math.min(maxW,Math.max(410,w+2))+"px";
        dialog.style.height=Math.min(maxH,chrome+w/ratio)+"px";
      }
      const observer=new ResizeObserver(fit);
      observer.observe(footer);observer.observe(header);
      window.addEventListener("resize",fit);
      async function render(){
        const ticket=++revision;
        const src=type==="image"?imageData(item.presentation.image):await poster(item,narrow.matches);
        if(!src)throw Error("海报图片缺失");
        const next=new Image();
        next.alt=[item.title||"人事海报",...(item.presentation.people||[]).map(p=>[groups[p.kind],p.name,p.department,p.position,p.role].filter(Boolean).join("，"))].join("。");
        next.src=src;
        try{await next.decode();}catch(error){if(src.startsWith("blob:"))URL.revokeObjectURL(src);throw error;}
        if(!dialog.open || ticket!==revision){if(src.startsWith("blob:"))URL.revokeObjectURL(src);return;}
        if(owned)URL.revokeObjectURL(owned);
        owned=src.startsWith("blob:")?src:"";
        image=next;holder.replaceChildren(image);
        dialog.classList.remove("nt-enlarged");zoom.textContent="放大查看";zoom.hidden=false;
        save.href=src;save.download=(item.title||"人事海报")+(type==="image"?".jpg":".png");save.hidden=false;
        fit();
      }
      const refresh=()=>render().catch(error=>{if(dialog.open)holder.textContent=error.message;});
      if(type==="people" && ["classic","bulletin"].includes(dialog.dataset.layout))narrow.addEventListener("change",refresh);
      zoom.onclick=()=>{
        const enlarged=!dialog.classList.contains("nt-enlarged");
        if(enlarged){
          const nativeWidth=image.naturalWidth/(window.devicePixelRatio||1);
          const detailWidth=dialog.dataset.layout==="bulletin"
            ? Math.max(image.clientWidth,Math.min(image.clientWidth*3,nativeWidth)) : image.clientWidth*2;
          holder.style.setProperty("--nt-detail-width",Math.ceil(detailWidth)+"px");
        }
        dialog.classList.toggle("nt-enlarged",enlarged);zoom.textContent=enlarged?"查看全图":"放大查看";viewport.scrollTo(0,0);
      };
      dialog.addEventListener("close",()=>{
        observer.disconnect();window.removeEventListener("resize",fit);narrow.removeEventListener("change",refresh);
      },{once:true});
      refresh();
    }
    dialog.querySelectorAll("[data-close]").forEach(button=>button.onclick=()=>dialog.close());
    if(openNotice)dialog.querySelector("[data-open]").onclick=()=>{dialog.close();openNotice(item.id);};
    const closed=new Promise(resolve=>dialog.addEventListener("close",()=>{if(owned)URL.revokeObjectURL(owned);dialog.remove();resolve();},{once:true}));
    return {dialog,closed};
  }
  window.XmNoticeTemplates={groups,layoutNames,importImage,show};
})();
