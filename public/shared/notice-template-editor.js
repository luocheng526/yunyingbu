(function(){
  const names={standard:"日常通知",action:"限时办理",people:"人事动态合刊",image:"已有整张海报"};
  function attach(form,item){
    const original=item?.presentation||{type:"standard"};
    const host=form.querySelector("[data-template-fields]");
    host.innerHTML='<label>弹窗模板<select name="format"><optgroup label="普通公告"><option value="standard">日常通知</option><option value="action">限时办理</option></optgroup><optgroup label="人事海报"><option value="people">人事动态合刊</option><option value="image">已有整张海报</option></optgroup></select></label>'+
      '<fieldset class="nt-layout-picker"><legend>版式</legend><div class="nt-layout-options"></div></fieldset>'+
      '<div data-panel="action"><label>办理时限<input name="due" maxlength="80" placeholder="例如：12 月 18 日 17:00 前"></label></div>'+
      '<div data-panel="people"><p id="nt-photo-guide" hidden>支持 JPG、PNG、WebP 单人生活照，上传后自动抠图，轻微模糊的人脸会自动增强。建议头顶到腰部完整入镜，双肩清晰可见。</p><div class="nt-members"></div><button type="button" data-add>＋ 添加成员</button></div>'+
      '<div data-panel="image"><label>海报图片<input type="file" data-poster accept="image/jpeg,image/png,image/webp"></label><img class="nt-thumb" alt="已选海报" hidden></div>';
    const f=form.elements, members=host.querySelector(".nt-members"), groups=window.XmNoticeTemplates.groups;
    const panels=host.querySelectorAll("[data-panel]");
    const due=f.due;
    const full=host.querySelector(".nt-thumb");
    const picker=host.querySelector(".nt-layout-picker"), choices=picker.querySelector(".nt-layout-options");
    const selected={people:"bulletin",notice:"classic"};
    const month=new Intl.DateTimeFormat("zh-CN",{month:"long"}).format(new Date());
    const peopleCopy={
      title:month+"人事喜报",
      summary:"岗位晋升 · 员工转正 · 新人入职",
      body:"恭喜晋升和转正的同事，感谢你们一路的努力与担当。也欢迎新伙伴加入甄选未来，期待和你们并肩工作！"
    };
    const editedCopy=new Set();
    form.addEventListener("input",({target})=>{
      if(Object.hasOwn(peopleCopy,target.name))editedCopy.add(target.name);
    });
    function syncPeopleCopy(){
      if(item)return;
      for(const [name,value] of Object.entries(peopleCopy)){
        const field=f.namedItem(name);
        if(editedCopy.has(name))continue;
        if(f.format.value==="people" && !field.value)field.value=value;
        else if(f.format.value!=="people" && field.value===value)field.value="";
      }
    }
    const family=()=>f.format.value==="people"?"people":"notice";
    selected[original.type==="people"?"people":"notice"]=original.layout||"classic";
    const comparisons=new WeakMap();
    let pending=0;
    function add(person={}){
      if(members.children.length>=24){window.alert("每张海报最多 24 位成员");return;}
      const row=document.createElement("section");
      row.className="nt-person";
      row.innerHTML='<div class="nt-person-head"><select aria-label="人员动态类型"></select><button type="button" aria-label="移除成员">移除</button></div>'+
        '<div class="nt-person-fields"><label class="nt-photo"><img alt="" hidden><span>选择照片</span><input type="file" aria-label="成员照片" aria-describedby="nt-photo-guide" accept="image/jpeg,image/png,image/webp"></label>'+
        '<div><div class="ni-pair"><label>姓名<input data-name maxlength="30" placeholder="姓名"></label><label>部门<input data-dept maxlength="60" placeholder="所属部门"></label></div>'+
        '<label>岗位名称<input data-position maxlength="40" placeholder="例如：运营主管"></label><label><span data-copy-label></span><input data-role maxlength="100"></label></div></div><button type="button" data-compare-photo hidden>查看清晰度对比</button>';
      const kind=row.querySelector("select");
      for(const [key,label] of Object.entries(groups))kind.add(new Option(label,key));
      kind.value=person.kind||"promotion";
      const hints={
        promotion:["晋升说明","例如：由运营专员晋升为运营主管。"],
        regular:["转正说明","例如：通过试用期考核，正式担任产品工程师。"],
        welcome:["新人介绍","例如：加入人事部，今后负责入职和培训。"]
      };
      function syncCopy(){
        const [label,example]=hints[kind.value];
        row.querySelector("[data-copy-label]").textContent=label;
        row.querySelector("[data-role]").placeholder=example;
      }
      kind.addEventListener("change",syncCopy);syncCopy();
      row.querySelector("[data-position]").value=person.position||"";
      row.querySelector("[data-name]").value=person.name||"";row.querySelector("[data-dept]").value=person.department||"";row.querySelector("[data-role]").value=person.role||"";
      const photo=row.querySelector("img");if(person.photo){photo.src=person.photo;photo.dataset.matte=person.matte||"";photo.hidden=false;}
      row.querySelector("button").onclick=()=>{row.remove();host.dispatchEvent(new Event("input",{bubbles:true}));};
      row.querySelector("[data-compare-photo]").onclick=async()=>{
        const pair=comparisons.get(photo);if(!pair)return;
        const {compareUpload}=await import("/shared/notice-photo-clarity.js");
        await compareUpload(pair,photo.src,src=>{
          photo.src=src;host.dispatchEvent(new Event("input",{bubbles:true}));
        });
      };
      members.appendChild(row);
    }
    function syncPhotoGuide(){
      host.querySelector("#nt-photo-guide").hidden=f.format.value!=="people" || selected.people!=="bulletin";
    }
    function sync(){
      syncPhotoGuide();
      picker.hidden=f.format.value==="image";
      f.title.placeholder=f.format.value==="people"?"例如：十二月人事喜报":"填写公告标题";
      const labels=window.XmNoticeTemplates.layoutNames[family()];
      choices.replaceChildren();
      for(const [key,label] of Object.entries(labels)){
        const option=document.createElement("label");
        option.innerHTML='<input type="radio" name="noticeLayout"><i aria-hidden="true"></i><span></span>';
        option.dataset.style=key;
        option.querySelector("span").textContent=label;
        const radio=option.querySelector("input");
        radio.value=key;radio.checked=key===selected[family()];
        choices.appendChild(option);
      }
      for(const panel of panels)panel.hidden=panel.dataset.panel!==f.format.value;
    }
    async function changeImage(input,img,portrait){
      if(!input.files[0])return;
      const file=input.files[0];input.disabled=true;pending++;
      const compare=input.closest(".nt-person")?.querySelector("[data-compare-photo]");
      if(compare)compare.disabled=true;
      const withMatte=portrait && selected.people==="bulletin";
      const status=input.closest(".nt-photo")?.querySelector("span");
      if(status)status.textContent=withMatte?"正在抠图…":"正在处理…";
      try{
        const result=await window.XmNoticeTemplates.importImage(file,portrait,withMatte,portrait);
        img.dataset.matte=withMatte?result.matte:"";img.src=portrait?result.photo:result;
        if(compare){
          compare.hidden=!result.comparison;
          if(result.comparison)comparisons.set(img,result.comparison);else comparisons.delete(img);
        }
        img.hidden=false;input.setCustomValidity("");
      }
      catch(error){input.value="";window.alert(error.message);}
      finally{pending--;input.disabled=false;if(compare)compare.disabled=false;if(status)status.textContent=img.hidden?"选择照片":"更换照片";}
    }
    host.querySelector("[data-add]").onclick=()=>{add();host.dispatchEvent(new Event("input",{bubbles:true}));};
    host.addEventListener("change",event=>{
      if(event.target.name==="noticeLayout"){selected[family()]=event.target.value;syncPhotoGuide();}
      if(event.target===f.format){
        syncPeopleCopy();
        sync();if(f.format.value==="people" && !members.children.length)add();
        if(["image","people"].includes(f.format.value) && !item){f.homePopup.checked=true;if(f.category.value==="general")f.category.value="hr";}
      }
      if(event.target.type==="file"){
        const row=event.target.closest(".nt-person");changeImage(event.target,row?row.querySelector("img"):full,Boolean(row));
      }
    });
    f.format.value=Object.hasOwn(names,original.type)?original.type:"standard";due.value=original.due||"";
    for(const person of original.people||[])add(person);
    if(original.image){full.src=original.image;full.hidden=false;}
    sync();
    return function read(preview=false){
      if(pending)throw Error("图片正在处理，请稍候");
      const type=f.format.value;
      const layout=selected[family()];
      if(type==="people"){
        const people=Array.from(members.children,row=>({kind:row.querySelector("select").value,name:row.querySelector("[data-name]").value.trim(),
          position:row.querySelector("[data-position]").value.trim(),department:row.querySelector("[data-dept]").value.trim(),role:row.querySelector("[data-role]").value.trim(),matte:row.querySelector("img").dataset.matte||"",photo:row.querySelector("img").getAttribute("src")||""}));
        if(!people.length)throw Error("请先添加一位成员");
        if(!preview && people.some(p=>!p.name))throw Error("请补充每位成员的姓名");
        return {type,layout,people};
      }
      if(type==="image"){
        const image=full.getAttribute("src");if(!image)throw Error("请先选择整张海报图片");return {type,image};
      }
      if(type==="action"){
        if(!preview && !due.value.trim())throw Error("请填写办理时限");
        return {type,layout,due:due.value.trim()};
      }
      return {type,layout};
    };
  }
  window.XmNoticeTemplateEditor={attach};
})();
