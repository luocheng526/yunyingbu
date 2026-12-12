/* Organization Center · notices */
(function () {
  const categories = { general:"公告", hr:"人事异动", promotion:"员工晋升报", anniversary:"周年庆", daily:"日常公告", values:"价值观践行", board:"龙虎榜" };
  const statuses = {active:"进行中", done:"已结束", draft:"草稿"};
  const paths = {
    announce:'<path d="m4 10 14-5v14L4 14zM6 15l2 5h3l-2-5M21 10v4"/>',
    file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h5"/>',
    users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
    promotion:'<path d="m4 16 6-6 4 4 6-9M14 5h6v6"/>',
    gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8C5 9 5 3 8 3c2 0 4 5 4 5s2-5 4-5c3 0 3 6-4 5Z"/>',
    star:'<path d="m12 3 2.7 5.7 6.3.9-4.5 4.5 1 6.3-5.5-3-5.5 3 1-6.3L3 9.6l6.3-.9z"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5m10-5v5M3 11h18"/>',
    rank:'<path d="M4 20V10h4v10m2 0V4h4v16m2 0v-7h4v7"/>',
    plus:'<path d="M12 5v14M5 12h14"/>', search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
    left:'<path d="m14 6-6 6 6 6"/>', right:'<path d="m9 6 6 6-6 6"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>',
    edit:'<path d="m4 16-1 5 5-1L20 8l-4-4zM14 6l4 4"/>', trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
    inbox:'<path d="M3 13 7 4h10l4 9v6H3zM3 13h5l2 3h4l2-3h5"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>'
  };
  const glyph = {hr:"users",promotion:"promotion",anniversary:"gift",daily:"calendar",values:"star",board:"rank"};
  const icon = key => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[key]+'</svg>';
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const options = (obj, value) => Object.entries(obj).map(([key,label]) => `<option value="${esc(key)}" ${key===value?"selected":""}>${esc(label)}</option>`).join("");
  const date = value => {
    const d = new Date(value);
    return value && !isNaN(d) ? new Intl.DateTimeFormat("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Shanghai"}).format(d) : "";
  };
  const scopeLabel = item => item.audience==="team" ? "本人及所属团队" : item.audience==="company" ? "全员" : "";
  function mount(root) {
    if (!document.getElementById("xm-notice-inbox-css")) {
      const css = document.createElement("link");
      css.id = "xm-notice-inbox-css"; css.rel = "stylesheet"; css.href = "/shared/modules/notices.css";
      document.head.appendChild(css);
    }
    const events = new AbortController(), signal = events.signal;
    let items = [], selected = "", detail = null, canCreate = false, publishScope = "", revision = 0;
    let readPresentation, editing = null, saving = false, dirty = false, onlyImportant = false;
    const $ = selector => root.querySelector(selector);
    root.innerHTML = `<section class="ni" aria-label="公告中心">
      <header class="ni-head"><div class="ni-brand">${icon("announce")}</div><div><h1>公告中心</h1><p data-count aria-live="polite">正在加载公告…</p></div>
      <div class="ni-head-actions"><button data-action="rank">${icon("rank")}龙虎榜</button><button class="ni-primary" data-action="create" hidden>${icon("plus")}发布公告</button></div></header>
      <div class="ni-inbox"><aside class="ni-left"><div class="ni-tools">
      <label class="ni-search">${icon("search")}<input type="search" aria-label="搜索公告" placeholder="搜索标题、正文或发布人"></label>
      <div class="ni-filters"><select aria-label="公告分类" data-category>${options({all:"全部分类",...categories},"all")}</select>
      <select aria-label="公告状态" data-status>${options({all:"全部状态",...statuses},"active")}</select>
      <button data-action="important" aria-pressed="false">${icon("star")}重要</button></div></div>
      <div data-rows class="ni-rows" aria-label="公告列表"></div></aside>
      <article class="ni-reader" aria-label="公告正文" data-reader></article></div>
      <dialog class="ni-dialog"><div data-modal></div></dialog><div class="ni-toast" role="status" hidden></div></section>`;
    const dialog = $("dialog"), reader = $("[data-reader]"), rows = $("[data-rows]");
    let toastTimer;
    function toast(message) {
      const el = $(".ni-toast"); el.textContent = message; el.hidden = false;
      clearTimeout(toastTimer); toastTimer = setTimeout(()=>{el.hidden=true;},3000);
    }
    async function api(path, method = "GET", body) {
      const response = await fetch(path, {method,credentials:"same-origin",signal, ...(body ? {headers:{"Content-Type":body.presentation ? "application/vnd.xingmai.notice+json" : "application/json"},body:JSON.stringify(body)} : {})});
      const result = await response.json();
      if (!response.ok || result.ok === false) throw Error(result.error || "请求失败，请重试");
      return result;
    }
    function filtered() {
      const term = $(".ni-search input").value.trim().toLocaleLowerCase();
      return items.filter(item => ($("[data-category]").value==="all" || item.category===$("[data-category]").value)
        && ($("[data-status]").value==="all" || item.status===$("[data-status]").value)
        && (!onlyImportant || item.level==="important")
        && [item.title,item.summary,item.body,item.author].some(s=>String(s||"").toLocaleLowerCase().includes(term)));
    }
    function empty(text, action="") { return `<div class="ni-empty">${icon("inbox")}<p>${esc(text)}</p>${action}</div>`; }
    function drawRows(list) {
      rows.innerHTML = list.map(item => `<button class="ni-row" data-id="${esc(item.id)}" aria-current="${item.id===selected}">
        <span class="ni-symbol" data-type="${esc(item.category)}">${icon(glyph[item.category]||"file")}</span>
        <span class="ni-row-copy"><span class="ni-row-title">${esc(item.title)}</span>
        <span class="ni-row-meta">${esc(categories[item.category]||item.categoryLabel)}<i>·</i>${esc(item.author)}</span></span>
        <span class="ni-row-end">${esc(date(item.updatedAt).slice(5))}${item.level==="important"?'<b class="ni-important">重要</b>':""}</span></button>`).join("") || empty("没有匹配的公告",items.length?'<button data-action="reset">清除筛选</button>':"");
    }
    function drawReader(item) {
      const list = filtered(), index = list.findIndex(i=>i.id===item.id);
      const summary = item.summary && item.summary.trim()!==String(item.body||"").trim() && item.body;
      const channels = [item.banner && "首页公告栏",item.homePopup && "首页弹窗",item.popup && "登录弹窗",item.publishPopup && "发布时弹窗"].filter(Boolean).join("、") || "仅公告中心";
      reader.innerHTML = `<div class="ni-readbar"><button class="ni-back" data-action="list">${icon("left")}列表</button><span class="ni-type">${icon(glyph[item.category]||"file")}${esc(categories[item.category]||item.categoryLabel)}</span>
        ${item.level==="important"?'<b class="ni-important">重要</b>':""}<div class="ni-page-nav"><span>${index+1} / ${list.length}</span>
        <button aria-label="上一条公告" data-action="prev" ${index<=0?"disabled":""}>${icon("left")}</button><button aria-label="下一条公告" data-action="next" ${index+1>=list.length?"disabled":""}>${icon("right")}</button></div></div>
        <h2>${esc(item.title)}</h2><div class="ni-byline"><span class="ni-avatar">${esc(Array.from(item.author||"公")[0])}</span><strong>${esc(item.author||"发布人未知")}</strong><i>·</i>${esc(date(item.createdAt)||"日期未记录")}${scopeLabel(item)?"<i>·</i>"+esc(scopeLabel(item))+"可见":""}</div>
        <div class="ni-prose">${summary?`<div class="ni-summary"><b>摘要</b>${esc(item.summary)}</div>`:""}<p>${esc(item.body||item.summary||"暂无正文")}</p></div>
        <footer class="ni-foot"><dl><div><dt>状态</dt><dd><span class="ni-dot ${item.status==="active"?"active":""}"></span>${esc(statuses[item.status]||item.status)}</dd></div><div><dt>展示时间</dt><dd>${esc(item.alwaysShow===false ? [item.startOn,item.endOn].join(" 至 ") : "长期展示")}</dd></div>
        <div><dt>提醒方式</dt><dd>${esc(channels)}</dd></div>${item.images?`<div><dt>图片</dt><dd>${Number(item.images)} 张</dd></div>`:""}</dl>
        <div class="ni-read-actions"><button data-action="view-template">${["people","image"].includes(item.presentation?.type)?"查看海报":"查看通知卡"}</button>${item.canEdit?`<button data-action="edit">${icon("edit")}编辑公告</button>`:""}${item.canDelete?`<button data-action="delete" class="ni-danger">${icon("trash")}删除</button>`:""}</div></footer>`;
    }
    async function select(id) {
      const ticket = ++revision; detail = null; selected = id || "";
      const listFocused=rows.contains(document.activeElement);
      drawRows(filtered());
      if(listFocused) rows.querySelector('[aria-current="true"]')?.focus({preventScroll:true});
      reader.scrollTop=0;
      if (!id) {reader.innerHTML=empty("暂无可阅读的公告"); return;}
      reader.innerHTML=empty("正在读取公告…");
      try {
        const result=await api("/api/notices/"+encodeURIComponent(id));
        if(ticket!==revision || signal.aborted) return;
        detail=result.item; drawReader(detail);
      } catch (error) { if(ticket===revision && !signal.aborted) reader.innerHTML=empty(error.message,'<button data-action="retry-detail">重试</button>'); }
    }
    function refreshView(preferred=selected) {
      const list=filtered(), id=list.some(i=>i.id===preferred)?preferred:list[0]?.id;
      if (id && id===detail?.id) {drawRows(list); drawReader(detail);} else select(id);
    }
    async function load(preferred) {
      const result=await api("/api/notices");
      items=result.items || []; canCreate=result.canCreate===true; publishScope=result.publishScope||"";
      $("[data-action=create]").hidden=!canCreate;
      $("[data-count]").textContent=`共 ${items.length} 条公告 · ${items.filter(i=>i.level==="important").length} 条重要公告`;
      detail=null; refreshView(preferred);
    }
    function resetFilters() {
      $(".ni-search input").value=""; $("[data-category]").value="all"; $("[data-status]").value="all";
      onlyImportant=false; $("[data-action=important]").setAttribute("aria-pressed","false");
    }
    function showDialog(title, body, footer) {
      $("[data-modal]").innerHTML=`<div class="ni-modal-head"><h2 id="ni-dialog-title">${esc(title)}</h2><button data-action="close" aria-label="关闭">${icon("close")}</button></div>${body}${footer||""}`;
      dialog.setAttribute("aria-labelledby","ni-dialog-title"); if (!dialog.open) dialog.showModal();
    }
    function closeDialog() {
      if (saving || (dirty && !window.confirm("放弃尚未保存的修改？"))) return;
      dialog.close(); dirty=false; editing=null;
    }
    function editor(item) {
      editing=item||null; dirty=false;
      const row=item||{category:$("[data-category]").value==="all"?"general":$("[data-category]").value,level:"normal",banner:true};
      const range=row.alwaysShow===false, scope=item?scopeLabel(item):publishScope;
      showDialog(item?"编辑公告":"发布公告",`<form class="ni-form" id="ni-editor">
        ${scope?`<p class="ni-scope">${icon("users")}发布范围<strong>${esc(scope)}</strong></p>`:""}
        <div data-template-fields></div><label>公告标题<input name="title" required value="${esc(row.title)}" placeholder="填写公告标题" autofocus></label>
        <div class="ni-pair"><label>分类<select name="category">${options(categories,row.category)}</select></label><label>重要程度<select name="level">${options({normal:"普通",important:"重要"},row.level)}</select></label></div>
        <label>摘要 <small>选填</small><input name="summary" value="${esc(row.summary)}" placeholder="用一句话概括公告"></label>
        <label>正文<textarea name="body" rows="5" placeholder="填写公告内容">${esc(row.body)}</textarea></label>
        <div class="ni-pair"><label>展示时间<select name="duration">${options({always:"长期展示",range:"指定日期"},range?"range":"always")}</select></label>
        <fieldset><legend>提醒方式</legend><label><input type="checkbox" name="banner" ${row.banner?"checked":""}>首页公告栏</label><label><input type="checkbox" name="homePopup" ${row.homePopup?"checked":""}>首页弹窗</label><label><input type="checkbox" name="popup" ${row.popup?"checked":""}>登录弹窗</label><label><input type="checkbox" name="publishPopup" ${row.publishPopup?"checked":""} ${item?"disabled":""}>发布时弹窗</label></fieldset></div>
        <div class="ni-pair" data-dates ${range?"":"hidden"}><label>开始日期<input type="date" name="startOn" value="${esc(row.startOn)}"></label><label>结束日期<input type="date" name="endOn" value="${esc(row.endOn)}"></label></div></form>`,
        `<div class="ni-modal-foot"><button type="button" data-action="preview-template">预览弹窗</button><span role="alert" data-error></span><button data-action="close">取消</button><button class="ni-primary" type="submit" form="ni-editor">${item?"保存修改":"发布公告"}</button></div>`);
      readPresentation=window.XmNoticeTemplateEditor.attach($("#ni-editor"),item);
      adjustDates();
    }
    function adjustDates() {
      const form=$("#ni-editor"), f=form.elements, range=f.duration.value==="range";
      $("[data-dates]").hidden=!range; f.startOn.required=f.endOn.required=range;
      f.endOn.min=range?f.startOn.value:"";
    }
    function setBusy(value) {
      saving=value; dialog.querySelectorAll("button").forEach(b=>b.disabled=value);
    }
    async function write(method, path, body) {
      if (saving) return;
      setBusy(true);
      try {
        const result=await api(path,method,body);
        if(signal.aborted)return;
        dirty=false; editing=null; dialog.close();
        if(method==="POST")resetFilters();
        toast(method==="DELETE"?"公告已删除":method==="POST"?"公告已发布":"修改已保存");
        await load(result.item?.id);
      } catch(error) { if(!signal.aborted) { if(dialog.open) $("[data-error]").textContent=error.message; else toast(error.message); } }
      finally {if(!signal.aborted)setBusy(false);}
    }
    async function rank() {
      showDialog("龙虎榜",'<div class="ni-ranks">正在读取排名…</div>');
      try {
        const data=await api("/api/people/org/board"), host=$(".ni-ranks");
        if(!host || !dialog.open)return;
        function table(title, cols, values) {
          return `<h3>${title}</h3><table><thead><tr>${cols.map(c=>"<th>"+c[1]+"</th>").join("")}</tr></thead><tbody>${values.map(row=>"<tr>"+cols.map(c=>"<td>"+esc(row[c[0]])+"</td>").join("")+"</tr>").join("")||`<tr><td colspan="${cols.length}">暂无排名</td></tr>`}</tbody></table>`;
        }
        host.innerHTML=table("人员排名",[["rank","名次"],["name","店铺所属人员"],["operating","在营"],["idle","闲置"],["stores","合计"]],data.people||[])+table("团队排名",[["rank","名次"],["name","团队"],["stores","店铺"],["people","人数"]],data.teams||[]);
      } catch(error){ if($(".ni-ranks"))$(".ni-ranks").textContent=error.message; }
    }
    root.addEventListener("click",async event=>{
      const row=event.target.closest("[data-id]");
      if(row && rows.contains(row)){ $(".ni-inbox").classList.add("ni-reading"); select(row.dataset.id); return; }
      const action=event.target.closest("[data-action]")?.dataset.action;
      if (["create","edit","view-template"].includes(action) && !window.XmNoticeTemplateEditor) {
        try {
          if (!document.querySelector('link[href="/shared/notice-templates.css"]')) {
            const css=document.createElement("link");css.rel="stylesheet";css.href="/shared/notice-templates.css";document.head.append(css);
          }
          await Promise.all([import("/shared/notice-templates.js"),import("/shared/notice-template-editor.js")]);
        } catch { toast("公告模板加载失败，请重试");return; }
        if(signal.aborted)return;
      }
      if (action==="list") $(".ni-inbox").classList.remove("ni-reading");
      if (action==="important"){onlyImportant=!onlyImportant; $("[data-action=important]").setAttribute("aria-pressed",String(onlyImportant));refreshView();}
      if (action==="reset"){resetFilters();refreshView();}
      if (action==="retry")start();
      if (action==="retry-detail")select(selected);
      if (action==="rank")rank();
      if (action==="prev" || action==="next"){const list=filtered(),i=list.findIndex(r=>r.id===selected); if(list[i+(action==="next"?1:-1)])select(list[i+(action==="next"?1:-1)].id);}
      if (action==="create" && canCreate)editor(null);
      if (action==="edit" && detail?.canEdit)editor(detail);
      if (action==="view-template" && detail) window.XmNoticeTemplates.show(detail);
      if (action==="preview-template") {
        const f=$("#ni-editor").elements;
        try {
          const presentation=readPresentation(true);
          window.XmNoticeTemplates.show({presentation,title:f.title.value,body:f.body.value,summary:f.summary.value,level:f.level.value,
            author:editing?.author||window.__xmBootUser?.username,audience:editing?.audience||(publishScope==="全员"?"company":"team")},{preview:true,onLayout:layout=>{const radio=Array.from(f.noticeLayout).find(input=>input.value===layout);radio?.click();}});
          $("[data-error]").textContent="";
        } catch(error){$("[data-error]").textContent=error.message;}
      }
      if (action==="close")closeDialog();
      if (action==="delete" && detail?.canDelete) {
        editing=detail; showDialog("删除公告",`<p class="ni-confirm">确认删除《${esc(detail.title)}》？删除后，读者将无法再查看这条公告。</p>`,'<div class="ni-modal-foot"><span data-error role="alert"></span><button data-action="close" autofocus>取消</button><button class="ni-destructive" data-action="confirm-delete">确认删除</button></div>');
      }
      if(action==="confirm-delete" && editing?.canDelete)write("DELETE","/api/notices/"+encodeURIComponent(editing.id));
    },{signal});
    // The organization page delegates wheel gestures to its outer scroll pane.
    root.addEventListener("wheel",event=>{
      const pane=event.target.closest(".ni-rows,.ni-reader,.ni-form,.ni-ranks,textarea");
      if(dialog.open || (pane && pane.scrollHeight>pane.clientHeight+1)) event.stopPropagation();
    },{passive:true,signal});
    rows.addEventListener("keydown",event=>{
      if(!["ArrowUp","ArrowDown"].includes(event.key))return;
      event.preventDefault();
      const list=filtered(), index=list.findIndex(item=>item.id===selected);
      const next=list[index+(event.key==="ArrowDown"?1:-1)];
      if(next){select(next.id);rows.querySelector('[aria-current="true"]')?.scrollIntoView({block:"nearest"});}
    },{signal});
    root.addEventListener("input",event=>{if(event.target.matches("input[type=search]"))refreshView();if(event.target.closest("#ni-editor"))dirty=true;},{signal});
    root.addEventListener("change",event=>{if(event.target.matches("[data-category],[data-status]"))refreshView();if(event.target.closest("#ni-editor")){dirty=true;adjustDates();}},{signal});
    dialog.addEventListener("cancel",event=>{event.preventDefault();closeDialog();},{signal});
    root.addEventListener("submit",event=>{
      if(event.target.id!=="ni-editor")return; event.preventDefault();
      const form=event.target,f=form.elements, data=Object.fromEntries(new FormData(form));
      if(!data.title.trim()){f.title.setCustomValidity("请填写公告标题");f.title.reportValidity();f.title.setCustomValidity("");return;}
      const alwaysShow=data.duration==="always";
      const body={title:data.title,summary:data.summary,body:data.body,level:data.level,category:data.category,alwaysShow,
        startOn:alwaysShow?"":data.startOn,endOn:alwaysShow?"":data.endOn,banner:f.banner.checked,popup:f.popup.checked,publishPopup:f.publishPopup.checked,status:editing?.status||"active"};
      body.homePopup=f.homePopup.checked;
      try {body.presentation=readPresentation();} catch(error){$("[data-error]").textContent=error.message;return;}
      write(editing?"PUT":"POST",editing?"/api/notices/"+encodeURIComponent(editing.id):"/api/notices",body);
    },{signal});
    function start(){load().catch(error=>{if(!signal.aborted){rows.innerHTML=empty(error.message,'<button data-action="retry">重新加载</button>');$("[data-count]").textContent="加载失败";}});}
    window.addEventListener("xm:notice-published", () => { if (!saving) start(); }, {signal});
    start();
    return ()=>{events.abort();clearTimeout(toastTimer);if(dialog.open)dialog.close();root.replaceChildren();};
  }
  window.XmModules=window.XmModules||{};
  window.XmModules["/notices"]={mount};
})();
