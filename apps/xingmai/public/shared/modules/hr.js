!function(){var t=[{id:"attendance",label: "数据看板"},{id:"overtime",label: "奋斗时长"},{id:"recruit",label: "招聘管理"},{id:"staff",label: "员工管理"},{id:"clock",label: "考勤管理"},{id:"org",label: "组织架构"}],e=["男","女"];function a(t){return String(null==t?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function r(){var t=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date),e={};return t.forEach((function(t){e[t.type]=t.value})),e.year+"-"+e.month+"-"+e.day}function n(t,e){return t.map((function(t){return'<option value="'+a(t)+'"'+(t===e?"selected":"")+">"+a(t)+"</option>"})).join("")}function o(t,e){var a=e||{},r={Accept:"application/json"};return a.body&&(r["Content-Type"]="application/json"),fetch(t,{method:a.method||"GET",credentials:"same-origin",headers:r,body:a.body?JSON.stringify(a.body):void 0}).then((function(t){return t.json().catch((function(){return{}})).then((function(e){if(!t.ok||!1===e.ok){var a=new Error(e&&e.error||"读取失败");throw a.status=t.status,a}return e||{}}))}))}function l(t,e){return'<div class="hr-card hr-table-wrap" data-list><table class="hr-table"><thead><tr>'+t.map((function(t){return"<th>"+a(t)+"</th>"})).join("")+"</tr></thead><tbody>"+e+"</tbody></table></div>"}function d(t,e){return'<tr><td colspan="'+t+'"><div class="hr-empty">'+a(e)+"</div></td></tr>"}function s(t,e,r){return'<label class="hr-field '+(r||"")+'">'+a(t)+e+"</label>"}function c(t,e,a){var r=t.querySelector("[data-list]");r&&(r.outerHTML=l(e,a))}function u(t,e,a){if(!a&&(e==="已保存"||e==="已调整部门")&&window.XmSaveFeedback)window.XmSaveFeedback.saved();var r=t.querySelector("[data-msg]");r&&(r.textContent=e||"",r.classList.toggle("is-error",!!a))}function p(t,r,o,i){stopOrgConnections(t);stopRecruitTrend(t);var c;a("钉钉是来源，这里只显示已经拉下来的记录。没有就空着。"),a(o),t.querySelector("[data-dashboard-controls]").innerHTML="attendance"===r?dashboardControlsMarkup():"",c="attendance"===r?dashboardMarkup():"overtime"===r?effortMarkup(o):"recruit"===r?recruitMarkup(i):"clock"===r?'<section class="hr-panel hr-home hr-clock"><div class="hr-home-head"><div><h2>考勤管理</h2><p>查看近期出勤、待处理事项和已留档的请假记录。</p></div><span class="hr-link hr-clock-head"><select disabled><option>甄选</option></select><button type="button" class="hr-primary" data-act="clock-export">导出报表</button></span></div><div data-clock></div><p class="hr-msg" data-msg></p></section>':"pay"===r?'<section class="hr-panel"><div class="hr-toolbar"><span>薪酬金额还没有录入，这里不显示工资。绩效先用本月已留档的奋斗时长。</span><label class="hr-month">月份<input type="month" data-month value="'+a(o)+'" /></label></div><div class="hr-stats" data-pay-kpis></div><section class="hr-card hr-board-card" data-pay-teams></section><p class="hr-msg" data-msg></p></section>':"train"===r?'<section class="hr-panel"><div class="hr-card hr-board-card"><h3>培训发展</h3><div class="hr-empty">培训记录还没有录入。</div></div></section>':"org"===r?'<section class="hr-panel hr-home"><div class="hr-home-head"><div><h2>组织架构</h2><p>罗成管理运营部、技术部、人事部。其他部门在甄选打卡。编制和职级还没有录入。</p></div><span class="hr-link"><button type="button" class="hr-mini" data-act="staff-pick">导入</button><input type="file" accept=".csv,text/csv" data-staff-file hidden /><button type="button" class="hr-mini" data-act="org-export">导出</button><button type="button" class="hr-primary" data-act="org-new">新建部门</button></span></div><div data-org></div><p class="hr-msg" data-msg></p></section>':'<section class="hr-panel hr-home hr-staff"><div class="hr-home-head"><div><h2>员工管理</h2><p>管理入职、在职和离职。</p></div><span class="hr-link"><button type="button" class="hr-mini" data-act="staff-pick">批量导入</button><input type="file" accept=".xlsx,.csv" data-staff-file hidden /><button type="button" class="hr-mini" data-act="staff-template">下载模板</button><button type="button" class="hr-mini" data-act="staff-sync">从打卡带入</button><button type="button" class="hr-primary" data-act="staff-new">新增员工</button></span></div><div data-staff></div>'+staffFormMarkup()+'<p class="hr-msg" data-msg></p></section>',t.querySelector(".hr-body").innerHTML=c}function f(t){var e={staff:'<circle cx="8" cy="5.2" r="2.1"/><path d="M3.2 13.2c.6-2.3 2.4-3.4 4.8-3.4s4.2 1.1 4.8 3.4"/>',hired:'<path d="M8 3.2v6M5.6 7.2 8 9.6l2.4-2.4M3.4 12.8h9.2"/>',left:'<path d="M8 9.6V3.6M5.6 5.6 8 3.2l2.4 2.4M3.4 12.8h9.2"/>',lunch:'<path d="M3.8 7.2h8.4v1.3a4.2 4.2 0 0 1-8.4 0zM6.2 4.6V7M8 3.8V7M9.8 4.6V7"/>',cake:'<path d="M3.5 12.6h9V8h-9zM8 4.2v3.6M6.6 5.1c.4.7 2.4.7 2.8 0"/>'};return'<svg viewBox="0 0 16 16" aria-hidden="true">'+(e[t]||e.staff)+"</svg>"}function h(t){var e=Number(t)||0;return(e>0?"+":"")+e}function m(t){var n=window.XmUI,o={staff:"users",hired:"check",left:"close",lunch:"file",cake:"award"},i={staff:"blue",hired:"green",left:"orange",lunch:"orange",cake:"purple"};return n.StatCard({label:t.label,value:String(null==t.value?0:t.value),unit:t.unit||"",note:t.hint||"",trend:t.good?"up":"",tone:t.tone||i[t.icon]||"blue",icon:o[t.icon]||"chart"})}function g(t,e){var r=t||[];if(!r.length)return'<div class="hr-empty">这个范围还没有数据</div>';var n=r.map((function(t){return Number(t[e])||0})),o=Math.max.apply(null,n.concat([1])),i=n.map((function(t,e){return[1===n.length?32:32+e/(n.length-1)*600,198-t/o*182]})),l=i.map((function(t){return t[0].toFixed(1)+","+t[1].toFixed(1)})).join(" "),d=i[i.length-1],s=r[r.length-1],c="rate"===e?s.rate+"%":String(s[e]||0),u=i[0][0].toFixed(1)+",198 "+l+" "+d[0].toFixed(1)+",198",p=[0,.5,1].map((function(t){var e=(198-182*t).toFixed(1),a=0===t?"0":1===t?String(Math.round(o)):"";return'<line x1="32" y1="'+e+'" x2="632" y2="'+e+'" stroke="#eef2f6"/>'+(a?'<text x="2" y="'+(Number(e)+4)+'" font-size="11" fill="#98a2b3">'+a+"</text>":"")})).join(""),f=Math.max(32,Math.min(540,d[0]-48)),h=Math.max(2,d[1]-40);return'<svg class="hr-line" viewBox="0 0 640 220" role="img">'+p+'<polygon points="'+u+'" fill="rgba(47,107,255,.14)"/><polyline points="'+l+'" fill="none" stroke="#2f6bff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="'+d[0].toFixed(1)+'" cy="'+d[1].toFixed(1)+'" r="4" fill="#fff" stroke="#2f6bff" stroke-width="2"/><rect x="'+f.toFixed(1)+'" y="'+h.toFixed(1)+'" width="92" height="30" rx="8" fill="#fff" stroke="#e7edf5"/><text x="'+(f+8).toFixed(1)+'" y="'+(h+13).toFixed(1)+'" font-size="11" fill="#98a2b3">'+a(String(s.date||"").slice(5))+'</text><text x="'+(f+8).toFixed(1)+'" y="'+(h+25).toFixed(1)+'" font-size="12" font-weight="700" fill="#2f6bff">'+a(c)+'</text><text x="32" y="216" font-size="11" fill="#98a2b3">'+a(String(r[0].date||"").slice(5))+'</text><text x="632" y="216" text-anchor="end" font-size="11" fill="#98a2b3">'+a(String(s.date||"").slice(5))+"</text></svg>"}var b=["#2f6bff","#22c55e","#f5a524","#8b5cf6","#22c3ee","#f43f8a","#94a3b8"];function v(t,e){var r=t.reduce((function(t,e){return t+(Number(e.count)||0)}),0)||1,n=2*Math.PI*52,o=0;return'<svg class="hr-donut" viewBox="0 0 140 140">'+t.map((function(t,e){var a=(Number(t.count)||0)/r*n,i='<circle cx="70" cy="70" r="52" fill="none" stroke="'+(t.color||b[e%b.length])+'" stroke-width="16" stroke-linecap="butt" stroke-dasharray="'+a.toFixed(2)+" "+(n-a).toFixed(2)+'" stroke-dashoffset="'+(-o).toFixed(2)+'" transform="rotate(-90 70 70)"/>';return o+=a,i})).join("")+'<text x="70" y="66" text-anchor="middle" font-size="12" fill="#98a2b3">'+a(e.label)+'</text><text x="70" y="90" text-anchor="middle" font-size="26" font-weight="700" fill="#1d2939">'+a(e.value)+"</text></svg>"}function x(t){var e=t.reduce((function(t,e){return t+(Number(e.count)||0)}),0)||1;return'<ul class="hr-legend">'+t.map((function(t,r){var n=null!=t.ratio?t.ratio:Math.round((Number(t.count)||0)/e*1e3)/10;return'<li><i class="hr-dot" style="background:'+(t.color||b[r%b.length])+'"></i><span>'+a(t.name||t.label)+"</span><b>"+a(t.count||0)+"</b><em>"+a(n)+"%</em></li>"})).join("")+"</ul>"}
  function hrHeaderMarkup() {
    return `
      <header class="hr-dashboard-head">
        <div class="hr-dashboard-title">
          <span class="hr-dashboard-eyebrow">WORKFORCE OVERVIEW</span>
          <h1>人事数据看板</h1>
          <p class="hr-dashboard-subtitle">管理招聘、员工档案和考勤，查看奋斗时长及组织架构</p>
        </div>
        <div data-dashboard-controls></div>
      </header>`;
  }

  function dashboardControlsMarkup() {
    return `
        <p class="hr-msg" data-msg role="status"></p>
        <label class="hr-dashboard-range">
          <span class="xm-ui-sr-only">看板日期范围</span>
          <select data-range>
            <option value="7">近7天</option>
            <option value="30" selected>近30天</option>
            <option value="month">本月</option>
            <option value="year">今年</option>
          </select>
          <span data-range-text></span>
        </label>`;
  }

  function dashboardMarkup() {
    return `
      <section class="hr-dashboard" data-home>
        <div class="hr-dashboard-context">
          <div class="hr-dashboard-context-copy">
            <span class="hr-dashboard-context-label">当前视角</span>
            <strong data-context-title>全员概览</strong>
            <span data-context-meta>覆盖全部在职人员</span>
          </div>
          <div class="hr-dashboard-filters" role="group" aria-label="部门筛选">
            <span>部门</span>
            <div data-dept-filters></div>
            <button type="button" class="hr-dashboard-reset" data-dashboard-reset hidden>清除筛选</button>
          </div>
        </div>
        <div class="hr-dashboard-kpis" data-home-kpis></div>
        <div class="hr-dashboard-grid">
          <div class="hr-dashboard-slot" data-trend-card></div>
          <div class="hr-dashboard-slot" data-structure></div>
          <div class="hr-dashboard-slot" data-todos></div>
          <div class="hr-dashboard-slot" data-teams></div>
          <div class="hr-dashboard-slot" data-demographics></div>
          <div class="hr-dashboard-slot" data-moves></div>
          <div class="hr-dashboard-slot" data-recruit-progress></div>
        </div>
        <dialog class="hr-dashboard-dialog" aria-labelledby="hr-dashboard-dialog-title">
          <header>
            <h2 id="hr-dashboard-dialog-title"></h2>
            <form method="dialog"><button type="submit" aria-label="关闭">×</button></form>
          </header>
          <div data-dashboard-dialog-body></div>
        </dialog>
      </section>`;
  }

  const dashboardTrends = { active: "在职人数", hired: "入职人数", left: "离职人数", rate: "离职率" };
  const dashboardColors = ["#3478f6", "#19a77c", "#e69327", "#8a65e5", "#23a8cb", "#e96698", "#8b9bb2"];

  function dashboardChart(series, metric, { label = dashboardTrends[metric], calendar = false } = {}) {
    if (!series.length) return '<p class="hr-dashboard-empty">这个范围还没有数据</p>';
    const values = series.map((row) => calendar && row[metric] == null ? null : Number(row[metric]) || 0);
    const maximum = Math.max(1, ...values);
    const scale = 10 ** Math.floor(Math.log10(maximum));
    const step = Math.max(1, Math.ceil(maximum / 2 / scale) * scale);
    const ceiling = step * 2;
    const unit = metric === "rate" ? "%" : "";
    const lastIndex = values.length - 1;
    const tickIndices = calendar ? Array.from(values.keys()) :
      [...new Set([0, Math.floor(lastIndex / 3), Math.floor(lastIndex * 2 / 3), lastIndex])];
    const position = (index) => lastIndex ? index / lastIndex : 0.5;
    const locations = values.map((value, index) => value === null ? null : {
      x: (position(index) * 1000).toFixed(2), y: (100 - value / ceiling * 100).toFixed(2)
    });
    const latestIndex = values.findLastIndex((value) => value !== null);
    const segments = [];
    locations.forEach((point, index) => {
      if (!point) return;
      if (!locations[index - 1]) segments.push([]);
      segments.at(-1).push(point);
    });
    const lines = segments.filter((segment) => segment.length > 1).map((segment) => {
      const points = segment.map(({ x, y }) => `${x},${y}`).join(" ");
      return `<polygon points="${segment[0].x},100 ${points} ${segment.at(-1).x},100"/><polyline points="${points}" vector-effect="non-scaling-stroke"/>`;
    }).join("");
    const pointText = (index) => String(series[index].date || "").slice(5) + ' · ' + values[index] + unit;
    const accessibleText = calendar ? series.map((row, index) => values[index] === null ? `${row.date.slice(5)} 暂无记录` : `${pointText(index)}人`).join("，") :
      `最新值 ${values[latestIndex]}${unit}`;
    return `
      <div class="hr-dashboard-chart" role="img" aria-label="${a(label)}，${a(accessibleText)}">
        <div class="hr-chart-y" aria-hidden="true"><span>${ceiling}${unit}</span><span>${step}${unit}</span><span>0${unit}</span></div>
        <div class="hr-chart-plot" aria-hidden="true">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
            <path class="hr-chart-lines" d="M0 0H1000 M0 50H1000 M0 100H1000" vector-effect="non-scaling-stroke"/>
            ${lines}
            <g class="hr-chart-points">${locations.map((point, index) => point ?
              `<circle cx="${point.x}" cy="${point.y}" r="7"><title>${a(pointText(index))}</title></circle>` : "").join("")}</g>
          </svg>
          ${locations.map((point, index) => point && (calendar || index === latestIndex) ?
            `<i class="hr-chart-point${index === latestIndex ? " is-latest" : ""}" style="--point-x:${position(index) * 100}%;--point-y:${point.y}%"></i>` : "").join("")}
        </div>
        <div class="hr-chart-x" aria-hidden="true">${tickIndices.map((index) =>
          `<span${calendar ? ` style="--tick-x:${position(index) * 100}%"` : ""}>${a(String(series[index].date || "").slice(5))}</span>`
        ).join("")}</div>
      </div>`;
  }

  function dashboardDemographic(label, bands, emptyText) {
    const legend = bands.map((band, index) => {
      const percent = Math.max(0, Math.min(100, Number(band.ratio) || 0));
      const count = band.count == null ? "" : " " + a(band.count) + "人 ·";
      return '<span style="--band-color:' + dashboardColors[index] + '">' + a(band.label) + count + ' <b>' + percent + '%</b></span>';
    }).join("");
    const bar = bands.map((band, index) => {
      const weight = Math.max(0, Number(band.ratio) || 0);
      return '<i style="flex-grow:' + weight + ';background:' + dashboardColors[index] + '"></i>';
    }).join("");
    return '<div class="hr-demographic"><h3>' + label + '</h3>' +
      (bands.length ? '<div class="hr-demographic-bar" aria-hidden="true">' + bar + '</div><div class="hr-demographic-legend">' + legend + '</div>'
        : '<span class="hr-demographic-empty">' + emptyText + '</span>') + '</div>';
  }

  function dashboardMovementTable(rows, leaving, compact) {
    const columns = [
      { key: "name", label: "姓名" },
      { key: "department", label: "部门" },
      { key: "date", label: leaving ? "离职日期" : "入职日期" }
    ];
    if (!compact) {
      columns.splice(2, 0, { key: "position", label: "岗位" });
      columns.push({ key: "probation", label: "试用期" }, { key: "status", label: "状态", type: "status" });
    }
    return window.XmUI.DataTable({
      columns,
      rows: rows.map((row) => ({
        ...row,
        status: { label: row.status || "", tone: row.status === "试用中" ? "warning" : row.status === "已离职" ? "danger" : "success" }
      }))
    });
  }

  function openDashboardDetail(root, view, target) {
    const dialog = root.querySelector(".hr-dashboard-dialog");
    const title = dialog.querySelector("h2");
    const body = dialog.querySelector("[data-dashboard-dialog-body]");
    if (target === "birthday") {
      const rows = view.kpis?.birthday?.rows || [];
      title.textContent = "本月生日明细";
      body.innerHTML = rows.length ? window.XmUI.DataTable({
        columns: [
          { key: "name", label: "姓名" },
          { key: "department", label: "部门" },
          { key: "date", label: "生日" }
        ],
        rows
      }) : window.XmUI.EmptyState({ title: "本月暂无生日记录" });
    } else if (target === "moves") {
      const leaving = root.getAttribute("data-move") === "left";
      const department = root.getAttribute("data-dept") || "";
      title.textContent = leaving ? "离职明细" : "入职明细";
      const rows = (leaving ? view.leftRows : view.hiredRows) || [];
      body.innerHTML = dashboardMovementTable(department ? rows.filter((row) => row.department === department) : rows, leaving, false);
    } else {
      const todo = (view.todos || [])[Number(target)];
      if (!todo) return;
      title.textContent = todo.title;
      body.innerHTML = '<p>' + a(todo.when) + '</p><ul class="hr-dashboard-names">' +
        (todo.names || []).map((name) => "<li>" + a(name) + "</li>").join("") + "</ul>";
    }
    dialog.showModal();
  }

  function renderDashboardTodos(board, todos) {
    const pending = todos.filter((todo) => todo.names?.length).length;
    const content = '<div class="hr-dashboard-todos">' + todos.map((todo, index) => {
      const label = '<strong>' + a(todo.title) + '</strong><span>' + a(todo.when) + ' · ';
      return todo.names?.length
        ? '<button type="button" data-dashboard-detail="' + index + '">' + label + '查看名单 ›</span></button>'
        : '<div class="hr-dashboard-todo-empty">' + label + a(todo.note || "暂无记录") + '</span></div>';
    }).join("") + '</div>';
    board.querySelector("[data-todos]").innerHTML = window.XmUI.ContentCard({ title: "待办事项（" + pending + "）", content });
  }

  async function refreshDashboard(root, state, ticket) {
    const range = root.querySelector("[data-range]")?.value || "30";
    const cache = state.home || (state.home = {});
    const current = () => state.alive && state.ticket === ticket && state.tab === "attendance";
    let home;
    try {
      home = cache[range] || (cache[range] = await o("/api/hr/home?range=" + encodeURIComponent(range)));
    } catch (error) {
      if (!current()) return;
      if (error.status === 403) {
        document.querySelector('a[href="/hr"]')?.remove();
        root.innerHTML = '<div class="xm-page hr-page xm-ui-scope"><p class="hr-msg is-error">没有智能人事权限</p></div>';
        return;
      }
      u(root, error.message || "读取失败", true);
      return;
    }
    if (!current()) return;

    const monthlyLate = { title: "本月迟到 3 次及以上", when: "本月", note: "读取中…" };
    const view = { ...home, todos: [...(home.todos || []), monthlyLate] };
    state.view = view;
    y(root, view);

    try {
      const data = await loadClockMonth(state, r().slice(0, 7));
      if (!current()) return;
      if (data.leavesUnavailable || data.staffUnavailable || data.trendUnavailable) {
        monthlyLate.note = "读取失败，请刷新数据";
      } else {
        const { month, monthlyLatePeople } = clockView(root, data);
        monthlyLate.title += " · " + monthlyLatePeople.length + " 人";
        monthlyLate.when = month;
        monthlyLate.names = sortClockPendingPeople(monthlyLatePeople).map(({ name, dept, lateCount }) =>
          [name || "未命名", dept, lateCount + " 次"].filter(Boolean).join(" · "));
        delete monthlyLate.note;
      }
    } catch {
      if (!current()) return;
      monthlyLate.note = "读取失败，请刷新数据";
    }
    const board = root.querySelector("[data-home]");
    const focusedTodo = board.querySelector("[data-todos] button:focus")?.getAttribute("data-dashboard-detail");
    renderDashboardTodos(board, view.todos);
    if (focusedTodo != null) board.querySelector('[data-todos] button[data-dashboard-detail="' + focusedTodo + '"]')?.focus({ preventScroll: true });
  }

  function y(root, view) {
    const board = root.querySelector("[data-home]");
    if (!board) return;

    const ui = window.XmUI;
    const card = (slot, title, content) => {
      board.querySelector(slot).innerHTML = ui.ContentCard({ title, content });
    };
    const empty = (title) => ui.EmptyState({ title });
    const range = view.range || {};
    root.querySelector("[data-range-text]").textContent = range.start && range.end ? range.start + " 至 " + range.end : "";
    const selectedDepartment = root.getAttribute("data-dept") || "";
    const departments = (view.departments || []).map((dept, index) => ({ ...dept, color: dashboardColors[index] }));
    const filterableDepartments = departments.filter((dept) => !["其他", "未分部门"].includes(dept.name));
    const selectedDeptRow = departments.find((dept) => dept.name === selectedDepartment);
    board.querySelector("[data-context-title]").textContent = selectedDepartment || "全员概览";
    board.querySelector("[data-context-meta]").textContent = selectedDeptRow
      ? "聚焦 " + selectedDeptRow.count + " 名在职人员 · 点击部门可切换"
      : "覆盖全部在职人员 · 点击部门可切换";
    const filters = board.querySelector("[data-dept-filters]");
    filters.closest(".hr-dashboard-filters").hidden = filterableDepartments.length <= 1;
    filters.innerHTML = ['<button type="button" data-dept-filter="" aria-pressed="' + (!selectedDepartment) + '">全部</button>']
      .concat(filterableDepartments.map((dept) => '<button type="button" data-dept-filter="' + a(dept.name) + '" aria-pressed="' + (dept.name === selectedDepartment) + '">' + a(dept.name) + '</button>'))
      .join("");
    const reset = board.querySelector("[data-dashboard-reset]");
    reset.hidden = !selectedDepartment;

    const { active = {}, hired = {}, left = {}, lunch = {}, birthday = {} } = view.kpis || {};
    const monthlyChange = (entry) => "较上月 " + h(entry.delta) + " 人 · " + h(entry.percent) + "%";
    board.querySelector("[data-home-kpis]").innerHTML = [
      { icon: "staff", label: "甄选在职人数", value: active.value, hint: monthlyChange(active), good: active.delta > 0 },
      { icon: "hired", label: "本月入职", value: hired.value, hint: monthlyChange(hired), good: hired.delta > 0 },
      { icon: "left", label: "本月离职", value: left.value, hint: "离职率 " + (left.rate || 0) + "% · 较上月 " + h(left.rateDelta) + " 个百分点", good: left.rateDelta < 0 },
      { icon: "lunch", label: "今天午餐人数", value: lunch.value, hint: "较昨日 " + h(lunch.delta) + " 人" },
      { icon: "cake", label: "本月生日", value: birthday.value, hint: (birthday.next ? "最近 " + birthday.next.name + " " + birthday.next.date : "暂无即将到来的生日") + " · 查看明细 ›" }
    ].map((item) => {
      const markup = m({ ...item, unit: "人" });
      return item.icon === "cake"
        ? '<div class="hr-dashboard-kpi-detail">' + markup + '<button type="button" data-dashboard-detail="birthday" aria-haspopup="dialog" aria-label="查看本月生日明细"></button></div>'
        : markup;
    }).join("");

    const metric = root.getAttribute("data-trend") || "active";
    const series = view.series || [];
    const latest = series[series.length - 1];
    const trendButtons = Object.entries(dashboardTrends).map(([key, label]) =>
      '<button type="button" data-trend="' + key + '" aria-pressed="' + (metric === key) + '">' + label + '</button>'
    ).join("");
    card("[data-trend-card]", "人员情况趋势",
      '<div class="hr-dashboard-chart-head"><div class="hr-dashboard-segment" role="group" aria-label="趋势指标">' + trendButtons + '</div>' +
      (latest ? '<span class="hr-chart-latest">' + a(latest.date) + ' <b>' + a(latest[metric] || 0) + (metric === "rate" ? "%" : "") + '</b></span>' : "") +
      '</div>' + dashboardChart(series, metric));

    const departmentLegend = departments.map((dept) => filterableDepartments.includes(dept) ? '<button type="button" data-dept-filter="' + a(dept.name) + '" aria-pressed="' + (dept.name === selectedDepartment) + '"><i class="hr-dept-dot" style="background:' + dept.color + '"></i><span>' + a(dept.name) + '</span><b>' + a(dept.count) + '</b><em>' + a(dept.ratio) + '%</em></button>' : '<div class="hr-dept-static"><i class="hr-dept-dot" style="background:' + dept.color + '"></i><span>' + a(dept.name) + '</span><b>' + a(dept.count) + '</b><em>' + a(dept.ratio) + '%</em></div>').join("");
    const departmentDonut = selectedDeptRow ? [selectedDeptRow] : departments;
    card("[data-structure]", "部门人员分布", departments.length ?
      '<div class="hr-donut-wrap">' + v(departmentDonut, { label: selectedDeptRow ? selectedDeptRow.name : "在职人数", value: selectedDeptRow ? selectedDeptRow.count : active.value || 0 }) + '<div class="hr-dept-legend">' + departmentLegend + '</div></div>'
      : empty("还没有在职人员"));

    renderDashboardTodos(board, view.todos || []);

    const teams = view.teams || [];
    const teamMax = Math.max(1, ...teams.map((team) => Number(team.value) || 0));
    card("[data-teams]", view.teamMetric === "在职人数" ? "团队在职人数" : "团队奋斗平均时长", teams.length ?
      '<ol class="hr-dashboard-ranks">' + teams.map((team, index) =>
        '<li><span class="hr-dashboard-rank-number">' + (index + 1) + '</span><div><span title="' + a(team.name) + '">' + a(team.name) +
        '</span><div class="hr-rank-track"><i style="width:' + Math.max(0, (Number(team.value) || 0) / teamMax * 100) + '%"></i></div></div><b>' +
        a(team.value) + ' <small>' + a(team.unit || "") + '</small></b></li>'
      ).join("") + '</ol>' : empty("还没有团队数据"));

    const { male = 0, female = 0 } = view.gender || {};
    const genderTotal = Number(male) + Number(female);
    const genderBands = genderTotal ? [
      { label: "男", count: male, ratio: Math.round(male / genderTotal * 1000) / 10 },
      { label: "女", count: female, ratio: Math.round(female / genderTotal * 1000) / 10 }
    ] : [];
    card("[data-demographics]", "员工画像",
      '<div class="hr-demographics">' +
      dashboardDemographic("性别结构", genderBands, "花名册未填写性别") +
      dashboardDemographic("年龄结构", view.ageReady ? view.ages || [] : [], "花名册未填写生日") +
      dashboardDemographic("司龄结构", view.tenureReady ? view.tenures || [] : [], "花名册未填写入职日期") + '</div>');

    const leaving = root.getAttribute("data-move") === "left";
    const hiredRows = view.hiredRows || [];
    const leftRows = view.leftRows || [];
    const filterRows = (rows) => selectedDepartment ? rows.filter((row) => row.department === selectedDepartment) : rows;
    const filteredHiredRows = filterRows(hiredRows);
    const filteredLeftRows = filterRows(leftRows);
    const moves = leaving ? filteredLeftRows : filteredHiredRows;
    card("[data-moves]", "入离职明细",
      '<div class="hr-dashboard-move-head"><div class="hr-dashboard-segment" role="group" aria-label="人员变动类型">' +
      '<button type="button" data-move="hired" aria-pressed="' + !leaving + '">入职 ' + filteredHiredRows.length + '</button>' +
      '<button type="button" data-move="left" aria-pressed="' + leaving + '">离职 ' + filteredLeftRows.length + '</button></div>' +
      (moves.length ? '<button class="hr-dashboard-detail-link" type="button" data-dashboard-detail="moves">查看明细 ›</button>' : "") + '</div>' +
      (moves.length ? dashboardMovementTable(moves.slice(0, 3), leaving, true) : empty(leaving ? "这个范围没有离职" : "这个范围没有入职")));

    const recruit = view.recruit || {};
    const rate = Math.max(0, Math.min(100, Number(recruit.rate) || 0));
    card("[data-recruit-progress]", "招聘进度",
      '<div class="hr-dashboard-recruit"><div class="hr-dashboard-recruit-kpis">' +
      [["本月登记", recruit.registered || 0], ["已录用", recruit.done || 0], ["录用率", rate + "%"]].map(([label, value]) =>
        '<div><span>' + label + '</span><b>' + a(value) + '</b></div>'
      ).join("") + '</div><div class="hr-dashboard-meter" aria-hidden="true"><i style="width:' + rate + '%"></i></div>' +
      '<ol class="hr-dashboard-funnel">' + (recruit.steps || []).map((stage) =>
        '<li><span>' + a(stage.label) + '</span><b>' + a(stage.count || 0) + '</b></li>'
      ).join("") + '</ol></div>');
    u(root, "", false);
  }
  function handleDashboardAction(root, view, target) {
    const button = target.closest('[data-home] button');
    if (!button || !root.contains(button)) return false;
    for (const key of ['data-trend', 'data-move']) {
      if (!button.hasAttribute(key)) continue;
      const value = button.getAttribute(key);
      const restoreFocus = document.activeElement === button;
      root.setAttribute(key, value);
      y(root, view);
      if (restoreFocus) root.querySelector('button[' + key + '="' + value + '"]').focus({ preventScroll: true });
      return true;
    }
    if (button.hasAttribute('data-dept-filter')) {
      root.setAttribute('data-dept', button.getAttribute('data-dept-filter') || '');
      y(root, view);
      return true;
    }
    if (button.hasAttribute('data-dashboard-reset')) {
      root.removeAttribute('data-dept');
      y(root, view);
      return true;
    }
    if (button.hasAttribute('data-dashboard-detail')) {
      openDashboardDetail(root, view, button.getAttribute('data-dashboard-detail'));
      return true;
    }
    return false;
  }
function formatEffortHours(value, divisor = 1) {
  if (value == null || value === "") return "";
  const hours = Number(value);
  if (!Number.isFinite(hours)) return "";
  const roundedMinutes = Math.round(Math.round(hours * 60) / divisor);
  const minutes = Math.abs(roundedMinutes);
  const sign = roundedMinutes < 0 ? "-" : "";
  return sign + Math.floor(minutes / 60) + "." + String(minutes % 60).padStart(2, "0");
}

function formatEffortAverage(hours, headcount, savedAverage) {
  return headcount > 0 ? formatEffortHours(hours, headcount) : formatEffortHours(savedAverage);
}
function k(t){return(t.days||[]).map((function(t){return"<tr><td>"+a(t.date)+"</td><td>"+a(String(t.offAt||"").slice(11,16))+"</td><td>"+formatEffortHours(t.hours)+"</td></tr>"})).join("")}
function effortMarkup(month) {
  return `
    <section class="hr-panel hr-effort">
      <header class="hr-effort-hero">
        <div class="hr-effort-hero-top">
          <div>
            <h1>奋斗时长</h1>
            <p>运营部门 · 统计 18:00 后的下班打卡 · 时长格式为小时.分钟</p>
          </div>
          <div class="hr-effort-controls">
            <label class="hr-effort-month">
              月份 <input type="month" data-month value="${a(month)}" />
            </label>
            <button type="button" class="hr-effort-download" data-act="download">
              <span class="hr-effort-download-icon" aria-hidden="true"></span>下载表格
            </button>
          </div>
        </div>
        <div class="hr-effort-kpis" data-effort-kpis></div>
      </header>
      <div class="hr-effort-section-head">
        <h2>奋斗排行榜</h2>
        <p class="hr-msg hr-effort-status" data-msg role="status">正在读取奋斗时长…</p>
      </div>
      <div class="hr-effort-boards">
        <section class="hr-effort-board" data-teams data-effort-kind="team" aria-label="各团队平均时长"></section>
        <div class="hr-effort-roles" data-ranks></div>
      </div>
      <details class="hr-effort-more">
        <summary>人员对齐与月度明细</summary>
        <section class="hr-card hr-watch" data-watch></section>
        ${l(["姓名","部门","角色","月累计（时.分）"], d(4,"这个月还没有 18 点后的下班打卡"))}
      </details>
    </section>`;
}

function effortBoardHeader(title, count, unit) {
  return `
    <header class="hr-effort-board-head">
      <span class="hr-effort-board-icon" aria-hidden="true"></span>
      <div><h3>${a(title)}</h3><p>${a(count)} · ${a(unit)}</p></div>
    </header>`;
}

function effortScore(hours, maximum, display = formatEffortHours(hours)) {
  const ratio = maximum > 0 ? Math.max(0, Math.min(100, Math.round((Number(hours) || 0) / maximum * 100))) : 0;
  return `
    <span class="hr-effort-score" style="--effort-score-fill: ${ratio}%">
      <strong>${display}</strong>
      <span class="hr-effort-score-track" aria-hidden="true"></span>
    </span>`;
}

function renderEffortBoards(root, report, openUser) {
  const teams = report.teams || [];
  const teamBoard = root.querySelector("[data-teams]");
  const rankBoards = root.querySelector("[data-ranks]");
  const activeRank = rankBoards?.contains(document.activeElement) ? document.activeElement : null;
  const activeBoard = activeRank?.closest(".hr-effort-board")?.getAttribute("aria-label");
  const activeUser = activeRank?.getAttribute("data-effort");
  const scrollPositions = Array.from(root.querySelectorAll("[data-effort-scroll]"), (body) => body.scrollTop);

  if (teamBoard) {
    const maxAverage = Math.max(0, ...teams.map((team) => Number(team.average) || 0));
    const rows = teams.map((team, index) => `
      <li>
        <div class="hr-effort-row">
          <span class="hr-effort-position">${index + 1}</span>
          <span class="hr-effort-row-label">
            <strong>${a(team.name)}</strong>
            <small title="参与人数 / 存档在册人数">参与 ${a(team.participants)}/${a(team.roster)} 人 · 总计 ${formatEffortHours(team.hours)}</small>
          </span>
          ${effortScore(team.average, maxAverage, formatEffortAverage(team.hours, team.roster, team.average))}
        </div>
      </li>`).join("");
    teamBoard.innerHTML = `
      ${effortBoardHeader("各团队平均时长", teams.length + " 个团队", "人均时长")}
      <div class="hr-effort-board-body" data-effort-scroll tabindex="0" role="region" aria-label="团队排名列表">
        <ol class="hr-effort-list">${rows || '<li class="hr-effort-empty">还没有运营团队</li>'}</ol>
      </div>`;
  }

  if (rankBoards) {
    rankBoards.innerHTML = (report.ranks || []).map((rank) => {
      const people = rank.rows || [];
      const maxHours = Math.max(0, ...people.map((person) => Number(person.hours) || 0));
      const rows = people.map((person, index) => {
        const expanded = openUser === person.userId;
        const detail = expanded ? `
          <div class="hr-table-wrap hr-effort-person-detail">
            <table class="hr-table">
              <thead><tr><th>日期</th><th>下班</th><th>时长（时.分）</th></tr></thead>
              <tbody>${k(person) || d(3,"这个月没有 18 点后的下班")}</tbody>
            </table>
          </div>` : "";
        return `
          <li>
            <button type="button" class="hr-effort-row hr-effort-person" data-effort="${a(person.userId)}" aria-expanded="${expanded}" title="查看打卡明细">
              <span class="hr-effort-position">${index + 1}</span>
              <span class="hr-effort-row-label">
                <strong>${a(person.name || "未命名")}</strong>
                <small>${a(person.department || "")}</small>
              </span>
              ${effortScore(person.hours, maxHours)}
            </button>
            ${detail}
          </li>`;
      }).join("");
      return `
        <section class="hr-effort-board" data-effort-kind="${a(rank.id)}" aria-label="${a(rank.title)}">
          ${effortBoardHeader(rank.title, people.length + " 人", "累计时长")}
          <div class="hr-effort-board-body" data-effort-scroll>
            <ol class="hr-effort-list">${rows || '<li class="hr-effort-empty">这个角色还没有对上的人</li>'}</ol>
          </div>
        </section>`;
    }).join("");
  }

  root.querySelectorAll("[data-effort-scroll]").forEach((body, index) => {
    body.scrollTop = scrollPositions[index] || 0;
  });
  if (activeUser) {
    const button = Array.from(rankBoards.querySelectorAll("button[data-effort]")).find((row) =>
      row.getAttribute("data-effort") === activeUser && row.closest(".hr-effort-board").getAttribute("aria-label") === activeBoard
    );
    button?.focus({ preventScroll: true });
  }
}

function renderEffortSummary(root, report) {
  const summary = root.querySelector("[data-effort-kpis]");
  if (!summary) return;
  const stats = [
    ["当月参与人数", report.participants || 0, "人"],
    ["当前在册人数", report.currentRoster ?? "—", "人"],
    ["本月总时长", formatEffortHours(report.hours || 0), "时.分"],
    ["参与人均时长", formatEffortAverage(report.hours || 0, report.participants, report.average || 0), "时.分"],
    ["当前未对齐", report.unmatched || 0, "人"]
  ];
  summary.innerHTML = stats.map(([label, value, unit]) => `
    <div class="hr-effort-stat">
      <span class="hr-effort-stat-label">${label}</span>
      <span><strong>${a(value)}</strong> <small>${unit}</small></span>
    </div>`).join("");
}
function w(t,e){
  const month = e.month || "";
  if (t.getAttribute("data-effort-rendered-month") !== month) {
    t.setAttribute("data-effort-rendered-month", month);
    t.removeAttribute("data-open");
    t.querySelectorAll("[data-effort-scroll]").forEach((body) => { body.scrollTop = 0; });
  }
  const s=t.getAttribute("data-open")||"";
  renderEffortSummary(t,e);
  renderEffortBoards(t,e,s);
  var f=e.watch||{},h=t.querySelector("[data-watch]"),m=t.getAttribute("data-watch")||"";if(h){var g="";if("人员对不上"===m)g=(f.dingMiss||[]).length?(f.dingMiss||[]).map((function(t){return'<div class="hr-link" data-link><span>'+a(t.name)+" · "+a(t.department)+" · 工号 "+a(t.jobNumber||"空")+'</span><select data-pick-person><option value="">选择组织里的人</option>'+function(t){return((t.choices||{}).people||[]).map((function(t){return'<option value="'+a(t.id)+'">'+a(t.name)+" · "+a(t.role||"未标角色")+" · "+a(t.department)+"</option>"})).join("")}(e)+'</select><button type="button" class="hr-mini" data-act="bind" data-user="'+a(t.userId)+'">保存对齐</button></div>'})).join(""):'<div class="hr-empty">没有对不上的钉钉人员。</div>';else if("组织对不上"===m)g=(f.orgMiss||[]).length?(f.orgMiss||[]).map((function(t){return'<div class="hr-link" data-link><span>'+a(t.name)+" · "+a(t.role)+" · "+a(t.department)+'</span><select data-pick-user><option value="">选择钉钉里的人</option>'+function(t){return((t.choices||{}).users||[]).map((function(t){return'<option value="'+a(t.userId)+'">'+a(t.name)+" · "+a(t.department)+"</option>"})).join("")}(e)+'</select><button type="button" class="hr-mini" data-act="bind" data-person="'+a(t.personId)+'">保存对齐</button></div>'})).join(""):'<div class="hr-empty">没有对不上的组织人员。</div>';else if("已对齐"===m){var b={manual:"手工",job_number:"工号",name:"姓名"};g=(f.pairs||[]).length?(f.pairs||[]).map((function(t){return'<div class="hr-link" data-link><span>'+a(t.name)+" → "+a(t.orgName)+" · "+a(t.role)+" · "+a(b[t.matchBy]||t.matchBy)+'</span><button type="button" class="hr-mini" data-act="unbind" data-person="'+a(t.personId)+'">解除</button></div>'})).join(""):'<div class="hr-empty">还没有对齐上的人。</div>'}h.innerHTML='<div class="hr-watch-banner'+(f.conflict?" is-conflict":"")+'"><span>当前运营考勤人员对齐情况。点数字查看名单和绑定。</span><strong>'+(f.conflict?"存在冲突":"暂无冲突")+'</strong></div><div class="hr-watch-kpis"><article class="hr-watch-kpi"><b>'+a(f.compared||"0/0")+'</b><span>钉钉运营考勤 / 组织运营考勤</span></article><button type="button" class="hr-watch-kpi'+("人员对不上"===m?" is-on":"")+'" data-watch-open="人员对不上"><b>'+a((f.dingMiss||[]).length)+'</b><span>人员对不上</span></button><button type="button" class="hr-watch-kpi'+("组织对不上"===m?" is-on":"")+'" data-watch-open="组织对不上"><b>'+a((f.orgMiss||[]).length)+'</b><span>组织对不上</span></button><button type="button" class="hr-watch-kpi'+("已对齐"===m?" is-on":"")+'" data-watch-open="已对齐"><b>'+a((f.pairs||[]).length)+"</b><span>已对齐</span></button></div>"+(g?'<div class="hr-watch-issues">'+g+"</div>":"")}var v=e.people||[];c(t,["姓名","部门","角色","月累计（时.分）"],v.length?v.map((function(t){var e=s===t.userId,r='<tr class="hr-person" data-effort="'+a(t.userId)+'" aria-expanded="'+(e?"true":"false")+'"><td>'+a(t.name||"未命名")+"</td><td>"+a(t.department)+"</td><td>"+a(t.role)+"</td><td>"+formatEffortHours(t.hours)+"</td></tr>";return e?r+'<tr class="hr-detail"><td colspan="4"><table class="hr-table"><thead><tr><th>日期</th><th>下班</th><th>时长（时.分）</th></tr></thead><tbody>'+(k(t)||d(3,"这个月没有 18 点后的下班"))+"</tbody></table></td></tr>":r})).join(""):d(4,"这个月还没有运营部门的人")),e.saved?e.updatedAt?u(t,"工时存档更新于 "+e.updatedAt,!1):u(t,"",!1):u(t,"这个月还没留档。每天 10 点留档昨天，每月 1 号覆盖上个月。",!1)}function j(t){var e=String(null==t?"":t);return/[",\n]/.test(e)?'"'+e.replace(/"/g,'""')+'"':e}function A(t,e){return'<button type="button" class="hr-mini" data-act="delete" data-kind="'+t+'" data-id="'+a(e)+'">删除</button>'}
const staffRosterColumns = [
  ["rosterNumber", "序号", "text", 32], ["name", "姓名", "text", 64], ["gender", "性别", "gender"],
  ["department", "部门", "department"], ["group", "分组（主管）", "text", 64], ["position", "岗位", "text", 64],
  ["joinedOn", "入职时间", "date"], ["status", "在职状态", "status"],
  ["contractSigned", "是否签订合同", "text", 16], ["regularizedOn", "实际转正日期", "date"],
  ["tenureMonths", "入司工龄", "tenure"], ["birthday", "出生日期", "date"], ["age", "年龄", "age"],
  ["idNumber", "身份证号", "text", 32], ["phone", "联系方式", "tel", 32],
  ["emergencyName", "紧急联系人", "text", 64], ["emergencyRelation", "关系", "text", 32],
  ["emergencyPhone", "紧急联系人电话", "tel", 32], ["bankName", "开户行", "text", 120],
  ["salary", "薪资（试用/转正）", "text", 120], ["laborContractSigned", "是否签订劳动合同", "text", 16],
  ["socialInsurancePaid", "是否缴纳社保", "text", 32],
  ["jobNumber", "工号", "text", 64], ["jobLevel", "职级", "text", 64], ["contractEndsOn", "合同到期日", "date"]
];
const staffProfileFields = [
  ["maritalStatus", "婚姻状况", "text", 32], ["ethnicity", "民族", "text", 32],
  ["politicalStatus", "政治面貌", "text", 32], ["education", "最高学历", "text", 32],
  ["school", "毕业院校", "text", 120], ["major", "专业", "text", 120], ["graduatedOn", "毕业时间", "text", 10],
  ["householdType", "户口类型", "text", 32], ["hometown", "籍贯", "text", 64],
  ["householdAddress", "户口所在地址", "text", 255], ["residentialAddress", "现居住地址", "text", 255],
  ["tianjinSocialInsurance", "是否天津缴纳过社保", "text", 64], ["note", "备注", "text", 500]
];
const staffDepartureField = ["leftOn", "离职日期", "date"];
const staffFields = [...staffRosterColumns, staffDepartureField, ...staffProfileFields];
const staffStatusOptions = ["在职", "试用期", "待转正", "转正", "离职"];
const staffFieldByKey = new Map(staffFields.map((field) => [field[0], field]));
const operationsCenters = { 韩梦凯: "韩梦凯运营中心", 沈子晗: "沈子晗运营中心" };

function staffDepartmentOptions(people = [], current = "") {
  const departments = new Set([...Object.values(operationsCenters), "人事部", "技术部", "后端部门", "其他"]);
  for (const person of people) {
    if (!person.needsOrganization && person.department) departments.add(person.department);
  }
  if (current) departments.add(current);
  return '<option value="">请选择部门</option>' + n([...departments], current);
}

function staffFormMarkup() {
  const render = ([key, label, type, max]) => {
    if (type === "department") return s(label, '<select name="department">' + staffDepartmentOptions() + '</select>');
    if (type === "gender" || type === "status") {
      const options = type === "gender" ? ["", "男", "女"] : staffStatusOptions;
      return s(label, '<select name="' + key + '">' + n(options, "") + "</select>");
    }
    const numeric = type === "age" || type === "tenure";
    const inputType = numeric ? "number" : type;
    const rules = numeric ? ' min="0" max="' + (type === "age" ? 150 : 1200) + '" step="1"' :
      max ? ' maxlength="' + max + '"' : "";
    const required = key === "name" ? " required" : "";
    const placeholder = key === "graduatedOn" ? ' placeholder="YYYY-MM-DD"' : "";
    return s(label + (type === "tenure" ? "（月）" : ""), '<input name="' + key + '" type="' +
      inputType + '"' + rules + required + placeholder + ' autocomplete="off" />');
  };
  return '<form class="hr-form hr-staff-form" data-form="staff" hidden>' +
    '<fieldset><legend>花名册信息</legend><div>' + [...staffRosterColumns, staffDepartureField].map(render).join("") + '</div></fieldset>' +
    '<fieldset><legend>档案详细信息</legend><div>' + staffProfileFields.map(render).join("") + '</div></fieldset>' +
    '<label data-staff-enroll hidden><input type="checkbox" name="syncOrganization" /> 确认身份后同步到组织中心</label> ' +
    '<button class="hr-primary" type="submit">登记</button> <button type="button" class="hr-mini" data-act="staff-cancel">取消</button></form>';
}

function staffEditValue(person, field) {
  return field === "status" ? person.employmentStage || person.status : person[field];
}

function staffFormBody(form, person) {
  const body = { clearFields: [] };
  for (const [field] of staffFields) {
    const value = L(form, field);
    if (!person || value !== String(staffEditValue(person, field) ?? "")) {
      if (value) body[field] = value;
      else if (person) body.clearFields.push(field);
    }
  }
  if (person?.needsOrganization && form.elements.syncOrganization?.checked) body.syncOrganization = true;
  if (body.status && body.status !== "离职" && !body.leftOn) body.clearFields.push("leftOn");
  return body;
}

function staffAge(person, today) {
  if (person.age != null) return person.age;
  if (!person.birthday || person.birthday > today) return null;
  return Number(today.slice(0, 4)) - Number(person.birthday.slice(0, 4)) -
    (today.slice(5) < person.birthday.slice(5) ? 1 : 0);
}

const staffProfileSections = [
  ["任职与合同", ["group", "joinedOn", "regularizedOn", "tenureMonths", "jobLevel", "leftOn", "contractSigned", "laborContractSigned", "contractEndsOn", "socialInsurancePaid", "bankName", "salary"]],
  ["联系与紧急联系人", ["phone", "emergencyName", "emergencyRelation", "emergencyPhone", "residentialAddress"]],
  ["个人资料", ["gender", "birthday", "age", "idNumber", "maritalStatus", "hometown", "ethnicity", "politicalStatus", "householdType", "householdAddress", "tianjinSocialInsurance", "note"]],
  ["教育经历", ["education", "school", "major", "graduatedOn"]]
];

function staffNeedsOrganization(person) {
  return person.needsOrganization && person.status !== "离职";
}

function staffProfileStatus(person) {
  if (staffNeedsOrganization(person)) return "待同步";
  return person.status === "离职" ? "离职" : person.employmentStage || person.status || "在职";
}

function staffProfileDetails(person) {
  const today = r();
  const status = staffProfileStatus(person);
  const tone = status === "离职" ? "off" : status === "在职" || status === "转正" ? "ok" : "try";
  const meta = [person.department, person.position, person.jobNumber && "工号 " + person.jobNumber].filter(Boolean);
  const values = { age: staffAge(person, today), tenureMonths: staffTenureLabel(person, today) };
  const sections = staffProfileSections.map(([title, keys]) => {
    const fields = keys.filter((field) => field !== "leftOn" || person.leftOn);
    return '<section class="hr-profile-section"><h4>' + a(title) + '</h4><dl class="hr-staff-profile">' + fields.map((field) => {
      const value = values[field] ?? person[field];
      const wide = String(value ?? "").length > 16 ? ' class="hr-profile-wide"' : '';
      return '<div' + wide + '><dt>' + a(staffFieldByKey.get(field)[1]) + '</dt><dd>' + a(value == null || value === "" ? "—" : value) + '</dd></div>';
    }).join("") + '</dl></section>';
  }).join("");
  return '<div class="hr-staff-profile-head"><span class="hr-profile-avatar" aria-hidden="true">' + a(person.name.slice(0, 1)) + '</span>' +
    '<div class="hr-profile-heading"><h3>' + a(person.name) + '</h3>' + (meta.length ? '<p>' + a(meta.join(" · ")) + '</p>' : '') + '</div>' +
    '<span class="hr-pill hr-pill-' + tone + '">' + a(status) + '</span>' +
    '<button type="button" class="hr-mini" data-act="staff-edit" data-id="' + a(person.id) + '">编辑档案</button>' +
    '<button type="button" class="hr-mini hr-profile-back" data-staff-profile-back>返回名单</button></div>' + sections;
}

function staffProfileMarkup(root, people) {
  const departments = [...new Set(people.map(({ department }) => department).filter(Boolean))].sort((left, right) => left.localeCompare(right, "zh"));
  const options = departments.map((department) => '<option value="' + a(department) + '"' +
    (root.dataset.staffArchiveDepartment === department ? ' selected' : '') + '>' + a(department) + '</option>').join("");
  return '<div class="hr-profile-browser" data-staff-profile-browser>' +
    '<section class="hr-profile-picker" aria-label="查找员工">' +
    '<div class="hr-profile-filters"><input type="search" data-staff-profile-search aria-label="搜索姓名、工号或手机号" placeholder="搜索姓名 / 工号 / 手机号" value="' + a(root.dataset.staffArchiveQuery || "") + '" />' +
    '<div><select data-staff-profile-department aria-label="部门"><option value="">全部部门</option>' + options + '</select>' +
    '<select data-staff-profile-status aria-label="员工状态"><option value="">全部状态</option>' +
    n(["在职", "离职", "待同步"], root.dataset.staffArchiveStatus || "") + '</select></div></div>' +
    '<p class="hr-profile-count" data-staff-profile-count aria-live="polite"></p>' +
    '<div class="hr-profile-results" data-staff-profile-results role="group" aria-label="员工名单"></div></section>' +
    '<section class="hr-profile-details" data-staff-profile-details aria-label="员工档案详情" tabindex="-1"></section></div>';
}

function mountStaffProfile(root, people) {
  const panel = root.querySelector("[data-staff-profile-browser]");
  if (!panel) return;
  const search = panel.querySelector("[data-staff-profile-search]");
  const department = panel.querySelector("[data-staff-profile-department]");
  const status = panel.querySelector("[data-staff-profile-status]");
  const list = panel.querySelector("[data-staff-profile-results]");
  const count = panel.querySelector("[data-staff-profile-count]");
  const details = panel.querySelector("[data-staff-profile-details]");
  const normalize = (value) => String(value ?? "").normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  const normalizePhone = (value) => normalize(value).replace(/[()\-]/g, "");
  const sorted = people.slice().sort((left, right) => Number(right.status === "在职") - Number(left.status === "在职") ||
    left.name.localeCompare(right.name, "zh"));

  function paint({ resetScroll = false, focusRow = false } = {}) {
    const query = normalize(search.value);
    const phoneQuery = normalizePhone(query);
    const matches = sorted.filter((person) => (!department.value || person.department === department.value) &&
      (!status.value || status.value === (staffNeedsOrganization(person) ? "待同步" : person.status)) &&
      (!query || [person.name, person.jobNumber].some((value) => normalize(value).includes(query)) ||
        (phoneQuery && normalizePhone(person.phone).includes(phoneQuery))));
    const selected = matches.find(({ id }) => String(id) === root.dataset.staffOpen) || (matches.length === 1 ? matches[0] : null);
    count.textContent = `${matches.length} 人`;
    const oldScroll = resetScroll ? 0 : list.scrollTop;
    list.innerHTML = matches.map((person, index) => {
      const active = person === selected;
      const meta = [person.department, person.position, person.jobNumber].filter(Boolean).join(" · ");
      return '<button type="button" class="hr-profile-row" data-staff-profile-id="' + a(person.id) +
        '" aria-pressed="' + active + '" tabindex="' + (active || (!selected && index === 0) ? "0" : "-1") + '">' +
        '<span class="hr-profile-row-person"><strong>' + a(person.name) + '</strong>' +
        (meta ? '<span>' + a(meta) + '</span>' : '') + '</span><span class="hr-profile-row-state">' + a(staffProfileStatus(person)) + '</span></button>';
    }).join("") || '<div class="hr-profile-empty">没有符合条件的员工</div>';
    list.scrollTop = oldScroll;
    details.innerHTML = selected ? staffProfileDetails(selected) :
      '<div class="hr-profile-empty">' + (matches.length ? '从名单中选择员工查看档案' : '调整搜索条件后可查看员工档案') + '</div>';
    const current = list.querySelector('[aria-pressed="true"]');
    if (current && (focusRow || !resetScroll)) {
      if (current.offsetTop < list.scrollTop) list.scrollTop = current.offsetTop;
      else if (current.offsetTop + current.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = current.offsetTop + current.offsetHeight - list.clientHeight;
      }
      if (focusRow) current.focus({ preventScroll: true });
    }
  }

  function filter() {
    root.dataset.staffArchiveQuery = search.value;
    root.dataset.staffArchiveDepartment = department.value;
    root.dataset.staffArchiveStatus = status.value;
    paint({ resetScroll: true });
  }
  search.addEventListener("input", (event) => { if (!event.isComposing && !hrComposing.has(search)) filter(); });
  search.addEventListener("compositionstart", () => hrComposing.add(search));
  search.addEventListener("compositionend", () => { hrComposing.delete(search); filter(); });
  department.addEventListener("change", filter);
  status.addEventListener("change", filter);
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-staff-profile-id]");
    if (!button) return;
    root.dataset.staffOpen = button.dataset.staffProfileId;
    paint({ focusRow: true });
    if (window.matchMedia("(max-width: 760px)").matches) focusStaffProfileDetails(root);
  });
  panel.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const options = Array.from(list.querySelectorAll("[data-staff-profile-id]"));
    if (!options.length) return;
    if (event.target === search && ["ArrowDown", "Enter"].includes(event.key)) {
      event.preventDefault();
      const option = list.querySelector('[tabindex="0"]');
      if (event.key === "Enter") option.click();
      else option.focus();
      return;
    }
    const index = options.indexOf(event.target);
    if (index < 0 || !["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = { ArrowUp: Math.max(0, index - 1), ArrowDown: Math.min(options.length - 1, index + 1), Home: 0, End: options.length - 1 }[event.key];
    options.forEach((option, index) => { option.tabIndex = index === next ? 0 : -1; });
    options[next].focus();
  });
  details.addEventListener("click", (event) => {
    if (event.target.closest("[data-staff-profile-back]")) search.focus();
  });
  paint();
}

function focusStaffProfileDetails(root, id) {
  const details = root.querySelector("[data-staff-profile-details]");
  if (!details) return;
  if (id && details.querySelector('[data-act="staff-edit"]')?.dataset.id !== id) return;
  details.focus({ preventScroll: true });
  details.scrollIntoView({ block: "nearest" });
}

function openStaffProfile(root, id) {
  root.dataset.staffView = "file";
  root.dataset.staffOpen = id;
  delete root.dataset.staffArchiveQuery;
  delete root.dataset.staffArchiveDepartment;
  delete root.dataset.staffArchiveStatus;
}

function staffLeaveControls() {
  return '<div class="hr-staff-leave-tools"><button type="button" class="hr-mini" data-act="staff-leave-pick">批量导入离职花名册</button>' +
    '<input type="file" accept=".xlsx,.csv" data-staff-leave-file hidden />' +
    '<button type="button" class="hr-mini" data-act="staff-leave-template">下载离职模板</button></div>';
}

function handleStaffTemplateAction(root, event) {
  const button = event.target.closest("[data-act='staff-template'],[data-act='staff-leave-template'],[data-act='staff-leave-pick'],[data-act='staff-cancel']");
  if (!button || !root.contains(button)) return false;
  event.preventDefault();
  switch (button.getAttribute("data-act")) {
    case "staff-leave-pick":
      root.querySelector("[data-staff-leave-file]")?.click();
      break;
    case "staff-cancel":
      button.closest("form").hidden = true;
      focusStaffProfileDetails(root);
      break;
    default: {
      const link = document.createElement("a");
      link.href = "/api/hr/staff/template" + (button.getAttribute("data-act") === "staff-leave-template" ? "?kind=leave" : "");
      link.download = "";
      link.click();
    }
  }
  return true;
}

function mountStaffRosterStyles() {
  if (document.getElementById("hr-roster-style")) return;
  const style = document.createElement("style");
  style.id = "hr-roster-style";
  style.textContent = `
    .hr-staff-table { max-width: 100%; overflow-x: auto; }
    .hr-staff-table .hr-table {
      width: max-content; min-width: 100%; table-layout: auto;
      border-collapse: separate; border-spacing: 0;
    }
    .hr-staff-table .hr-table th, .hr-staff-table .hr-table td {
      padding: 8px 10px; white-space: nowrap; word-break: normal; overflow-wrap: normal;
    }
    .hr-staff-table [data-staff-inline] { cursor: text; }
    .hr-staff-table .hr-roster-name, .hr-staff-table .hr-roster-actions {
      position: sticky; z-index: 1; background: var(--xm-card);
    }
    .hr-staff-table .hr-roster-name { left: 0; box-shadow: 1px 0 var(--xm-line); }
    .hr-staff-table .hr-roster-actions { right: 0; box-shadow: -1px 0 var(--xm-line); }
    .hr-staff-table .hr-roster-person {
      display: flex; align-items: center; gap: 8px;
      min-width: 96px; max-width: clamp(96px, 24vw, 180px);
    }
    .hr-staff-table .hr-roster-person .hr-org-av { flex: none; margin: 0; }
    .hr-staff-table .hr-roster-person span { overflow: hidden; text-overflow: ellipsis; }
    .hr-staff-table .hr-roster-actions > div { display: flex; align-items: center; gap: 6px; }
    .hr-staff-table .hr-roster-actions button {
      display: inline-flex; align-items: center; justify-content: center;
      box-sizing: border-box; height: 26px; flex: none; white-space: nowrap; padding-inline: 6px;
    }
    .hr-staff-leave-tools { display: flex; align-items: end; gap: 10px; flex-wrap: wrap; margin: 12px 0 16px; }
    .hr-profile-browser { display: grid; grid-template-columns: minmax(235px, 290px) minmax(0, 1fr); gap: 16px; align-items: start; }
    .hr-profile-picker, .hr-profile-details { min-width: 0; border: 1px solid var(--xm-line, #e3e9f3); border-radius: 12px; }
    .hr-profile-picker { position: sticky; top: 12px; overflow: hidden; }
    .hr-profile-filters { padding: 12px 12px 0; }
    .hr-profile-filters > div { display: grid; grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr); gap: 7px; margin-top: 8px; }
    .hr-profile-filters input, .hr-profile-filters select {
      box-sizing: border-box; min-width: 0; width: 100%; height: 34px; padding: 0 8px;
      border: 1px solid var(--xm-line, #e3e9f3); border-radius: 7px; background: var(--xm-card, white);
      color: var(--xm-ink, #1d2939); font: inherit; font-size: 13px;
    }
    .hr-profile-count { padding: 8px 12px; margin: 0; font-size: 12px; color: var(--xm-muted, #536480); }
    .hr-profile-results { position: relative; overflow-y: auto; max-height: clamp(230px, 50vh, 480px); padding: 0 6px 6px; }
    .hr-profile-row {
      display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 6px;
      box-sizing: border-box; min-height: 46px; padding: 6px 7px; border: 1px solid transparent; border-radius: 7px;
      color: inherit; background: transparent; text-align: left; font: inherit; cursor: pointer;
    }
    .hr-profile-row:hover, .hr-profile-row[aria-pressed="true"] { background: var(--xm-primary-soft, #edf4ff); }
    .hr-profile-row[aria-pressed="true"] { border-color: var(--xm-primary, #1677ff); }
    .hr-profile-row:focus-visible { outline: 2px solid var(--xm-primary, #1677ff); outline-offset: -2px; }
    .hr-profile-row-person { min-width: 0; flex: 1; }
    .hr-profile-row-person strong, .hr-profile-row-person > span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hr-profile-row-person strong { font-size: 14px; }
    .hr-profile-row-person > span, .hr-profile-row-state { color: var(--xm-muted, #536480); font-size: 12px; }
    .hr-profile-row-state { white-space: nowrap; }
    .hr-profile-details { min-height: 192px; padding: 16px; scroll-margin-top: 14px; }
    .hr-profile-details:focus { outline: none; }
    .hr-profile-empty { padding: 30px 8px; text-align: center; color: var(--xm-muted, #536480); font-size: 13px; }
    .hr-staff-profile-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
    .hr-profile-avatar { display: grid; flex: none; place-items: center; width: 42px; height: 42px; border-radius: 10px;
      color: var(--xm-primary-deep, #2f6bff); background: var(--xm-primary-soft, #edf4ff); font-size: 17px; font-weight: 700; }
    .hr-profile-heading { flex: 1; min-width: 88px; }
    .hr-profile-heading h3 { margin: 0 0 3px; }
    .hr-profile-heading p { margin: 0; color: var(--xm-muted, #536480); font-size: 13px; overflow-wrap: anywhere; }
    .hr-profile-section { padding-top: 12px; margin-top: 12px; border-top: 1px solid var(--xm-line, #e3e9f3); }
    .hr-profile-section h4 { margin: 0 0 5px; font-size: 14px; }
    .hr-profile-back { display: none; }
    .hr-staff-profile { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr)); gap: 0 16px; margin: 0; }
    .hr-staff-profile > div { padding: 10px 0; border-bottom: 1px solid var(--xm-line); }
    .hr-staff-profile dt { color: var(--xm-muted, #536480); font-size: 12px; }
    .hr-staff-profile dd { margin: 4px 0 0; overflow-wrap: anywhere; }
    @media (max-width: 760px) {
      .hr-profile-browser { grid-template-columns: minmax(0, 1fr); gap: 10px; }
      .hr-profile-picker { position: static; }
      .hr-profile-results { max-height: 225px; }
      .hr-profile-details { padding: 12px; }
      .hr-staff-profile { grid-template-columns: repeat(auto-fit, minmax(min(105px, 100%), 1fr)); gap: 0 12px; }
      .hr-staff-profile .hr-profile-wide { grid-column: 1 / -1; }
      .hr-profile-back { display: inline-flex; }
    }
    .hr-staff-form:not([hidden]) { display: block; padding: 16px; }
    .hr-staff-form[hidden] { display: none; }
    .hr-staff-form fieldset { min-width: 0; border: 1px solid var(--xm-line); border-radius: 8px; padding: 10px; margin: 0 0 12px; }
    .hr-staff-form fieldset > div { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }
    .hr-staff-form fieldset input, .hr-staff-form fieldset select { width: 100%; box-sizing: border-box; }
  `;
  document.head.appendChild(style);
}

const staffRosterNumberCollator = new Intl.Collator("zh", { numeric: true });

function compareStaffNames(left, right) {
  return String(left.name).localeCompare(String(right.name), "zh");
}

function compareStaffByRosterNumber(left, right) {
  const leftNumber = String(left.rosterNumber ?? "").trim();
  const rightNumber = String(right.rosterNumber ?? "").trim();
  if (!leftNumber && rightNumber) return 1;
  if (leftNumber && !rightNumber) return -1;
  return staffRosterNumberCollator.compare(leftNumber, rightNumber) || compareStaffNames(left, right);
}

function staffRosterTable(people, today, { emptyMessage, departures, statusFor, tenureFor }) {
  const departureIndex = staffRosterColumns.findIndex(([key]) => key === "tenureMonths");
  const columns = departures ? [
    ...staffRosterColumns.slice(0, departureIndex), staffDepartureField,
    ...staffRosterColumns.slice(departureIndex, staffRosterColumns.findIndex(([key]) => key === "bankName")),
    ...staffRosterColumns.filter(([key]) => ["socialInsurancePaid", "jobNumber", "jobLevel", "contractEndsOn"].includes(key))
  ] : staffRosterColumns;
  const colors = [["#e8f1ff", "#2f6bff"], ["#e9fbf1", "#16a34a"], ["#fff6e8", "#f5a524"], ["#f3e8ff", "#8b5cf6"]];
  const rows = people.map((person, index) => {
    const [background, color] = colors[index % colors.length];
    const status = statusFor(person, today);
    const statusLabel = status === "在职" && person.employmentStage === "转正" ? "转正" : status;
    const pill = { 离职: "off", 待转正: "try", 试用期: "leave" }[status] || "ok";
    const values = {
      name: '<div class="hr-roster-person"><i class="hr-org-av" aria-hidden="true" style="background:' + background +
        ";color:" + color + '">' + a(String(person.name || "").slice(0, 1)) + '</i><span title="' +
        a(person.name) + '">' + a(person.name) + "</span></div>",
      status: '<span class="hr-pill hr-pill-' + pill + '">' + a(statusLabel) + "</span>",
      tenureMonths: a(tenureFor(person, today)), age: a(staffAge(person, today) ?? "—")
    };
    const cells = columns.map(([field, label]) =>
      '<td' + (field === "name" ? ' class="hr-roster-name"' : "") +
      ' data-staff-inline="' + field + '" data-staff-label="' + a(label) + '" data-staff-id="' + a(person.id) +
      '" title="双击编辑' + a(label) + '">' + (values[field] ?? a(person[field] || "—")) + "</td>").join("");
    return "<tr>" + cells + '<td class="hr-roster-actions"><div><button type="button" class="hr-linkish" data-staff-open="' + a(person.id) +
      '">查看</button> <button type="button" class="hr-linkish" data-act="staff-edit" data-id="' + a(person.id) +
      '">编辑</button> ' + A(person.needsOrganization ? "staff-local" : "staff", person.id) + "</div></td></tr>";
  }).join("");
  const heads = columns.map(([field, label]) => '<th' + (field === "name" ? ' class="hr-roster-name"' : "") + '>' +
    a(departures && field === "tenureMonths" ? "在司工龄" : label) + "</th>").join("");
  return '<div class="hr-table-wrap hr-staff-table" data-list tabindex="0" role="region" aria-label="' +
    (departures ? "离职花名册" : "员工花名册") + '"><table class="hr-table"><thead><tr>' +
    heads + '<th class="hr-roster-actions">操作</th></tr></thead><tbody>' +
    (rows || d(columns.length + 1, emptyMessage)) + "</tbody></table></div>";
}

function staffImportLabel(value) {
  return String(value ?? "").normalize("NFKC").replace(/\s+/g, "");
}

const staffImportFields = new Map(staffFields.map(([field, label, type]) => [staffImportLabel(label), { field, type }]));
for (const [label, field] of Object.entries({
  所属部门: "department", "部门(分组)": "department", "部门（分组）": "department",
  分组: "group", 主管: "group", 职务: "position",
  入职日期: "joinedOn", 状态: "status", 员工状态: "status", 生日: "birthday",
  在司工龄: "tenureMonths", 司龄: "tenureMonths", "司龄（月）": "tenureMonths",
  "入司工龄（月）": "tenureMonths", "薪资(试用/转正)": "salary", 联系电话: "phone",
  电话: "phone", 手机号: "phone", 学历: "education", 紧急电话: "emergencyPhone"
})) staffImportFields.set(staffImportLabel(label), { field, type: staffFieldByKey.get(field)[2] });

function parseHrCsv(text) {
  const rows = [];
  let row = [], value = "", quoted = false;
  const endRow = () => { row.push(value); rows.push(row); row = []; value = ""; };
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') { value += '"'; index++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(value); value = "";
    } else if (char === "\n" && !quoted) {
      endRow();
    } else value += char;
  }
  if (quoted) throw new Error("CSV 中有未闭合的引号");
  endRow();
  return rows.map((values, index) => ({ values, number: index + 1 }));
}

async function readHrCsv(file) {
  const bytes = await file.arrayBuffer();
  let text;
  try {
    text = new globalThis.TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new globalThis.TextDecoder("gb18030").decode(bytes);
  }
  return parseHrCsv(text);
}

function staffImportValue(value, column, label, date1904) {
  const text = String(value ?? "").trim();
  if (!text || /^[-—–]+$/.test(text)) return "";
  if (column.type === "date" || column.field === "graduatedOn") {
    const parts = /^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2})日?(?:[T ]\d{1,2}:\d{2}.*)?)?$/.exec(text);
    if (parts) return [parts[1], parts[2].padStart(2, "0"), parts[3]?.padStart(2, "0")].filter(Boolean).join("-");
    const serial = Number(text);
    if (/^\d{1,6}(?:\.\d+)?$/.test(text) && serial >= 0 && serial <= 999999 &&
        !(column.field === "graduatedOn" && /^\d{4}$/.test(text) && serial >= 1900 && serial <= 2100)) {
      const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, serial < 60 ? 31 : 30);
      return new Date(epoch + Math.floor(serial) * 86400000).toISOString().slice(0, 10);
    }
  }
  if (column.type === "tenure") {
    const yearsMonths = /^(?:(\d+(?:\.\d+)?)\s*年)?\s*(?:(\d+)\s*个?月)?$/.exec(text);
    if (yearsMonths) return String(Math.round(Number(yearsMonths[1] || 0) * 12) + Number(yearsMonths[2] || 0));
    if (/^\d+(?:\.\d+)?$/.test(text) && ["入司工龄", "在司工龄"].includes(label)) {
      return String(Math.round(Number(text) * 12));
    }
  }
  if (column.type === "age") return text.replace(/\s*岁$/, "");
  return text;
}

function staffImportRows({ name, rows, date1904 }) {
  const headerIndex = rows.findIndex(({ values }) => values.some((item) => staffImportLabel(item) === "姓名"));
  if (headerIndex === -1) return null;
  const labels = rows[headerIndex].values.map(staffImportLabel);
  const columns = labels.map((label) => staffImportFields.get(label));
  return rows.slice(headerIndex + 1).flatMap(({ values, number }) => {
    const row = { sourceRow: name + "第 " + number + " 行" };
    columns.forEach((column, index) => {
      if (!column) return;
      const value = staffImportValue(values[index], column, labels[index], date1904);
      if (value !== "") row[column.field] = value;
    });
    return Object.keys(row).some((key) => key !== "sourceRow" && key !== "rosterNumber") ? [row] : [];
  });
}

// XLSX stores the workbook, shared strings, and worksheets as XML entries in a ZIP.
function staffZipEntries(buffer) {
  const data = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const invalid = () => new Error("无法读取 Excel 文件，请用 Excel 或 WPS 另存为 .xlsx 后重试");
  let end = bytes.length - 22;
  const start = Math.max(0, end - 65535);
  while (end >= start && (data.getUint32(end, true) !== 0x06054b50 ||
      end + 22 + data.getUint16(end + 20, true) !== bytes.length)) end--;
  if (end < start) throw invalid();
  const count = data.getUint16(end + 10, true);
  let offset = data.getUint32(end + 16, true);
  const entries = new Map();
  const decoder = new TextDecoder();
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || data.getUint32(offset, true) !== 0x02014b50) throw invalid();
    const nameLength = data.getUint16(offset + 28, true);
    const next = offset + 46 + nameLength + data.getUint16(offset + 30, true) + data.getUint16(offset + 32, true);
    if (next > end) throw invalid();
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    entries.set(name, {
      method: data.getUint16(offset + 10, true), compressed: data.getUint32(offset + 20, true),
      size: data.getUint32(offset + 24, true), local: data.getUint32(offset + 42, true)
    });
    offset = next;
  }
  return async (path, optional = false) => {
    const entry = entries.get(path);
    if (!entry && optional) return null;
    if (!entry || entry.local + 30 > end || data.getUint32(entry.local, true) !== 0x04034b50) throw invalid();
    const begin = entry.local + 30 + data.getUint16(entry.local + 26, true) + data.getUint16(entry.local + 28, true);
    if (entry.size > 12 * 1024 * 1024 || begin + entry.compressed > end) throw invalid();
    const content = bytes.subarray(begin, begin + entry.compressed);
    let xml;
    if (entry.method === 0) xml = decoder.decode(content);
    else if (entry.method === 8) {
      if (typeof DecompressionStream !== "function") throw new Error("请使用新版 Chrome 或 Edge 导入 .xlsx");
      const stream = new Blob([content]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      const reader = stream.getReader();
      const output = new Uint8Array(entry.size);
      let written = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (written + value.length > output.length) { await reader.cancel(); throw invalid(); }
        output.set(value, written);
        written += value.length;
      }
      if (written !== entry.size) throw invalid();
      xml = decoder.decode(output);
    } else throw invalid();
    const document = new DOMParser().parseFromString(xml, "application/xml");
    if (document.querySelector("parsererror")) throw invalid();
    return document;
  };
}

async function readHrWorkbook(file) {
  const read = staffZipEntries(await file.arrayBuffer());
  const [workbook, relations, shared] = await Promise.all([
    read("xl/workbook.xml"), read("xl/_rels/workbook.xml.rels"), read("xl/sharedStrings.xml", true)
  ]);
  const elements = (node, name) => Array.from(node?.getElementsByTagNameNS("*", name) || []);
  const richText = (cell) => elements(cell, "t").filter((node) => node.parentElement.localName !== "rPh")
    .map((node) => node.textContent).join("");
  const strings = elements(shared, "si").map(richText);
  const dates = elements(workbook, "workbookPr")[0]?.getAttribute("date1904");
  const date1904 = dates === "1" || dates === "true";
  const byId = new Map(elements(relations, "Relationship").filter((item) => /\/worksheet$/.test(item.getAttribute("Type")))
    .map((item) => [item.getAttribute("Id"), item.getAttribute("Target")]));
  const sheets = elements(workbook, "sheet").map((sheet) => ({
    name: sheet.getAttribute("name"),
    target: byId.get(Array.from(sheet.attributes).find((attribute) => attribute.localName === "id")?.value)
  })).filter((sheet) => sheet.target);
  const readSheet = async ({ name, target }) => {
    const path = new URL(target, "https://workbook.invalid/xl/").pathname.slice(1);
    const sheet = await read(path);
    const rows = elements(sheet, "row").map((row, index) => {
      const values = [];
      let column = 0;
      for (const cell of elements(row, "c")) {
        const ref = /^[A-Z]{1,3}/.exec(cell.getAttribute("r") || "");
        if (ref) column = [...ref[0]].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0) - 1;
        const type = cell.getAttribute("t");
        const raw = elements(cell, "v")[0]?.textContent;
        const value = type === "s" && raw != null ? strings[Number(raw)] :
          type === "inlineStr" ? richText(cell) : type === "e" ? "" : raw;
        values[column++] = value ?? "";
      }
      return { values, number: row.getAttribute("r") || index + 1 };
    });
    return { name, rows, date1904 };
  };
  return { sheets, readSheet };
}

async function readStaffWorkbook(file, departures) {
  if (file.size > 10 * 1024 * 1024) throw new Error("花名册文件不能超过 10 MB");
  const { sheets, readSheet } = await readHrWorkbook(file);
  const expected = departures ? "甄选13楼离职花名册" : "甄选";
  const roster = sheets.find(({ name }) => name === expected) ||
    (sheets.length === 1 && sheets[0].name.includes("离职") === departures ? sheets[0] : null);
  if (!roster) throw new Error("Excel 中缺少「" + expected + "」工作表");
  return readSheet(roster);
}

function staffImportMessage(root, state, departures, message, isError = false, failures = [], limited = []) {
  if (!state.alive || !["staff", "org"].includes(state.tab)) return;
  const toolbar = root.querySelector(departures ? ".hr-staff-leave-tools" : ".hr-home-head");
  if (!toolbar) return;
  let status = toolbar.nextElementSibling;
  if (!status?.hasAttribute("data-staff-import-status")) {
    status = document.createElement("div");
    status.className = "hr-msg";
    status.setAttribute("data-staff-import-status", "");
    status.setAttribute("role", "status");
    toolbar.after(status);
  }
  status.textContent = message;
  status.classList.toggle("is-error", isError);
  const restricted = limited.map(({ line, fields }) => ({ line, error: fields.join("、") + "需由有组织中心成员编辑权限的账号更新" }));
  for (const [title, entries] of [["查看失败行及原因", failures], ["查看保留原值的组织字段", restricted]]) {
    if (!entries.length) continue;
    const details = document.createElement("details");
    const label = document.createElement("summary");
    label.textContent = title;
    const rows = document.createElement("ul");
    for (const { line, error } of entries) {
      const item = document.createElement("li");
      item.textContent = line + "（" + error + "）";
      rows.append(item);
    }
    details.append(label, rows);
    status.append(details);
  }
}

async function importStaffFile(root, state, file, departures) {
  const button = root.querySelector(departures ? "[data-act='staff-leave-pick']" : "[data-act='staff-pick']");
  if (state.staffImporting) return;
  state.staffImporting = true;
  if (button) button.disabled = true;
  staffImportMessage(root, state, departures, "正在读取并导入花名册…");
  const totals = { added: 0, updated: 0, unchanged: 0, failed: [], limited: [] };
  let issue = "";
  let submitted = false;
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error("花名册文件不能超过 10 MB");
    let sheet;
    if (/\.xlsx$/i.test(file.name)) {
      sheet = await readStaffWorkbook(file, departures);
    } else if (/\.csv$/i.test(file.name)) {
      sheet = { name: "CSV ", rows: await readHrCsv(file) };
    } else {
      throw new Error("请选择 .xlsx 或 .csv 花名册");
    }
    const rows = staffImportRows(sheet) || [];
    if (!rows.length) throw new Error("表格需要有姓名这一列，并且至少一行人员");
    if (rows.length > 400) throw new Error("一次最多导入 400 人，请分批导入");
    const encoder = new TextEncoder();
    let batch = [], size = 0;
    const sendBatch = async () => {
      if (!batch.length) return;
      submitted = true;
      const result = await o("/api/hr/staff/import", { method: "POST", body: { rows: batch, departures } });
      if (typeof result.added !== "number" || typeof result.updated !== "number") throw new Error("服务器没有返回导入结果");
      for (const key of ["added", "updated", "unchanged"]) totals[key] += result[key] || 0;
      totals.failed.push(...(result.failed || []));
      totals.limited.push(...(result.limited || []));
      batch = [];
      size = 0;
    };
    // Keep each request below the app's 100 KB JSON limit, including multibyte values.
    const maxBytes = 90 * 1024;
    for (const row of rows) {
      const bytes = encoder.encode(JSON.stringify(row)).length + 1;
      if (bytes > maxBytes) {
        totals.failed.push({ line: row.sourceRow, error: "单行内容过长" });
        continue;
      }
      if (size + bytes > maxBytes) await sendBatch();
      batch.push(row);
      size += bytes;
    }
    await sendBatch();
  } catch (error) {
    issue = submitted ? "有一批未能确认写入结果。" + (error.message || "请刷新核对后重试") : error.message || "导入失败";
  } finally {
    if (submitted) {
      state.home = {};
      state.clocks = {};
      if (state.alive && ["staff", "org"].includes(state.tab)) {
        const refreshed = await D(root, state);
        if (refreshed === false) issue += (issue ? "，" : "") + "列表刷新失败，请刷新页面核对";
      }
    }
    const hasResult = totals.added || totals.updated || totals.unchanged || totals.failed.length;
    const summary = hasResult ? `新增 ${totals.added} 人，更新 ${totals.updated} 人，未变更 ${totals.unchanged} 人，失败 ${totals.failed.length} 行` : "";
    const restricted = totals.limited.length ? `${totals.limited.length} 行的组织字段因权限保留原值` : "";
    staffImportMessage(root, state, departures, [summary, restricted, issue].filter(Boolean).join("。"),
      Boolean(issue || totals.failed.length), totals.failed, totals.limited);
    state.staffImporting = false;
    if (button) button.disabled = false;
  }
}

// Staff cells use the same inline save interaction as the organization directory.
function staffTenureMonths(person, today) {
  if (person.tenureMonths != null) return person.tenureMonths;
  if (!person.joinedOn || person.joinedOn.length < 10) return null;
  var start = person.joinedOn.split("-").map(Number), end = today.split("-").map(Number);
  return 12 * (end[0] - start[0]) + end[1] - start[1] - (end[2] < start[2] ? 1 : 0);
}
function staffTenureLabel(person, today) {
  const months = staffTenureMonths(person, today);
  if (months == null || months < 0) return "—";
  const years = Math.floor(months / 12);
  return years ? `${years}年${months % 12}个月` : `${months}个月`;
}
function bindStaffInline(root, state) {
  var active = null;
  root.addEventListener("dblclick", function (event) {
    if (event.target.closest("input,select,button,a")) return;
    var cell = event.target.closest("[data-staff-inline]");
    if (active && !active.disabled && !root.contains(active)) active = null;
    if (!cell || !root.contains(cell) || active || !state.view || state.alive === false) return;
    var id = cell.getAttribute("data-staff-id"), field = cell.getAttribute("data-staff-inline");
    var person = (state.view.staff || []).find(function (row) { return String(row.id) === id; });
    if (!person) return;
    event.preventDefault();
    var original = String(staffEditValue(person, field) ?? ""), html = cell.innerHTML;
    var [, , type, max] = staffFieldByKey.get(field);
    var input = document.createElement(["status", "gender", "department"].includes(type) ? "select" : "input");
    if (type === "status") input.innerHTML = n(staffStatusOptions, original);
    else if (type === "gender") input.innerHTML = n(["", "男", "女"], original);
    else if (type === "department") input.innerHTML = staffDepartmentOptions(state.view.staff, original);
    else if (field === "tenureMonths") {
      input.type = "number"; input.min = "0"; input.max = "1200"; input.step = "1";
      var automatic = staffTenureMonths({ joinedOn: person.joinedOn }, r());
      input.placeholder = automatic == null || automatic < 0 ? "月数（留空自动）" : "自动：" + automatic + "个月";
    } else if (type === "age") {
      input.type = "number"; input.min = "0"; input.max = "150"; input.step = "1";
    } else {
      input.type = type;
      if (max) input.maxLength = max;
    }
    input.value = original;
    input.setAttribute("aria-label", field === "tenureMonths" ? "司龄（月数，留空按入职日期计算）" : cell.getAttribute("data-staff-label"));
    input.style.cssText = "box-sizing:border-box;width:100%;min-width:100px;padding:6px;border:1px solid var(--xm-primary,#1677ff);border-radius:4px;background:var(--xm-ui-surface,#fff);color:inherit";
    cell.innerHTML = ""; cell.appendChild(input); active = input;
    var pending = false, closed = false;
    function cancel() { if (closed || pending) return; closed = true; cell.innerHTML = html; active = null; }
    function save() {
      if (closed || pending) return;
      if (!input.checkValidity()) { input.reportValidity(); input.focus(); return; }
      var value = input.value.trim();
      if ((type === "tenure" || type === "age") && value !== "") value = String(Number(value));
      if (value === original) return cancel();
      if (field === "name" && !value) { u(root, "姓名不能为空", true); input.focus(); return; }
      var body = { replace: false }; body[field] = value;
      if (!value && field !== "name") body.clearFields = [field];
      // Returning to work must clear the departure date used by status statistics.
      if (field === "status" && value !== "离职") body.clearFields = ["leftOn"];
      pending = true; input.disabled = true;
      o("/api/hr/staff/" + encodeURIComponent(id), { method: "PUT", body: body }).then(function (result) {
        if (!result.staff || String(staffEditValue(result.staff, field) ?? "") !== value) throw new Error("保存未确认，请重试");
        if (!value && !Object.hasOwn(result.staff, field)) delete person[field];
        if (field === "status" && !result.staff.employmentStage) delete person.employmentStage;
        Object.assign(person, result.staff); closed = true;
        if (active === input) active = null;
        if (state.alive === false) return;
        if (state.tab === "staff" || root.contains(cell)) {
          var current = (state.view.staff || []).find(function (row) { return String(row.id) === id; });
          if (current && current !== person) Object.assign(current, person);
          if (!active) S(root, state.view);
          u(root, "已保存", false);
        }
      }).catch(function (error) {
        pending = false; input.disabled = false; u(root, error.message || "保存失败，请重试", true);
        if (root.contains(input)) input.focus(); else if (active === input) active = null;
      });
    }
    input.addEventListener("blur", save);
    input.addEventListener("keydown", function (event) {
      if (event.isComposing) return;
      if (event.key === "Escape") { event.preventDefault(); cancel(); }
      if (event.key === "Enter") { event.preventDefault(); save(); }
    });
    input.focus(); if (input.type === "text") input.select();
  });
}
function staffLevelOptions(staff, selected) {
  var levels = new Set(staff.map(function (person) { return person.jobLevel; }).filter(Boolean));
  if (selected) levels.add(selected);
  return n(Array.from(levels).sort(function (left, right) { return left.localeCompare(right, "zh"); }), selected);
}

function mountClockLayoutStyles() {
  if (document.getElementById("hr-clock-layout")) return;
  const style = document.createElement("style");
  style.id = "hr-clock-layout";
  style.textContent = `
    .hr-clock .hr-home-head, .hr-clock .hr-clock-head { flex-wrap: wrap; gap: 10px; }
    .hr-clock [data-clock] { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; min-width: 0; container: hr-clock-content / inline-size; }
    .hr-clock [data-clock] > .hr-home-kpis { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
    .hr-clock [data-clock] > .hr-home-kpis .hr-home-kpi-main em { white-space: normal; }
    .hr-clock [data-clock] button.hr-home-kpi { font-family: inherit; color: inherit; text-align: left; cursor: pointer; }
    .hr-clock [data-clock] button.hr-home-kpi:hover,
    .hr-clock [data-clock] button.hr-home-kpi[aria-pressed="true"] { outline: 2px solid var(--xm-primary, #2f6bff); outline-offset: -2px; }
    .hr-clock [data-clock] button.hr-home-kpi:focus-visible { outline: 2px solid var(--xm-primary, #2f6bff); outline-offset: 2px; }
    .hr-clock [data-clock] > .hr-clock-grid { grid-template-columns: minmax(0, 1.35fr) minmax(0, .85fr) minmax(0, 1fr); gap: 16px; }
    .hr-clock [data-clock] > .hr-clock-grid > section { min-width: 0; min-height: 312px; box-sizing: border-box; }
    .hr-clock .hr-clock-trend, .hr-clock .hr-clock-distribution { display: flex; flex-direction: column; }
    .hr-clock-trend-summary { display: flex; align-items: end; justify-content: space-between; gap: 8px;
      padding-bottom: 12px; border-bottom: 1px solid var(--xm-line, #e3e9f3); color: var(--xm-muted, #536480); font-size: 12px; }
    .hr-clock-trend-summary p { display: flex; align-items: baseline; gap: 8px; margin: 0; }
    .hr-clock-trend-summary b { color: var(--xm-ink, #1d2939); font-size: 29px; line-height: 1.1; font-variant-numeric: tabular-nums; }
    .hr-clock-trend-summary b small { margin-inline-start: 3px; color: var(--xm-muted, #536480); font-size: 12px; font-weight: 500; }
    .hr-clock-trend-summary time { white-space: nowrap; }
    .hr-clock-trend-chart { flex: 1; display: flex; min-width: 0;
      --hr-muted: var(--xm-muted, #536480); --hr-line: var(--xm-line, #e3e9f3);
      --hr-primary: var(--xm-primary, #2f6bff); --hr-surface: var(--xm-card, #fff);
      --hr-tint: color-mix(in srgb, var(--hr-primary) 9%, var(--hr-surface)); }
    .hr-clock-trend-chart .hr-chart-x { position: relative; min-height: 1.3em; }
    .hr-clock-trend-chart .hr-chart-x span { position: absolute; left: var(--tick-x); transform: translateX(-50%); white-space: nowrap; }
    .hr-clock-trend-chart .hr-chart-point { pointer-events: none; }
    .hr-clock-trend-chart .hr-chart-point:not(.is-latest) { width: 6px; height: 6px; border-width: 1px; background: var(--hr-primary); }
    .hr-clock-trend-chart .hr-chart-point.is-latest { box-shadow: 0 0 0 3px var(--hr-tint); }
    .hr-clock-trend > .hr-empty { flex: 1; display: grid; place-items: center; }
    .hr-clock .hr-clock-distribution .hr-donut-wrap { flex: 1; min-width: 0; gap: 12px; }
    .hr-clock .hr-clock-distribution .hr-donut { width: min(42%, 140px); height: auto; aspect-ratio: 1; }
    .hr-clock .hr-clock-distribution .hr-legend { flex: 1; min-width: 0; margin: 0; padding: 0; }
    .hr-clock .hr-clock-distribution .hr-legend li { display: grid; grid-template-columns: 7px minmax(0, 1fr) auto auto; gap: 6px; }
    .hr-clock .hr-clock-distribution .hr-legend li span { min-width: 0; overflow-wrap: anywhere; }
    .hr-clock .hr-clock-details .hr-table-wrap { max-width: 100%; overflow-x: auto; }
    .hr-clock .hr-clock-details .hr-table { min-width: 650px; }
    .hr-leave-report { --leave-mark: #667992; min-width: 0; color: var(--xm-ink, #1d2939); }
    .hr-leave-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 18px; margin: 14px 0 10px; }
    .hr-leave-heading { display: flex; align-items: baseline; gap: 10px; }
    .hr-clock .hr-leave-heading h3 { margin: 0; font-size: 16px; }
    .hr-leave-count { color: var(--xm-muted, #536480); font-size: 12px; white-space: nowrap; }
    .hr-clock .hr-leave-filters { display: flex; align-items: center; gap: 8px; margin: 0; }
    .hr-clock .hr-leave-filters input[type="search"] { width: 170px; max-width: 100%; }
    .hr-leave-legend { display: flex; gap: 5px 14px; flex-wrap: wrap; margin: 0 0 10px; font-size: 12px; color: var(--xm-muted, #536480); }
    .hr-leave-legend span { display: inline-flex; align-items: center; gap: 5px; }
    .hr-leave-legend span::before { width: 9px; height: 9px; border-radius: 3px; content: ""; background: var(--leave-mark, #667992); }
    .hr-leave-report [data-tone="comp"], .hr-leave-dialog [data-tone="comp"] { --leave-mark: #2662d0; }
    .hr-leave-report [data-tone="annual"], .hr-leave-dialog [data-tone="annual"] { --leave-mark: #7845bc; }
    .hr-leave-report [data-tone="personal"], .hr-leave-dialog [data-tone="personal"] { --leave-mark: #9a550c; }
    .hr-leave-report [data-tone="sick"], .hr-leave-dialog [data-tone="sick"] { --leave-mark: #18776a; }
    .hr-leave-scroll { max-width: 100%; overflow: auto; border: 1px solid var(--xm-line, #e1e8f3); border-radius: 10px; }
    .hr-leave-matrix {
      --leave-name-width: 122px; --leave-department-width: 148px; --leave-total-width: 150px;
      --leave-head: color-mix(in srgb, var(--xm-primary, #2f6bff) 4%, var(--xm-card, #fff));
      width: 100%; min-width: calc(var(--leave-name-width) + var(--leave-department-width) + var(--leave-total-width) + var(--leave-days) * 29px);
      table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: 12px; font-variant-numeric: tabular-nums;
    }
    .hr-leave-matrix .hr-leave-name-col { width: var(--leave-name-width); }
    .hr-leave-matrix .hr-leave-department-col { width: var(--leave-department-width); }
    .hr-leave-matrix .hr-leave-total-col { width: var(--leave-total-width); }
    .hr-leave-matrix th, .hr-leave-matrix td { padding: 0; text-align: center; border-bottom: 1px solid var(--xm-line, #e1e8f3); }
    .hr-leave-matrix thead { color: var(--xm-muted, #536480); background: var(--leave-head); }
    .hr-leave-matrix thead th { height: 43px; font-weight: 600; }
    .hr-leave-matrix tbody td, .hr-leave-matrix tbody th { height: 56px; background: var(--xm-card, #fff); }
    .hr-leave-matrix tbody tr:last-child > * { border-bottom: 0; }
    .hr-leave-matrix tbody tr:hover > * { background: color-mix(in srgb, var(--xm-primary, #2f6bff) 4%, var(--xm-card, #fff)); }
    .hr-leave-matrix .is-weekend { background: color-mix(in srgb, var(--xm-muted, #536480) 8%, var(--xm-card, #fff)); }
    .hr-leave-matrix .hr-leave-day-today { color: var(--xm-primary-deep, #265bb4); box-shadow: inset 0 -2px var(--xm-primary, #2f6bff); }
    .hr-leave-matrix .hr-leave-day strong { display: block; color: var(--xm-ink, #1d2939); font-size: 13px; }
    .hr-leave-matrix .hr-leave-day small { font-size: 10px; font-weight: 400; }
    .hr-leave-matrix :is(.hr-leave-person, .hr-leave-department, .hr-leave-total) { position: sticky; z-index: 1; text-align: left; padding: 6px 10px; }
    .hr-leave-matrix thead :is(.hr-leave-person, .hr-leave-department, .hr-leave-total) { z-index: 2; background: var(--leave-head); }
    .hr-leave-matrix .hr-leave-person { left: 0; }
    .hr-leave-matrix .hr-leave-department { left: var(--leave-name-width); overflow-wrap: anywhere; }
    .hr-leave-matrix .hr-leave-total { left: calc(var(--leave-name-width) + var(--leave-department-width)); border-right: 1px solid var(--xm-line, #e1e8f3); }
    .hr-leave-person strong, .hr-leave-person small, .hr-leave-total strong, .hr-leave-total small { display: block; line-height: 1.35; }
    .hr-leave-person strong { font-size: 13px; }
    .hr-leave-person small, .hr-leave-total small { color: var(--xm-muted, #536480); font-size: 11px; overflow-wrap: anywhere; }
    .hr-leave-total strong { color: var(--leave-mark, var(--xm-primary-deep, #2459b1)); font-size: 13px; }
    .hr-leave-amount, .hr-leave-total .is-unverified { white-space: nowrap; }
    .hr-leave-total .is-unverified { color: var(--xm-warning, #9a550c); }
    .hr-leave-report .hr-leave-marker {
      display: inline-grid; place-items: center; width: 24px; height: 25px; padding: 0; margin: 2px 0;
      border: 1px solid color-mix(in srgb, var(--leave-mark) 27%, transparent); border-radius: 6px; cursor: pointer; font-weight: 700;
      color: var(--leave-mark); background: color-mix(in srgb, var(--leave-mark) 14%, var(--xm-card, #fff));
    }
    .hr-leave-report .hr-leave-marker:hover { background: color-mix(in srgb, var(--leave-mark) 24%, var(--xm-card, #fff)); }
    .hr-leave-report .hr-leave-marker.is-unverified { border-style: dashed; }
    .hr-leave-marker-list { display: flex; flex-direction: column; align-items: center; justify-content: center; }
    .hr-leave-dialog { box-sizing: border-box; width: min(470px, calc(100vw - 28px)); max-height: min(640px, 85vh); padding: 18px;
      border: 1px solid var(--xm-line, #e1e8f3); border-radius: 13px; background: var(--xm-card, #fff); color: var(--xm-ink, #1d2939); }
    .hr-leave-dialog::backdrop { background: #182a49aa; }
    .hr-leave-dialog-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--xm-line, #e1e8f3); }
    .hr-clock .hr-leave-dialog-head h3 { margin: 0; font-size: 17px; }
    .hr-leave-dialog ol { list-style: none; padding: 0; margin: 0; }
    .hr-leave-dialog li { padding: 10px 0; border-bottom: 1px solid var(--xm-line, #e1e8f3); }
    .hr-leave-dialog li:last-child { border-bottom: 0; padding-bottom: 0; }
    .hr-leave-dialog li b { color: var(--leave-mark, var(--xm-ink, #1d2939)); }
    .hr-leave-dialog li p { margin: 5px 0 0; font-size: 12px; color: var(--xm-muted, #536480); }
    @container hr-clock-content (max-width: 600px) {
      .hr-leave-matrix { --leave-name-width: 86px; --leave-department-width: 100px; --leave-total-width: 94px; }
      .hr-leave-matrix :is(.hr-leave-person, .hr-leave-department, .hr-leave-total) { padding-inline: 6px; }
      .hr-clock .hr-leave-filters input[type="search"] { flex: 1 1 140px; }
    }
    .hr-clock-pending { display: flex; flex-direction: column; container: hr-clock-pending / inline-size; }
    .hr-clock-pending-head { display: flex; flex: none; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
    .hr-clock .hr-clock-pending-head h3 { margin: 0; }
    .hr-clock-pending-head time { margin-inline-start: auto; color: var(--xm-muted, #536480); font-size: 12px; }
    .hr-clock-pending-total { border-radius: 5px; background: var(--xm-primary-soft, #edf4ff); color: var(--xm-primary-deep, #265bb4); padding: 2px 6px; font-size: 12px; }
    .hr-clock-pending-groups { display: flex; flex: 1; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; }
    .hr-clock-pending-group {
      --clock-exception-color: color-mix(in srgb, var(--xm-warning, #b45309) 64%, var(--xm-ink, #1d2939));
      display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 8px; border: 1px solid var(--xm-line, #e3e9f3); border-radius: 9px;
      background: var(--xm-card, #fff);
    }
    .hr-clock-pending-group.is-late { flex: none; }
    .hr-clock-pending-group.is-absent { --clock-exception-color: color-mix(in srgb, var(--xm-danger, #b42332) 64%, var(--xm-ink, #1d2939)); }
    .hr-clock-pending-group h4 { display: flex; flex: none; align-items: center; gap: 6px; margin: 0 0 6px; padding: 0 3px; font-size: 13px; }
    .hr-clock-pending-group h4::before { content: ""; width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--clock-exception-color); }
    .hr-clock-pending-group h4 span { margin-inline-start: auto; color: var(--clock-exception-color); font-size: 12px; }
    .hr-clock-pending-list { display: grid; align-content: start; gap: 4px; list-style: none; margin: 0; padding: 0; min-height: 0; max-height: 75px;
      overflow: auto; scrollbar-width: thin; scrollbar-color: var(--xm-line, #dae2ee) transparent; }
    .hr-clock-pending-group.is-absent .hr-clock-pending-list { max-height: 96px; }
    .hr-clock-pending-group.is-monthly-late .hr-clock-pending-list { max-height: 84px; }
    .hr-clock-pending-list li { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; padding: 4px 7px; border-radius: 6px; background: var(--xm-bg, #f5f7fb); }
    .hr-clock-pending-person { display: grid; flex: 1; min-width: 0; gap: 1px; }
    .hr-clock-pending-person strong { color: var(--xm-ink, #1d2939); font-size: 13px; line-height: 15px; overflow-wrap: anywhere; }
    .hr-clock-pending-person small { color: var(--xm-muted, #536480); font-size: 11px; line-height: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hr-clock-pending-group.is-monthly-late .hr-clock-pending-person { display: flex; align-items: baseline; gap: 6px; }
    .hr-clock-pending-group.is-monthly-late .hr-clock-pending-person strong { flex: none; max-width: 60%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hr-clock-pending-time { flex: none; color: var(--clock-exception-color); font-size: 12px; white-space: nowrap; }
    .hr-clock-pending-empty { margin: 0; padding: 4px 3px; color: var(--xm-muted, #536480); font-size: 12px; }
    @container hr-clock-pending (min-width: 335px) {
      .hr-clock-pending-group.is-absent .hr-clock-pending-list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 5px; }
      .hr-clock-pending-group.is-absent li { min-height: 20px; box-sizing: border-box; padding-block: 2px; }
      .hr-clock-pending-group.is-absent .hr-clock-pending-person { display: flex; align-items: baseline; gap: 5px; }
      .hr-clock-pending-group.is-absent strong { flex: none; max-width: 65%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    }
    @container hr-clock-pending (min-width: 620px) {
      .hr-clock-pending-groups { display: grid; grid-template-columns: minmax(0, .75fr) minmax(0, 1.25fr); align-items: start; }
      .hr-clock-pending-group.is-monthly-late { grid-column: 1 / -1; }
    }
    @container hr-clock-content (max-width: 1139px) {
      .hr-clock [data-clock] > .hr-home-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .hr-clock [data-clock] > .hr-clock-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .hr-clock [data-clock] > .hr-clock-grid > section { min-height: 0; height: 240px; }
      .hr-clock [data-clock] > .hr-clock-grid > .hr-clock-pending { grid-column: 1 / -1; height: auto; }
    }
    @container hr-clock-content (max-width: 615px) {
      .hr-clock [data-clock] > .hr-home-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
      .hr-clock [data-clock] > .hr-clock-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; }
      .hr-clock [data-clock] > .hr-clock-grid > section { height: auto; }
      .hr-clock .hr-clock-distribution .hr-donut-wrap { flex: none; }
      .hr-clock .hr-home-kpi .hr-home-icon { width: 30px; height: 30px; border-radius: 8px; }
      .hr-clock .hr-home-kpi .hr-home-icon svg { width: 17px; height: 17px; }
    }
  `;
  document.head.appendChild(style);
}

function clockTrendMarkup(clock) {
  const last = clock.series.findLast((day) => day.active !== null);
  const content = clock.trendUnavailable ? '<div class="hr-empty">近 7 天数据读取失败</div>' : last ? `
    <div class="hr-clock-trend-summary">
      <p>实际出勤 <b>${a(last.active)}<small>人</small></b></p>
      <time datetime="${a(last.date)}">${a(last.date.slice(5))}</time>
    </div>
    <div class="hr-clock-trend-chart">${dashboardChart(clock.series, "active", { label: "实际出勤人数", calendar: true })}</div>` :
    '<div class="hr-empty">近 7 天暂无打卡记录</div>';
  return '<section class="hr-card hr-home-card hr-clock-trend"><h3>近 7 天出勤趋势</h3>' + content + '</section>';
}

function calendarMonthEnd(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
}

function clockMonthEnd(month, today) {
  return month === today.slice(0, 7) ? today : calendarMonthEnd(month);
}

function clockTrendDates(month, today) {
  const [year, monthNumber, endDay] = clockMonthEnd(month, today).split("-").map(Number);
  return Array.from({ length: 7 }, (_, index) => new Date(Date.UTC(year, monthNumber - 1, endDay + index - 6)).toISOString().slice(0, 10));
}

function clockTrendSeries(dates, recordedDays, rows) {
  const counts = new Map(dates.filter((date) => recordedDays[date]).map((date) => [date, 0]));
  for (const { date, status } of rows) {
    if (counts.has(date) && (status === "正常" || status === "迟到")) counts.set(date, counts.get(date) + 1);
  }
  return dates.map((date) => ({ date, active: counts.get(date) ?? null }));
}

async function loadClockMonth(state, month) {
  const trendDates = clockTrendDates(month, r());
  const cache = state.clocks || (state.clocks = {});
  if (cache[month]?.trendDates.at(-1) === trendDates.at(-1)) return cache[month];
  const firstDay = trendDates[0];
  const firstMonth = firstDay.slice(0, 7);
  const [attendance, overtime, timeoff, staff, previous] = await Promise.all([
    o("/api/hr/attendance?month=" + encodeURIComponent(month)),
    o("/api/hr/overtime?month=" + encodeURIComponent(month)).catch(() => ({})),
    o("/api/hr/timeoff").catch(() => null),
    o("/api/hr/staff").catch(() => null),
    firstMonth === month ? {} : o("/api/hr/attendance?month=" + encodeURIComponent(firstMonth)).catch(() => null)
  ]);
  const data = {
    month, trendDates, trendUnavailable: previous === null, leavesUnavailable: timeoff === null, staffUnavailable: staff === null,
    punches: attendance?.punches || [],
    previousPunches: (previous?.punches || []).filter((row) => row.workDate >= firstDay && row.workDate < `${month}-01`),
    overtime: overtime?.overtime || [], leaves: timeoff?.leaves || [], staff: staff?.staff || []
  };
  if (!data.trendUnavailable && !data.leavesUnavailable && !data.staffUnavailable) cache[month] = data;
  return data;
}

function clockFilters(root, defaultDate) {
  const dept = root.getAttribute("data-clock-dept") || "";
  return {
    date: root.getAttribute("data-clock-date") || defaultDate,
    dept: clockExcludedDepartments.has(hrSearchKey(dept)) ? "" : dept,
    status: root.getAttribute("data-clock-status") || "",
    q: root.getAttribute("data-clock-q") || ""
  };
}

async function loadClockView(root, state, month) {
  const date = root.getAttribute("data-clock-date");
  const monthData = await loadClockMonth(state, month);
  if (!date || date.slice(0, 7) === month) return monthData;
  const cached = state.view;
  if (cached?.detailDate === date && cached.monthData === monthData && !cached.detailError) return cached;
  const search = new URLSearchParams({ date });
  const view = { ...monthData, monthData, detailDate: date };
  try {
    view.detailPunches = (await o("/api/hr/attendance?" + search)).punches || [];
  } catch (error) {
    view.detailError = error.message || "读取失败";
  }
  return view;
}

function readClockDate(root) {
  const input = root.querySelector("[data-clock-date]");
  if (!input || !input.validity.valid) return false;
  if (input.value) root.setAttribute("data-clock-date", input.value);
  else root.removeAttribute("data-clock-date");
  root.setAttribute("data-clock-page", "1");
  return true;
}

function clockRosterMemberOn(person, date) {
  if (person.joinedOn && person.joinedOn > date) return false;
  if (person.leftOn) return person.leftOn > date;
  return person.status !== "离职";
}

function clockRosterKey(person) {
  if (person.orgPersonId) return `org:${person.orgPersonId}`;
  if (person.id) return `staff:${person.id}`;
  return `account:${person.dingtalkUserId || person.name || ""}`;
}

function clockRosterPunches(punches, roster) {
  const byOrg = new Map(roster.filter((person) => person.orgPersonId).map((person) => [person.orgPersonId, person]));
  const byUser = new Map(roster.filter((person) => person.dingtalkUserId).map((person) => [person.dingtalkUserId, person]));
  const byJob = new Map();
  const byName = new Map();
  for (const person of roster) {
    const name = String(person.name || "").trim();
    const job = String(person.jobNumber || "").trim();
    if (name) byName.set(name, byName.has(name) ? null : person);
    if (job) byJob.set(job, byJob.has(job) ? null : person);
  }
  return punches.flatMap((punch) => {
    let person = byOrg.get(punch.personId) || byUser.get(punch.dingtalkUserId);
    if (!person && !punch.personId) {
      const job = String(punch.jobNumber || "").trim();
      const legacy = (job && byJob.get(job)) || byName.get(String(punch.userName || "").trim());
      if (legacy && !legacy.dingtalkUserId && (!job || !legacy.jobNumber || job === legacy.jobNumber)) person = legacy;
    }
    if (!person || !clockRosterMemberOn(person, punch.workDate)) return [];
    return [{ ...punch, rosterKey: clockRosterKey(person), personId: person.orgPersonId || 0, userName: person.name || punch.userName,
      department: punch.department || person.department, jobNumber: person.jobNumber || punch.jobNumber }];
  });
}

function clockAttendanceRows(punches, roster, leaves) {
  const organizationByUser = new Map(roster.filter((person) => person.dingtalkUserId && person.orgPersonId)
    .map((person) => [person.dingtalkUserId, person.orgPersonId]));
  const punchesByPersonDay = new Map();
  for (const punch of punches) {
    if (!punch.workDate) continue;
    const id = punch.dingtalkUserId || punch.userName || "";
    const orgPersonId = punch.personId || organizationByUser.get(punch.dingtalkUserId);
    const personKey = punch.rosterKey || (orgPersonId ? `org:${orgPersonId}` : `account:${id}`);
    const key = `${personKey}|${punch.workDate}`;
    let row = punchesByPersonDay.get(key);
    if (!row) {
      row = { id, rosterKey: punch.rosterKey, date: punch.workDate, name: "", dept: "", job: "", on: "", off: "", label: "", late: 0 };
      punchesByPersonDay.set(key, row);
    }
    row.name = punch.userName || row.name;
    row.dingtalkUserId = punch.dingtalkUserId || row.dingtalkUserId;
    row.orgPersonId = orgPersonId || row.orgPersonId;
    row.dept = punch.department || row.dept;
    row.job = punch.jobNumber || row.job;
    const isClockOut = punch.checkType === "OffDuty";
    if (punch.checkAt) row[isClockOut ? "off" : "on"] = punch.checkAt;
    row.label = punch.label || row.label;
    if (!isClockOut) {
      row.late = Math.max(row.late, Number(punch.lateMinutes) || 0);
      if (row.late > 0 || ["Late", "SeriousLate"].includes(punch.timeResult) ||
          ["迟到", "严重迟到"].includes(punch.label)) row.lateCheck = true;
    }
  }
  const rows = [...punchesByPersonDay.values()];
  const recordedDays = Object.create(null);
  for (const row of rows) recordedDays[row.date] = 1;
  const leaveByPersonDay = new Map();
  for (const date of Object.keys(recordedDays)) {
    for (const leave of leaves) {
      if (!M(leave, date)) continue;
      const name = leave.leaveName || "请假";
      if (leave.dingtalkUserId) leaveByPersonDay.set(`ding:${leave.dingtalkUserId}|${date}`, name);
      if (leave.personId) leaveByPersonDay.set(`org:${leave.personId}|${date}`, name);
    }
    for (const person of roster) {
      if (!clockRosterMemberOn(person, date)) continue;
      const rosterKey = clockRosterKey(person);
      if (punchesByPersonDay.has(`${rosterKey}|${date}`)) continue;
      const id = person.dingtalkUserId || person.name || "";
      rows.push({ id, rosterKey, dingtalkUserId: person.dingtalkUserId, orgPersonId: person.orgPersonId, date, name: person.name || "", dept: person.department || "", job: person.jobNumber || "", on: "", off: "", label: "", late: 0 });
    }
  }
  for (const row of rows) {
    row.leaveName = (row.dingtalkUserId && leaveByPersonDay.get(`ding:${row.dingtalkUserId}|${row.date}`)) ||
      (row.orgPersonId && leaveByPersonDay.get(`org:${row.orgPersonId}|${row.date}`)) ||
      (/请假|调休/.test(row.label) ? row.label : "");
    if (row.leaveName) row.status = "请假";
    else if (row.lateCheck) row.status = "迟到";
    else row.status = row.on || row.off ? "正常" : "缺勤";
    const start = Date.parse(String(row.on).replace(" ", "T"));
    const end = Date.parse(String(row.off).replace(" ", "T"));
    row.hours = start && end && end > start ? ((end - start) / 36e5).toFixed(1) : "";
  }
  return { rows, recordedDays };
}

function clockMonthlyLatePeople(rows, month, end) {
  const orgByUser = new Map(rows.filter((row) => row.orgPersonId && row.dingtalkUserId)
    .map((row) => [row.dingtalkUserId, row.orgPersonId]));
  const people = new Map();
  for (const row of rows) {
    if (row.status !== "迟到" || row.date.slice(0, 7) !== month || row.date > end) continue;
    const orgId = row.orgPersonId || orgByUser.get(row.dingtalkUserId);
    const key = row.rosterKey || (orgId ? `org:${orgId}` : row.dingtalkUserId ? `ding:${row.dingtalkUserId}` :
      row.job ? `job:${row.job}` : row.id ? `name:${row.id}` : "");
    if (!key) continue;
    if (!people.has(key)) people.set(key, { name: "", dept: "", job: "", last: "", dates: new Set() });
    const person = people.get(key);
    person.dates.add(row.date);
    if (row.date >= person.last) {
      person.name = row.name || person.name;
      person.dept = row.dept || person.dept;
      person.job = row.job || person.job;
      person.last = row.date;
    }
  }
  return [...people.values()].filter((person) => person.dates.size >= 3)
    .map(({ name, dept, job, dates }) => ({ name, dept, job, lateCount: dates.size }));
}

function hrSearchKey(value) {
  return String(value || "").replace(/\s+/g, "").toLowerCase();
}

function clockEmployeeName(name, userId) {
  const value = String(name || "").trim();
  return value === userId || /^\d+$/.test(value) ? "" : value;
}

const clockTabs = [
  ["detail", "考勤明细"],
  ["leave", "请假记录"],
  ["rule", "考勤规则"]
];

const clockExcludedDepartments = new Set(["工商部", "客服部", "数据维护", "影刀"]);

function clockAttended(row) {
  return row.status === "正常" || row.status === "迟到";
}

function clockView(root, data) {
  const today = r();
  const month = data.month || today.slice(0, 7);
  const end = clockMonthEnd(month, today);
  const days = Array.from({ length: Number(end.slice(8)) }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
  const staff = (data.staff || []).filter((person) => person && !person.externalAttendance);
  const staffByUser = new Map(staff.filter((person) => person.dingtalkUserId).map((person) => [person.dingtalkUserId, person]));
  const staffByOrg = new Map(staff.filter((person) => person.orgPersonId).map((person) => [person.orgPersonId, person]));
  const rawPunches = (data.punches || []).concat(data.previousPunches || []);
  const departmentByUser = new Map();
  const departmentByOrg = new Map();
  for (const punch of rawPunches) {
    if (!hrSearchKey(punch.department)) continue;
    if (punch.dingtalkUserId && punch.workDate >= (departmentByUser.get(punch.dingtalkUserId)?.workDate || "")) {
      departmentByUser.set(punch.dingtalkUserId, punch);
    }
    if (punch.personId && punch.workDate >= (departmentByOrg.get(punch.personId)?.workDate || "")) {
      departmentByOrg.set(punch.personId, punch);
    }
  }
  const inClockScope = (row) => {
    const personId = row.personId || row.orgPersonId;
    const departments = [row.department, staffByUser.get(row.dingtalkUserId)?.department, staffByOrg.get(personId)?.department]
      .map(hrSearchKey).filter(Boolean);
    if (departments.length) return departments.every((department) => !clockExcludedDepartments.has(department));
    const recorded = departmentByUser.get(row.dingtalkUserId) || departmentByOrg.get(personId);
    return !clockExcludedDepartments.has(hrSearchKey(recorded?.department));
  };
  const roster = staff.filter(inClockScope);
  const punches = rawPunches.filter(inClockScope);
  const punchNames = new Map();
  for (const { dingtalkUserId, userName } of punches) {
    const name = clockEmployeeName(userName, dingtalkUserId);
    if (dingtalkUserId && name && !punchNames.has(dingtalkUserId)) {
      punchNames.set(dingtalkUserId, name);
    }
  }
  const leaves = (data.leaves || []).filter(inClockScope).map((row) => {
    const { dingtalkUserId, personId, userName } = row;
    const byUser = staffByUser.get(dingtalkUserId);
    const byOrg = staffByOrg.get(personId);
    const matchedPersonId = personId || byUser?.orgPersonId;
    const recorded = departmentByOrg.get(matchedPersonId) || departmentByUser.get(dingtalkUserId);
    const names = [byUser?.name, byOrg?.name, userName, punchNames.get(dingtalkUserId)];
    const displayName = names.map((name) => clockEmployeeName(name, dingtalkUserId)).find(Boolean) || "姓名未匹配";
    return { ...row, displayName, matchedPersonId,
      department: recorded?.department || row.department || byUser?.department || byOrg?.department,
      jobNumber: byUser?.jobNumber || byOrg?.jobNumber };
  });
  const monthly = clockAttendanceRows(staff.length ? clockRosterPunches(punches, roster) : punches, roster, leaves);
  const ref = days.findLast((date) => monthly.recordedDays[date]) || end;
  const expected = roster.filter((person) => clockRosterMemberOn(person, ref)).length;
  const dayRows = monthly.rows.filter((row) => row.date === ref);
  const count = (status) => dayRows.filter((row) => row.status === status).length;
  const came = dayRows.filter(clockAttended).length;
  const { date, dept, status, q } = clockFilters(root, ref);
  const inMonth = date.slice(0, 7) === month;
  const detailLoaded = data.detailDate === date;
  const detailReady = inMonth || (detailLoaded && !data.detailError);
  const otherMonthPunches = (data.detailPunches || []).filter(inClockScope);
  const availableRows = inMonth ? monthly.rows : detailReady ?
    clockAttendanceRows(staff.length ? clockRosterPunches(otherMonthPunches, roster) : otherMonthPunches, roster, leaves).rows : [];
  const detailRows = availableRows.filter((row) => row.date === date);
  const key = hrSearchKey(q);
  const rows = detailRows.filter((row) => (!dept || row.dept === dept) &&
    (!status || (status === "实际出勤" ? clockAttended(row) : row.status === status)) &&
    [row.name, row.job].some((value) => hrSearchKey(value).includes(key)))
    .sort((left, right) => left.name.localeCompare(right.name, "zh"));
  const depts = [...new Set([dept, ...detailRows.map((row) => row.dept)].filter(Boolean))].sort((left, right) => left.localeCompare(right, "zh"));
  const dayOvertime = (data.overtime || []).filter((row) => row.workDate === ref && inClockScope(row));
  const selectedView = root.getAttribute("data-clock-view");
  return {
    month, ref, dayRows, monthlyLatePeople: clockMonthlyLatePeople(monthly.rows, month, end),
    came, expected: expected || came, know: expected > 0,
    absent: expected ? count("缺勤") : 0, late: count("迟到"), leave: count("请假"),
    rate: (value) => expected ? Math.round(value / expected * 1000) / 10 : 0,
    series: clockTrendSeries(data.trendDates || clockTrendDates(month, today), monthly.recordedDays, monthly.rows),
    trendUnavailable: data.trendUnavailable,
    otCount: new Set(dayOvertime.map((row) => row.personId)).size,
    otHours: Math.round(10 * dayOvertime.reduce((total, row) => total + (Number(row.hours) || 0), 0)) / 10,
    date, dept, status, q, depts, rows, leaves, leavesUnavailable: data.leavesUnavailable,
    detailReady, detailError: detailLoaded ? data.detailError : "",
    page: Number(root.getAttribute("data-clock-page")) || 1,
    view: clockTabs.some(([id]) => id === selectedView) ? selectedView : "detail"
  };
}

function clockDetailsMarkup() {
  return `<div class="hr-clock-filters">
    <input data-clock-q aria-label="搜索员工姓名或工号" placeholder="搜索员工姓名 / 工号" />
    <select data-clock-dept aria-label="所属部门"></select>
    <select data-clock-status aria-label="考勤状态"><option value="">考勤状态：全部</option>
      ${["实际出勤", "正常", "迟到", "缺勤", "请假"].map((status) => `<option>${status}</option>`).join("")}
    </select>
    <input type="date" data-clock-date aria-label="考勤日期" />
    <button type="button" data-act="clock-query">查询</button>
    <button type="button" data-act="clock-reset">重置</button>
  </div><div data-clock-results></div>`;
}

function leaveCalendarDays(start, end) {
  return (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
}

function leaveDateLabel(date) {
  return `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;
}

function clockLeaveEntry(leave, monthStart, monthEnd) {
  const startAt = String(leave.startAt || "");
  const endAt = String(leave.endAt || startAt);
  const start = startAt.slice(0, 10);
  const endDate = endAt.slice(0, 10);
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!datePattern.test(start) || !datePattern.test(endDate)) return null;
  const endAtMidnight = endDate > start && endAt.slice(11, 16) === "00:00";
  const end = endAtMidnight ? dt(endDate, -1) : endDate;
  if (!Number.isFinite(leaveCalendarDays(start, end)) || start > end || start > monthEnd || end < monthStart) return null;

  const first = start < monthStart ? monthStart : start;
  const last = end > monthEnd ? monthEnd : end;
  const crossesMonth = first !== start || last !== end;
  const fromTime = startAt.slice(11, 16);
  const toTime = endAt.slice(11, 16);
  const wholeDays = (!fromTime || fromTime === "00:00") && (!toTime || toTime === "23:59" || endAtMidnight);
  const amount = Number(leave.duration);
  const hasAmount = String(leave.duration ?? "").trim() !== "" && Number.isFinite(amount) && amount >= 0;
  const fullDayAmount = hasAmount && wholeDays && amount === leaveCalendarDays(start, end) * 100;
  const inferredDay = fullDayAmount && fromTime && toTime;
  const unit = leave.durationUnit === "percent_hour" ? "小时" : leave.durationUnit === "percent_day" || inferredDay ? "天" : "";
  const type = leave.leaveName?.includes("调休") ? "调休" : leave.leaveName || "请假";
  const entry = { first, last, startAt, endAt, type };
  if (!hasAmount) return { ...entry, note: "时长待核实" };
  if (!unit) return { ...entry, note: "单位待核实" };
  if (crossesMonth && !(unit === "天" && fullDayAmount)) return { ...entry, note: "跨月时长待核实" };
  return { ...entry, unit, amount: crossesMonth ? leaveCalendarDays(first, last) * 100 : amount };
}

const leaveAmountFormat = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });

function leaveAmountText(amount, unit) {
  return `${leaveAmountFormat.format(amount / 100)} ${unit}`;
}

function clockLeavePeople(leaves, month) {
  const monthStart = `${month}-01`;
  const monthEnd = calendarMonthEnd(month);
  const personIds = new Map(leaves.filter((row) => row.dingtalkUserId && row.matchedPersonId)
    .map((row) => [row.dingtalkUserId, row.matchedPersonId]));
  const groups = new Map();
  leaves.forEach((leave, index) => {
    const entry = clockLeaveEntry(leave, monthStart, monthEnd);
    if (!entry) return;
    const personId = leave.matchedPersonId || personIds.get(leave.dingtalkUserId);
    const identity = personId ? `person:${personId}` : leave.dingtalkUserId ? `ding:${leave.dingtalkUserId}` : `record:${index}`;
    if (!groups.has(identity)) groups.set(identity, { identity, name: "姓名未匹配", department: "", jobNumber: "", entries: [] });
    const group = groups.get(identity);
    if (leave.displayName && leave.displayName !== "姓名未匹配") group.name = leave.displayName;
    group.department ||= leave.department;
    group.jobNumber ||= leave.jobNumber;
    group.entries.push(entry);
  });
  return [...groups.values()].sort((left, right) => left.name.localeCompare(right.name, "zh") ||
    String(left.jobNumber || "").localeCompare(String(right.jobNumber || "")));
}

const leaveTypeTones = new Map([["调休", "comp"], ["年假", "annual"], ["事假", "personal"], ["病假", "sick"]]);

function clockLeaveTypes(entries) {
  return [...new Set(entries.map((entry) => entry.type))]
    .sort((left, right) => Number(right === "调休") - Number(left === "调休") || left.localeCompare(right, "zh"));
}

function clockLeaveTotals(entries) {
  return clockLeaveTypes(entries).map((type, index) => {
    const matches = entries.filter((entry) => entry.type === type);
    const totals = ["天", "小时"].filter((unit) => matches.some((entry) => entry.unit === unit))
      .map((unit) => leaveAmountText(matches.reduce((sum, entry) => sum + (entry.unit === unit ? entry.amount : 0), 0), unit));
    const unverified = matches.some((entry) => entry.note);
    const tag = index === 0 ? "strong" : "small";
    const amounts = totals.map((value, part) =>
      `<span class="hr-leave-amount">${a(part ? "+ " + value : type + " " + value)}</span>`).join(" ");
    const note = unverified ? ` <span class="is-unverified">${a(amounts ? "+ " : type + " ")}待核实</span>` : "";
    return `<${tag} data-tone="${leaveTypeTones.get(type) || "other"}">${amounts}${note}</${tag}>`;
  }).join("");
}

function clockLeaveMatrix(people, month, type) {
  const today = r();
  const days = Array.from({ length: Number(calendarMonthEnd(month).slice(8)) }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, "0")}`;
    const weekday = new Date(date).getUTCDay();
    return { date, number: index + 1, weekday, className: weekday === 0 || weekday === 6 ? " is-weekend" : "" };
  });
  const headings = days.map(({ date, number, weekday, className }) =>
    `<th scope="col" class="hr-leave-day${className}${date === today ? " hr-leave-day-today" : ""}" aria-label="${leaveDateLabel(date)}"><strong>${number}</strong><small>${"日一二三四五六"[weekday]}</small></th>`).join("");
  const rows = people.map((person) => {
    const { identity, name, department, jobNumber } = person;
    const entries = type ? person.entries.filter((entry) => entry.type === type) : person.entries;
    const cells = days.map(({ date, className }) => {
      const matches = entries.filter((entry) => entry.first <= date && entry.last >= date);
      const markers = clockLeaveTypes(matches).map((kind) => {
        const unverified = matches.some((entry) => entry.type === kind && entry.note);
        const label = `${name} ${leaveDateLabel(date)} ${kind}${unverified ? " 时长待核实" : ""}`;
        return `<button type="button" class="hr-leave-marker${unverified ? " is-unverified" : ""}" data-tone="${leaveTypeTones.get(kind) || "other"}"
          data-clock-leave-cell data-person="${a(identity)}" data-day="${date}" data-kind="${a(kind)}" aria-label="${a(label)}" title="${a(label)}">${a(kind.charAt(0))}</button>`;
      }).join("");
      return `<td class="${className.trim()}">${markers ? `<div class="hr-leave-marker-list">${markers}</div>` : ""}</td>`;
    }).join("");
    return `<tr><th scope="row" class="hr-leave-person"><strong>${a(name)}</strong>${jobNumber ? `<small>${a(jobNumber)}</small>` : ""}</th>
      <td class="hr-leave-department">${a(department || "—")}</td>
      <td class="hr-leave-total">${clockLeaveTotals(entries)}</td>${cells}</tr>`;
  }).join("");
  return `<div class="hr-leave-scroll" tabindex="0" role="region" aria-label="月度请假日历">
    <table class="hr-leave-matrix" style="--leave-days:${days.length}">
      <colgroup><col class="hr-leave-name-col"><col class="hr-leave-department-col"><col class="hr-leave-total-col"><col span="${days.length}"></colgroup>
      <thead><tr><th scope="col" class="hr-leave-person">员工</th><th scope="col" class="hr-leave-department">所属部门</th><th scope="col" class="hr-leave-total">本月合计</th>${headings}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function renderClockLeave(root, view) {
  const monthInput = root.querySelector("[data-clock-leave-month]");
  if (!monthInput) return;
  const people = clockLeavePeople(view.leaves, monthInput.value);
  const types = clockLeaveTypes(people.flatMap((person) => person.entries));
  const requested = root.getAttribute("data-clock-leave-type") || "";
  const type = types.includes(requested) ? requested : "";
  const select = root.querySelector("[data-clock-leave-type]");
  if (select.options.length !== types.length + 1 || types.some((kind, index) => select.options[index + 1]?.value !== kind)) {
    select.replaceChildren(new Option("全部假种", ""), ...types.map((kind) => new Option(kind, kind)));
  }
  select.value = type;
  const query = hrSearchKey(root.getAttribute("data-clock-leave-search"));
  const matches = people.filter((person) => (!type || person.entries.some((entry) => entry.type === type)) &&
    [person.name, person.jobNumber, person.department].some((value) => hrSearchKey(value).includes(query)));
  const count = root.querySelector("[data-clock-leave-count]");
  const result = root.querySelector("[data-clock-leave-results]");
  const legend = root.querySelector("[data-clock-leave-legend]");
  count.textContent = view.leavesUnavailable ? "" : `${matches.length} 人`;
  legend.innerHTML = (type ? [type] : types).map((kind) =>
    `<span data-tone="${leaveTypeTones.get(kind) || "other"}">${a(kind)}</span>`).join("");
  const scroll = result.querySelector(".hr-leave-scroll")?.scrollLeft || 0;
  if (view.leavesUnavailable) {
    result.innerHTML = '<div class="hr-empty" role="status">请假记录读取失败，请刷新页面后重试</div>';
  } else if (!matches.length) {
    result.innerHTML = `<div class="hr-empty" role="status">${people.length ? "没有符合条件的员工" : "这个月还没有请假记录"}</div>`;
  } else {
    result.innerHTML = clockLeaveMatrix(matches, monthInput.value, type);
    result.firstElementChild.scrollLeft = scroll;
  }
}

function clockLeaveMarkup(root, view) {
  const month = root.getAttribute("data-clock-leave-month") || view.month;
  const query = root.getAttribute("data-clock-leave-search") || "";
  return `<section class="hr-leave-report" aria-labelledby="hr-leave-heading">
    <div class="hr-leave-toolbar">
      <div class="hr-leave-heading"><h3 id="hr-leave-heading">月度请假日历</h3><span class="hr-leave-count" data-clock-leave-count aria-live="polite"></span></div>
      <div class="hr-clock-filters hr-leave-filters">
        <input type="month" data-clock-leave-month aria-label="请假月份" value="${a(month)}" />
        <input type="search" data-clock-leave-search aria-label="搜索员工姓名、工号或部门" placeholder="姓名 / 工号 / 部门" value="${a(query)}" />
        <select data-clock-leave-type aria-label="假种"><option value="">全部假种</option></select>
      </div>
    </div>
    <div class="hr-leave-legend" data-clock-leave-legend></div>
    <div data-clock-leave-results></div>
    <dialog class="hr-leave-dialog" data-clock-leave-dialog aria-labelledby="hr-leave-dialog-heading">
      <div class="hr-leave-dialog-head"><h3 id="hr-leave-dialog-heading"></h3><form method="dialog"><button class="hr-mini" autofocus>关闭</button></form></div>
      <ol></ol>
    </dialog>
  </section>`;
}

function openClockLeaveDate(root, view, button) {
  const month = root.querySelector("[data-clock-leave-month]").value;
  const { person: identity, day, kind } = button.dataset;
  const person = clockLeavePeople(view.leaves, month).find((row) => row.identity === identity);
  if (!person) return;
  const dialog = root.querySelector("[data-clock-leave-dialog]");
  const entries = person.entries.filter((entry) => entry.type === kind && entry.first <= day && entry.last >= day)
    .sort((left, right) => left.startAt.localeCompare(right.startAt));
  dialog.querySelector("h3").textContent = `${person.name} · ${leaveDateLabel(day)}`;
  dialog.querySelector("ol").innerHTML = entries.map((entry) =>
    `<li data-tone="${leaveTypeTones.get(kind) || "other"}"><b>${a(kind)}</b>
      <p>${a(entry.startAt)} – ${a(entry.endAt)}</p>
      <p>${a(entry.note || `本月计入 ${leaveAmountText(entry.amount, entry.unit)}`)}</p></li>`).join("");
  dialog.showModal();
}

const hrComposing = new WeakSet();

function applyHrSearch(root, state, input) {
  if (!state.view || !root.contains(input)) return;
  if (state.tab === "clock" && input.hasAttribute("data-clock-leave-search")) {
    root.setAttribute("data-clock-leave-search", input.value);
    renderClockLeave(root, clockView(root, state.view));
    return;
  }
  if (state.tab === "recruit" && input.hasAttribute("data-recruit-search")) {
    if (state.view.pending) recruitPendingRows(input.closest(".hr-recruit"), state.view);
    return;
  }
  const field = ["data-staff-search", "data-org-q", "data-org-person", "data-clock-q"].find((name) => input.hasAttribute(name));
  if (!field) return;
  const focused = document.activeElement === input;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const direction = input.selectionDirection;
  const value = input.value;
  if (field === "data-staff-search") {
    root.setAttribute("data-staff-page", "1");
    S(root, state.view);
  } else if (field === "data-clock-q") {
    if ((root.getAttribute(field) || "") === input.value) return;
    root.setAttribute(field, input.value);
    root.setAttribute("data-clock-page", "1");
    if (!state.clockPending) renderClock(root, state.view, true);
  } else {
    root.setAttribute(field, input.value);
    C(root, state.view);
  }
  const next = root.querySelector(`[${field}]`);
  if (focused && next && next !== input) {
    if (next.value !== value) next.value = value;
    next.focus({ preventScroll: true });
    next.setSelectionRange?.(start, end, direction);
  }
}

function clearClockDate(root) {
  root.removeAttribute("data-clock-date");
  root.removeAttribute("data-clock-page");
}

function selectClockSummary(root, state, status) {
  clearClockDate(root);
  root.removeAttribute("data-clock-q");
  root.removeAttribute("data-clock-dept");
  root.setAttribute("data-clock-status", status);
  root.setAttribute("data-clock-view", "detail");
  if (state.clockPending) D(root, state);
  else renderClock(root, state.view, true);
  const details = root.querySelector('[data-clock-view="detail"]');
  details?.focus({ preventScroll: true });
  details?.scrollIntoView({ block: "nearest" });
}

function renderClockDetails(container, view) {
  const search = container.querySelector("[data-clock-q]");
  if (!hrComposing.has(search) && search.value !== view.q) search.value = view.q;
  const dept = container.querySelector("[data-clock-dept]");
  const options = ["", ...view.depts];
  if (options.length !== dept.options.length || options.some((value, index) => value !== dept.options[index].value)) {
    dept.replaceChildren(...options.map((value) => new Option(value || "所属部门：全部", value)));
  }
  dept.value = view.dept;
  container.querySelector("[data-clock-status]").value = view.status;
  const dateInput = container.querySelector("[data-clock-date]");
  if (dateInput.value !== view.date) dateInput.value = view.date;
  const results = container.querySelector("[data-clock-results]");
  results.removeAttribute("aria-busy");
  if (!view.detailReady) {
    results.innerHTML = '<div class="hr-empty" role="status">' + (view.detailError ? `考勤明细读取失败。${a(view.detailError)}` : "正在读取考勤明细…") + "</div>";
    return;
  }
  const pages = Math.max(1, Math.ceil(view.rows.length / 20));
  const page = Math.min(pages, Math.max(1, view.page));
  const avatarColors = [["#e8f1ff", "#2f6bff"], ["#e9fbf1", "#16a34a"], ["#fff6e8", "#f5a524"], ["#f3e8ff", "#8b5cf6"]];
  const rows = view.rows.slice((page - 1) * 20, page * 20).map((row, index) => {
    const [background, color] = avatarColors[index % avatarColors.length];
    const statusClass = { 正常: "ok", 迟到: "try", 请假: "leave", 缺勤: "off" }[row.status];
    const exception = { 迟到: row.late ? `迟到 ${row.late} 分钟` : "迟到", 请假: row.leaveName || "请假", 缺勤: "未打卡" }[row.status] || "—";
    return `<tr><td><i class="hr-org-av" style="background:${background};color:${color}">${a(row.name.slice(0, 1))}</i>${a(row.name || "未命名")}</td>
      <td>${a(row.job)}</td><td>${a(row.dept)}</td><td>${a(row.date)}</td><td>${a(String(row.on).slice(11, 16) || "—")}</td>
      <td>${a(String(row.off).slice(11, 16) || "—")}</td><td>${a(row.hours || "—")}</td>
      <td><span class="hr-pill hr-pill-${statusClass}">${a(row.status)}</span></td><td>${a(exception)}</td></tr>`;
  }).join("");
  results.innerHTML = l(["姓名", "工号", "所属部门", "考勤日期", "上班", "下班", "时长", "考勤状态", "异常"], rows || d(9, "没有符合条件的考勤记录")).replace("hr-card ", "") + `
    <div class="hr-clock-bar"><span>共 ${view.rows.length} 条记录</span><span><button type="button" data-clock-page="${page - 1}"${page <= 1 ? " disabled" : ""}>上一页</button>
    ${page} / ${pages} <button type="button" data-clock-page="${page + 1}"${page >= pages ? " disabled" : ""}>下一页</button></span></div>`;
}

async function refreshClockView(root, state, month, ticket) {
  const exportButton = root.querySelector('[data-act="clock-export"]');
  const results = root.querySelector("[data-clock-results]");
  state.clockPending = true;
  if (exportButton) exportButton.disabled = true;
  if (results) {
    results.setAttribute("aria-busy", "true");
    results.innerHTML = '<div class="hr-empty" role="status">正在读取考勤明细…</div>';
  }
  const current = () => state.alive && state.ticket === ticket && state.tab === "clock";
  try {
    const view = await loadClockView(root, state, month);
    if (!current()) return;
    state.clockPending = false;
    state.view = view;
    renderClock(root, view);
  } catch (error) {
    if (!current()) return;
    state.clockPending = false;
    if (results) {
      results.removeAttribute("aria-busy");
      results.innerHTML = '<div class="hr-empty" role="status">读取失败，请重新查询</div>';
    }
    u(root, error.message || "读取失败", true);
  }
}

function sortClockPendingPeople(people) {
  return people.slice().sort((left, right) =>
    (right.lateCount || 0) - (left.lateCount || 0) || left.name.localeCompare(right.name, "zh") || left.job.localeCompare(right.job, "zh"));
}

function clockPendingMarkup(clock) {
  const rows = clock.dayRows;
  const late = rows.filter((row) => row.status === "迟到");
  const absent = clock.know ? rows.filter((row) => row.status === "缺勤") : [];
  const groups = [
    ["迟到", "is-late", late],
    ["缺勤", "is-absent", absent],
    ["本月迟到 ≥ 3 次", "is-monthly-late", clock.monthlyLatePeople]
  ];
  const total = late.length + absent.length;
  return '<section class="hr-card hr-home-card hr-clock-pending" data-clock-pending>' +
    '<div class="hr-clock-pending-head"><h3>待处理事项</h3><span class="hr-clock-pending-total">当日 ' + total + ' 人</span>' +
    (rows.length ? '<time datetime="' + a(clock.ref) + '">' + a(clock.ref.slice(5)) + '</time>' : '') + '</div><div class="hr-clock-pending-groups">' +
    groups.map(([status, tone, people]) => {
      const names = sortClockPendingPeople(people);
      const list = names.map((row) => {
        let info = "";
        if (tone === "is-monthly-late") info = row.lateCount + " 次";
        else if (tone === "is-late") info = row.late > 0 ? row.late + " 分钟" : row.on ? "打卡 " + row.on.slice(11, 16) : "";
        return '<li><span class="hr-clock-pending-person"><strong title="' + a(row.name || "未命名") + '">' + a(row.name || "未命名") + '</strong>' +
          (row.dept ? '<small title="' + a(row.dept) + '">' + a(row.dept) + '</small>' : '') +
          '</span>' + (info ? '<span class="hr-clock-pending-time">' + a(info) + '</span>' : '') + '</li>';
      }).join("");
      return '<section class="hr-clock-pending-group ' + tone + '" aria-label="' + status + '"><h4>' + status + '<span>' + names.length + ' 人</span></h4>' +
        (list ? '<ul class="hr-clock-pending-list" aria-label="' + status + '名单" tabindex="0">' + list + '</ul>' : '<p class="hr-clock-pending-empty">暂无记录</p>') + '</section>';
    }).join("") + '</div></section>';
}

function markStaffInline(container) {
  var fields = [
    ["name", "姓名"], ["jobNumber", "工号"], ["department", "所属部门"], ["position", "岗位"],
    ["jobLevel", "职级"], ["joinedOn", "入职日期"], ["tenureMonths", "司龄"],
    ["status", "员工状态"], ["contractEndsOn", "合同到期日"]
  ];
  container.querySelectorAll("[data-act='staff-edit']").forEach(function (button) {
    var row = button.closest("tr");
    if (!row || row.closest(".hr-staff-table")) return;
    fields.forEach(function (field, index) {
      var cell = row.cells[index];
      cell.setAttribute("data-staff-inline", field[0]); cell.setAttribute("data-staff-label", field[1]);
      cell.setAttribute("data-staff-id", button.getAttribute("data-id"));
      cell.title = "双击编辑" + field[1] + "，回车或点击外部保存，Esc 取消";
      cell.style.cursor = "text";
    });
  });
}
function staffExpectedRegularizationMonth(joinedOn) {
  if (!joinedOn) return "—";
  const date = new Date(joinedOn + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== joinedOn) return "—";
  const monthsUntilRegularization = date.getUTCDate() > 15 ? 4 : 3;
  date.setUTCMonth(date.getUTCMonth() + monthsUntilRegularization, 1);
  return date.toISOString().slice(0, 7);
}

function staffSummaryTable(people, today, statusFor, showExpectedMonth, emptyMessage) {
  const headers = ["姓名", "工号", "所属部门", "岗位", "职级", "入职日期"];
  if (showExpectedMonth) headers.push("预计转正日期");
  headers.push("司龄", "员工状态", "合同到期日", "操作");
  const backgrounds = ["#e8f1ff", "#e9fbf1", "#fff6e8", "#f3e8ff"];
  const colors = ["#2f6bff", "#16a34a", "#f5a524", "#8b5cf6"];
  const rows = people.map((person, index) => {
    const status = statusFor(person, today);
    const pillStyle = status === "离职" ? "off" : status === "待转正" ? "try" : status === "试用期" ? "leave" : "ok";
    const avatarStyle = "background:" + backgrounds[index % 4] + ";color:" + colors[index % 4];
    const expectedMonthCell = showExpectedMonth ? "<td>" + a(staffExpectedRegularizationMonth(person.joinedOn)) + "</td>" : "";
    return '<tr><td><i class="hr-org-av" style="' + avatarStyle + '">' + a(String(person.name || "").slice(0, 1)) + '</i>' + a(person.name || "未命名") + '</td>'
      + "<td>" + a(person.jobNumber) + "</td><td>" + a(person.department) + "</td><td>" + a(person.position) + "</td>"
      + "<td>" + a(person.jobLevel || "—") + "</td><td>" + a(person.joinedOn) + "</td>" + expectedMonthCell
      + '<td>' + a(staffTenureLabel(person, today)) + '</td><td><span class="hr-pill hr-pill-' + pillStyle + '">' + a(status) + '</span></td>'
      + '<td>' + a(person.contractEndsOn || '—') + '</td><td><button type="button" class="hr-linkish" data-staff-open="' + a(person.id) + '">查看</button> '
      + '<button type="button" class="hr-linkish" data-act="staff-edit" data-id="' + a(person.id) + '">编辑</button> ' + A("staff", person.id) + '</td></tr>';
  }).join("");
  return l(headers, rows || d(headers.length, emptyMessage)).replace("hr-card ", "");
}

function S(t,e){var n=t.querySelector("[data-staff]");if(n){
const people = e.staff || [];
const roster = people.filter(person => !staffNeedsOrganization(person));
const pending = people.filter(staffNeedsOrganization);
const staffTabs = [
  ["list", "员工列表"],
  ["file", "员工档案"],
  ["regular", "转正管理"],
  ["leave", "离职管理"]
];
if (pending.length) staffTabs.push(["pending", "待同步 " + pending.length + " 人"]);
const selectedStaffView = t.getAttribute("data-staff-view");
const staffView = staffTabs.some(([id]) => id === selectedStaffView) ? selectedStaffView : "list";
if (selectedStaffView && selectedStaffView !== staffView) {
  t.removeAttribute("data-staff-view");
  t.removeAttribute("data-staff-page");
}
for(var o=r(),i=o.slice(0,7),s=roster.filter(person=>!person.needsOrganization),c=dt(i+"-01",-1),u=c.slice(0,7),p=dt(u+"-01",-1),f=s.filter((function(t){return st(t,o)})),g=ft(s,(function(t){return st(t,c)})),y=ft(s,(function(t){return(t.joinedOn||"").slice(0,7)===i})),k=ft(s,(function(t){return(t.joinedOn||"").slice(0,7)===u})),w=ft(s,(function(t){return(t.leftOn||"").slice(0,7)===i})),j=ft(s,(function(t){return(t.leftOn||"").slice(0,7)===u})),S=ft(s,(function(t){return st(t,p)})),M=g?Math.round(w/g*1e3)/10:0,z=S?Math.round(j/S*1e3)/10:0,N=[],q=f.filter((function(t){var e=ut(t,o);return"试用期"===e||"待转正"===e})).length,O=6;O>=0;O--)N.push(dt(o,-O));var E=[ht("在职人数",f.length,"人","较上月 "+h(f.length-g),f.length>=g,"#e8f1ff","#2f6bff","staff",st,N,s),ht("本月入职",y,"人","较上月 "+h(y-k),y>=k,"#e9fbf1","#16a34a","hired",(function(t,e){return t.joinedOn===e}),N,s),ht("本月离职",w,"人","较上月 "+h(w-j),w<=j,"#fff1f0","#f04438","left",(function(t,e){return t.leftOn===e}),N,s),ht("员工流失率",g?M:"—",g?"%":"",g?"较上月 "+h(Math.round(10*(M-z))/10)+"pct":"上月还没有在职人数",M<=z,"#f3e8ff","#8b5cf6","lunch",(function(t,e){return t.leftOn===e}),N,s),ht("试用期人数",q,"人","占比 "+(f.length?Math.round(q/f.length*1e3)/10:0)+"%",!0,"#fff6e8","#f5a524","cake",(function(t,e){return st(t,e)&&t.joinedOn&&dt(t.joinedOn,90)>=e}),N,s)].join(""),C={};f.forEach((function(t){var e=t.department||"未分部门";C[e]=(C[e]||0)+1}));var T=Object.keys(C).map((function(t){return{name:t,count:C[t]}})).sort((function(t,e){return e.count-t.count||t.name.localeCompare(e.name,"zh")})),D=T.slice(0,5),I=T.slice(5).reduce((function(t,e){return t+e.count}),0);I&&D.push({name:"其他",count:I});var L=D.map((function(t,e){return{name:t.name,count:t.count,color:b[e%b.length]}})),U=f.filter((function(t){return null!=staffTenureMonths(t,o)})),R=1,H=[["<3个月",0,3],["3-6个月",3,6],["6-12个月",6,12],["1-2年",12,24],["2-3年",24,36],[">3年",36,Infinity]].map((function(t){var e=U.filter((function(e){var a=staffTenureMonths(e,o);return a>=t[1]&&a<t[2]})).length;return e>R&&(R=e),{label:t[0],count:e}})),P=["在职","试用期","待转正"].map((function(t,e){return{name:t,count:f.filter((function(e){return ut(e,o)===t})).length,color:["#2f6bff","#16a34a","#f5a524"][e]}})).filter((function(t){return t.count})),F='<div class="hr-clock-grid"><section class="hr-card hr-home-card"><h3>员工结构（按部门）</h3>'+(L.length?'<div class="hr-donut-wrap">'+v(L,{label: "在职人数",value:f.length})+x(L)+"</div>":'<div class="hr-empty">还没有在职人员</div>')+'</section><section class="hr-card hr-home-card"><h3>员工司龄分布</h3>'+(U.length?'<div class="hr-cols">'+H.map((function(t){return'<div class="hr-col"><b>'+t.count+'人</b><i style="height:'+Math.max(8,Math.round(100*t.count/R))+'%"></i><span>'+a(t.label)+"</span></div>"})).join("")+"</div>":'<div class="hr-empty">还没有入职日期</div>')+'</section><section class="hr-card hr-home-card"><h3>员工状态分布</h3>'+(P.length?'<div class="hr-donut-wrap">'+v(P,{label: "在职人数",value:f.length})+x(P)+"</div>":'<div class="hr-empty">还没有在职人员</div>')+'<div class="hr-empty">即将离职还没有录入。</div></section></div>',V=staffView,B=null==t.getAttribute("data-staff-state")?"在职":t.getAttribute("data-staff-state"),Y=t.getAttribute("data-staff-dept")||"",selectedLevel=t.getAttribute("data-staff-level")||"",X=t.getAttribute("data-staff-from")||"",J=t.getAttribute("data-staff-to")||"",Q=t.querySelector("[data-staff-search]"),G=document.activeElement&&document.activeElement.hasAttribute&&document.activeElement.hasAttribute("data-staff-search"),Z=hrSearchKey(Q?.value),$={};roster.forEach((function(t){t.department&&($[t.department]=1)}));var _=(V==="pending"?pending:V==="list"||V==="leave"?roster:s).filter((function(t){var e=ut(t,o);return V==="pending"?true:"regular"===V?"试用期"===e||"待转正"===e:"leave"===V?"离职"===e:!("在职"===B&&"离职"===e)&&!(B&&"在职"!==B&&(B==="转正"?e!=="在职"||t.employmentStage!=="转正":e!==B))&&(!Y||(t.department||"")===Y)&&(!selectedLevel||t.jobLevel===selectedLevel)&&(!(X||J)||t.joinedOn)&&(!X||t.joinedOn>=X)&&(!J||t.joinedOn<=J)&&(!Z||(t.name+t.jobNumber+t.phone+t.department).replace(/\s+/g,"").toLowerCase().indexOf(Z)>=0)})).sort(V==="list"||V==="leave"?compareStaffByRosterNumber:compareStaffNames),K='<div class="hr-clock-tabs">'+staffTabs.map((function(t){return'<button type="button" data-staff-view="'+t[0]+'" aria-selected="'+(V===t[0])+'">'+t[1]+"</button>"})).join("")+"</div>",W="regular"===V?'<div class="hr-empty">转正记录还没有录入。以下为试用期和待转正员工。</div>':"",tt="";if("file"===V)tt=staffProfileMarkup(t,people);else{var at=Math.max(1,Math.ceil(_.length/20)),rt=Math.min(Math.max(1,+t.getAttribute("data-staff-page")||1),at),nt=_.slice(20*(rt-1),20*rt);tt=W+("leave"===V?staffLeaveControls():"")+("list"===V?'<h3>甄选员工详细名单</h3><p class="hr-lead">左右滚动查看全部列。双击单元格可编辑，回车或点击外部保存，Esc 取消。工龄按月编辑。</p><div class="hr-clock-filters"><input data-staff-search placeholder="搜索员工姓名 / 工号 / 手机号" value="'+a(Q?.value||"")+'" /><select data-staff-dept><option value="">所属部门：全部</option>'+Object.keys($).sort((function(t,e){return t.localeCompare(e,"zh")})).map((function(t){return'<option value="'+a(t)+'"'+(Y===t?" selected":"")+">"+a(t)+"</option>"})).join("")+'</select><select data-staff-state><option value="在职"'+("在职"===B?" selected":"")+'>员工状态：在职</option><option value="试用期"'+("试用期"===B?" selected":"")+'>员工状态：试用期</option><option value="待转正"'+("待转正"===B?" selected":"")+'>员工状态：待转正</option><option value="转正"'+("转正"===B?" selected":"")+'>员工状态：转正</option><option value="离职"'+("离职"===B?" selected":"")+'>员工状态：离职</option><option value=""'+(""===B?" selected":"")+'>员工状态：全部</option></select><select data-staff-level><option value="">职级：全部</option>'+staffLevelOptions(s,selectedLevel)+'</select><input type="date" data-staff-from value="'+a(X)+'" /><input type="date" data-staff-to value="'+a(J)+'" /><button type="button" data-act="staff-reset">重置</button></div>':"")+("list"===V||"leave"===V||"pending"===V?staffRosterTable(nt,o,{emptyMessage:Z?"没有匹配的人":V==="leave"?"还没有离职记录":"还没有花名册",departures:V==="leave",statusFor:ut,tenureFor:staffTenureLabel})
  : staffSummaryTable(nt, o, ut, V === "regular", Z ? "没有匹配的人" : "还没有花名册"))+'<div class="hr-clock-bar"><span>共 '+_.length+' 条记录</span><span><button type="button" data-staff-page="'+(rt-1)+'"'+(rt<=1?" disabled":"")+">上一页</button> "+rt+" / "+at+' <button type="button" data-staff-page="'+(rt+1)+'"'+(rt>=at?" disabled":"")+">下一页</button></span></div>"}if(n.innerHTML='<div class="hr-home-kpis">'+E+"</div>"+F+'<section class="hr-card hr-home-card">'+K+tt+"</section>",markStaffInline(n),"file"===V&&mountStaffProfile(t,people),G){var lt=n.querySelector("[data-staff-search]");lt&&(lt.focus(),lt.setSelectionRange&&lt.setSelectionRange(lt.value.length,lt.value.length))}}function dt(t,e){var a=String(t||"").split("-"),r=new Date(Date.UTC(+a[0],a[1]-1,+a[2]+e)),n=r.getUTCMonth()+1,o=r.getUTCDate();return r.getUTCFullYear()+"-"+(n<10?"0":"")+n+"-"+(o<10?"0":"")+o}function st(t,e){if(t?.orgPersonId&&e===r())return t.status==="在职";return!(!t||"离职"===t.status||t.leftOn&&t.leftOn<=e||t.joinedOn&&t.joinedOn>e)}function ut(t,e){if(!st(t,e))return"离职";var a=t.joinedOn&&dt(t.joinedOn,90);return t.employmentStage==="转正"?"在职":t.employmentStage||(!a||a<e?"在职":a<=dt(e,7)?"待转正":"试用期")}function ft(t,e){return t.filter(e).length}function ht(t,e,a,r,n,o,i,l,d,s,c){return m({label:t,value:e,unit:a,hint:r,good:n,bg:o,color:i,icon:l,spark:s.map((function(t){return ft(c,(function(e){return d(e,t)}))}))})}}function M(t,e){var a=String(t.startAt||"").slice(0,10),r=String(t.endAt||"").slice(0,10)||a;return!!(a&&a<=e&&e<=r)}

function clockSummaryStatus(view) {
  return view.date === view.ref && view.view === "detail" ? view.status : null;
}

function clockSummaryMarkup(view) {
  const day = view.ref ? view.ref.slice(5) : "还没有留档";
  const rate = (label, value) => view.know ? label + " " + view.rate(value) + "%" : day;
  const cards = [
    ["", "应出勤人数", view.expected, view.know ? day : "按打卡人数", "#e8f1ff", "#2f6bff", "staff"],
    ["实际出勤", "实际出勤人数", view.came, rate("出勤率", view.came), "#e9fbf1", "#16a34a", "hired"],
    ["缺勤", "缺勤人数", view.know ? view.absent : "—", view.know ? rate("缺勤率", view.absent) : "花名册还没有人", "#fff1f0", "#f04438", "left"],
    ["迟到", "迟到人数", view.late, rate("迟到率", view.late), "#fff6e8", "#f5a524", "lunch"],
    ["请假", "请假人数", view.leave, rate("请假率", view.leave), "#f3e8ff", "#8b5cf6", "cake"]
  ];
  const selected = clockSummaryStatus(view);
  return cards.map(([status, label, value, hint, background, color, icon]) => `
    <button class="hr-home-kpi" type="button" data-clock-summary="${status}" aria-pressed="${status === selected}" aria-controls="hr-clock-details">
      <i class="hr-home-icon" style="background:${background};color:${color}" aria-hidden="true">${f(icon)}</i>
      <span class="hr-home-kpi-main"><span>${label}</span><b>${value}<small>${typeof value === "number" ? "人" : ""}</small></b><em>${hint}</em></span>
    </button>`).join("");
}

function clockChartsMarkup(view) {
  const distribution = [
    { name: "正常", count: Math.max(0, view.came - view.late), color: "#2f6bff" },
    { name: "迟到", count: view.late, color: "#f5a524" },
    { name: "缺勤", count: view.know ? view.absent : 0, color: "#f04438" },
    { name: "请假", count: view.leave, color: "#8b5cf6" }
  ].filter(({ count }) => count);
  const chart = distribution.length
    ? `<div class="hr-donut-wrap">${v(distribution, { label: "应出勤", value: view.expected || view.came })}${x(distribution)}</div>`
    : '<div class="hr-empty">这一天还没有留档</div>';
  return clockTrendMarkup(view) + `<section class="hr-card hr-home-card hr-clock-distribution"><h3>考勤结果分布</h3>${chart}</section>` + clockPendingMarkup(view);
}

function renderClock(root, data, detailsOnly = false) {
  const container = root.querySelector("[data-clock]");
  if (!container || !data) return;
  mountClockLayoutStyles();
  const view = clockView(root, data);
  if (view.view === "detail" && container.querySelector("[data-clock-q]")) {
    if (detailsOnly) {
      const selected = clockSummaryStatus(view);
      for (const card of container.querySelectorAll("[data-clock-summary]")) {
        card.setAttribute("aria-pressed", String(card.getAttribute("data-clock-summary") === selected));
      }
    } else {
      container.querySelector("[data-clock-kpis]").innerHTML = clockSummaryMarkup(view);
      container.querySelector("[data-clock-charts]").innerHTML = clockChartsMarkup(view);
    }
  } else {
    const tabs = clockTabs.map(([id, label]) => `<button type="button" data-clock-view="${id}" aria-selected="${view.view === id}">${label}</button>`).join("");
    let contents = '<div class="hr-empty">考勤规则还没有录入。</div>';
    if (view.view === "detail") contents = clockDetailsMarkup();
    if (view.view === "leave") contents = clockLeaveMarkup(root, view);
    container.innerHTML = `<div class="hr-home-kpis" data-clock-kpis>${clockSummaryMarkup(view)}</div>
      <div class="hr-clock-grid" data-clock-charts>${clockChartsMarkup(view)}</div>
      <section id="hr-clock-details" class="hr-card hr-home-card hr-clock-details"><div class="hr-clock-tabs">${tabs}</div>${contents}</section>`;
  }
  if (view.view === "detail") renderClockDetails(container, view);
  else if (view.view === "leave") renderClockLeave(root, view);
  const exportButton = root.querySelector('[data-act="clock-export"]');
  if (exportButton) exportButton.disabled = !view.detailReady;
  u(root, view.ref ? "" : "这个月还没有留档的打卡。", false);
}
function O(t){var e={people:'<circle cx="8" cy="5" r="2"/><path d="M3.4 13c.5-2 2.2-3 4.6-3s4.1 1 4.6 3"/>',dept:'<path d="M3 13V6l5-3 5 3v7"/><path d="M7 13V9h2v4"/>',bag:'<rect x="3" y="5" width="10" height="8" rx="1.4"/><path d="M6 5V4a2 2 0 0 1 4 0v1"/>',stack:'<path d="M3 6.5 8 4l5 2.5L8 9zM3 9.5 8 12l5-2.5"/>',gap:'<circle cx="8" cy="6" r="2"/><path d="M4 13c.4-2 1.8-3 4-3s3.6 1 4 3"/>'};return'<svg viewBox="0 0 16 16" aria-hidden="true">'+(e[t]||e.people)+"</svg>"}function E(t,e){
const staff = (e?.staff || []).filter(person => !person.needsOrganization && person.name !== "管理员");
const pick = t.getAttribute("data-org-dept") || "", personQ = t.getAttribute("data-org-person") || "";
const status = t.getAttribute("data-org-status") ?? "在职", pos = t.getAttribute("data-org-pos") || "";
const view = t.getAttribute("data-org-view") || "chart";
const by = Object.create(null), order = [];
for (const person of staff) {
 const key = person.id;
 by[key] = { ...person, role: person.position, supervisor: person.group, board: person.board || "" };
 order.push(key);
}
const supportDepartments = { hr: "人事部", tech: "技术部" };
function supportDepartmentOf(person) {
 const board = person.board;
 if (board === "hr" || board === "tech") return board;
 const label = String(person.department || "").split(/[（(]/, 1)[0].trim();
 if (["人事", "人事部", "人事部门"].includes(label)) return "hr";
 if (["技术", "技术部", "技术部门"].includes(label)) return "tech";
 return "";
}
function operationsManagerOf(person) {
 if (supportDepartmentOf(person)) return "";
 const managers = ["韩梦凯", "沈子晗"];
 return managers.includes(person.name) ? person.name : managers.includes(person.lineManager) ? person.lineManager : "";
}
function reportsToDirector(person) {
 return operationsManagerOf(person) || supportDepartmentOf(person) || person.lineManager === "罗成" || person.board === "hrTech";
}
function supportSummary(department) {
 const members = order.map(name => by[name]).filter(person => person.status !== "离职" && supportDepartmentOf(person) === department);
 const supervisors = members.filter(person => person.role === "主管").map(person => person.name);
 return supervisors.length ? "主管 " + supervisors.join("、") + " · " + members.length + " 人" : "在职 " + members.length + " 人";
}
function blank(v){return!v||"无"===v||"—"===v}function members(manager,group){return order.filter(function(n){var p=by[n];return p.status!=="离职"&&operationsManagerOf(p)===manager&&p.name!==manager&&("direct"===group?blank(p.supervisor)||p.supervisor===manager:p.supervisor===group)}).map(function(n){return by[n]})}function groups(manager){var seen=Object.create(null);return order.forEach(function(n){var p=by[n];p.status!=="离职"&&operationsManagerOf(p)===manager&&p.supervisor&&p.supervisor!==manager&&"无"!==p.supervisor&&(seen[p.supervisor]=1)}),Object.keys(seen).sort(function(a,b){return members(manager,b).length-members(manager,a).length||a.localeCompare(b,"zh")})}
function node(title, sub, key, children, tone) {
 const button = '<button type="button" class="hr-org-node' + (children ? ' hr-org-branch' : '') +
  '" data-org-dept="' + a(key) + '" aria-selected="' + (pick === key) + '">' +
  '<i style="background:' + tone[0] + ';color:' + tone[1] + '">' + O(children ? "dept" : "people") +
  '</i><div><b>' + a(title) + '</b><span>' + a(sub) + '</span></div></button>';
 if (!children) return button;
 const isDirector = key === "luo";
 const branchClass = isDirector ? ' hr-org-chart--director' : '';
 const groupClass = isDirector ? ' hr-org-direct-reports' : '';
 const groupAttributes = isDirector ? ' role="group" aria-label="' + a(title + '直属部门') + '"' : '';
 return '<div class="hr-org-chart' + branchClass + '">' + button +
  '<div class="hr-org-kids' + groupClass + '"' + groupAttributes + '>' + children + '</div></div>';
}
function zoneNodes(manager){var direct=members(manager,"direct"),keys=groups(manager),html=node("直属小组","在职 "+(direct.length+1),"g:"+manager,"",tones[0]);return keys.forEach(function(k,i){html+=node(k,"在职 "+members(manager,k).length,"g:"+k,"",tones[(i+1)%tones.length])}),html}function unit(manager){return order.filter(function(n){var p=by[n];return p.status!=="离职"&&operationsManagerOf(p)===manager}).length}var activeStaff = staff.filter(person => person.status !== "离职"); var tones=[["#e8f1ff","#2f6bff"],["#e9fbf1","#16a34a"],["#f3e8ff","#8b5cf6"],["#e7f8fb","#0891b2"],["#fff6e8","#f5a524"]],hanN=unit("韩梦凯"),shenN=unit("沈子晗"),opsN=hanN+shenN,chart='<div class="hr-org-chart"><button type="button" class="hr-org-co" data-org-dept="" aria-selected="'+(pick?"false":"true")+'"><i style="background:#2f6bff;color:#fff">'+O("people")+'</i><div><b>甄选</b><span>在职 '+activeStaff.length+'</span></div></button><div class="hr-org-kids">'+node("罗成","总监","luo",node(supportDepartments.tech,supportSummary("tech"),"tech","",tones[2])+node("运营部","在职 "+opsN,"ops",node(operationsCenters.韩梦凯,"在职 "+hanN,"han",zoneNodes("韩梦凯"),tones[0])+node(operationsCenters.沈子晗,"在职 "+shenN,"shen",zoneNodes("沈子晗"),tones[1]),tones[0])+node(supportDepartments.hr,supportSummary("hr"),"hr","",tones[3]),tones[4])+"</div></div>",main="quota"===view?'<div class="hr-empty">编制还没有录入。</div>':chart;
function pathOf(person) {
 const department = supportDepartmentOf(person);
 if (department) return supportDepartments[department];
 const manager = operationsManagerOf(person);
 if (manager) {
  const direct = person.name === manager || blank(person.supervisor) || person.supervisor === manager;
  return operationsCenters[manager] + " · " + (direct ? "直属" : person.supervisor);
 }
 return person.board === "hrTech" ? "待确认部门" : "其他部门";
}
function picked(person) {
 if (!pick) return true;
 if (pick === "luo") return reportsToDirector(person);
 if (pick === "tech" || pick === "hr") return supportDepartmentOf(person) === pick;
 const manager = operationsManagerOf(person);
 if (pick === "ops") return Boolean(manager);
 if (pick === "han") return manager === "韩梦凯";
 if (pick === "shen") return manager === "沈子晗";
 if (pick === "other") return !reportsToDirector(person);
 if (!pick.startsWith("g:")) return true;
 if (!manager) return false;
 const group = pick.slice(2);
 return group === "韩梦凯" || group === "沈子晗"
  ? manager === group && person.name !== group && (blank(person.supervisor) || person.supervisor === group)
  : person.name === group || person.supervisor === group;
}
var q=personQ.replace(/\s+/g,""),rows=order.map(function(n){return by[n]}).filter(function(p){return!("在职"===status&&"离职"===p.status)&&!("离职"===status&&"离职"!==p.status)&&(!pos||p.role===pos)&&(!q||(p.name+p.jobNumber).indexOf(q)>=0)&&picked(p)}).map(function(p){return{id:p.id,name:p.name,jobNumber:p.jobNumber||"",position:p.role||"—",department:pathOf(p),joinedOn:p.joinedOn||"",status:p.status||"在职"}}).sort(function(x,y){return x.department.localeCompare(y.department,"zh")||x.name.localeCompare(y.name,"zh")});return{active:activeStaff,total:activeStaff.length,rows:rows,posNames:[...new Set(staff.map(person => person.position).filter(Boolean))].sort((left,right) => left.localeCompare(right, "zh")),view:view,personQ:personQ,status:status,pos:pos,main:main,label:{"luo":"罗成","ops":"运营部","han":operationsCenters.韩梦凯,"shen":operationsCenters.沈子晗,"tech":"技术部","hr":"人事部","other":"其他部门"}[pick]||(0===pick.indexOf("g:")?pick.slice(2)+" 组":"全部")}}const orgConnectionObservers = new WeakMap();
function stopOrgConnections(root) {
 orgConnectionObservers.get(root)?.disconnect();
 orgConnectionObservers.delete(root);
}
function mountOrgConnections(root, chart) {
 stopOrgConnections(root);
 if (!chart) return;

 const overlay = document.createElement("div");
 overlay.className = "hr-org-connections";
 overlay.setAttribute("aria-hidden", "true");
 chart.prepend(overlay);

 const groups = Array.from(chart.querySelectorAll(".hr-org-kids"), group => ({
  group,
  parent: group.previousElementSibling,
  children: [...group.querySelectorAll(":scope > .hr-org-node, :scope > .hr-org-chart > .hr-org-node")]
 }));
 const middleX = rect => rect.left + rect.width / 2;
 const draw = () => {
  const origin = chart.getBoundingClientRect();
  if (!origin.width || !origin.height) return;
  const segments = document.createDocumentFragment();
  function addLine(x1, y1, x2, y2) {
   const length = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
   if (length < 0.5) return;
   const horizontal = y1 === y2;
   const segment = document.createElement("span");
   segment.style.left = Math.min(x1, x2) - origin.left - (horizontal ? 0 : 1) + "px";
   segment.style.top = Math.min(y1, y2) - origin.top - (horizontal ? 1 : 0) + "px";
   segment.style.width = (horizontal ? length : 2) + "px";
   segment.style.height = (horizontal ? 2 : length) + "px";
   segments.append(segment);
  }

  for (const {group, parent, children} of groups) {
   if (!children.length) continue;
   const parentRect = parent.getBoundingClientRect();
   const parentX = middleX(parentRect);
   const rows = [];
   const cards = children.map(child => child.getBoundingClientRect()).sort((first, second) => first.top - second.top);
   for (const card of cards) {
    const last = rows.at(-1);
    if (last && Math.abs(last.top - card.top) < 1) last.cards.push(card);
    else rows.push({top:card.top, cards:[card]});
   }

   const railY = row => row.top - 18;
   const firstRail = railY(rows[0]);
   const lastRail = railY(rows.at(-1));
   let spineX = parentX;
   if (rows.length > 1) {
    const bounds = group.getBoundingClientRect();
    // Use opposite sides for wrapped branches and their member groups.
    const hasBranches = children.some(child => child.classList.contains("hr-org-branch"));
    spineX = hasBranches ? bounds.right + 4 : bounds.left - 4;
   }
   addLine(parentX, parentRect.bottom, parentX, firstRail);
   addLine(spineX, firstRail, spineX, lastRail);
   rows.forEach((row, index) => {
    const y = railY(row);
    const points = [spineX, ...row.cards.map(middleX)];
    if (index === 0) points.push(parentX);
    addLine(Math.min(...points), y, Math.max(...points), y);
    for (const card of row.cards) {
     const x = middleX(card);
     addLine(x, y, x, card.top);
    }
   });
  }
  overlay.replaceChildren(segments);
 };

 draw();
 const observer = new ResizeObserver(draw);
 observer.observe(chart);
 for (const {parent, children} of groups) {
  observer.observe(parent);
  for (const child of children) observer.observe(child);
 }
 orgConnectionObservers.set(root, observer);
}

function C(t,e){var n=t.querySelector("[data-org]");if(!n)return;var o=E(t,e),i="";document.activeElement&&document.activeElement.hasAttribute&&document.activeElement.hasAttribute("data-org-person")&&(i="data-org-person");var s=r().slice(0,7),c=o.active.filter(function(t){return 0===String(t.joinedOn||"").indexOf(s)}).length,u=[["#e8f1ff","#2f6bff","people"],["#e9fbf1","#16a34a","dept"],["#f3e8ff","#8b5cf6","bag"],["#fff6e8","#f5a524","stack"],["#fff1f0","#f04438","gap"]],p=[["在职人数",o.total+" 人","本月入职 "+c+" 人"],["部门数量","3","运营部、技术部、人事部"],["岗位数量",String(o.posNames.length),o.posNames.join("、")],["编制总数","未录入","还没有编制"],["缺编岗位","未录入","还没有编制"]],m=["#2f6bff","#16a34a","#8b5cf6","#0891b2","#f5a524"],x=o.rows.length?o.rows.map(function(t,e){var r="离职"===t.status?"hr-pill hr-pill-off":"hr-pill hr-pill-ok";return'<tr><td><i class="hr-org-av" style="background:'+u[e%u.length][0]+";color:"+m[e%m.length]+'">'+a(String(t.name||"").slice(0,1))+"</i>"+a(t.name)+"</td><td>"+a(t.jobNumber)+"</td><td>"+a(t.position)+"</td><td>"+a(t.department)+"</td><td>"+a(t.joinedOn)+'</td><td><span class="'+r+'">'+a(t.status)+'</span></td></tr>'}).join(""):d(6,"没有匹配的人员");if(n.innerHTML='<div class="hr-org-box"><div class="hr-home-kpis">'+p.map(function(t,e){var r=u[e],n=String(t[1]),o=/^(\d+) 人$/.test(n)?n.replace(" 人","<small>人</small>"):a(n);return'<article class="hr-home-kpi"><i class="hr-home-icon" style="background:'+r[0]+";color:"+r[1]+'">'+O(r[2])+'</i><div class="hr-home-kpi-main"><span>'+t[0]+"</span><b>"+o+"</b><em>"+a(t[2])+"</em></div></article>"}).join("")+'</div><div class="hr-org-main"><div class="hr-org-tabs">'+[["chart","组织架构图"],["info","组织信息"],["quota","编制分析"],["report","汇报关系"]].map(function(t){return'<button type="button" data-org-view="'+t[0]+'" aria-selected="'+(o.view===t[0])+'">'+t[1]+"</button>"}).join("")+'</div>'+o.main+'</div><section class="hr-org-members"><div class="hr-org-member-head"><h3>部门成员（'+a(o.label)+'）</h3><button type="button" class="hr-primary" data-act="org-add">添加成员</button></div><div class="hr-org-filters"><input data-org-person placeholder="搜索员工姓名 / 工号" value="'+a(o.personQ)+'" /><select data-org-status><option value="在职"'+( "在职"===o.status?" selected":"")+'>在职状态：在职</option><option value="离职"'+( "离职"===o.status?" selected":"")+'>在职状态：离职</option><option value=""'+( ""===o.status?" selected":"")+'>在职状态：全部</option></select><select data-org-pos><option value="">岗位：全部</option>'+o.posNames.map(function(t){return'<option value="'+t+'"'+(o.pos===t?" selected":"")+">"+t+"</option>"}).join("")+"</select></div>"+l(["姓名","工号","岗位","所属部门","入职日期","状态"],x).replace("hr-card ","")+"</section></div>",mountOrgConnections(t,n.querySelector(".hr-org-main > .hr-org-chart")),i){var y=n.querySelector("["+i+"]");y&&(y.focus(),y.setSelectionRange&&y.setSelectionRange(y.value.length,y.value.length))}}

const recruitSections = [
  { key: "demand", title: "招聘需求", unit: "人待招" },
  { key: "interview", title: "今日面试", unit: "场" },
  { key: "pending", title: "待入职", unit: "人" }
];
const recruitFields = [
  ["gender", "性别"], ["position", "应聘职位"], ["expectedJoin", "预计入职时间"], ["phone", "联系电话"],
  ["hometown", "籍贯"], ["education", "学历"], ["channel", "渠道"], ["inviter", "邀约人"]
];
const recruitMonthlyItems = [
  { key: "demands", label: "需求", unit: "人", icon: "file" },
  { key: "interviews", label: "面试", unit: "场", icon: "users" },
  { key: "joined", label: "入职", unit: "人", icon: "check" }
];
const recruitTrendSeries = [
  { key: "demands", label: "需求人数", unit: "人" },
  { key: "interviews", label: "面试场次", unit: "场" },
  { key: "joined", label: "入职人数", unit: "人" }
];
const recruitTrendCharts = new WeakMap();
const recruitAnimations = new WeakMap();
const recruitReduceMotion = typeof window === "undefined" ? null : window.matchMedia?.("(prefers-reduced-motion: reduce)");
const recruitRingEdge = ["50% -5%", "105% -5%", "105% 50%", "105% 105%", "50% 105%", "-5% 105%", "-5% 50%", "-5% -5%", "50% -5%"];
const recruitChartMotion = {
  trend: { duration: 1250, frames: [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0)" }] },
  ring: { duration: 1350, frames: recruitRingEdge.map((edge, step) => ({
    clipPath: "polygon(50% 50%, " + recruitRingEdge.map((point, index) => index <= step ? point : edge).join(", ") + ")"
  })) },
  value: {
    duration: 420, easing: "cubic-bezier(.32,.08,.55,1)",
    frames: [{ opacity: .5, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }]
  }
};

function recruitDateLabel(day, options) {
  return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", ...options })
    .format(new Date(day + "T12:00:00+08:00"));
}

function recruitMarkup(today) {
  return `
    <section class="hr-recruit" data-motion-recruitment>
      <header class="hr-recruit-head">
        <h2>招聘管理</h2>
        <label class="hr-recruit-date hr-recruit-month-picker">统计月份
          <input type="month" data-recruit-month value="${a(today.slice(0, 7))}" required />
        </label>
      </header>
      <section class="hr-recruit-monthly" data-recruit-monthly aria-label="月度招聘统计" aria-busy="true">
        ${recruitMonthlyItems.map(({ key, label, unit, icon }) => `
          <button type="button" class="hr-recruit-month-stat" data-recruit-month-stat="${key}" aria-haspopup="dialog" disabled>
            <span class="hr-recruit-month-icon">${window.XmUI.icon(icon)}</span>
            <span class="hr-recruit-month-copy">
              <span data-recruit-month-label>本月${label}</span>
              <span class="hr-recruit-month-value"><strong data-recruit-motion="value">—</strong> <span>${unit}</span></span>
            </span>
            <span class="hr-recruit-month-detail">查看明细</span>
          </button>`).join("")}
        <p class="hr-recruit-month-error" data-recruit-month-error hidden>
          月度统计暂时读不到 <button type="button" class="hr-recruit-link" data-recruit-month-retry>重新加载</button>
        </p>
      </section>
      ${recruitInsightsMarkup()}
      <div class="hr-recruit-board" data-recruit aria-busy="true">
        <div class="hr-recruit-board-bar">
          <div class="hr-recruit-tabs" role="group" aria-label="招聘管理板块">
            ${recruitSections.map(({ key, title, unit }) => `
              <button type="button" class="hr-recruit-tab" id="hr-recruit-tab-${key}" data-recruit-section="${key}" aria-pressed="${key === "interview"}" aria-controls="hr-recruit-report-${key}">
                <span>${title}</span><span class="hr-recruit-count"><strong data-recruit-count>—</strong><span>${unit}</span></span>
              </button>`).join("")}
          </div>
          <div class="hr-recruit-view-tools">
            <div class="hr-recruit-controls" data-recruit-section-tools="interview">
              <label class="hr-recruit-date">面试日期 <input type="date" data-recruit-date value="${a(today)}" required /></label>
              <button type="button" class="hr-recruit-button" data-recruit-import aria-haspopup="dialog" hidden>一键导入</button>
              <button type="button" class="hr-recruit-button is-primary" data-recruit-open="interview">安排面试</button>
            </div>
            <div class="hr-recruit-controls" data-recruit-section-tools="pending" hidden>
              <label class="hr-recruit-search">${window.XmUI.icon("search")}
                <input type="search" data-recruit-search aria-label="搜索待入职人员" placeholder="搜索姓名、职位或电话" autocomplete="off" />
              </label>
              <button type="button" class="hr-recruit-button is-primary" data-recruit-open="pending">登记待入职</button>
            </div>
            <div class="hr-recruit-controls" data-recruit-section-tools="demand" hidden>
              <button type="button" class="hr-recruit-button is-primary" data-recruit-open="demand" hidden>填报招聘需求</button>
            </div>
          </div>
        </div>
        <div class="hr-recruit-feedback">
          <p class="hr-recruit-message" data-msg role="status"></p>
          <button type="button" class="hr-recruit-link" data-recruit-followup hidden></button>
        </div>
        <section class="hr-recruit-report" id="hr-recruit-report-interview" aria-labelledby="hr-recruit-tab-interview">
          <div class="hr-recruit-daily-bar">
            <h3 data-recruit-interview-title>面试情况</h3>
            <dl class="hr-recruit-metrics" data-recruit-metrics></dl>
          </div>
          <div data-recruit-results="interview"><p class="hr-recruit-loading">正在读取…</p></div>
        </section>
        <section class="hr-recruit-report" id="hr-recruit-report-pending" aria-labelledby="hr-recruit-tab-pending" hidden>
          <div data-recruit-results="pending"><p class="hr-recruit-loading">正在读取…</p></div>
        </section>
        <section class="hr-recruit-report" id="hr-recruit-report-demand" aria-labelledby="hr-recruit-tab-demand" hidden>
          <div data-recruit-results="demand"><p class="hr-recruit-loading">正在读取…</p></div>
        </section>
      </div>
      <dialog class="hr-recruit-dialog" data-recruit-dialog aria-labelledby="hr-recruit-dialog-title"></dialog>
    </section>`;
}

function recruitEmpty(icon, title, description) {
  return window.XmUI.EmptyState({ icon, title, description });
}

function recruitTable(label, columns, rows, { demand = false } = {}) {
  return `<div class="hr-recruit-table-wrap" tabindex="0" role="region" aria-label="${a(label)}">
    <table class="hr-recruit-table${demand ? " is-demand" : ""}">
      <thead><tr>${columns.map((column) => `<th scope="col">${a(column)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
  </div>`;
}

function recruitCell(value) {
  return value ? a(value) : '<span class="hr-recruit-muted">—</span>';
}

function recruitRowAction(kind, record) {
  return `<button type="button" class="hr-recruit-link" data-recruit-edit="${kind}" data-id="${a(record.id)}"
    aria-label="编辑 ${a(record.name || record.candidateName)}">编辑</button>`;
}

function recruitPendingRows(panel, { pending, demands }) {
  const input = panel.querySelector("[data-recruit-search]");
  const query = input.value.trim().toLowerCase();
  const visible = pending.filter((person) =>
    [person.name, person.position, person.phone].some((value) => String(value || "").toLowerCase().includes(query))
  );
  const demandNames = new Map(demands.map((demand) => [demand.id, demand.department + " · " + demand.position]));
  const fields = [...recruitFields, ["note", "备注"], ["detail", "情况说明"]];
  panel.querySelector('[data-recruit-results="pending"]').innerHTML = visible.length
    ? recruitTable("待入职明细", ["序号", "姓名", ...fields.map(([, label]) => label), "对应招聘需求", "操作"],
      visible.map((person, index) => [
        index + 1, `<strong>${a(person.name)}</strong>`, ...fields.map(([key]) => recruitCell(person[key])),
        recruitCell(demandNames.get(person.demandId)),
        `<span class="hr-recruit-row-actions">${recruitRowAction("pending", person)}
          <button type="button" class="hr-recruit-link" data-recruit-enroll="${a(person.id)}"
            aria-label="登记入职 ${a(person.name)}">登记入职</button></span>`
      ]))
    : query ? recruitEmpty("search", "没有匹配的人员", "试试姓名、职位或电话") :
      recruitEmpty("check", "暂无待入职人员", "登记后可在这里办理入职");
}

function showRecruitSection(panel, key) {
  for (const button of panel.querySelectorAll("[data-recruit-section]")) {
    const selected = button.dataset.recruitSection === key;
    button.setAttribute("aria-pressed", String(selected));
    panel.querySelector("#" + button.getAttribute("aria-controls")).hidden = !selected;
  }
  for (const tools of panel.querySelectorAll("[data-recruit-section-tools]")) {
    tools.hidden = tools.dataset.recruitSectionTools !== key;
  }
}

function recruitInterviewTable(label, interviews, monthly = false) {
  const columns = ["序号", "姓名", ...recruitFields.map(([, field]) => field), monthly ? "面试日期及时间" : "面试时间", "面试结果", "通知结果"];
  if (!monthly) columns.push("操作");
  return recruitTable(label, columns, interviews.map((item, index) => {
    const status = item.result || "待定";
    const tone = ["通过", "待入职"].includes(status) ? "success" : status === "待定" ? "waiting" : "muted";
    const time = monthly ? item.interviewAt.replace("T", " ").slice(0, 16) : item.interviewAt.slice(11, 16) || "未填写";
    const row = [
      index + 1, `<strong>${a(item.candidateName)}</strong>`, ...recruitFields.map(([key]) => recruitCell(item[key])),
      `<time datetime="${a(item.interviewAt.replace(" ", "T"))}">${a(time)}</time><span class="hr-recruit-cell-sub">${a(item.attendance || "待确认")}</span>`,
      `<span class="hr-recruit-status is-${tone}">${a(status)}</span>${item.note ? `<span class="hr-recruit-cell-sub">${a(item.note)}</span>` : ""}`,
      recruitCell(item.notificationResult)
    ];
    if (!monthly) row.push(recruitRowAction("interview", item));
    return row;
  }));
}

function recruitInterviewRows(panel, interviews) {
  const day = panel.querySelector("[data-recruit-date]").value || r();
  const next = new Date(day + "T00:00:00Z");
  next.setUTCDate(next.getUTCDate() + 1);
  const tomorrow = next.toISOString().slice(0, 10);
  const dayRows = interviews.filter((item) => item.interviewAt.slice(0, 10) === day);
  const visits = dayRows.filter((item) => item.attendance === "已到访").length;
  const bookings = interviews.filter((item) => item.interviewAt.slice(0, 10) === tomorrow).length;
  const title = recruitDateLabel(day, { year: "numeric", month: "long", day: "numeric" }) + "面试情况";
  panel.querySelector("[data-recruit-interview-title]").textContent = title;
  panel.querySelector("[data-recruit-metrics]").innerHTML = `
    <div><dt>到访面试人数</dt><dd><strong data-recruit-visits>${visits}</strong><span>人</span></dd></div>
    <div><dt>次日面试预约 <small>${a(recruitDateLabel(tomorrow, { month: "long", day: "numeric" }))}</small></dt>
      <dd><strong data-recruit-bookings>${bookings}</strong><span>场</span></dd></div>`;
  panel.querySelector('[data-recruit-results="interview"]').innerHTML = dayRows.length
    ? recruitInterviewTable(title, dayRows)
    : recruitEmpty("users", "这一天暂无面试", "可选择其他日期或安排面试");
}

function renderRecruitDemand(panel, { demands, demandAuthor, demandError }) {
  const count = panel.querySelector('[data-recruit-section="demand"] [data-recruit-count]');
  const results = panel.querySelector('[data-recruit-results="demand"]');
  panel.querySelector('[data-recruit-open="demand"]').hidden = !demandAuthor;
  if (demandError) {
    count.textContent = "—";
    results.innerHTML = '<div class="hr-recruit-loading">招聘需求暂时读不到 <button type="button" class="hr-recruit-link" data-recruit-retry>重新加载</button></div>';
    return;
  }
  count.textContent = demands.reduce((sum, demand) => sum + (demand.status === "招聘中" ? (demand.remainingCount ?? demand.headcount) : 0), 0);
  results.innerHTML = demands.length ? recruitDemandTable(demands, demandAuthor) :
    recruitEmpty("file", "暂无招聘需求", "由罗成、韩梦凯、沈子晗填报");
}

function recruitDemandTable(demands, demandAuthor = "") {
  const columns = ["招聘岗位", "用人部门", "需求人数", "招聘进度", "期望到岗日期", "候选人条件", "用人要求", "填报人", "填报日期", "状态"];
  if (demandAuthor) columns.push("操作");
  const dateFormat = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit"
  });
  const ordered = demands.slice().sort((left, right) => Number(left.status === "已结束") - Number(right.status === "已结束") || right.id - left.id);
  return recruitTable("招聘需求", columns, ordered.map((demand) => {
    const { pendingCount = 0, joinedCount = 0, remainingCount = demand.headcount } = demand;
    const status = demand.status === "已结束" ? demand.status :
      joinedCount >= demand.headcount ? "已招满" : remainingCount === 0 ? "名额已满" : demand.status;
    const statusTone = status === "已结束" ? "is-muted" : status === "已招满" ? "is-success" : "";
    const criteria = [demand.genderRequirement, demand.localityRequirement, demand.graduationRequirement, demand.educationRequirement]
      .filter((value) => value && value !== "不限");
    const peopleButton = (kind, label, count) => `<button type="button" class="hr-recruit-progress-link"
      data-recruit-demand-people="${kind}" data-id="${a(demand.id)}" aria-haspopup="dialog"
      aria-label="查看 ${a(demand.department)} ${a(demand.position)} 的${label}人员，${count} 人">
      ${label} <span data-demand-${kind}>${count}</span></button>`;
    const row = [
      `<strong>${a(demand.position)}</strong>`, recruitCell(demand.department), `${a(demand.headcount)} 人`,
      `<div class="hr-recruit-demand-progress">
        <strong>还需 <span data-demand-remaining>${remainingCount}</span> 人</strong>
        <div class="hr-recruit-progress-links">${peopleButton("pending", "待入职", pendingCount)}
          ${peopleButton("joined", "已入职", joinedCount)}</div>
      </div>`,
      recruitCell(demand.expectedOn),
      criteria.length ? `<span class="hr-recruit-criteria">${criteria.map((value) => `<span>${a(value)}</span>`).join("")}</span>`
        : '<span class="hr-recruit-muted">不限</span>',
      recruitCell(demand.requirements), recruitCell(demand.createdBy),
      recruitCell(demand.createdAt && dateFormat.format(new Date(demand.createdAt))),
      `<span class="hr-recruit-status ${statusTone}">${a(status)}</span>`
    ];
    if (demandAuthor) row.push(demand.createdBy === demandAuthor
      ? `<button type="button" class="hr-recruit-link" data-recruit-edit="demand" data-id="${a(demand.id)}" aria-label="编辑 ${a(demand.position)} 招聘需求">编辑</button>`
      : recruitCell(""));
    return row;
  }), { demand: true });
}

function recruitInsightsMarkup() {
  return `
    <div class="hr-recruit-insights" data-recruit-insights aria-busy="true">
      <section class="hr-recruit-insight" aria-labelledby="hr-recruit-trend-title">
        <header class="hr-recruit-insight-head">
          <h3 id="hr-recruit-trend-title">招聘趋势</h3>
          <div class="hr-recruit-trend-modes" role="group" aria-label="趋势统计方式">
            <button type="button" data-recruit-trend-mode="daily" aria-pressed="false">每日</button>
            <button type="button" data-recruit-trend-mode="cumulative" aria-pressed="true">累计</button>
          </div>
        </header>
        <div class="hr-recruit-trend-legend">${recruitTrendSeries.map(({ key, label }) =>
          `<span><i class="hr-recruit-chart-dot is-${key}" aria-hidden="true"></i>${label}</span>`).join("")}</div>
        <div class="hr-recruit-chart-frame" data-recruit-chart tabindex="-1" role="group"
          aria-label="招聘趋势图，使用左右方向键查看每日数据">
          <canvas data-recruit-chart-grid aria-hidden="true"></canvas>
          <canvas data-recruit-motion="trend" aria-hidden="true"></canvas>
          <p class="hr-recruit-chart-empty" data-recruit-chart-empty>正在读取趋势…</p>
          <div class="hr-recruit-chart-tooltip" data-recruit-chart-tip hidden aria-hidden="true"></div>
          <p class="hr-recruit-chart-reader" data-recruit-chart-reader role="status"></p>
        </div>
      </section>
      <section class="hr-recruit-insight" aria-labelledby="hr-recruit-progress-title">
        <header class="hr-recruit-insight-head">
          <h3 id="hr-recruit-progress-title">需求进度</h3>
          <span class="hr-recruit-insight-scope">招聘中</span>
        </header>
        <div class="hr-recruit-progress-body" data-recruit-progress>
          <p class="hr-recruit-chart-empty">正在读取进度…</p>
        </div>
      </section>
    </div>`;
}

function recruitTrendPoints(report, mode) {
  const [year, month] = report.month.split("-").map(Number);
  const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const points = Array.from({ length: totalDays }, (_, index) => ({
    date: report.month + "-" + String(index + 1).padStart(2, "0"), demands: 0, interviews: 0, joined: 0
  }));
  function add(date, key, amount) {
    const day = Number(String(date).slice(8, 10));
    if (String(date).startsWith(report.month) && points[day - 1]) points[day - 1][key] += amount;
  }
  report.demands.forEach((demand) => {
    const stamp = Date.parse(demand.createdAt);
    if (Number.isFinite(stamp)) add(new Date(stamp + 8 * 60 * 60 * 1000).toISOString().slice(0, 10), "demands", demand.headcount);
  });
  report.interviews.forEach((interview) => add(interview.interviewAt, "interviews", 1));
  report.joined.forEach((person) => add(person.joinedOn, "joined", 1));
  const last = points.findLastIndex((point) => point.demands || point.interviews || point.joined);
  if (last < 0) return [];
  const today = r();
  const days = today.startsWith(report.month) ? Math.max(2, last + 1, Number(today.slice(8))) : totalDays;
  const visible = points.slice(0, days);
  if (mode === "cumulative") {
    const totals = { demands: 0, interviews: 0, joined: 0 };
    for (const point of visible) {
      for (const { key } of recruitTrendSeries) {
        totals[key] += point[key];
        point[key] = totals[key];
      }
    }
  }
  return visible;
}

function stopRecruitAnimation(mark) {
  const playback = recruitAnimations.get(mark);
  if (!playback) return;
  playback.observer?.disconnect();
  playback.animation.cancel();
  recruitAnimations.delete(mark);
}

function playRecruitAnimation(mark) {
  stopRecruitAnimation(mark);
  if (window.XmChartMotion?.recruitment) return;
  if (recruitReduceMotion?.matches || !mark.animate || mark.hidden || mark.textContent === "—") return;
  const { frames, duration, easing = "linear" } = recruitChartMotion[mark.dataset.recruitMotion];
  const animation = mark.animate(frames, { duration, easing, fill: "backwards" });
  const playback = { animation, observer: null };
  recruitAnimations.set(mark, playback);
  animation.onfinish = () => {
    playback.observer?.disconnect();
    if (recruitAnimations.get(mark) === playback) recruitAnimations.delete(mark);
  };
  if (!window.IntersectionObserver) return;
  animation.pause();
  animation.currentTime = 0;
  playback.observer = new IntersectionObserver(([entry]) => {
    if (recruitAnimations.get(mark) !== playback) return;
    if (!mark.isConnected) {
      stopRecruitAnimation(mark);
      return;
    }
    if (!entry.isIntersecting || !entry.intersectionRect.width ||
        entry.intersectionRect.height < Math.min(36, entry.boundingClientRect.height * .2)) return;
    playback.observer.disconnect();
    playback.observer = null;
    if (recruitReduceMotion?.matches) stopRecruitAnimation(mark);
    else animation.play();
  }, { threshold: [0, .2] });
  playback.observer.observe(mark.parentElement || mark);
}

function stopRecruitTrend(root) {
  root.querySelectorAll("[data-recruit-motion]").forEach(stopRecruitAnimation);
  const frame = root.querySelector("[data-recruit-chart]");
  const chart = frame && recruitTrendCharts.get(frame);
  if (chart) {
    chart.resize.disconnect();
    chart.appearance.disconnect();
    recruitReduceMotion?.removeEventListener("change", chart.stopReducedMotion);
  }
}

function getRecruitTrendChart(frame) {
  const existing = recruitTrendCharts.get(frame);
  if (existing) return existing;
  const chart = {
    frame, canvas: frame.querySelector('[data-recruit-motion="trend"]'), grid: frame.querySelector("[data-recruit-chart-grid]"),
    tip: frame.querySelector("[data-recruit-chart-tip]"),
    reader: frame.querySelector("[data-recruit-chart-reader]"), points: [], active: -1, mode: "cumulative"
  };
  const redraw = () => drawRecruitTrend(chart);
  chart.resize = new ResizeObserver(redraw);
  chart.resize.observe(frame);
  const pane = frame.closest(".xm-pane");
  let paneActive = pane?.classList.contains("is-active");
  chart.appearance = new MutationObserver(() => {
    const nextActive = pane?.classList.contains("is-active");
    if (nextActive !== paneActive) {
      paneActive = nextActive;
      frame.closest(".hr-recruit")?.querySelectorAll("[data-recruit-motion]")
        .forEach(paneActive ? playRecruitAnimation : stopRecruitAnimation);
    }
    redraw();
  });
  chart.appearance.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (pane) chart.appearance.observe(pane, { attributes: true, attributeFilter: ["class"] });
  chart.stopReducedMotion = () => {
    if (recruitReduceMotion?.matches) frame.closest(".hr-recruit")?.querySelectorAll("[data-recruit-motion]").forEach(stopRecruitAnimation);
  };
  recruitReduceMotion?.addEventListener("change", chart.stopReducedMotion);
  const pointAtPointer = (event) => {
    if (!chart.plot) return;
    const offset = event.clientX - frame.getBoundingClientRect().left - chart.plot.left;
    const index = Math.max(0, Math.min(chart.points.length - 1, Math.round(offset / chart.plot.width * (chart.points.length - 1))));
    if (chart.active === index) return;
    chart.active = index;
    redraw();
  };
  frame.addEventListener("pointermove", pointAtPointer);
  frame.addEventListener("pointerdown", pointAtPointer);
  frame.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch") return;
    chart.active = -1;
    redraw();
  });
  frame.addEventListener("keydown", (event) => {
    if (!chart.points.length || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const last = chart.points.length - 1;
    if (event.key === "Home") chart.active = 0;
    else if (event.key === "End") chart.active = last;
    else if (chart.active < 0) chart.active = event.key === "ArrowLeft" ? last : 0;
    else chart.active = Math.min(last, Math.max(0, chart.active + (event.key === "ArrowLeft" ? -1 : 1)));
    redraw();
  });
  frame.addEventListener("blur", () => {
    chart.active = -1;
    redraw();
  });
  recruitTrendCharts.set(frame, chart);
  return chart;
}

function drawRecruitTrend(chart) {
  const { frame, canvas, grid, points, tip } = chart;
  const width = Math.round(frame.clientWidth), height = Math.round(frame.clientHeight);
  if (!points.length || width < 85 || height < 80) {
    chart.plot = null;
    tip.hidden = true;
    return;
  }
  const ctx = canvas.getContext("2d");
  const axes = grid.getContext("2d");
  if (!ctx || !axes) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
  for (const surface of [canvas, grid]) {
    if (surface.width === pixelWidth && surface.height === pixelHeight) continue;
    surface.width = pixelWidth;
    surface.height = pixelHeight;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  axes.setTransform(ratio, 0, 0, ratio, 0, 0);
  axes.clearRect(0, 0, width, height);
  const style = getComputedStyle(frame);
  const color = (name) => style.getPropertyValue(name).trim();
  const maximum = Math.max(...points.flatMap((point) => recruitTrendSeries.map(({ key }) => point[key])));
  const tick = Math.max(1, Math.ceil(maximum / 4));
  const top = 10, bottom = height - 28;
  const left = Math.max(30, String(tick * 4).length * 7 + 9);
  const plotWidth = width - left - 14;
  chart.plot = { left, width: plotWidth };
  const x = (index) => left + index / Math.max(1, points.length - 1) * plotWidth;
  const y = (value) => bottom - value / (tick * 4) * (bottom - top);
  axes.font = "12px system-ui, sans-serif";
  axes.textBaseline = "middle";
  axes.fillStyle = color("--xm-muted");
  axes.strokeStyle = color("--xm-line");
  axes.lineWidth = 1;
  for (let index = 0; index <= 4; index++) {
    const position = y(index * tick);
    axes.beginPath();
    axes.moveTo(left, position);
    axes.lineTo(width - 14, position);
    axes.stroke();
    axes.textAlign = "right";
    axes.fillText(String(index * tick), left - 7, position);
  }
  axes.textAlign = "center";
  const labels = Math.min(points.length, width < 450 ? 5 : 7);
  for (let index = 0; index < labels; index++) {
    const point = Math.round(index / Math.max(1, labels - 1) * (points.length - 1));
    axes.fillText(Number(points[point].date.slice(8)) + "日", x(point), height - 10);
  }
  const trace = (key) => {
    ctx.beginPath();
    ctx.moveTo(x(0), y(points[0][key]));
    for (let index = 1; index < points.length; index++) {
      const start = x(index - 1), end = x(index), offset = (end - start) * .42;
      ctx.bezierCurveTo(start + offset, y(points[index - 1][key]), end - offset, y(points[index][key]), end, y(points[index][key]));
    }
  };
  trace("demands");
  ctx.lineTo(x(points.length - 1), bottom);
  ctx.lineTo(x(0), bottom);
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, top, 0, bottom);
  fill.addColorStop(0, color("--hr-recruit-chart-fill"));
  fill.addColorStop(1, "transparent");
  ctx.fillStyle = fill;
  ctx.fill();
  const active = chart.active;
  if (active >= 0) {
    const guide = x(active);
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = color("--xm-muted");
    ctx.moveTo(guide, top);
    ctx.lineTo(guide, bottom);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const { key } of recruitTrendSeries) {
    const stroke = color("--hr-recruit-chart-" + key);
    trace(key);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (active >= 0 || points.length <= 7) {
      for (const [index, point] of points.entries()) {
        if (points.length > 7 && index !== active) continue;
        ctx.beginPath();
        ctx.arc(x(index), y(point[key]), index === active ? 4 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = stroke;
        ctx.fill();
        ctx.strokeStyle = color("--xm-card");
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
  tip.hidden = active < 0;
  if (active >= 0) {
    const point = points[active];
    const date = recruitDateLabel(point.date, { month: "long", day: "numeric" });
    tip.innerHTML = `<strong>${a(date)} · ${chart.mode === "daily" ? "当日" : "累计"}</strong>${recruitTrendSeries.map(({ key, label, unit }) =>
      `<span><i class="hr-recruit-chart-dot is-${key}" aria-hidden="true"></i>${label}<b>${point[key]} ${unit}</b></span>`).join("")}`;
    tip.style.left = Math.max(4, Math.min(x(active) + 12, width - tip.offsetWidth - 4)) + "px";
    if (document.activeElement === frame) chart.reader.textContent =
      date + "，" + recruitTrendSeries.map(({ key, label, unit }) => label + " " + point[key] + " " + unit).join("，");
  }
}

function renderRecruitTrend(panel, report, error = false) {
  const frame = panel.querySelector("[data-recruit-chart]");
  const mode = panel.querySelector('[data-recruit-trend-mode][aria-pressed="true"]').dataset.recruitTrendMode;
  const points = report ? recruitTrendPoints(report, mode) : [];
  const empty = frame.querySelector("[data-recruit-chart-empty]");
  const chart = getRecruitTrendChart(frame);
  stopRecruitAnimation(chart.canvas);
  empty.hidden = Boolean(points.length);
  empty.textContent = report ? "这个月暂无招聘记录" : error ? "暂时读不到趋势" : "正在读取趋势…";
  chart.canvas.hidden = !points.length;
  chart.grid.hidden = !points.length;
  chart.reader.textContent = "";
  frame.tabIndex = points.length ? 0 : -1;
  Object.assign(chart, { points, mode, active: -1 });
  drawRecruitTrend(chart);
  if (points.length) playRecruitAnimation(chart.canvas);
}

function renderRecruitInsights(panel, report, error = false) {
  panel.querySelector("[data-recruit-insights]").setAttribute("aria-busy", String(!report && !error));
  renderRecruitTrend(panel, report, error);
  const progress = panel.querySelector("[data-recruit-progress]");
  progress.querySelectorAll("[data-recruit-motion]").forEach(stopRecruitAnimation);
  if (!report) {
    progress.innerHTML = `<p class="hr-recruit-chart-empty">${error ? "暂时读不到进度" : "正在读取进度…"}</p>`;
    return;
  }
  const totals = { planned: 0, joined: 0, pending: 0, remaining: 0 };
  for (const demand of report.demands) {
    if (demand.status !== "招聘中") continue;
    totals.planned += demand.headcount;
    totals.joined += demand.joinedCount || 0;
    totals.pending += demand.pendingCount || 0;
    totals.remaining += demand.remainingCount ?? demand.headcount;
  }
  const total = totals.joined + totals.pending + totals.remaining;
  const joined = total ? totals.joined / total * 100 : 0;
  const pending = total ? (totals.joined + totals.pending) / total * 100 : 0;
  progress.innerHTML = `
    <div class="hr-recruit-progress-ring" style="--joined:${joined}%;--pending:${pending}%">
      ${total ? '<span class="hr-recruit-progress-arc" data-recruit-motion="ring" aria-hidden="true"></span>' : ""}
      <div><strong>${totals.planned}</strong><span>计划人数</span></div>
    </div>
    <dl class="hr-recruit-progress-legend">${[["joined", "已入职", "joined"], ["pending", "待入职", "interviews"], ["remaining", "还需招聘", "demands"]]
      .map(([key, label, tone]) => `<div><dt><i class="hr-recruit-chart-dot is-${tone}" aria-hidden="true"></i>${label}</dt>
        <dd><strong>${totals[key]}</strong><span>人</span></dd></div>`).join("")}</dl>`;
  if (total) playRecruitAnimation(progress.querySelector("[data-recruit-motion]"));
}

async function refreshRecruitMonthly(panel, state) {
  const summary = panel.querySelector("[data-recruit-monthly]");
  const picker = panel.querySelector("[data-recruit-month]");
  const currentMonth = r().slice(0, 7);
  const month = picker.value || currentMonth;
  picker.value = month;
  summary.dataset.motionMonth = month;
  const ticket = Number(summary.dataset.ticket || 0) + 1;
  summary.dataset.ticket = String(ticket);
  const current = () => state.alive && panel.isConnected && summary.dataset.ticket === String(ticket);
  const error = summary.querySelector("[data-recruit-month-error]");
  const buttons = [...summary.querySelectorAll("[data-recruit-month-stat]")];
  state.recruitMonthly = null;
  renderRecruitInsights(panel, null);
  summary.setAttribute("aria-busy", "true");
  error.hidden = true;
  buttons.forEach((button, index) => {
    button.disabled = true;
    const value = button.querySelector("strong");
    stopRecruitAnimation(value);
    value.textContent = "—";
    button.querySelector("[data-recruit-month-label]").textContent =
      (month === currentMonth ? "本月" : Number(month.slice(5)) + "月") + recruitMonthlyItems[index].label;
  });
  try {
    const report = await o("/api/hr/recruit-monthly?month=" + encodeURIComponent(month));
    if (!current()) return;
    state.recruitMonthly = report;
    renderRecruitInsights(panel, report);
    const counts = {
      demands: report.demands.reduce((sum, row) => sum + row.headcount, 0),
      interviews: report.interviews.length,
      joined: report.joined.length
    };
    buttons.forEach((button) => {
      const value = button.querySelector("strong");
      value.textContent = counts[button.dataset.recruitMonthStat];
      playRecruitAnimation(value);
      button.disabled = false;
    });
  } catch {
    if (current()) {
      error.hidden = false;
      renderRecruitInsights(panel, null, true);
    }
  } finally {
    if (current()) summary.setAttribute("aria-busy", "false");
  }
}

function openRecruitMonthly(panel, report, kind) {
  const dialog = panel.querySelector("[data-recruit-dialog]");
  const { label } = recruitMonthlyItems.find((item) => item.key === kind);
  const title = report.month.slice(0, 4) + "年" + Number(report.month.slice(5)) + "月 · " + label + "明细";
  const rows = report[kind];
  let content;
  if (!rows.length) content = recruitEmpty("file", "这个月暂无" + label + "记录");
  else if (kind === "demands") content = recruitDemandTable(rows);
  else if (kind === "interviews") content = recruitInterviewTable(title, rows, true);
  else content = recruitTable(title, ["姓名", "工号", "部门", "岗位", "实际入职日期", "操作"], rows.map((person) => [
    `<strong>${a(person.name)}</strong>`, recruitCell(person.jobNumber), recruitCell(person.department),
    recruitCell(person.position), recruitCell(person.joinedOn),
    `<button type="button" class="hr-recruit-link" data-recruit-followup="profile" data-id="${a(person.id)}"
      aria-label="查看 ${a(person.name)} 的员工档案">员工档案</button>`
  ]));
  const basis = { demands: "按填报日期", interviews: "按面试日期", joined: "按员工档案的实际入职日期" }[kind];
  dialog.innerHTML = `
    <header class="hr-recruit-dialog-head">
      <h3 id="hr-recruit-dialog-title">${a(title)}</h3>
      <button type="button" class="hr-recruit-close" data-recruit-close aria-label="关闭">${window.XmUI.icon("close")}</button>
    </header>
    <p class="hr-recruit-muted hr-recruit-month-basis">${basis}</p>
    <div class="hr-recruit-month-content" data-kind="${kind}">${content}</div>`;
  if (dialog.open) dialog.querySelector("[data-recruit-close]").focus();
  else dialog.showModal();
}

async function openRecruitDemandPeople(panel, demand, kind) {
  const dialog = panel.querySelector("[data-recruit-dialog]");
  const pending = kind === "pending";
  const label = pending ? "待入职" : "已入职";
  const fromMonth = dialog.open && dialog.querySelector('.hr-recruit-month-content[data-kind="demands"], [data-recruit-demand-back]');
  dialog.innerHTML = `
    <header class="hr-recruit-dialog-head">
      <h3 id="hr-recruit-dialog-title">${label}人员</h3>
      <div class="hr-recruit-controls">
        ${fromMonth ? '<button type="button" class="hr-recruit-button" data-recruit-demand-back>返回月度需求</button>' : ""}
        <button type="button" class="hr-recruit-close" data-recruit-close aria-label="关闭">${window.XmUI.icon("close")}</button>
      </div>
    </header>
    <p class="hr-recruit-muted hr-recruit-month-basis">${a(demand.department)} · ${a(demand.position)} · ${a(demand.createdBy)}填报</p>
    <div class="hr-recruit-demand-roster" data-recruit-demand-results aria-busy="true">
      <p class="hr-recruit-loading" role="status">正在读取人员…</p>
    </div>`;
  if (dialog.open) dialog.querySelector("[data-recruit-close]").focus();
  else dialog.showModal();
  const results = dialog.querySelector("[data-recruit-demand-results]");
  const current = () => results.isConnected && dialog.open;
  try {
    const [recruitResponse, staffResponse] = await Promise.all([
      o("/api/hr/recruits"), pending ? null : o("/api/hr/staff")
    ]);
    if (!current()) return;
    const linked = (recruitResponse.recruits || []).filter((person) =>
      person.demandId === demand.id && !person.cancelledAt && (pending ? !person.joined : person.joined && person.staffId));
    if (!linked.length) {
      results.innerHTML = recruitEmpty("users", "这条需求暂无" + label + "人员");
      return;
    }
    if (pending) {
      linked.sort((left, right) => (left.expectedJoin || "9999").localeCompare(right.expectedJoin || "9999") || right.id - left.id);
      results.innerHTML = recruitTable(label + "人员", ["姓名", "应聘职位", "预计入职日期", "联系电话"], linked.map((person) => [
        `<strong>${a(person.name)}</strong>`, recruitCell(person.position), recruitCell(person.expectedJoin), recruitCell(person.phone)
      ]));
      return;
    }
    const staffById = new Map((staffResponse.staff || []).map((person) => [person.id, person]));
    const joinedById = new Map();
    for (const record of linked) {
      if (joinedById.has(record.staffId)) continue;
      const person = staffById.get(record.staffId);
      joinedById.set(record.staffId, person || { name: record.name, position: record.position });
    }
    const people = [...joinedById.values()].sort((left, right) => (right.joinedOn || "").localeCompare(left.joinedOn || "") ||
      left.name.localeCompare(right.name, "zh"));
    results.innerHTML = recruitTable(label + "人员", ["姓名", "部门", "岗位", "工号", "实际入职日期", "操作"], people.map((person) => [
      `<strong>${a(person.name)}</strong>`, recruitCell(person.department), recruitCell(person.position),
      recruitCell(person.jobNumber), recruitCell(person.joinedOn),
      person.id ? `<button type="button" class="hr-recruit-link" data-recruit-followup="profile" data-id="${a(person.id)}"
        aria-label="查看 ${a(person.name)} 的员工档案">员工档案</button>` : recruitCell("")
    ]));
  } catch {
    if (current()) results.innerHTML = `<p class="hr-recruit-loading" role="status">人员名单暂时读不到
      <button type="button" class="hr-recruit-link" data-recruit-demand-people="${kind}" data-id="${a(demand.id)}">重新加载</button></p>`;
  } finally {
    if (current()) results.setAttribute("aria-busy", "false");
  }
}

function renderRecruit(panel, view) {
  panel.querySelector("[data-recruit-import]").hidden = !view.canImportInterviews;
  panel.querySelector('[data-recruit-section="interview"] [data-recruit-count]').textContent =
    view.interviews.filter((item) => item.interviewAt.slice(0, 10) === r()).length;
  panel.querySelector('[data-recruit-section="pending"] [data-recruit-count]').textContent = view.pending.length;
  renderRecruitDemand(panel, view);
  recruitInterviewRows(panel, view.interviews);
  recruitPendingRows(panel, view);
}

async function refreshRecruit(root, state, ticket) {
  const panel = root.querySelector(".hr-recruit");
  const grid = panel.querySelector("[data-recruit]");
  grid.setAttribute("aria-busy", "true");
  const monthly = refreshRecruitMonthly(panel, state);
  const current = () => state.alive && state.ticket === ticket && panel.isConnected;
  try {
    const [recruitResponse, interviewResponse, demandResponse] = await Promise.all([
      o("/api/hr/recruits"), o("/api/hr/interviews"), o("/api/hr/recruit-demands").catch(() => null)
    ]);
    if (!current()) return;
    const recruits = recruitResponse.recruits || [];
    const pending = recruits.filter((person) => !person.joined && !person.cancelledAt).sort((left, right) =>
      (left.expectedJoin || "9999").localeCompare(right.expectedJoin || "9999") ||
      String(right.recordDate || "").localeCompare(String(left.recordDate || "")) || right.id - left.id);
    const interviews = (interviewResponse.interviews || []).filter((item) => item.interviewAt)
      .sort((left, right) => {
        const order = left.interviewAt.replace("T", " ").localeCompare(right.interviewAt.replace("T", " "));
        return order || (left.interviewAt.length === 10 ? left.id - right.id : 0);
      });
    state.view = {
      pending, recruits, interviews, demands: demandResponse?.demands || [],
      canImportInterviews: interviewResponse.canImport === true,
      demandAuthor: demandResponse?.author || "", demandError: !demandResponse
    };
    renderRecruit(panel, state.view);
  } catch (error) {
    if (!current()) return;
    u(root, error.status === 403 ? "没有智能人事权限" : error.message || "招聘记录读取失败", true);
    for (const loading of grid.querySelectorAll(".hr-recruit-loading")) loading.textContent = "读取失败";
    if (!panel.querySelector("[data-recruit-retry]")) {
      panel.querySelector(".hr-recruit-head").insertAdjacentHTML("beforeend",
        '<button type="button" class="hr-recruit-button" data-recruit-retry>重新加载</button>');
    }
    return;
  } finally {
    if (current()) grid.setAttribute("aria-busy", "false");
  }
  panel.querySelector(".hr-recruit-head [data-recruit-retry]")?.remove();
  await monthly;
}

function recruitDemandPicker(kind, record, demands) {
  const inInterview = kind === "interview";
  const hidden = inInterview && !["通过", "待入职"].includes(record?.result);
  const locked = Boolean(record?.demandLocked);
  const current = record?.demandId || "";
  const options = demands.filter((demand) => demand.status === "招聘中" || demand.id === current).map((demand) => {
    const label = `${demand.department} · ${demand.position}（${demand.createdBy}，还需 ${demand.remainingCount ?? demand.headcount} 人）`;
    return `<option value="${a(demand.id)}"${demand.id === current ? " selected" : ""}>${a(label)}</option>`;
  }).join("");
  return `<label class="hr-field hr-field-wide hr-recruit-demand-field" data-recruit-demand-field
      ${hidden ? "hidden" : ""} ${locked ? "data-locked" : ""}>
    对应招聘需求
    <select name="demandId" aria-label="对应招聘需求" ${hidden || locked ? "disabled" : ""}>
      <option value="">暂不关联</option>${options}
    </select>
    ${locked ? "" : "<small>选定后，待入职人员占用该需求的名额。</small>"}
  </label>`;
}

function recruitFormMarkup(kind, record, day, demands) {
  const pending = kind === "pending";
  const id = record?.id;
  const text = (key, length = 64, attrs = "") =>
    `<input name="${key}" maxlength="${length}" value="${a(record?.[key] ?? (key === "position" ? "运营助理" : ""))}" ${attrs} />`;
  const textarea = (key, length) =>
    `<textarea name="${key}" maxlength="${length}" rows="2">${a(record?.[key] || "")}</textarea>`;
  const select = (key, values, fallback = "") =>
    `<select name="${key}">${n(values, record?.[key] || fallback)}</select>`;
  const name = pending ? "name" : "candidateName";
  const common =
    s("姓名", text(name, 64, "required autofocus")) +
    s("性别", select("gender", ["", ...e])) +
    s("应聘职位", text("position")) +
    s("预计入职时间", text("expectedJoin", 10, 'type="date"')) +
    s("联系电话", text("phone", 32, 'type="tel"')) +
    s("籍贯", text("hometown")) +
    s("学历", text("education")) +
    s("渠道", text("channel")) +
    s("邀约人", text("inviter"));
  const interviewDate = record?.interviewAt?.slice(0, 10) || day;
  const time = record?.interviewAt?.slice(11, 16) || "";
  const fields = pending ? common +
    s("备注", textarea("note", 500), "hr-field-wide") +
    s("情况说明", textarea("detail", 1000), "hr-field-wide") :
    s("面试日期", `<input name="date" type="date" value="${a(interviewDate)}" required />`) +
    s("面试时间", `<input name="time" type="time" value="${a(time)}" ${!record || time ? "required" : ""} />`) +
    s("面试官", text("interviewer")) + common +
    s("到访情况", select("attendance", ["待确认", "已到访", "未到访"], "待确认")) +
    s("面试结果", select("result", ["待定", "通过", "未通过", "未到场", "待入职"], "待定")) +
    s("面试说明", textarea("note", 500), "hr-field-grow") +
    s("通知结果", textarea("notificationResult", 500), "hr-field-grow");
  return `
    <form data-recruit-form="${kind}" data-id="${a(id || "")}">
      <div class="hr-recruit-fields">${fields}${recruitDemandPicker(kind, record, demands)}</div>
      <p class="hr-recruit-dialog-error" data-recruit-error role="alert"></p>
      <div class="hr-recruit-dialog-actions">
        ${id && pending ? `<button type="button" class="hr-recruit-button is-danger" data-recruit-cancel="${a(id)}">取消待入职</button>` : ""}
        ${id && !pending ? `<button type="button" class="hr-recruit-button is-danger" data-recruit-delete="interview" data-id="${a(id)}">删除记录</button>` : ""}
        <button type="button" class="hr-recruit-button" data-recruit-close>取消</button>
        <button type="submit" class="hr-recruit-button is-primary">保存</button>
      </div>
    </form>`;
}

const recruitImportColumns = new Map([
  ...recruitFields.map(([key, label]) => [label, key]),
  ["姓名", "candidateName"], ["候选人姓名", "candidateName"], ["应聘岗位", "position"],
  ["预计入职日期", "expectedJoin"], ["手机号", "phone"], ["邀约人员", "inviter"],
  ["面试官", "interviewer"], ["面试结果", "result"], ["到访情况", "attendance"],
  ["面试说明", "note"], ["备注", "note"], ["通知结果", "notificationResult"]
]);
const recruitImportResults = new Map([
  ["待定", "待定"], ["通过", "通过"], ["已通过", "通过"], ["未通过", "未通过"], ["不通过", "未通过"],
  ["未到场", "未到场"], ["未到访", "未到场"], ["待入职", "待入职"]
]);

function parseRecruitImportSheet({ name, rows, date1904 }) {
  const header = rows.findIndex(({ values }) => {
    const fields = values.map((value) => recruitImportColumns.get(staffImportLabel(value)));
    return fields.includes("candidateName") && (fields.includes("position") || fields.includes("result"));
  });
  if (header < 0) return null;
  const columns = rows[header].values.map((value) => recruitImportColumns.get(staffImportLabel(value)));
  const titleDates = rows.slice(0, header).flatMap(({ values }) => values)
    .map((value) => staffImportLabel(value).match(/(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2})日?面试(?:情况|记录|明细)/)?.[1])
    .filter(Boolean);
  const sheetDate = staffImportLabel(name.replace(/\.csv$/i, "")).match(/^(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2})(?:日|面试.*)?$/)?.[1];
  const dateColumn = { field: "expectedJoin", type: "date" };
  const day = staffImportValue(titleDates[0] || sheetDate, dateColumn, "", date1904);
  let undecided = 0;
  const candidates = rows.slice(header + 1).flatMap(({ values, number }) => {
    const row = { sourceRow: Number(number) };
    columns.forEach((field, index) => {
      if (!field) return;
      const column = field === "expectedJoin" ? dateColumn : { field };
      const value = staffImportValue(values[index], column, "", date1904);
      if (value) row[field] = value;
    });
    if (Object.keys(row).length === 1 || /^(合计|小计|总计)$/.test(row.candidateName)) return [];
    const original = row.result || "";
    const [status] = staffImportLabel(original).split("(");
    const isPass = status.toLowerCase() === "pass";
    const result = isPass ? "未通过" : recruitImportResults.get(status);
    const explanation = isPass ? original.match(/[（(]([\s\S]*)[）)]$/)?.[1].trim() :
      original !== result ? original : "";
    if (!result && original) undecided++;
    if (explanation) row.note = [explanation, row.note].filter(Boolean).join("\n");
    row.result = result || "待定";
    row.attendance ||= row.result === "未到场" ? "未到访" : "已到访";
    return [row];
  });
  return { name, day, candidates, undecided };
}

async function readRecruitImport(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error("面试表格不能超过 10 MB");
  const result = [];
  if (/\.csv$/i.test(file.name)) {
    result.push(parseRecruitImportSheet({ name: file.name, rows: await readHrCsv(file) }));
  } else if (/\.xlsx$/i.test(file.name)) {
    const { sheets, readSheet } = await readHrWorkbook(file);
    for (const sheet of sheets) result.push(parseRecruitImportSheet(await readSheet(sheet)));
  } else {
    throw new Error("请选择 Excel（.xlsx）或 CSV 文件");
  }
  const matching = result.filter(Boolean);
  if (!matching.length) throw new Error("未找到面试明细表头，请保留「姓名」和「应聘职位」或「面试结果」列");
  return matching;
}

function openRecruitImport(panel) {
  const dialog = panel.querySelector("[data-recruit-dialog]");
  const selected = panel.querySelector("[data-recruit-date]").value || r();
  dialog.innerHTML = `
    <header class="hr-recruit-dialog-head">
      <h3 id="hr-recruit-dialog-title">一键导入面试</h3>
      <button type="button" class="hr-recruit-close" data-recruit-close aria-label="关闭">${globalThis.XmUI.icon("close")}</button>
    </header>
    <form data-recruit-import-form data-default-day="${a(selected)}">
      <div class="hr-recruit-import-help">
        <p class="hr-recruit-import-hint">支持日常面试表（.xlsx 或 .csv）。填写候选人明细，导入前核对面试日期。</p>
        <a class="hr-recruit-button hr-recruit-template" href="/api/hr/interviews/template" download>下载模板</a>
      </div>
      <div class="hr-recruit-fields">
        ${s("面试表格", '<input type="file" name="file" accept=".xlsx,.csv" required autofocus />')}
        ${s("面试日期", `<input type="date" name="day" value="${a(selected)}" required />`)}
        <label class="hr-field hr-field-wide" data-recruit-import-sheets hidden>工作表 <select name="sheet"></select></label>
      </div>
      <p class="hr-recruit-import-hint" data-recruit-import-status role="status"></p>
      <div class="hr-recruit-import-preview" data-recruit-import-preview></div>
      <p class="hr-recruit-dialog-error" data-recruit-error role="alert"></p>
      <div class="hr-recruit-dialog-actions">
        <button type="button" class="hr-recruit-button" data-recruit-close>取消</button>
        <button type="submit" class="hr-recruit-button is-primary" disabled>确认导入</button>
      </div>
    </form>`;
  dialog.showModal();
}

function renderRecruitImport(form, sheet) {
  const status = form.querySelector("[data-recruit-import-status]");
  const preview = form.querySelector("[data-recruit-import-preview]");
  const error = form.querySelector("[data-recruit-error]");
  const submit = form.querySelector('button[type="submit"]');
  const day = form.elements.day.value;
  status.textContent = "";
  preview.replaceChildren();
  error.textContent = "";
  submit.disabled = true;
  if (!sheet) return;
  if (!sheet.candidates.length || sheet.candidates.length > 300) {
    error.textContent = sheet.candidates.length ? "每次最多导入 300 条，请拆分表格后重试" : "未找到候选人明细";
    return;
  }
  const missing = sheet.candidates.find((row) => !row.candidateName);
  if (missing) {
    error.textContent = `第 ${missing.sourceRow} 行缺少姓名，请修改表格后重新选择文件`;
    return;
  }
  if (!day || !form.elements.day.validity.valid) {
    error.textContent = "请选择有效的面试日期";
    return;
  }
  status.textContent = `识别到 ${sheet.candidates.length} 条。相同日期、姓名、电话和职位的记录会跳过。` +
    (sheet.undecided ? ` 有 ${sheet.undecided} 条结果未识别，状态为待定，原文保留在面试说明。` : "");
  preview.innerHTML = recruitInterviewTable("面试导入预览", sheet.candidates.map((row) => ({ ...row, interviewAt: day })), true);
  submit.disabled = false;
}

function recruitDemandForm(record, author) {
  const choice = (key, label, options) => s(label,
    `<select name="${key}" aria-label="${label}">${n(options, record?.[key] || "不限")}</select>`);
  return `
    <form data-recruit-demand-form data-id="${a(record?.id || "")}">
      <p class="hr-recruit-enrollment-name"><span>填报人</span><strong>${a(author)}</strong></p>
      <div class="hr-recruit-fields">
        ${s("招聘岗位", `<input name="position" value="${a(record?.position || "运营助理")}" maxlength="64" required autofocus />`)}
        ${s("用人部门", `<input name="department" value="${a(record?.department || "")}" maxlength="64" required />`)}
        ${s("需求人数", `<input name="headcount" type="number" min="1" max="2147483647" step="1" value="${a(record?.headcount ?? 1)}" required />`)}
        ${s("期望到岗日期", `<input type="date" name="expectedOn" value="${a(record?.expectedOn || "")}" />`)}
        ${choice("genderRequirement", "性别要求", ["不限", ...e])}
        ${choice("localityRequirement", "是否本地", ["不限", "本地", "外地"])}
        ${choice("graduationRequirement", "是否刚毕业", ["不限", "刚毕业", "非刚毕业"])}
        ${s("学历要求", `<input name="educationRequirement" maxlength="64" value="${a(record?.educationRequirement === "不限" ? "" : record?.educationRequirement || "")}" placeholder="不限" />`)}
        ${record ? choice("status", "状态", ["招聘中", "已结束"]) : ""}
        ${s("用人要求", `<textarea name="requirements" maxlength="1000" rows="3" placeholder="可填经验、技能和其他说明">${a(record?.requirements || "")}</textarea>`, "hr-field-wide")}
      </div>
      <p class="hr-recruit-dialog-error" data-recruit-error role="alert"></p>
      <div class="hr-recruit-dialog-actions">
        <button type="button" class="hr-recruit-button" data-recruit-close>取消</button>
        <button type="submit" class="hr-recruit-button is-primary">保存</button>
      </div>
    </form>`;
}

function openRecruitDialog(panel, kind, record, view) {
  const dialog = panel.querySelector("[data-recruit-dialog]");
  const pending = kind === "pending";
  const demand = kind === "demand";
  const title = demand ? (record ? "编辑招聘需求" : "填报招聘需求") :
    record ? (pending ? "编辑待入职记录" : "编辑面试记录") : (pending ? "登记待入职" : "安排面试");
  const form = demand ? recruitDemandForm(record, view.demandAuthor) :
    recruitFormMarkup(kind, record, panel.querySelector("[data-recruit-date]").value, view?.demands || []);
  dialog.innerHTML = `
    <header class="hr-recruit-dialog-head">
      <h3 id="hr-recruit-dialog-title">${title}</h3>
      <button type="button" class="hr-recruit-close" data-recruit-close aria-label="关闭">${window.XmUI.icon("close")}</button>
    </header>${form}`;
  dialog.showModal();
}

function openRecruitEnrollment(panel, person, demand) {
  const dialog = panel.querySelector("[data-recruit-dialog]");
  dialog.innerHTML = `
    <header class="hr-recruit-dialog-head">
      <h3 id="hr-recruit-dialog-title">登记入职</h3>
      <button type="button" class="hr-recruit-close" data-recruit-close aria-label="关闭">${window.XmUI.icon("close")}</button>
    </header>
    <p class="hr-recruit-enrollment-name"><strong>${a(person.name)}</strong>${person.expectedJoin ?
      `<span>预计入职 ${a(person.expectedJoin)}</span>` : ""}</p>
    <form data-recruit-enrollment="${a(person.id)}">
      <div class="hr-recruit-fields">
        ${s("实际入职日期", `<input name="joinedOn" type="date" value="${a(r())}" required autofocus />`)}
        ${s("入职部门", `<input name="department" value="${a(demand?.department || "")}" list="hr-recruit-enrollment-departments" maxlength="64" required />`)}
        ${s("入职岗位", `<input name="position" value="${a(person.position)}" maxlength="64" required />`)}
        ${s("工号", '<input name="jobNumber" maxlength="64" />')}
      </div>
      <datalist id="hr-recruit-enrollment-departments">${staffDepartmentOptions()}</datalist>
      <p class="hr-recruit-dialog-error" data-recruit-error role="alert"></p>
      <div class="hr-recruit-dialog-actions">
        <button type="button" class="hr-recruit-button" data-recruit-close>取消</button>
        <button type="submit" class="hr-recruit-button is-primary">确认入职</button>
      </div>
    </form>`;
  dialog.showModal();
}

function recruitFeedback(root, message, followup = "", id = "") {
  u(root, message, false);
  const action = root.querySelector("[data-recruit-followup]");
  action.hidden = !followup;
  action.dataset.recruitFollowup = followup;
  action.dataset.id = id;
  if (followup) action.textContent = followup === "profile" ? "查看员工档案" : "查看待入职";
}

async function saveRecruitChange(root, state, dialog, path, options, success) {
  if (dialog.hasAttribute("data-saving")) return;
  dialog.setAttribute("data-saving", "");
  const controls = [...dialog.querySelectorAll("button, [data-recruit-import-form] input, [data-recruit-import-form] select")]
    .filter((control) => !control.disabled);
  controls.forEach((control) => { control.disabled = true; });
  const errorNode = dialog.querySelector("[data-recruit-error]");
  errorNode.textContent = "";
  try {
    const result = await o(path, options);
    if (!dialog.isConnected) return;
    if (options.body?.interviewAt) dialog.closest(".hr-recruit").querySelector("[data-recruit-date]").value =
      options.body.interviewAt.slice(0, 10);
    dialog.close();
    const staffId = result.staff?.id || (result.recruit?.joined && result.recruit.staffId);
    const pendingId = result.interview?.pendingRecruitId;
    if (typeof success === "function") success(result);
    else if (staffId) recruitFeedback(root, "已登记入职，员工列表和档案已更新", "profile", String(staffId));
    else if (pendingId) recruitFeedback(root, "面试已保存，候选人已转入待入职", "pending", String(pendingId));
    else recruitFeedback(root, success);
    await D(root, state);
  } catch (error) {
    errorNode.textContent = error.message || "保存失败";
  } finally {
    dialog.removeAttribute("data-saving");
    controls.forEach((control) => { control.disabled = false; });
  }
}

function bindRecruit(root, state) {
  const importSheets = new WeakMap();
  root.addEventListener("click", (event) => {
    const button = event.target.closest(".hr-recruit button");
    if (!button || state.tab !== "recruit") return;
    const panel = button.closest(".hr-recruit");
    const dialog = panel.querySelector("[data-recruit-dialog]");
    if (button.hasAttribute("data-recruit-close")) {
      dialog.close();
      return;
    }
    if (button.hasAttribute("data-recruit-import")) {
      openRecruitImport(panel);
      return;
    }
    if (button.hasAttribute("data-recruit-retry")) {
      recruitFeedback(root, "");
      D(root, state);
      return;
    }
    if (button.hasAttribute("data-recruit-month-retry")) {
      refreshRecruitMonthly(panel, state);
      return;
    }
    if (button.hasAttribute("data-recruit-trend-mode")) {
      panel.querySelectorAll("[data-recruit-trend-mode]").forEach((control) => control.setAttribute("aria-pressed", String(control === button)));
      if (state.recruitMonthly) renderRecruitTrend(panel, state.recruitMonthly);
      return;
    }
    const monthStat = button.dataset.recruitMonthStat;
    if (monthStat) {
      if (state.recruitMonthly) openRecruitMonthly(panel, state.recruitMonthly, monthStat);
      return;
    }
    if (button.hasAttribute("data-recruit-demand-back")) {
      if (state.recruitMonthly) openRecruitMonthly(panel, state.recruitMonthly, "demands");
      return;
    }
    const demandPeople = button.dataset.recruitDemandPeople;
    if (demandPeople) {
      const id = Number(button.dataset.id);
      const demand = state.view?.demands?.find((item) => item.id === id) ||
        state.recruitMonthly?.demands?.find((item) => item.id === id);
      if (demand) openRecruitDemandPeople(panel, demand, demandPeople);
      return;
    }
    const followup = button.dataset.recruitFollowup;
    if (followup === "profile") {
      openStaffProfile(root, button.dataset.id);
      I(root, state, "staff");
      return;
    }
    if (followup === "pending") {
      showRecruitSection(panel, "pending");
      const search = panel.querySelector("[data-recruit-search]");
      search.value = "";
      if (state.view?.pending) recruitPendingRows(panel, state.view);
      panel.querySelector(`[data-recruit-enroll="${button.dataset.id}"]`)?.focus();
      return;
    }
    const section = button.dataset.recruitSection;
    if (section) {
      if (!panel.querySelector("[data-recruit-retry]")) recruitFeedback(root, "");
      showRecruitSection(panel, section);
      return;
    }
    const kind = button.dataset.recruitOpen;
    if (kind) {
      if (kind !== "demand" || state.view?.demandAuthor) openRecruitDialog(panel, kind, null, state.view);
      return;
    }
    const edit = button.dataset.recruitEdit;
    if (edit) {
      const records = edit === "demand" ? state.view?.demands : edit === "pending" ? state.view?.pending : state.view?.interviews;
      const record = records?.find((item) => String(item.id) === button.dataset.id);
      if (record) {
        const linked = edit === "interview" ? state.view.recruits.find((person) => person.sourceInterviewId === record.id) : null;
        const formRecord = linked ? {
          ...record, demandId: linked.demandId, demandLocked: Boolean(linked.demandId || linked.joined || linked.cancelledAt)
        } : record;
        openRecruitDialog(panel, edit, formRecord, state.view);
      }
      return;
    }
    const enroll = button.dataset.recruitEnroll;
    if (enroll) {
      const person = state.view?.pending?.find((item) => String(item.id) === enroll);
      if (person) openRecruitEnrollment(panel, person, state.view.demands.find((item) => item.id === person.demandId));
      return;
    }
    const cancel = button.dataset.recruitCancel;
    if (cancel) {
      if (window.confirm("取消该候选人的待入职并释放招聘名额？")) {
        saveRecruitChange(root, state, dialog, "/api/hr/recruits/" + encodeURIComponent(cancel) + "/cancel",
          { method: "POST", body: {} }, "已取消待入职");
      }
      return;
    }
    const id = encodeURIComponent(button.dataset.id || "");
    const remove = button.dataset.recruitDelete;
    if (remove && window.confirm("删除这条记录？")) {
      const resource = remove === "pending" ? "recruits" : "interviews";
      saveRecruitChange(root, state, dialog, "/api/hr/" + resource + "/" + id, { method: "DELETE" }, "已删除记录");
    }
  });
  root.addEventListener("change", async (event) => {
    const input = event.target;
    if (state.tab !== "recruit") return;
    const importForm = input.closest("[data-recruit-import-form]");
    if (importForm) {
      const setSheet = (sheet) => {
        importForm.elements.day.value = sheet?.day || importForm.dataset.defaultDay;
        renderRecruitImport(importForm, sheet);
      };
      if (input.name === "file") {
        importSheets.delete(importForm);
        const sheetLabel = importForm.querySelector("[data-recruit-import-sheets]");
        const sheetInput = importForm.elements.sheet;
        sheetLabel.hidden = true;
        sheetInput.replaceChildren();
        renderRecruitImport(importForm);
        const file = input.files[0];
        if (!file) return;
        const status = importForm.querySelector("[data-recruit-import-status]");
        const current = () => importForm.isConnected && importForm.closest("dialog").open && input.files[0] === file;
        status.textContent = "正在读取表格…";
        try {
          const sheets = await readRecruitImport(file);
          if (!current()) return;
          importSheets.set(importForm, sheets);
          sheetInput.replaceChildren(...sheets.map((sheet, index) => new globalThis.Option(sheet.name, String(index))));
          sheetLabel.hidden = sheets.length === 1;
          setSheet(sheets[0]);
        } catch (error) {
          if (!current()) return;
          status.textContent = "";
          importForm.querySelector("[data-recruit-error]").textContent = error.message || "读取面试表格失败";
        }
      } else {
        const sheet = importSheets.get(importForm)?.[Number(importForm.elements.sheet.value)];
        if (input.name === "sheet") setSheet(sheet);
        else if (sheet) renderRecruitImport(importForm, sheet);
      }
      return;
    }
    if (input.matches('[data-recruit-form="interview"] [name="result"]')) {
      const field = input.form.querySelector("[data-recruit-demand-field]");
      field.hidden = !["通过", "待入职"].includes(input.value);
      field.querySelector("select").disabled = field.hidden || field.hasAttribute("data-locked");
      return;
    }
    if (input.matches("[data-recruit-month]")) {
      refreshRecruitMonthly(input.closest(".hr-recruit"), state);
      return;
    }
    if (!input.matches("[data-recruit-date]")) return;
    if (!input.value || !input.validity.valid) input.value = r();
    if (state.view?.interviews) recruitInterviewRows(input.closest(".hr-recruit"), state.view.interviews);
  });
  root.addEventListener("submit", (event) => {
    const importForm = event.target.closest("[data-recruit-import-form]");
    if (importForm && state.tab === "recruit") {
      event.preventDefault();
      const sheet = importSheets.get(importForm)?.[Number(importForm.elements.sheet.value)];
      if (!sheet || importForm.querySelector('button[type="submit"]').disabled) return;
      const body = { day: importForm.elements.day.value, rows: sheet.candidates };
      if (new globalThis.TextEncoder().encode(JSON.stringify(body)).length > 100 * 1024) {
        importForm.querySelector("[data-recruit-error]").textContent = "候选人明细过多，请拆分表格后重试";
        return;
      }
      const dialog = importForm.closest("dialog");
      saveRecruitChange(root, state, dialog, "/api/hr/interviews/import", { method: "POST", body }, (result) => {
        const panel = dialog.closest(".hr-recruit");
        panel.querySelector("[data-recruit-date]").value = result.day;
        panel.querySelector("[data-recruit-month]").value = result.day.slice(0, 7);
        const summary = [`已导入 ${result.imported} 条面试记录`];
        if (result.skipped) summary.push(`跳过 ${result.skipped} 条重复记录`);
        if (result.pending) summary.push(`${result.pending} 人转入待入职`);
        recruitFeedback(root, summary.join("，"));
      });
      return;
    }
    const demand = event.target.closest("[data-recruit-demand-form]");
    if (demand && state.tab === "recruit") {
      event.preventDefault();
      const id = demand.dataset.id;
      const path = "/api/hr/recruit-demands" + (id ? "/" + encodeURIComponent(id) : "");
      saveRecruitChange(root, state, demand.closest("dialog"), path, {
        method: id ? "PUT" : "POST", body: Object.fromEntries(new FormData(demand))
      }, "已保存");
      return;
    }
    const enrollment = event.target.closest("[data-recruit-enrollment]");
    if (enrollment && state.tab === "recruit") {
      event.preventDefault();
      const id = encodeURIComponent(enrollment.dataset.recruitEnrollment);
      const body = Object.fromEntries(new FormData(enrollment));
      saveRecruitChange(root, state, enrollment.closest("dialog"), "/api/hr/recruits/" + id + "/join", {
        method: "POST", body
      }, "已登记入职");
      return;
    }
    const form = event.target.closest("[data-recruit-form]");
    if (!form || state.tab !== "recruit") return;
    event.preventDefault();
    const pending = form.dataset.recruitForm === "pending";
    const id = form.dataset.id;
    const body = Object.fromEntries(new FormData(form));
    if (pending) {
      if (!id) body.recordDate = r();
    } else {
      body.interviewAt = body.time ? body.date + " " + body.time : body.date;
      delete body.date;
      delete body.time;
      if (!body.demandId) delete body.demandId;
    }
    const path = "/api/hr/" + (pending ? "recruits" : "interviews") + (id ? "/" + encodeURIComponent(id) : "");
    saveRecruitChange(root, state, form.closest("dialog"), path, { method: id ? "PUT" : "POST", body }, "已保存");
  });
  root.addEventListener("cancel", (event) => {
    if (event.target.matches("[data-recruit-dialog][data-saving]")) event.preventDefault();
  }, true);
}

function mountRecruitStyles() {
  if (document.getElementById("xm-hr-recruit-style")) return;
  const style = document.createElement("style");
  style.id = "xm-hr-recruit-style";
  style.textContent = `
    .hr-page:has(.hr-recruit) .hr-refresh { display: none }
    .hr-recruit {
      --hr-recruit-chart-demands: #2569d9;
      --hr-recruit-chart-interviews: #7950cb;
      --hr-recruit-chart-joined: #0c826c;
      --hr-recruit-chart-fill: rgba(37, 105, 217, .17);
      container-type: inline-size; padding: 17px 0 24px; color: var(--xm-ink)
    }
    html[data-theme="dark"] .hr-recruit {
      --hr-recruit-chart-demands: #6eacff;
      --hr-recruit-chart-interviews: #bc9af8;
      --hr-recruit-chart-joined: #73dcb9;
      --hr-recruit-chart-fill: rgba(110, 172, 255, .22)
    }
    html[data-theme="pink"] .hr-recruit {
      --hr-recruit-chart-demands: #ca4384;
      --hr-recruit-chart-fill: rgba(202, 67, 132, .16)
    }
    .hr-recruit-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 15px }
    .hr-recruit-head h2 { margin: 0 auto 0 0; font-size: clamp(22px, 2.2vw, 28px); line-height: 1.35; font-weight: 720 }
    .hr-recruit-muted, .hr-recruit-message { color: var(--xm-muted); font-size: 13px }
    .hr-recruit-feedback { display: flex; align-items: baseline; gap: 10px; padding: 9px 16px; border-bottom: 1px solid var(--xm-line); font-size: 13px }
    .hr-recruit-feedback:has(.hr-recruit-message:empty):has([data-recruit-followup][hidden]) { display: none }
    .hr-recruit-message { margin: 0 }
    .hr-recruit-message:empty, .hr-recruit-dialog-error:empty, .hr-recruit-report[hidden], .hr-recruit-controls[hidden] { display: none }
    .hr-recruit-message.is-error, .hr-recruit-dialog-error { color: #b22738 }
    .hr-recruit-monthly { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 0 0 18px }
    .hr-recruit-month-stat { --recruit-accent: var(--xm-primary); min-width: 0; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 13px; padding: 16px; border: 1px solid color-mix(in srgb, var(--recruit-accent) 16%, var(--xm-line)); border-radius: 12px; background: linear-gradient(118deg, color-mix(in srgb, var(--recruit-accent) 5%, var(--xm-card)), var(--xm-card) 70%); color: var(--xm-ink); text-align: start; font: inherit; cursor: pointer }
    .hr-recruit-month-stat[data-recruit-month-stat="interviews"] { --recruit-accent: #7546c1 }
    .hr-recruit-month-stat[data-recruit-month-stat="joined"] { --recruit-accent: #087b65 }
    .hr-recruit-month-stat:hover:not(:disabled) { border-color: color-mix(in srgb, var(--recruit-accent) 58%, var(--xm-line)); background: color-mix(in srgb, var(--recruit-accent) 6%, var(--xm-card)) }
    .hr-recruit-month-stat:disabled { color: var(--xm-muted); cursor: default }
    .hr-recruit-month-icon { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 10px; color: var(--recruit-accent); background: color-mix(in srgb, var(--recruit-accent) 12%, var(--xm-card)) }
    .hr-recruit-month-icon svg { width: 20px; height: 20px }
    .hr-recruit-month-copy { display: grid; gap: 7px; min-width: 0 }
    .hr-recruit-month-copy > span:first-child { font-size: 14px; font-weight: 650; white-space: nowrap }
    .hr-recruit-month-value { display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px; color: var(--xm-muted); font-size: 13px }
    .hr-recruit-month-value strong { color: var(--recruit-accent); font-size: 30px; line-height: 1; font-variant-numeric: tabular-nums }
    .hr-recruit-month-detail { align-self: end; color: var(--recruit-accent); font-size: 12px; font-weight: 600; white-space: nowrap }
    .hr-recruit-month-stat:disabled .hr-recruit-month-detail { visibility: hidden }
    .hr-recruit-month-error { grid-column: 1 / -1; margin: 0; color: var(--xm-muted); font-size: 13px }
    .hr-recruit-insights { display: grid; grid-template-columns: minmax(0, 2.25fr) minmax(260px, 1fr); gap: 12px; margin-bottom: 18px }
    .hr-recruit-insight { display: flex; flex-direction: column; min-width: 0; padding: 15px 16px 10px; border: 1px solid var(--xm-line); border-radius: 12px; background: var(--xm-card); box-shadow: 0 4px 14px rgba(22,44,79,.04) }
    .hr-recruit-insight-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-height: 29px }
    .hr-recruit-insight-head h3 { margin: 0; font-size: 16px }
    .hr-recruit-insight-scope { padding: 3px 7px; border: 1px solid var(--xm-line); border-radius: 5px; color: var(--xm-muted); font-size: 12px }
    .hr-recruit-trend-modes { display: inline-flex; gap: 2px; padding: 2px; border-radius: 7px; background: color-mix(in srgb, var(--xm-primary) 5%, var(--xm-card)); border: 1px solid var(--xm-line) }
    .hr-recruit-trend-modes button { border: 1px solid transparent; border-radius: 5px; padding: 2px 8px; background: transparent; color: var(--xm-muted); font: inherit; font-size: 12px; cursor: pointer }
    .hr-recruit-trend-modes button[aria-pressed="true"] { color: var(--xm-primary); border-color: var(--xm-line); background: var(--xm-card); font-weight: 650 }
    .hr-recruit-trend-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 15px; margin: 9px 0 7px; color: var(--xm-muted); font-size: 12px }
    .hr-recruit-trend-legend > span, .hr-recruit-progress-legend dt { display: flex; align-items: center; gap: 6px; white-space: nowrap }
    .hr-recruit-chart-dot { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--hr-recruit-chart-demands) }
    .hr-recruit-chart-dot.is-interviews { background: var(--hr-recruit-chart-interviews) }
    .hr-recruit-chart-dot.is-joined { background: var(--hr-recruit-chart-joined) }
    .hr-recruit-chart-frame { position: relative; height: 179px; min-width: 0; margin-top: 3px; border-radius: 7px }
    .hr-recruit-chart-frame:focus-visible { outline: 2px solid var(--xm-primary); outline-offset: 2px }
    .hr-recruit-chart-frame canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: crosshair }
    .hr-recruit-chart-frame [data-recruit-chart-grid] { pointer-events: none }
    .hr-recruit-chart-empty { position: absolute; inset: 0; display: grid; place-content: center; margin: 0; color: var(--xm-muted); font-size: 13px; text-align: center }
    .hr-recruit-chart-empty[hidden], .hr-recruit-chart-tooltip[hidden] { display: none }
    .hr-recruit-chart-tooltip { position: absolute; z-index: 1; top: 12px; display: grid; gap: 5px; min-width: 145px; padding: 8px 9px; border: 1px solid var(--xm-line); border-radius: 8px; color: var(--xm-ink); background: var(--xm-card); box-shadow: 0 4px 16px rgba(22,44,79,.16); font-size: 12px; pointer-events: none }
    .hr-recruit-chart-tooltip > span { display: flex; align-items: center; gap: 6px }
    .hr-recruit-chart-tooltip b { padding-inline-start: 9px; margin-inline-start: auto; font-variant-numeric: tabular-nums }
    .hr-recruit-chart-reader { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
    .hr-recruit-progress-body { position: relative; flex: 1; display: grid; grid-template-columns: minmax(0, 130px) minmax(0, 1fr); align-items: center; gap: 17px; min-height: 160px; padding-block: 10px }
    .hr-recruit-progress-ring { position: relative; display: grid; place-items: center; width: 100%; aspect-ratio: 1; border-radius: 50%; background: var(--xm-line) }
    .hr-recruit-progress-arc { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: conic-gradient(var(--hr-recruit-chart-joined) 0 var(--joined), var(--hr-recruit-chart-interviews) var(--joined) var(--pending), var(--hr-recruit-chart-demands) var(--pending) 100%) }
    .hr-recruit-progress-ring > div { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; width: 78%; aspect-ratio: 1; border-radius: 50%; background: var(--xm-card); color: var(--xm-muted); font-size: 12px }
    .hr-recruit-progress-ring strong { color: var(--xm-ink); font-size: 26px; font-variant-numeric: tabular-nums }
    .hr-recruit-progress-legend { display: grid; gap: 3px; margin: 0 }
    .hr-recruit-progress-legend > div { display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 7px 0; border-bottom: 1px solid var(--xm-line); font-size: 13px }
    .hr-recruit-progress-legend > div:last-child { border-bottom: 0 }
    .hr-recruit-progress-legend dd { display: flex; align-items: baseline; gap: 3px; margin: 0; white-space: nowrap; font-variant-numeric: tabular-nums }
    .hr-recruit-progress-legend dd span { color: var(--xm-muted); font-size: 12px }
    .hr-recruit-board { min-width: 0; overflow: hidden; border: 1px solid var(--xm-line); border-radius: 12px; background: var(--xm-card); box-shadow: 0 5px 18px rgba(22,44,79,.045) }
    .hr-recruit-board-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; padding: 7px 14px; border-bottom: 1px solid var(--xm-line) }
    .hr-recruit-tabs { display: flex; gap: 3px; min-width: 0; max-width: 100%; overflow: auto; padding: 3px }
    .hr-recruit-tab { display: flex; flex: none; align-items: center; gap: 7px; min-height: 35px; padding: 5px 9px; border: 1px solid transparent; border-radius: 7px; color: var(--xm-muted); background: transparent; font: inherit; font-size: 14px; font-weight: 600; white-space: nowrap; cursor: pointer }
    .hr-recruit-tab:hover, .hr-recruit-tab[aria-pressed="true"] { color: var(--xm-primary); background: color-mix(in srgb, var(--xm-primary) 8%, var(--xm-card)) }
    .hr-recruit-tab[aria-pressed="true"] { border-color: color-mix(in srgb, var(--xm-primary) 15%, var(--xm-line)) }
    .hr-recruit-count { display: flex; align-items: baseline; gap: 2px; padding: 1px 5px; border-radius: 5px; background: color-mix(in srgb, currentColor 8%, transparent); font-size: 12px; font-variant-numeric: tabular-nums }
    .hr-recruit-count strong { font-weight: 650 }
    .hr-recruit-view-tools { max-width: 100%; margin-inline-start: auto }
    .hr-recruit-report { min-width: 0 }
    .hr-recruit-daily-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 11px 16px; border-bottom: 1px solid var(--xm-line) }
    .hr-recruit-daily-bar h3 { margin: 0; font-size: 15px }
    .hr-recruit-controls, .hr-recruit-date { display: flex; align-items: center; gap: 8px; flex-wrap: wrap }
    .hr-recruit-date { color: var(--xm-muted); font-size: 13px; white-space: nowrap }
    .hr-recruit-date input { min-width: 0; min-height: 34px; border: 1px solid var(--xm-line); border-radius: 8px; padding: 4px 7px; background: var(--xm-card); color: var(--xm-ink); font: inherit; box-sizing: border-box }
    .hr-recruit .hr-recruit-month-picker { gap: 9px; font-weight: 600; color: var(--xm-ink) }
    .hr-recruit .hr-recruit-month-picker input { color-scheme: light; min-height: 38px; padding-inline: 11px; border-color: color-mix(in srgb, var(--xm-primary) 26%, var(--xm-line)); font-variant-numeric: tabular-nums }
    html[data-theme="dark"] .hr-recruit .hr-recruit-month-picker input { color-scheme: dark }
    .hr-recruit-button { flex: none; min-height: 34px; padding: 5px 10px; border: 1px solid var(--xm-line); border-radius: 8px; color: var(--xm-ink); background: var(--xm-card); font: inherit; font-size: 13px; font-weight: 600; white-space: nowrap; cursor: pointer }
    .hr-recruit-button:hover, .hr-recruit-close:hover { background: color-mix(in srgb, var(--xm-primary) 7%, var(--xm-card)); border-color: var(--xm-primary) }
    .hr-recruit-button.is-primary { border-color: var(--xm-primary); background: var(--xm-primary); color: #fff }
    .hr-recruit-button.is-primary:hover { background: color-mix(in srgb, var(--xm-primary) 88%, #03152c) }
    .hr-recruit-button.is-danger { color: #b22738; margin-right: auto }
    .hr-recruit-button:disabled, .hr-recruit-close:disabled { opacity: .5; cursor: wait }
    .hr-recruit-search { display: flex; align-items: center; flex: 1 1 175px; gap: 6px; max-width: 245px; min-width: 0; padding: 0 8px; border: 1px solid var(--xm-line); border-radius: 8px; min-height: 34px; box-sizing: border-box; color: var(--xm-muted) }
    .hr-recruit-search svg { width: 15px; height: 15px; flex: none }
    .hr-recruit-search input { flex: 1; width: 100%; min-width: 0; padding: 4px 0; border: 0; background: transparent; color: var(--xm-ink); font: inherit; font-size: 13px }
    .hr-recruit-search input::placeholder { color: var(--xm-muted) }
    .hr-recruit-search:focus-within, .hr-recruit-table-wrap:focus-visible { outline: 2px solid var(--xm-primary); outline-offset: -2px }
    .hr-recruit .hr-recruit-search input:focus-visible { outline: 0 }
    .hr-recruit-metrics { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; margin: 0 }
    .hr-recruit-metrics > div { display: flex; align-items: center; gap: 7px }
    .hr-recruit-metrics dt { color: var(--xm-muted); font-size: 13px; font-weight: 550 }
    .hr-recruit-metrics dt small { margin-left: 5px; color: var(--xm-muted); font-size: 12px; font-weight: 400; white-space: nowrap }
    .hr-recruit-metrics dd { display: flex; gap: 4px; align-items: baseline; margin: 0; color: var(--xm-primary); font-size: 12px; white-space: nowrap }
    .hr-recruit-metrics dd strong { font-size: 17px; line-height: 1; font-variant-numeric: tabular-nums }
    .hr-recruit-table-wrap { min-width: 0; max-height: 64vh; overflow: auto; }
    .hr-recruit-table { width: 100%; min-width: 1080px; border-collapse: separate; border-spacing: 0; font-size: 13px; text-align: start }
    .hr-recruit-table.is-demand { min-width: 1120px }
    .hr-recruit-table.is-demand td:nth-child(7) { max-width: 280px; white-space: pre-wrap }
    .hr-recruit-demand-progress { display: grid; gap: 2px; white-space: nowrap }
    .hr-recruit-demand-progress strong { color: var(--xm-primary); font-size: 13px }
    .hr-recruit-progress-links { display: flex; align-items: center; gap: 9px }
    .hr-recruit-progress-link { border: 0; padding: 2px 0; background: transparent; color: var(--xm-primary); font: inherit; font-size: 12px; white-space: nowrap; cursor: pointer }
    .hr-recruit-progress-link:hover { text-decoration: underline }
    .hr-recruit-progress-link span { font-weight: 650; font-variant-numeric: tabular-nums }
    .hr-recruit-criteria { display: flex; flex-wrap: wrap; gap: 4px; max-width: 195px }
    .hr-recruit-criteria > span { padding: 2px 6px; border-radius: 6px; color: var(--xm-ink); background: color-mix(in srgb, var(--xm-primary) 7%, var(--xm-card)); font-size: 12px }
    .hr-recruit-table th, .hr-recruit-table td { padding: 11px 9px; border-bottom: 1px solid var(--xm-line); vertical-align: middle }
    .hr-recruit-table th { position: sticky; top: 0; z-index: 1; background: color-mix(in srgb, var(--xm-primary) 5%, var(--xm-card)); color: var(--xm-muted); text-align: start; font-size: 13px; font-weight: 650; white-space: nowrap }
    .hr-recruit-table td { overflow-wrap: anywhere; background: var(--xm-card) }
    .hr-recruit-table:not(.is-demand) td:nth-child(6), .hr-recruit-table time { white-space: nowrap; font-variant-numeric: tabular-nums }
    .hr-recruit-table td:first-child, .hr-recruit-table th:first-child { padding-left: 16px }
    .hr-recruit-table td:last-child, .hr-recruit-table th:last-child { padding-right: 16px; text-align: end }
    .hr-recruit-table td:nth-child(2) { min-width: 52px }
    .hr-recruit-table td:nth-child(n + 11):not(:last-child) { max-width: 220px; white-space: pre-wrap }
    .hr-recruit-table tbody tr:last-child td { border-bottom: 0 }
    .hr-recruit-table tbody tr:hover td { background: color-mix(in srgb, var(--xm-primary) 3%, var(--xm-card)) }
    .hr-recruit-cell-sub { display: block; margin-top: 3px; color: var(--xm-muted); font-size: 12px }
    .hr-recruit-status { display: inline-block; border-radius: 6px; padding: 2px 6px; color: var(--xm-primary); background: color-mix(in srgb, var(--xm-primary) 8%, var(--xm-card)); font-size: 12px; line-height: 1.5; white-space: nowrap }
    .hr-recruit-status.is-success { color: #087b65; background: #e5f5ee }
    .hr-recruit-status.is-muted { color: var(--xm-muted); background: color-mix(in srgb, var(--xm-muted) 11%, var(--xm-card)) }
    .hr-recruit-link { border: 0; padding: 3px 0; background: transparent; color: var(--xm-primary); font: inherit; font-weight: 600; white-space: nowrap; cursor: pointer }
    .hr-recruit-link:hover { text-decoration: underline }
    .hr-recruit-row-actions { display: inline-flex; align-items: center; gap: 12px; white-space: nowrap }
    .hr-recruit-enrollment-name { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; margin: 0 0 14px; color: var(--xm-muted); font-size: 13px }
    .hr-recruit-enrollment-name strong { color: var(--xm-ink); font-size: 15px }
    .hr-recruit-loading { text-align: center; padding: 28px 10px; color: var(--xm-muted); font-size: 14px }
    .hr-recruit .xm-ui-empty-state { min-height: 176px; padding: 20px 12px; box-sizing: border-box }
    .hr-recruit-dialog { width: min(680px, calc(100vw - 24px)); max-width: none; border: 1px solid var(--xm-line); border-radius: 14px; padding: 18px; box-sizing: border-box; color: var(--xm-ink); background: var(--xm-card); box-shadow: 0 18px 80px rgba(12,25,51,.25) }
    .hr-recruit-dialog:has([data-recruit-enrollment]) { width: min(520px, calc(100vw - 24px)) }
    .hr-recruit-dialog:has([data-recruit-import-form]) { width: min(1080px, calc(100vw - 24px)) }
    .hr-recruit-import-help { display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; flex-wrap: wrap; margin-bottom: 12px }
    .hr-recruit-import-help .hr-recruit-import-hint { margin: 0 }
    .hr-recruit-template { display: inline-flex; align-items: center; color: var(--xm-primary); text-decoration: none }
    .hr-recruit-template:hover { text-decoration: underline }
    .hr-recruit-import-hint { margin: 0 0 12px; color: var(--xm-muted); font-size: 13px }
    .hr-recruit-import-hint:empty, [data-recruit-import-sheets][hidden], [data-recruit-import][hidden] { display: none }
    [data-recruit-import-status]:not(:empty) { margin: 12px 0 }
    .hr-recruit-import-preview { max-height: 42vh; overflow: auto }
    .hr-recruit-dialog:has(.hr-recruit-month-content) { width: min(1320px, calc(100vw - 24px)) }
    .hr-recruit-dialog:has(.hr-recruit-demand-roster) { width: min(820px, calc(100vw - 24px)) }
    .hr-recruit-month-basis { margin: -7px 0 12px }
    .hr-recruit-month-content, .hr-recruit-demand-roster { border: 1px solid var(--xm-line); border-radius: 9px; overflow: hidden }
    .hr-recruit-month-content[data-kind="joined"] .hr-recruit-table { min-width: 640px }
    .hr-recruit-demand-roster .hr-recruit-table { min-width: 590px }
    .hr-recruit-dialog::backdrop { background: rgba(15,24,40,.46) }
    .hr-recruit-dialog-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 14px }
    .hr-recruit-dialog-head h3 { margin: 0; font-size: 18px }
    .hr-recruit-close { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 1px solid var(--xm-line); border-radius: 7px; color: var(--xm-muted); background: var(--xm-card); cursor: pointer }
    .hr-recruit-close svg { width: 18px; height: 18px }
    .hr-recruit-fields { display: flex; gap: 10px; flex-wrap: wrap }
    .hr-recruit-fields .hr-field { font-size: 13px }
    .hr-recruit-demand-field[hidden] { display: none }
    .hr-recruit-demand-field small { color: var(--xm-muted); font-size: 12px }
    .hr-recruit-fields .hr-field:not(.hr-field-wide, .hr-field-grow) { flex-basis: 28% }
    [data-recruit-enrollment] .hr-recruit-fields .hr-field { flex-basis: 42% }
    .hr-recruit-dialog-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; margin-top: 16px }
    .hr-recruit-dialog-error { margin: 10px 0 0; font-size: 13px }
    html[data-theme="dark"] .hr-recruit-month-stat[data-recruit-month-stat="interviews"] { --recruit-accent: #bd9cf8 }
    html[data-theme="dark"] .hr-recruit-month-stat[data-recruit-month-stat="joined"] { --recruit-accent: #6bdbb9 }
    html[data-theme="dark"] .hr-recruit-message.is-error, html[data-theme="dark"] .hr-recruit-dialog-error, html[data-theme="dark"] .hr-recruit-button.is-danger { color: #ff9aa6 }
    @container (max-width: 900px) {
      .hr-recruit-progress-body { grid-template-columns: minmax(0, 106px) minmax(0, 1fr); gap: 11px }
    }
    @container (max-width: 700px) {
      .hr-recruit-insights { grid-template-columns: minmax(0, 1fr); gap: 8px; margin-bottom: 13px }
      .hr-recruit-progress-body { grid-template-columns: minmax(0, 96px) minmax(0, 1fr); gap: 16px; min-height: 122px }
    }
    @container (max-width: 620px) {
      .hr-recruit-monthly { gap: 7px; margin-bottom: 13px }
      .hr-recruit-month-stat { grid-template-columns: minmax(0, 1fr); gap: 5px; padding: 10px }
      .hr-recruit-month-icon { display: none }
      .hr-recruit-month-copy > span:first-child { font-size: 13px }
      .hr-recruit-month-value strong { font-size: 24px }
      .hr-recruit-month-detail { font-size: 11px }
      .hr-recruit-board-bar { padding: 6px 8px }
      .hr-recruit-tabs { gap: 1px; padding-inline: 1px }
      .hr-recruit-tab { gap: 3px; padding-inline: 6px; font-size: 13px }
      .hr-recruit-count { padding-inline: 3px }
      .hr-recruit-daily-bar { padding: 9px 11px }
      .hr-recruit-insight { padding: 10px }
      .hr-recruit-chart-frame { height: 154px }
    }
    @container (max-width: 260px) {
      .hr-recruit-monthly { grid-template-columns: minmax(0, 1fr) }
      .hr-recruit-month-stat { grid-template-columns: minmax(0, 1fr) auto }
      .hr-recruit-progress-body { grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 4px }
      .hr-recruit-progress-ring { width: 87px }
      .hr-recruit-progress-legend { width: 100% }
    }
  `;
  document.head.appendChild(style);
}

function mountEffortStyles() {
  if (document.getElementById("hr-effort-style")) return;
  const style = document.createElement("style");
  style.id = "hr-effort-style";
  style.textContent = `
    .hr-page:has(.hr-effort) { background: #f1f5fb; }
    html[data-theme="dark"] .hr-page:has(.hr-effort),
    html[data-theme="pink"] .hr-page:has(.hr-effort) { background: var(--xm-bg); }
    .hr-panel.hr-effort {
      container-type: inline-size;
      display: grid;
      gap: 12px;
      min-width: 0;
      --effort-ink: #142540;
      --effort-muted: #546681;
      --effort-surface: var(--xm-card, #fff);
      --effort-rule: color-mix(in srgb, var(--effort-ink) 11%, var(--effort-surface));
      --effort-shadow: 0 3px 12px #182c4a0a;
      --effort-viewport-offset: 345px;
    }
    .xm-main:has(> .xm-notice-bar:not([hidden])) .hr-effort { --effort-viewport-offset: 388px; }
    html[data-theme="dark"] .hr-panel.hr-effort {
      --effort-ink: var(--xm-ink);
      --effort-muted: #b9c4d5;
      --effort-shadow: none;
    }
    .hr-effort-hero {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      border-radius: 17px;
      padding: 16px 18px 14px;
      background:
        radial-gradient(ellipse at 90% -30%, #466ac9 0%, transparent 53%),
        linear-gradient(115deg, #111e3b 2%, #1d3f78 70%, #233b72);
      color: #fff;
      box-shadow: 0 5px 16px #1b376926;
    }
    .hr-effort-hero::before {
      position: absolute;
      z-index: -1;
      inset: 0;
      background: repeating-radial-gradient(ellipse at 90% -28%, transparent 0 26px, #d3e5ff21 27px 28px, transparent 29px 48px);
      mask-image: linear-gradient(90deg, transparent 43%, #000 88%);
      content: "";
      pointer-events: none;
    }
    .hr-effort-hero-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 9px 16px;
      margin-bottom: 12px;
    }
    .hr-effort-hero h1 { margin: 0; color: #fff; font-size: 26px; font-weight: 750; line-height: 1.17; }
    .hr-effort-hero p { margin: 5px 0 0; color: #d1e0fc; font-size: 12px; }
    .hr-effort-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .hr-effort-month, .hr-effort-download {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-height: 33px;
      padding: 0 10px;
      border: 1px solid #dbe8ff57;
      border-radius: 8px;
      font: inherit;
      font-size: 12px;
      white-space: nowrap;
    }
    .hr-effort-month { background: #111d3c54; color: #dce8ff; }
    .hr-effort-month input {
      min-width: 0;
      padding: 0;
      border: 0;
      background: transparent;
      color: #fff;
      color-scheme: dark;
      font: inherit;
    }
    .hr-effort-month:focus-within { outline: 2px solid #dce8ff; outline-offset: 2px; }
    .hr-effort-month input:focus-visible { outline: none; }
    .hr-effort-download {
      justify-content: center;
      border-color: #e9f1ff;
      background: #f4f8ff;
      color: #193767;
      font-weight: 650;
      cursor: pointer;
    }
    .hr-effort-download:hover { background: #deebff; }
    .hr-effort-download-icon {
      position: relative;
      width: 12px;
      height: 13px;
      border-bottom: 1.5px solid currentColor;
    }
    .hr-effort-download-icon::before, .hr-effort-download-icon::after {
      position: absolute;
      left: 50%;
      content: "";
    }
    .hr-effort-download-icon::before { top: 0; width: 1.5px; height: 8px; background: currentColor; translate: -50% 0; }
    .hr-effort-download-icon::after {
      top: 4px;
      width: 5px;
      height: 5px;
      border: solid currentColor;
      border-width: 0 1.5px 1.5px 0;
      transform: translateX(-50%) rotate(45deg);
    }
    .hr-effort-kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; }
    .hr-effort-kpis:empty { display: none; }
    .hr-effort-stat {
      display: grid;
      align-content: center;
      gap: 2px;
      min-width: 0;
      padding: 7px 9px;
      border: 1px solid #dbe8ff32;
      border-radius: 9px;
      background: #f2f6ff12;
    }
    .hr-effort-stat:nth-child(3) { border-color: #83b4ffa6; background: #7ba9ff35; }
    .hr-effort-stat-label, .hr-effort-stat small { color: #dce8ff; font-size: 12px; }
    .hr-effort-stat strong { font-size: 24px; line-height: 1; font-variant-numeric: tabular-nums; }
    .hr-effort-stat small { white-space: nowrap; font-size: 11px; }
    .hr-effort-section-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px 12px;
      padding: 0 1px;
    }
    .hr-effort-section-head h2 { margin: 0; color: var(--effort-ink); font-size: 17px; line-height: 1.28; }
    .hr-effort .hr-effort-status { min-height: 0; margin: 0; color: var(--effort-muted); font-size: 12px; }
    .hr-effort .hr-effort-status.is-error { color: #b42534; }
    .hr-effort-status:empty { display: none; }
    .hr-effort-boards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .hr-effort-roles { display: contents; }
    .hr-effort-board:empty { display: none; }
    .hr-effort-board {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      border: 1px solid var(--effort-rule);
      border-radius: 14px;
      background: var(--effort-surface);
      box-shadow: var(--effort-shadow);
      --effort-accent: #376cdb;
      --effort-tint: color-mix(in srgb, var(--effort-accent) 9%, var(--effort-surface));
      --effort-tint-strong: color-mix(in srgb, var(--effort-accent) 16%, var(--effort-surface));
      --effort-accent-ink: color-mix(in srgb, var(--effort-accent) 69%, var(--effort-ink));
    }
    .hr-effort-board[data-effort-kind="assistant"] { --effort-accent: #078575; }
    .hr-effort-board[data-effort-kind="operator"] { --effort-accent: #7953cf; }
    .hr-effort-board[data-effort-kind="lead"] { --effort-accent: #b16b1b; }
    html[data-theme="dark"] .hr-effort-board {
      --effort-tint: color-mix(in srgb, var(--effort-accent) 17%, var(--effort-surface));
      --effort-tint-strong: color-mix(in srgb, var(--effort-accent) 38%, var(--effort-surface));
      --effort-accent-ink: color-mix(in srgb, var(--effort-accent) 48%, #fff);
    }
    .hr-effort-board-head {
      display: flex;
      flex: none;
      align-items: center;
      gap: 9px;
      min-height: 61px;
      padding: 10px 10px;
      background: linear-gradient(115deg, var(--effort-tint), var(--effort-surface) 110%);
      border-bottom: 1px solid var(--effort-rule);
    }
    .hr-effort-board-icon {
      display: grid;
      flex: none;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 9px;
      background: var(--effort-tint-strong);
      color: var(--effort-accent-ink);
    }
    .hr-effort-board-icon::before {
      width: 15px;
      height: 14px;
      background:
        linear-gradient(currentColor, currentColor) 0 100% / 3px 40% no-repeat,
        linear-gradient(currentColor, currentColor) 6px 100% / 3px 70% no-repeat,
        linear-gradient(currentColor, currentColor) 12px 100% / 3px 100% no-repeat;
      content: "";
    }
    .hr-effort-board-head h3 { margin: 0; color: var(--effort-ink); font-size: 14px; line-height: 1.25; }
    .hr-effort-board-head p { margin: 4px 0 0; color: var(--effort-muted); font-size: 11px; line-height: 1.2; }
    .hr-effort-board-body {
      min-height: 0;
      max-height: 410px;
      overflow: auto;
      overscroll-behavior-y: contain;
      scrollbar-width: thin;
      scrollbar-color: color-mix(in srgb, var(--effort-ink) 24%, transparent) transparent;
    }
    .hr-effort-list { margin: 0; padding: 5px 5px 6px; list-style: none; }
    .hr-effort-list > li + li { border-top: 1px solid var(--effort-rule); }
    .hr-effort-list > li:first-child > .hr-effort-row { background: var(--effort-tint); }
    .hr-effort-empty { padding: 20px 9px; color: var(--effort-muted); font-size: 12px; text-align: center; }
    .hr-effort-row {
      display: grid;
      grid-template-columns: 22px minmax(0, 1fr) minmax(27px, auto);
      align-items: center;
      gap: 6px;
      width: 100%;
      min-height: 42px;
      padding: 4px 6px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--effort-ink);
      font: inherit;
      line-height: 1.2;
      text-align: start;
      font-variant-numeric: tabular-nums;
    }
    .hr-effort-person { cursor: pointer; }
    .hr-effort-list .hr-effort-person:hover, .hr-effort-list .hr-effort-person[aria-expanded="true"] { background: var(--effort-tint-strong); }
    .hr-effort :is(.hr-effort-person, .hr-effort-board-body, .hr-effort-more > summary):focus-visible {
      outline: 2px solid var(--xm-primary);
      outline-offset: -2px;
    }
    .hr-effort-position {
      display: grid;
      place-items: center;
      width: 21px;
      height: 21px;
      border-radius: 6px;
      color: var(--effort-muted);
      font-size: 11px;
    }
    .hr-effort-list > li:nth-child(-n+3) .hr-effort-position {
      background: var(--effort-tint-strong);
      color: var(--effort-accent-ink);
      font-weight: 750;
    }
    .hr-effort-list > li:first-child .hr-effort-position { background: var(--effort-accent-ink); color: var(--effort-surface); }
    .hr-effort-row-label { display: grid; gap: 3px; min-width: 0; overflow-wrap: anywhere; }
    .hr-effort-row-label strong { font-size: 12px; font-weight: 650; }
    .hr-effort-row-label small { color: var(--effort-muted); font-size: 10.5px; }
    .hr-effort-score { display: grid; justify-items: end; gap: 3px; align-self: center; }
    .hr-effort-score strong { font-size: 15px; font-weight: 750; line-height: 1; }
    .hr-effort-list > li:first-child .hr-effort-score strong { color: var(--effort-accent-ink); }
    .hr-effort-score-track {
      width: 26px;
      height: 3px;
      border-radius: 2px;
      background: linear-gradient(90deg, var(--effort-accent) var(--effort-score-fill), var(--effort-tint-strong) 0);
    }
    .hr-effort .hr-effort-person-detail { padding: 2px 5px 4px; }
    .hr-effort .hr-effort-person-detail .hr-table { min-width: 0; font-size: 12px; }
    .hr-effort .hr-effort-person-detail .hr-table :is(th, td) { padding: 4px 5px; }
    .hr-effort-more {
      min-width: 0;
      border: 1px solid var(--effort-rule);
      border-radius: 11px;
      background: var(--effort-surface);
      color: var(--effort-ink);
    }
    .hr-effort-more > summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 10px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 650;
      list-style: none;
      cursor: pointer;
    }
    .hr-effort-more > summary::-webkit-details-marker { display: none; }
    .hr-effort-more > summary::after {
      width: 6px;
      height: 6px;
      margin-right: 3px;
      border: solid var(--effort-muted);
      border-width: 0 1.5px 1.5px 0;
      transform: rotate(45deg);
      content: "";
    }
    .hr-effort-more[open] > summary::after { transform: rotate(225deg); }
    .hr-effort-more > .hr-card { margin: 0 10px 10px; }
    @container (min-width: 540px) {
      .hr-effort-boards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @container (min-width: 950px) {
      .hr-effort-boards {
        grid-template-columns: repeat(4, minmax(0, 1fr));
        grid-auto-rows: clamp(315px, calc(100dvh - var(--effort-viewport-offset)), 575px);
      }
      .hr-effort-board-body { flex: 1; max-height: none; }
    }
    @container (max-width: 539px) {
      .hr-effort-hero { padding: 12px 10px; }
      .hr-effort-hero h1 { font-size: 22px; }
      .hr-effort-kpis { grid-template-columns: repeat(6, minmax(0, 1fr)); }
      .hr-effort-stat { grid-column: span 2; padding: 6px 5px; }
      .hr-effort-stat:nth-child(n+4) { grid-column: span 3; }
      .hr-effort-stat strong { font-size: 19px; }
      .hr-effort-boards { gap: 9px; }
    }
    @container (max-width: 300px) {
      .hr-effort-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .hr-effort-stat:nth-child(n) { grid-column: span 1; }
      .hr-effort-stat:last-child { grid-column: 1 / -1; }
    }
  `;
  document.head.appendChild(style);
}

function D(t,state){var e=++state.ticket,n=state.tab;if("attendance"===n){return void refreshDashboard(t,state,e)}
if("recruit"===n) return refreshRecruit(t,state,e);
if("overtime"===n){var s=t.querySelector("[data-month]"),c=s&&s.value?s.value:r().slice(0,7);return state.effort=state.effort||{},void o("/api/hr/effort?month="+encodeURIComponent(c)).then((function(t){return state.effort[c]=t,t})).then((function(a){state.alive&&e===state.ticket&&state.tab===n&&(state.view=a,w(t,a))})).catch((function(a){state.alive&&e===state.ticket&&u(t,a.message||"读取失败",!0)}))}if("clock"===n){return void refreshClockView(t,state,r().slice(0,7),e)}if("pay"===n){var h=t.querySelector("[data-month]"),m=h&&h.value?h.value:r().slice(0,7);return state.effort=state.effort||{},void(state.effort[m]?Promise.resolve(state.effort[m]):o("/api/hr/effort?month="+encodeURIComponent(m)).then((function(t){return state.effort[m]=t,t}))).then((function(r){state.alive&&e===state.ticket&&state.tab===n&&(state.view=r,function(t,e){var r=t.querySelector("[data-pay-kpis]");r&&(r.innerHTML=[{label: "薪酬",value:"未录入"},{label: "本月人均时长",value:e.average||0},{label: "参与人数",value:e.participants||0}].map((function(t){return'<div class="hr-kpi"><b>'+a(t.value)+"</b><span>"+a(t.label)+"</span></div>"})).join(""));var n=e.teams||[],o=t.querySelector("[data-pay-teams]");o&&(o.innerHTML="<h3>各部门人均时长</h3>"+(n.length?n.map((function(t){return'<div class="hr-rank"><div class="hr-rank-top"><span>'+a(t.name)+"</span><b>"+a(t.average||0)+"小时</b></div></div>"})).join(""):'<div class="hr-empty">这个月还没留档奋斗时长。</div>')),e.saved?u(t,"",!1):u(t,"这个月的绩效还没留档。薪酬金额仍然不在这里。",!1)}(t,r))})).catch((function(a){state.alive&&e===state.ticket&&u(t,a.message||"读取失败",!0)}))}if("train"!==n){
state.status ||= o("/api/hr/status").catch(() => ({ configured: false }));
var g=o("/api/hr/staff"),v=state.status;return Promise.all([v,g]).then((function(a){if(state.alive&&e===state.ticket&&state.tab===n){var r=Object.assign({configured:a[0].configured},a[1]);state.view=r,"attendance"===n?y(t,r):"overtime"===n?w(t,r):"staff"===n?S(t,r):"org"===n&&C(t,r)}})).catch((function(a){if(state.alive&&e===state.ticket){if(403===a.status){var r=document.querySelector('a[href="/hr"]');return r&&r.remove(),void(t.innerHTML='<div class="xm-page hr-page xm-ui-scope"><p class="hr-msg is-error">没有智能人事权限</p></div>')}u(t,a.message||"读取失败",!0);return false}}))}}function I(e,state,a){t.some((function(t){return t.id===a}))&&(state.tab=a,Array.prototype.forEach.call(e.querySelectorAll(".hr-tab"),(function(t){var e=t.getAttribute("data-tab")===a;t.setAttribute("aria-selected",e?"true":"false"),t.tabIndex=e?0:-1})),p(e,a,r().slice(0,7),r()),D(e,state))}function L(t,e){var a=t.elements[e];return a?String(a.value||"").trim():""}function H(t,e){var a=new Blob(["\ufeff"+e],{type:"text/csv;charset=utf-8"}),r=document.createElement("a");r.href=URL.createObjectURL(a),r.download=t,r.click(),URL.revokeObjectURL(r.href)}function P(form,person,people){form.elements.department.innerHTML=staffDepartmentOptions(people,person?.department);form.querySelector("[data-staff-enroll]").hidden=!person?.needsOrganization;form.elements.syncOrganization.checked=false;staffFields.forEach(([key])=>{form.elements[key].value=person?(staffEditValue(person,key)??""):key==="status"?"在职":""});var button=form.querySelector("button[type=submit]");if(person?.id)form.setAttribute("data-staff-id",String(person.id));else form.removeAttribute("data-staff-id");button.textContent=person?"保存修改":"登记"}var F="undefined"==typeof window?null:window;F&&(F.XmModules=F.XmModules||{},F.XmModules["/hr"]={mount:function(e){!function(){if(!document.getElementById("hr-page-style")){var t=document.createElement("style");t.id="hr-page-style",t.textContent=".hr-page{color:var(--xm-ink)}html[data-theme='dark'] .hr-msg.is-error{color:#ff7875}.hr-board-kpi b{order:2}.hr-board-kpi i{order:3;display:flex;width:52px}.hr-board-kpi span{order:1}",(function(){try{var e=Uint8Array.from(atob("zRxpb9vI9a+wMRYbo6JB8RItYRcFFij6pUCBfiqSfBiJQ2nWFKmSVGxX8H/vHOTwzUVRTvaAEcfi8ebNu6/Rw6HxT2iPL7u6rJv1V9R89P2Xo0+qp/vN2wO929WnS07aU4le10WJXza/ntuOFK/+rq46XHXr9oR22N/i7hnjaoNKsq980uFjyx/3cZVv9ui0Xoanl822bnLc+Nu66+rjenl68dq6JLkn1y1Jhe83R9TsSbUOvMBL6VsCD7RtVUQY1GBzJJX/TPLuQP+uv+KmKOvnNTp3tXitbvZ0uRf1TY5YThq860hdrenez8dKYgney1/li/uG0I3QXz7dG73SYV+8167DOKA7oYgc0cvHYLEsmvtxy5AgbYeaToJvSY4Xw4cjItX4AR+3uGkvW7R72jf1ucrXd0VRDORrUE7O7XqZcoq++O0B5XTTgZdRNMKY/mr2W/QxWi7iZJEuFw9Ber85oTwn1X69pPch0d70RQXxGd9VajB0PVKdzp3EsyBlR19xXG1xSQk8bopy53LAZH/o1tEoDEAK7vAK50WibZNuSiLPt7gpqOStSXXADek2Oo2EIN8t8/AxerQgfxH7XgbBD/KuKVuQazsq5bjhHGVoA+HktHTJ9B3GRVikyiI/b8/0qZHRXV2XradfbDDWr/2vro/6NbTrLj0NA0iGrkEVVcqGoq2SanduWkqbU03YhmyIXQZCM0laUqkeyJmmqyBLODhKy//h9TIyth7KrQMMbKt8Qg1BvhAPnP/UNWf8pTdAd5RiW8pFvtCzEJZVEKgr+cqzbwoxTRMRS575JS46bhvebAywoSD2GgIRpErHhPANcktl3bnsdYhTkcrJKL6bkrQUaPda4nVVV/jN8aJ8RaAMbae4oOvMm0V4VFKMYm8T7mmjzsjIFK/DL53P314zNOS+VoImFsXtSRrFcZDEmvjYcPbowtXFatMPJM8pLhwHeRGXJTm1pN08H+h+fI42pexzg04qeHy8iNV72jdHVA7YPWYo3EY6wxnVLEyaEGFoinBWLEdr1IsUMNakanHnRUJAPEOUp1diu7HrwO5APcwcZ2eRgUHkenWGQs6800XxruOKtZT+qs7x5VS3hC/UYOokyVdssfN5imPTnXEhn2XNd/Usaw09BzNmnvCYkEu4AIg4SFqvUUFBKttcb3FRNyxsEvry+cPnDxu5dWrqKJU7vOHKmlCVE9Ks7zDD29Sy0qXngL9kO+hd5hLy44nkrYXLTOzX7Jehz4AqnM7AGkB/DygmLqSjVrPPo4nXcee8n8uUUb+XkXCpL8PnzGRaaLE8DlcGWcPw9fkGBgqmgILsSbsSW2RBjbLYDyOEKSgeUYTEI32wwTdphj5S8pmjvUY7B0elldoY5g0i1n7dq6jRC0MkpJFo03ZN/YTXlMTMgf/CCLGhMV0plhF3B3Y9pMMFFrnvKH+5aMOLv1IeiasQoa2KzlbKzrasd096oKGHAwyuP+D8ECXKVqkH0fbKfIoKf8ryv8Ggazr3kRmOQ9jTMfZg4phpwAdH3VsHoO1hdluA7LCbwu+qa2oeNtbUq8feGfdBAomUgTIC5e/NEXXLAILrwFip9Q7RGCIBpBLwaJ9+mIFgdjLMpGs59FW+TioubCCGcvBpYEcyL8LqL/fS0XBoQ3KjRil6XKLpAvXKHdmhsuffkYZJ5Riz1Kd2rll+g4mFMxaOYDr2piR36jvAqMcM+t+OOCfI+wiuU/9zerm/KPm2PcWmOfUbX2zH1Ndjfx3qI/afTqR1vNLgE0bdx3ShJOZ9Zj4w2wQnUyBGbG/iQR4UUcM10iYM4cM+Q2tO+WDE7yFMKIpDJYGXFRYPGbwU8ksrWGEAK9prJOk8uR9BwERTXN2ixrw45Pm9EbOlonc0vFoVW82auPP7dEg7lbxVkz6L7zdwvxqf90LaI1b0blzZ2CwLYlEnN3HNeol6HVRMxA1mWfurf0jpRHL/G8276gOve19d6j7R5dG2xPmXS03XIt3r+kG4tRMNTGhOjEbzs9pFCOfq5iKajgkOtx0qCk9T0kkDEmkGBIChcebxk8hLv3Cu0SSrOZNOuSFJx8Knv5DjqW461BdGhue/mz2zAXRYNNujEzatOFcVLr2cfP1GWRhVziKtUndYjsmLv7DGMPq/0RqAXIIZx97NOLyMxXssVKlQr7+DP6FNXEZZW9wohNLxNbhocHuY5cy5CR0Vv1d9mSlweOdTTtfJ9cL/kaat+b1OZLO6IovyF3Si+25QtRMlrc3oB65XB11lSzdSLqegeJDQ8BJTO9B8xY/MWfz4RSfMqSFUOF/vraVI8ykYpaU0ShsWWxf17tz6X0lLqD3j0sD6L72dc93lDsN1U2DuustCe0pUpN6/1OeOxbWALeYe+mf8uihazIuOYhs0gcDlLR2VzWAzu3ZOQNRrEjMB1DV2g0ItWbANjF42AGY2DgiS3MgONfm96Su1ZpPbZY7lB5D/y7fF53uJwkQOy4yolrOG4vZXJnv0/+p8pFK9W1MJOZeoYZ/bjbMnx1azJLXAy4bSy05otuQMI9R3peBVejEHOVnAGhhs7SdCh9bDI7jM54qk2gFbxsFgHZce/YmDm2jHVwYRnfg8J2abpKJWqdQ4YpOMiUBPs5UA78E68IJAj20a/47Y9u2USXyp32N/D4kuwJ96zvr5wnkXUt7x9AjephzGl5G1rNwpnCmq5udnjjhQs24cJGvvGD0cs+2jveGV5JaYSi9t8y7T3Na65hYNRIQzxC/UuuQznCF//xl1u8NsfyBZxF+jQT6NK5tb92+01tUehmK6bzZeTkE20H4gLUOyKInsxQ6V412xjMJwo34CAHgkOV/6Ypv0ZSopmR/UC+Xfc/smcTVpsim6otgqsox6snDgu+MtrfbO9jIlie9xxtrb39O50qWebnZ1vThLAH+EQzE5x7rlNxYDJjY3K/Pg6x7ptQPwseLzn8vHishYSKMNp2Dm4lKgQZ48LssnTuYXx2TaUWIucBfLhBS/C6ZiQDe0RKcWr4c/rKzhb3vdwTA8E9wFaZExbzLTjU2kcwyd/PJewNZquoBNLXP3KgGHmaU3OSnZQpTbPYy1ltlNtoS+vRZowKLSBgDsM03WdJPJ/d0y3EYpUomfBE4i0lWYacZNUzcXzYEdumP5KUcd8rsDPuKffsxR8/TjF8/1XlGsslXSwyUVGVQjTP80IXHoUJsTpteqi/uWPVZi0gfQ5HjRrb98JJXXNvvtwlB1L/thoe6mF5Ycd4iUNnH2RpnY1vSNW8OJZDqYlTDfOUpi7ZPy6UeLtjgM5BJW/5jd80T9cvS+3DZCZUqMiUhOK+bxxUhkGC/ix8Xj4+JhGVIai6KLumFgCC2KrcqC6gAs0GSEo4Uw0YDQMl0wnILFQ5TcL6bwze43Y+X5HXXIPtPHZQm3OKbB2dXu82+mnOkV5ZSYi3xOT91VifXIRSAebSzzbwmYxEgskxjx6ZbhC7Bhwa4kWQz/HsLw3kANjF1EAZgJCcaxCy7UznGL7IZxC331bU+YcGOLbHlE4MGuOieuEigbvefrNSwNBx5Y94JlR0Pp66dav5t5LW32YzM0hJYb2NbgGuLpBACgMwvoawA49lomMT2aEiZj7fPc+s918zR4xqB4LFJsx6F/nOn12NZKdtpgrPE4bIMVQYbCePL5I2nby0SsQq0ZFvYGOjS2QcrdPVMZqgYfl1GS4/3iLsp32zxd3C3jx8ddDEHkZzwLAMqLDC36aAUCOJ2r3WEOiGSbUSIxUGlUJBAEJ+UMCFm+4hDSLF4VgQKBU3cGiKLYBsmK/b9C0mwLIeKFVtWnpcNcovYYHHVhSa/W+oot4us+w4HR8fZ6PXvL+6snAWhN3Kk5QafTkID9jnQ07Zij9EyrnFtjXbnZW4thRGGx/vp4aJHA6QXRFxeoFehIytf15w//orD+jqq99+9fPn9YfP7wT7Jr6rYuOu8/6B+Y0Gstqlq/pZaxGDH+XiNTSozEooZ4YJ5cxTuENipbbZe6UQ3OaQAT91Ptzi5+BGqi+/lToYMzTJXm5fKGeQeR6NmnGuwnGFwpEMd8qDBcO2Rhyocayejmd+wkf2vArrLbiNddUgPPMwgDFLsLFaZW6AOxU8eO4Cj/iCmhUn4ZG9L9JGI8CkEc22Oz907JGkN1Ki5yPrar87oP036zMVjL2sMEKIhOw1DnrZjChwQVnQ3LUzeNvOoDtkkQ2EBu3QXReEzJoJEUhia7GkWWuKNM4lrIJNJ/CCJ8tKLgtZR35WUCeVZUgqd9QuMMkwUuPrr3lt46k5kGuml0GRkdCZYtnk+yaJOiKEbuJ6nuVWOwF8dR1gd31Co99QKVQZUKzCEQDpe10G4bU4wtY4qPljHFTM4pqoZKDYO4Acr6X4rB+E0skooGC7NmH1twh2PpDd60X3ZtPUPSJ4dgJN+0hPoxkmFI18Lbfq2f1yVqO393IGV+0Q/D9WKD97NGR11dCvr+7ZOgU1m/q1ScaBVdeNrMUqqjeFH72zmOUw39Te3oVmAc3ZKwePwBI3PZhJN3JR3s4YL14Rl4GSOrsj2klO+l/4CnSoRZk8/zvj93eHldnTv+8QIDW6WrwSXpv2eUf2u/UjMDFBbpbjU9wMxEgRiQTk0zU+I9rvI5rfiZuUNmTh72jIhXSZyuNi6/LDAxWvwTZkaUfuvhpDIIjc3DBo+PplHvV9yaim7x0cBewZdnHJd0HyHhhxmGbVDxEq2nWZFpPO6/Gs9qx/AcXGwZZmRhm2m9uJW4NiTgnpy4K0JmtMYVxvNcqZauWE4yfv/zXBCRqfNb42NsWNcll/yBiWNX7gKD4tE4GFEXk5hPHqsVZQ7UzA07VqH+3Qoel7eJxjI8fW00esxYkHW0pxVMOzIaUT+mH0seIHlEI+nAGdBZdYDW60mPgahI8YOWi978D3V846i784s3DN2BhRupbxRgPyi1+Y4tH4YDJICRDVJ4alkW8MjxVQC9VevVFW7AU7o34wS45chlJsbOeCMmmmbDMhN8eMS7BPIBTsxBJMT5OjWBmNQIs80kp7IGB9ZbKrsD6g/Xj6Ncxle2XHM2w1tAkZcmr+RT2ytf1iCavThHpSuvNU/MgajGFgeayRdYz3ZU7z0WF+yyofJwkZI7xv5pf2A/Cr7NUoyr/E4GQxzfmCUWUprBkY9eJix+TjlckrrFuQc2MZcVzMuhekBcVKdOqSpPT8UzuyQPsKJcUjGOmB3Hv8E5ZJTpmcFyVYtHyNO8v8roBOMABRqjWWTtmeMqy2HQVn0IjAaBZFtm0mo26SkDP9NfnuGe87HDk7Mq1q8KMd8vWQEdZGHxte+qkafFLhYewhK6FumHljjIVdDhh9G65nXYSx5nWZDqpYoVTsHjtd4Q1FLRoojg00UxPJ7t2I/er6A/49QgaQ9zi9fAlLtGy4wil5ZtTx/wfefxKbVOtVDS0YWWSTpPUG3eLMg9ZhI3MEJzI3Jv/wc="),function(c){return c.charCodeAt(0)});new Response(new Blob([e]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text().then(function(a){t.textContent=a+".hr-todo{align-items:flex-start}.hr-todo .hr-todo-names{display:block;margin-top:4px;line-height:1.55;white-space:normal}button.hr-org-co{font:inherit;cursor:pointer}.hr-org-branch:after{content:'';position:absolute;left:50%;bottom:-18px;width:2px;height:18px;background:#8eb6ff}.hr-org-kids{align-items:flex-start}[data-staff]{display:flex;flex-direction:column;gap:16px}.hr-staff .hr-home-kpis,.hr-staff .hr-clock-grid{gap:16px}"})}catch(a){}})(),document.head.appendChild(t)}}();
  mountStaffRosterStyles();
  mountEffortStyles();
  mountRecruitStyles();
  if (!document.getElementById("xm-hr-org-chart-style")) {
    const orgChartStyle = document.createElement("style");
    orgChartStyle.id = "xm-hr-org-chart-style";
    orgChartStyle.textContent = `
.hr-org-chart.hr-org-chart--director { width: 100%; }
.hr-org-kids.hr-org-direct-reports {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-areas: "tech ops hr" "zones zones zones";
  position: relative;
  align-items: stretch;
  justify-items: center;
  gap: 18px 0;
  border-top: 0;
  padding-top: 18px;
}
.hr-org-direct-reports > .hr-org-chart {
  display: contents;
}
.hr-org-direct-reports > [data-org-dept="tech"] { grid-area: tech; }
.hr-org-direct-reports > [data-org-dept="hr"] { grid-area: hr; }
.hr-org-direct-reports > .hr-org-chart > [data-org-dept="ops"] { grid-area: ops; }
.hr-org-direct-reports > .hr-org-chart > .hr-org-kids {
  grid-area: zones;
  margin-top: 0;
}
.hr-org-direct-reports > .hr-org-node,
.hr-org-direct-reports > .hr-org-chart > .hr-org-node {
  min-width: 0;
  width: min(188px, calc(100% - 8px));
}
.hr-org-main > .hr-org-chart { position: relative; }
.hr-org-chart > .hr-org-kids {
  border-top-color: transparent;
  row-gap: 24px;
}
.hr-org-main .hr-org-co::after,
.hr-org-main .hr-org-node::before,
.hr-org-main .hr-org-branch::after { content: none; }
.hr-org-connections {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.hr-org-connections > span {
  position: absolute;
  background: #8eb6ff;
}
@media (max-width: 600px) {
  .hr-org-direct-reports > .hr-org-node,
  .hr-org-direct-reports > .hr-org-chart > .hr-org-node {
    padding: 8px;
  }
  .hr-org-direct-reports > .hr-org-node > i,
  .hr-org-direct-reports > .hr-org-chart > .hr-org-node > i {
    display: none;
  }
}
    `;
    document.head.appendChild(orgChartStyle);
  }
  if (!document.getElementById("xm-hr-dashboard-style")) {
    const dashboardStyle = document.createElement("style");
    dashboardStyle.id = "xm-hr-dashboard-style";
    dashboardStyle.textContent = `
  .hr-page {
    --hr-primary: var(--xm-primary, var(--xm-ui-primary));
    --hr-surface: var(--xm-card, var(--xm-ui-surface));
    --hr-ink: var(--xm-ui-text);
    --hr-muted: var(--xm-ui-text-secondary);
    --hr-line: var(--xm-ui-border);
  }
  .hr-page:has(.hr-dashboard) {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    container: hr-page / inline-size;
  }
  .hr-page:has(.hr-dashboard) > :is(.hr-top, .hr-dashboard-head) { flex: 0 0 auto; }
  .hr-page:has(.hr-dashboard) > .hr-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  .hr-dashboard {
    --hr-tint: color-mix(in srgb, var(--hr-primary) 8%, var(--hr-surface));
    container: hr-board / inline-size;
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
    min-height: 0;
    padding: 0 4px 4px;
    color: var(--hr-ink);
    font-variant-numeric: tabular-nums;
  }
  html[data-theme="dark"] .hr-page {
    --hr-ink: var(--xm-ink);
    --hr-muted: #b9bdc9;
    --hr-line: color-mix(in srgb, var(--hr-ink) 16%, var(--hr-surface));
  }
  .hr-dashboard-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; min-width: 0; padding: 10px 4px; color: var(--hr-ink); font-variant-numeric: tabular-nums; }
  .hr-dashboard-head > [data-dashboard-controls] { display: contents; }
  .hr-dashboard-title { display: grid; gap: 1px; min-width: 0; }
  .hr-dashboard-eyebrow { color: var(--hr-primary); font-size: 10px; font-weight: 750; letter-spacing: .13em; line-height: 1; }
  .hr-dashboard-head h1 { margin: 0; font-size: 23px; font-weight: 750; letter-spacing: .015em; line-height: 1.2; }
  .hr-dashboard-subtitle { margin: 0; color: var(--hr-muted); font-size: 11px; }
  .hr-dashboard-head .hr-msg { margin: 0; overflow-wrap: anywhere; }
  .hr-dashboard-head .hr-msg:empty { display: none; }
  .hr-dashboard-range {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 10px;
    margin-left: auto;
    padding: 3px 10px;
    border: 1px solid var(--hr-line);
    border-radius: 8px;
    background: var(--hr-surface);
    color: var(--hr-muted);
    font-size: 12px;
  }
  .hr-dashboard-range select {
    max-width: 100%;
    padding: 4px 3px;
    color: var(--hr-ink);
    background: var(--hr-surface);
    border: 0;
    font: inherit;
    font-weight: 650;
    cursor: pointer;
  }
  .hr-dashboard-context { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-width: 0; padding: 7px 10px; border: 1px solid var(--hr-line); border-radius: 9px; background: color-mix(in srgb, var(--hr-primary) 3%, var(--hr-surface)); }
  .hr-dashboard-context-copy { display: flex; align-items: baseline; gap: 8px; min-width: 0; white-space: nowrap; }
  .hr-dashboard-context-label { color: var(--hr-muted); font-size: 11px; }
  .hr-dashboard-context-copy strong { color: var(--hr-ink); font-size: 13px; }
  .hr-dashboard-context-copy span:last-child { overflow: hidden; color: var(--hr-muted); font-size: 11px; text-overflow: ellipsis; }
  .hr-dashboard-filters { display: flex; align-items: center; justify-content: flex-end; gap: 5px; min-width: 0; }
  .hr-dashboard-filters > span { color: var(--hr-muted); font-size: 11px; }
  .hr-dashboard-filters [data-dept-filters] { display: flex; gap: 4px; min-width: 0; overflow: hidden; }
  .hr-dashboard-filters button { flex: 0 0 auto; padding: 3px 8px; border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--hr-muted); font-size: 11px; line-height: 1.3; }
  .hr-dashboard-filters button:hover { border-color: var(--hr-line); color: var(--hr-primary); }
  .hr-dashboard-filters button[aria-pressed="true"] { border-color: color-mix(in srgb, var(--hr-primary) 25%, transparent); background: var(--hr-primary); color: white; font-weight: 650; }
  .hr-dashboard-reset { color: var(--hr-primary) !important; }
  .hr-dashboard-kpis, .hr-dashboard-grid { display: grid; gap: 10px; min-width: 0; }
  .hr-dashboard-kpis { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .hr-dashboard-kpi-detail { position: relative; display: grid; min-width: 0; }
  .hr-dashboard-kpi-detail > button {
    position: absolute;
    inset: 0;
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: transparent;
    cursor: pointer;
  }
  .hr-dashboard-kpi-detail > button:hover { box-shadow: inset 0 0 0 1px var(--hr-primary); }
  .hr-dashboard-kpi-detail > button:focus-visible { outline: 2px solid var(--hr-primary); outline-offset: -2px; }
  .hr-dashboard-grid {
    flex: 1;
    min-height: 0;
    grid-template-columns: repeat(24, minmax(0, 1fr));
    grid-template-rows: minmax(215px, 1.08fr) minmax(228px, 1fr);
  }
  .hr-dashboard-slot { display: flex; flex-direction: column; grid-column: span 6; min-width: 0; min-height: 0; }
  .hr-dashboard [data-trend-card] { grid-column: span 11; }
  .hr-dashboard [data-structure] { grid-column: span 8; }
  .hr-dashboard [data-todos] { grid-column: span 5; }
  .hr-dashboard [data-moves] { grid-column: span 7; }
  .hr-dashboard [data-recruit-progress] { grid-column: span 5; }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card,
  .xm-ui-scope .hr-dashboard .xm-ui-card {
    border: 1px solid var(--hr-line);
    border-radius: 10px;
    background: var(--hr-surface);
    box-shadow: 0 2px 6px rgb(18 52 100 / 4%);
  }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card {
    min-height: 79px;
    gap: clamp(8px, 1vw, 16px);
    padding: 9px clamp(9px, 1vw, 17px);
  }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card:hover { transform: none; box-shadow: none; }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card__icon { width: 36px; height: 36px; flex: 0 0 36px; border-radius: 9px; }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card__icon .xm-ui-icon { width: 19px; height: 19px; }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card__label { color: var(--hr-muted); font-size: 12px; }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card__value { margin-top: 0; color: var(--hr-ink); font-size: 25px; line-height: 1.15; }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card__value small { color: var(--hr-muted); font-size: 11px; }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card__note { margin-top: 3px; color: var(--hr-muted); font-size: 11px; line-height: 1.3; overflow-wrap: anywhere; }
  .xm-ui-scope .hr-dashboard .xm-ui-stat-card__note.is-positive { color: #087e52; }
  html[data-theme="dark"] .hr-dashboard .xm-ui-stat-card__note.is-positive { color: #55d8a5; }

  .xm-ui-scope .hr-dashboard-slot > .xm-ui-card { display: flex; flex: 1; flex-direction: column; min-height: 0; overflow: visible; }
  .xm-ui-scope .hr-dashboard-slot .xm-ui-section-title { padding: 8px 12px 6px 20px; min-height: 36px; }
  .xm-ui-scope .hr-dashboard-slot .xm-ui-section-title::before {
    inset: 11px auto 10px 11px;
    width: 3px;
    background: var(--hr-primary);
  }
  .xm-ui-scope .hr-dashboard-slot .xm-ui-section-title h2 { margin: 0; color: var(--hr-ink); font-size: 14px; line-height: 1.35; }
  .xm-ui-scope .hr-dashboard-slot .xm-ui-card__body { display: flex; flex: 1; flex-direction: column; min-height: 0; padding: 0 12px 11px; }
  .xm-ui-scope .hr-dashboard-slot .xm-ui-empty-state {
    flex: 1;
    min-height: 0;
    min-width: 0;
    padding: 10px 0;
  }
  .xm-ui-scope .hr-dashboard-slot .xm-ui-empty-state h3 { margin: 7px 0 0; color: var(--hr-muted); font-size: 12px; font-weight: 500; }
  .xm-ui-scope .hr-dashboard-slot .xm-ui-empty-state__icon { width: 38px; height: 38px; background: var(--hr-tint); color: var(--hr-primary); }
  .xm-ui-scope .hr-dashboard-slot .xm-ui-empty-state__icon .xm-ui-icon { width: 19px; height: 19px; }
  .hr-dashboard-empty { margin: auto; color: var(--hr-muted); font-size: 12px; }

  .hr-dashboard-chart-head, .hr-dashboard-move-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 5px; }
  .hr-dashboard-segment { display: inline-flex; flex-wrap: wrap; gap: 2px; padding: 2px; border-radius: 7px; background: var(--hr-tint); }
  .hr-dashboard button { font-family: inherit; cursor: pointer; }
  .hr-dashboard-segment button {
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--hr-muted);
    font-size: 11px;
    padding: 4px 7px;
    line-height: 1.35;
  }
  .hr-dashboard-segment button[aria-pressed="true"] { background: var(--hr-primary); color: white; font-weight: 650; }
  .hr-chart-latest { color: var(--hr-muted); font-size: 11px; white-space: nowrap; }
  .hr-chart-latest b { color: var(--hr-primary); margin-left: 5px; font-size: 14px; }
  .hr-dashboard-chart {
    display: grid;
    grid-template-columns: minmax(15px, max-content) minmax(0, 1fr);
    grid-template-rows: minmax(75px, 1fr) auto;
    gap: 7px 9px;
    flex: 1;
    margin: 16px 5px 0 0;
  }
  .hr-chart-y { display: flex; flex-direction: column; justify-content: space-between; margin: -7px 0; text-align: right; }
  .hr-chart-x { grid-column: 2; display: flex; justify-content: space-between; }
  .hr-chart-x, .hr-chart-y { color: var(--hr-muted); font-size: 11px; }
  .hr-chart-plot { position: relative; }
  .hr-chart-plot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .hr-chart-plot .hr-chart-lines { fill: none; stroke: var(--hr-line); }
  .hr-chart-plot polygon { fill: var(--hr-tint); }
  .hr-chart-plot polyline { fill: none; stroke: var(--hr-primary); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .hr-chart-point {
    position: absolute;
    top: var(--point-y);
    left: var(--point-x);
    width: 8px;
    height: 8px;
    transform: translate(-50%, -50%);
    border: 2px solid var(--hr-primary);
    border-radius: 50%;
    background: var(--hr-surface);
  }
  .hr-chart-points circle { fill: transparent; stroke: transparent; cursor: pointer; }
  .hr-chart-points circle:hover { fill: var(--hr-surface); stroke: var(--hr-primary); stroke-width: 2; }

  .hr-dashboard .hr-donut-wrap { display: flex; flex: 1; align-items: center; gap: 10px; min-width: 0; }
  .hr-dashboard .hr-donut { flex: 0 1 136px; width: min(34%, 136px); height: auto; aspect-ratio: 1; }
  .hr-dashboard .hr-donut text:first-of-type { fill: var(--hr-muted); }
  .hr-dashboard .hr-donut text:last-of-type { fill: var(--hr-ink); }
  .hr-dashboard .hr-legend { display: grid; flex: 1; align-content: center; gap: 3px; min-width: 0; margin: 0; padding: 0; color: var(--hr-muted); }
  .hr-dashboard .hr-legend li { display: grid; grid-template-columns: 8px minmax(0, 1fr) max-content minmax(34px, max-content); gap: 5px; font-size: 11px; }
  .hr-dashboard .hr-legend li span, .hr-dashboard-ranks li div > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hr-dashboard .hr-legend b, .hr-dashboard .hr-legend em { color: var(--hr-ink); }
  .hr-dashboard .hr-legend em { color: var(--hr-muted); }
  .hr-dept-legend { display: grid; flex: 1; align-content: center; gap: 2px; min-width: 0; }
  .hr-dept-legend button { display: grid; grid-template-columns: 8px minmax(0, 1fr) max-content minmax(30px, max-content); align-items: center; gap: 5px; min-width: 0; padding: 2px 4px; border: 0; border-radius: 5px; background: transparent; color: var(--hr-muted); font-size: 11px; text-align: left; }
  .hr-dept-legend button:hover, .hr-dept-legend button[aria-pressed="true"] { background: var(--hr-tint); color: var(--hr-ink); }
  .hr-dept-legend button[aria-pressed="true"] { outline: 1px solid color-mix(in srgb, var(--hr-primary) 24%, transparent); }
  .hr-dept-legend button span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hr-dept-legend button b { color: var(--hr-ink); }
  .hr-dept-legend button em { color: var(--hr-muted); font-style: normal; }
  .hr-dept-static { display: grid; grid-template-columns: 8px minmax(0, 1fr) max-content minmax(30px, max-content); align-items: center; gap: 5px; min-width: 0; padding: 2px 4px; color: var(--hr-muted); font-size: 11px; }
  .hr-dept-static span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hr-dept-static b { color: var(--hr-ink); }
  .hr-dept-static em { color: var(--hr-muted); font-style: normal; }
  .hr-dept-dot { width: 7px; height: 7px; border-radius: 50%; }

  .hr-dashboard-todos, .hr-dashboard-ranks, .hr-demographics { display: grid; align-content: space-evenly; flex: 1; min-width: 0; margin: 0; padding: 0; }
  .hr-dashboard-todos { align-content: start; gap: 6px; min-height: 0; overflow-y: auto; }
  .hr-dashboard-todos :is(button, .hr-dashboard-todo-empty) {
    display: grid;
    gap: 1px;
    min-width: 0;
    padding: 5px 7px;
    text-align: left;
    border: 1px solid var(--hr-line);
    border-radius: 6px;
    background: var(--hr-tint);
    color: var(--hr-ink);
    font-size: 11px;
  }
  .hr-dashboard-todos button { cursor: pointer; }
  .hr-dashboard-todos .hr-dashboard-todo-empty { background: var(--hr-surface); }
  .hr-dashboard-todos span { color: var(--hr-muted); }
  .hr-dashboard-ranks li { display: grid; grid-template-columns: 20px minmax(0, 1fr) max-content; align-items: center; gap: 7px; font-size: 12px; }
  .hr-dashboard-ranks li div > span { display: block; color: var(--hr-muted); }
  .hr-dashboard-rank-number { display: grid; width: 18px; height: 18px; place-items: center; border-radius: 5px; background: var(--hr-tint); color: var(--hr-primary); font-size: 11px; font-weight: 700; }
  .hr-dashboard-ranks small { color: var(--hr-muted); font-size: 10px; font-weight: 400; }
  .hr-dashboard-ranks .hr-rank-track { height: 4px; margin: 3px 0 0; background: var(--hr-line); }
  .hr-dashboard-ranks .hr-rank-track i { background: var(--hr-primary); }

  .hr-demographics { gap: 3px; }
  .hr-demographic { display: grid; gap: 3px; padding: 3px 0; }
  .hr-demographic + .hr-demographic { border-top: 1px solid var(--hr-line); }
  .hr-demographic h3 { margin: 0; color: var(--hr-ink); font-size: 12px; }
  .hr-demographic-empty { color: var(--hr-muted); font-size: 11px; }
  .hr-demographic-bar { display: flex; height: 5px; overflow: hidden; border-radius: 3px; background: var(--hr-line); }
  .hr-demographic-bar i { flex-basis: 0; }
  .hr-demographic-legend { display: flex; flex-wrap: wrap; gap: 0 8px; color: var(--hr-muted); font-size: 10px; }
  .hr-demographic-legend span { white-space: nowrap; }
  .hr-demographic-legend span::before { content: ""; display: inline-block; width: 5px; height: 5px; vertical-align: 1px; margin-right: 3px; border-radius: 50%; background: var(--band-color); }
  .hr-demographic-legend b { color: var(--hr-ink); font-weight: 650; }

  .hr-dashboard-detail-link { border: 0; background: transparent; color: var(--hr-primary); font-size: 11px; padding: 4px 0; }
  .hr-dashboard [data-moves] .xm-ui-table-wrap { margin-top: 6px; }
  .hr-dashboard [data-moves] .xm-ui-table { table-layout: fixed; min-width: 0; font-size: 11px; }
  .xm-ui-scope .hr-dashboard [data-moves] .xm-ui-table :is(th, td) { height: 28px; padding: 4px 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
  .hr-dashboard [data-moves] .xm-ui-table :is(th, td):last-child { width: 85px; white-space: nowrap; }

  .hr-dashboard-recruit { display: flex; flex: 1; flex-direction: column; justify-content: center; gap: 7px; }
  .hr-dashboard-recruit-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; text-align: center; }
  .hr-dashboard-recruit-kpis > div, .hr-dashboard-funnel li { display: grid; gap: 1px; padding: 4px 1px; border-radius: 6px; background: var(--hr-tint); }
  .hr-dashboard-recruit-kpis span, .hr-dashboard-funnel span { color: var(--hr-muted); font-size: 11px; }
  .hr-dashboard-recruit-kpis b { font-size: 19px; line-height: 1.25; }
  .hr-dashboard-meter { height: 4px; border-radius: 3px; overflow: hidden; background: var(--hr-line); }
  .hr-dashboard-meter i { display: block; height: 100%; background: var(--hr-primary); }
  .hr-dashboard-funnel { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; list-style: none; margin: 0; padding: 0; }
  .hr-dashboard-funnel li { display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 5px 7px; }
  .hr-dashboard-funnel b { color: var(--hr-primary); }

  .hr-dashboard-dialog {
    width: min(850px, 92vw);
    max-height: 85dvh;
    margin: auto;
    padding: 0;
    border: 1px solid var(--hr-line);
    border-radius: 12px;
    background: var(--hr-surface);
    color: var(--hr-ink);
  }
  .hr-dashboard-dialog::backdrop { background: rgb(13 25 45 / 45%); }
  .hr-dashboard-dialog > header { position: sticky; z-index: 1; top: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; background: var(--hr-surface); border-bottom: 1px solid var(--hr-line); }
  .hr-dashboard-dialog h2 { margin: 0; font-size: 17px; }
  .hr-dashboard-dialog header button { width: 30px; height: 30px; border: 0; border-radius: 6px; background: var(--hr-tint); color: var(--hr-ink); font-size: 19px; }
  .hr-dashboard-dialog [data-dashboard-dialog-body] { padding: 12px 16px 16px; }
  .hr-dashboard-names { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .hr-dashboard-names li { padding: 4px 9px; border-radius: 5px; background: var(--hr-tint); }
  html[data-theme="dark"] .hr-dashboard .xm-ui-table th,
  html[data-theme="dark"] .hr-dashboard .xm-ui-table td { background: var(--hr-surface); border-color: var(--hr-line); color: var(--hr-ink); }

  @media (max-height: 800px) {
    .hr-dashboard { gap: 8px; }
    .hr-dashboard-head { padding-block: 6px; }
    .hr-dashboard-context { padding-block: 5px; }
    .hr-dashboard-head h1 { font-size: 20px; }
    .xm-ui-scope .hr-dashboard .xm-ui-stat-card { min-height: 65px; padding-block: 6px; }
    .xm-ui-scope .hr-dashboard .xm-ui-stat-card__value { font-size: 22px; }
    .hr-dashboard-grid { grid-template-rows: minmax(155px, 1.08fr) minmax(170px, 1fr); gap: 8px; }
    .xm-ui-scope .hr-dashboard-slot .xm-ui-section-title { min-height: 32px; padding-block: 6px; }
    .xm-ui-scope .hr-dashboard-slot .xm-ui-section-title::before { inset-block: 8px; }
    .xm-ui-scope .hr-dashboard-slot .xm-ui-card__body { padding-bottom: 7px; }
    .hr-dashboard .hr-legend { gap: 1px; }
    .hr-dashboard .hr-donut { max-width: 106px; }
    .hr-dashboard-chart { margin-top: 10px; grid-template-rows: minmax(59px, 1fr) auto; }
    .hr-demographic { gap: 2px; padding-block: 2px; }
    .xm-ui-scope .hr-dashboard [data-moves] .xm-ui-table :is(th, td) { height: 23px; padding-block: 2px; }
  }

  @media (max-height: 700px) {
    .hr-page:has(.hr-dashboard) { padding-block: 4px 8px; }
    .hr-page:has(.hr-dashboard) .hr-top { margin-bottom: 3px; }
    .hr-page:has(.hr-dashboard) .hr-tab { padding-inline: 9px; font-size: 12px; }
    .hr-page:has(.hr-dashboard) .hr-refresh { padding-bottom: 4px; }
    .hr-page:has(.hr-dashboard) .hr-updated { font-size: 11px; }
    .hr-dashboard { gap: 6px; }
    .hr-dashboard-head { padding-block: 4px; }
    .hr-dashboard-range { padding-block: 0; }
    .xm-ui-scope .hr-dashboard .xm-ui-stat-card { padding-block: 5px; }
    .xm-ui-scope .hr-dashboard .xm-ui-stat-card__label { line-height: 1.25; }
    .xm-ui-scope .hr-dashboard .xm-ui-stat-card__note { line-height: 1.2; }
    .hr-dashboard-grid { grid-template-rows: minmax(145px, 1.05fr) minmax(172px, 1fr); }
    .hr-dashboard-todos { gap: 4px; }
    .hr-dashboard-todos :is(button, .hr-dashboard-todo-empty) { padding-block: 4px; line-height: 1.25; }
    .hr-demographics { gap: 1px; }
    .hr-demographic { gap: 2px; padding-block: 1px; }
    .hr-demographic h3 { line-height: 14px; }
    .hr-demographic-bar { height: 4px; }
    .hr-demographic-legend { line-height: 12px; }
  }

  @container hr-page (max-width: 1120px) {
    .hr-page:has(.hr-dashboard) .hr-top { gap: 6px; }
    .hr-page:has(.hr-dashboard) .hr-tab { padding-inline: 7px; font-size: 12px; }
    .hr-page:has(.hr-dashboard) .hr-refresh { flex: 0 1 auto; min-width: 0; gap: 6px; }
    .hr-page:has(.hr-dashboard) .hr-updated[data-usage] { white-space: normal; line-height: 1.25; }
  }
  @container hr-page (max-width: 850px) {
    .hr-page:has(.hr-dashboard) .hr-top { flex-wrap: wrap; }
    .hr-page:has(.hr-dashboard) .hr-tabs { width: 100%; }
    .hr-page:has(.hr-dashboard) .hr-refresh { flex-wrap: wrap; }
  }
  @container hr-page (max-width: 720px) {
    .hr-dashboard-context { align-items: flex-start; flex-direction: column; }
    .hr-dashboard-filters { width: 100%; justify-content: flex-start; }
    .hr-dashboard-filters [data-dept-filters] { overflow-x: auto; padding-bottom: 1px; }
  }
  @container hr-board (max-width: 998px) {
    .hr-dashboard-grid { flex: 0 0 auto; grid-template-columns: repeat(12, minmax(0, 1fr)); grid-template-rows: none; grid-auto-rows: minmax(210px, auto); }
    .hr-dashboard-grid .hr-dashboard-slot { grid-column: span 6; }
    .hr-dashboard-grid [data-trend-card] { grid-column: span 12; }
  }
  @container hr-board (max-width: 650px) {
    .hr-dashboard-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .hr-dashboard-grid .hr-dashboard-slot { grid-column: span 12; }
    .hr-dashboard-range { margin-left: 0; }
  }
  @container hr-board (max-width: 360px) {
    .hr-dashboard-kpis { grid-template-columns: minmax(0, 1fr); }
    .hr-dashboard .hr-donut { flex-basis: 28%; width: 28%; }
    .hr-dashboard-chart { margin-top: 13px; }
  }
    `;
    document.head.appendChild(dashboardStyle);
  }
var state={tab:"attendance",ticket:0,alive:!0};function n(t){if(state.alive&&t.target&&t.target.closest){var a=t.target.closest(".hr-tab");if(!a&&"xm-notice-mask"===t.target.id)for(var r=e.querySelectorAll(".hr-tab"),n=0;n<r.length;n++){var o=r[n].getBoundingClientRect();t.clientX>=o.left&&t.clientX<=o.right&&t.clientY>=o.top&&t.clientY<=o.bottom&&(a=r[n])}a&&e.contains(a)&&I(e,state,a.getAttribute("data-tab"))}}return e.innerHTML='<div class="xm-page hr-page xm-ui-scope">'+hrHeaderMarkup()+'<div class="hr-top"><div class="hr-tabs" role="tablist" aria-label="智能人事">'+t.map((function(t,e){var r=0===e;return'<button type="button" class="hr-tab" role="tab" data-tab="'+t.id+'" aria-selected="'+(r?"true":"false")+'" tabindex="'+(r?"0":"-1")+'">'+a(t.label)+"</button>"})).join("")+'</div><div class="hr-refresh"><span class="hr-updated" data-usage>本月用量读取中</span><span class="hr-updated" data-updated>尚未更新</span><button type="button" class="hr-primary" data-act="refresh-board">刷新数据</button></div></div><div class="hr-body" role="tabpanel"></div></div>',p(e,state.tab,r().slice(0,7),r()),window.addEventListener("click",n,!0),e.addEventListener("click",(function(t){
const summaryCard = t.target.closest("button[data-clock-summary]");
if (summaryCard && e.contains(summaryCard) && state.tab === "clock" && state.view) {
  selectClockSummary(e, state, summaryCard.getAttribute("data-clock-summary"));
  return;
}
const leaveCell=t.target.closest("[data-clock-leave-cell]");if(leaveCell&&state.tab==="clock"&&state.view)return void openClockLeaveDate(e,clockView(e,state.view),leaveCell);if(state.tab==="attendance"&&state.view&&handleDashboardAction(e,state.view,t.target))return;if(state.tab==="recruit")return;var d=t.target.closest("button[data-staff-view],button[data-staff-page],button[data-staff-open],button[data-act='staff-new'],button[data-act='staff-reset'],button[data-act='staff-query']");if(d&&e.contains(d)&&"staff"===state.tab){if(t.preventDefault(),d.hasAttribute("data-staff-view")&&(e.setAttribute("data-staff-view",d.getAttribute("data-staff-view")||"list"),e.setAttribute("data-staff-page","1")),d.hasAttribute("data-staff-open")&&openStaffProfile(e,d.getAttribute("data-staff-open")),d.hasAttribute("data-staff-page")){var s=Number(d.getAttribute("data-staff-page"));s>=1&&e.setAttribute("data-staff-page",String(s))}if("staff-reset"===d.getAttribute("data-act")){["data-staff-dept","data-staff-state","data-staff-level","data-staff-from","data-staff-to","data-staff-page"].forEach((function(t){e.removeAttribute(t)}));var c=e.querySelector("[data-staff-search]");c&&(c.value="")}if("staff-new"===d.getAttribute("data-act")){var p=e.querySelector("form[data-form='staff']");p&&(p.hidden=!1,P(p,null,state.view?.staff),p.scrollIntoView&&p.scrollIntoView())}state.view&&S(e,state.view),d.hasAttribute("data-staff-open")&&focusStaffProfileDetails(e)}else{var f=t.target.closest("button[data-clock-view],button[data-clock-page],button[data-act='clock-reset'],button[data-act='clock-query'],button[data-act='clock-export']");if(f&&e.contains(f)&&state.view&&"clock"===state.tab){if(t.preventDefault(),f.hasAttribute("data-clock-view")&&(e.setAttribute("data-clock-view",f.getAttribute("data-clock-view")||"detail"),e.setAttribute("data-clock-page","1")),f.hasAttribute("data-clock-page")){var h=Number(f.getAttribute("data-clock-page"));h>=1&&e.setAttribute("data-clock-page",String(h))}const action=f.getAttribute("data-act");
if(action==="clock-reset"){
  clearClockDate(e);
  ["data-clock-q","data-clock-dept","data-clock-status"].forEach((name)=>e.removeAttribute(name));
  const search=e.querySelector("[data-clock-q]");
  if(search)search.value="";
  return void D(e,state);
}
if(action==="clock-query"){
  if(readClockDate(e))D(e,state);
  return;
}
if(action==="clock-export"){
  if(state.clockPending)return;
  const view=clockView(e,state.view);
  if(!view.detailReady)return;
  var m=view.rows.map((function(t){return[t.name,t.job,t.dept,t.date,String(t.on||"").slice(11,16),String(t.off||"").slice(11,16),t.hours,t.status].map(j).join(",")}));return void H("考勤明细.csv",["姓名","工号","部门","日期","上班","下班","时长","状态"].join(",")+"\n"+m.join("\n"))}if(!state.clockPending)renderClock(e,state.view)}else{var g=t.target.closest("button:is([data-org-dept],[data-org-view],[data-org-fold],[data-org-zoom])");if(g&&e.contains(g)&&state.view&&"org"===state.tab){if(t.preventDefault(),g.hasAttribute("data-org-zoom")){var b=g.getAttribute("data-org-zoom"),v=Number(e.getAttribute("data-org-zoom")||"100"),x="in"===b?Math.min(140,v+20):Math.max(60,v-20);e.setAttribute("data-org-zoom",String(x))}return["data-org-dept","data-org-view","data-org-fold"].forEach((function(t){g.hasAttribute(t)&&e.setAttribute(t,g.getAttribute(t)||"")})),void C(e,state.view)}var k=t.target.closest("[data-act='org-new']");if(k&&e.contains(k))return t.preventDefault(),void u(e,"部门来自花名册。在员工管理里填写部门，这里就会多出一个部门。",!1);var A=t.target.closest("[data-act='org-add']");if(A&&e.contains(A))return t.preventDefault(),void I(e,state,"staff");var M=t.target.closest("[data-act='org-export']");if(M&&e.contains(M)&&state.view)t.preventDefault(),m=E(e,state.view).rows.map((function(t){return[t.name,t.jobNumber,t.position,t.department,t.joinedOn,t.status].map(j).join(",")})),H("组织架构.csv",["姓名","工号","岗位","部门","入职日期","状态"].join(",")+"\n"+m.join("\n"));else{var F=t.target.closest("[data-act='refresh-board']");if(F&&e.contains(F)){if(t.preventDefault(),F.disabled)return;var V=r();return F.disabled=!0,F.textContent="正在拉取",void o("/api/hr/sync",{method:"POST",body:{date:V}}).then((function(t){!function(t,e){var a=t.querySelector("[data-updated]");a&&e&&(a.textContent=String(e).replace("T"," ").slice(0,16))}(e,t.updatedAt),state.home={},state.clocks={},state.effort={},"attendance"!==state.tab&&"clock"!==state.tab&&"pay"!==state.tab&&"overtime"!==state.tab||D(e,state),u(e,t.paused?"钉钉调用已暂停，先看已留档的数据":!1===t.configured?"钉钉还没配置":"已刷新 "+V,!1)})).catch((function(t){u(e,t.message,!0)})).then((function(){F.disabled=!1,F.textContent="刷新数据"}))}var B=t.target.closest("[data-act='download']");if(B&&e.contains(B))return t.preventDefault(),void(state.view&&function(t){var e=["姓名,部门,工号,角色,组织姓名,月累计（时.分）"];(t.people||[]).forEach((function(t){e.push([t.name,t.department,t.jobNumber,t.role,t.orgName,formatEffortHours(t.hours)].map(j).join(","))})),e.push(""),e.push("姓名,日期,下班,时长（时.分）"),(t.people||[]).forEach((function(t){(t.days||[]).forEach((function(a){e.push([t.name,a.date,String(a.offAt||"").slice(11,16),formatEffortHours(a.hours)].map(j).join(","))}))}));var a=new Blob(["\ufeff"+e.join("\n")],{type:"text/csv;charset=utf-8"}),r=document.createElement("a");r.href=URL.createObjectURL(a),r.download="奋斗时长-"+(t.month||"全部")+".csv",document.body.appendChild(r),r.click(),r.remove(),setTimeout((function(){URL.revokeObjectURL(r.href)}),1e3)}(state.view));var Y=t.target.closest("[data-act='bind']");if(Y&&e.contains(Y)){t.preventDefault();var X=Y.closest("[data-link]"),J=X&&X.querySelector("[data-pick-person]"),Q=X&&X.querySelector("[data-pick-user]"),G=Y.getAttribute("data-person")||(J?J.value:""),Z=Y.getAttribute("data-user")||(Q?Q.value:"");o("/api/hr/links",{method:"POST",body:{personId:Number(G),dingtalkUserId:Z}}).then((function(){state.effort={},D(e,state)})).catch((function(t){u(e,t.message,!0)}))}else{var $=t.target.closest("[data-act='unbind']");if($&&e.contains($))return t.preventDefault(),void o("/api/hr/links/"+encodeURIComponent($.getAttribute("data-person")),{method:"DELETE"}).then((function(){state.effort={},D(e,state)})).catch((function(t){u(e,t.message,!0)}));var _=t.target.closest("[data-watch-open]");if(_&&e.contains(_)){t.preventDefault();var K=_.getAttribute("data-watch-open");return e.setAttribute("data-watch",e.getAttribute("data-watch")===K?"":K),void(state.view&&w(e,state.view))}if((dt=t.target.closest("[data-effort]"))&&e.contains(dt)){t.preventDefault();var W=dt.getAttribute("data-effort");return e.setAttribute("data-open",e.getAttribute("data-open")===W?"":W),void(state.view&&w(e,state.view))}if(handleStaffTemplateAction(e,t))return;if((at=t.target.closest("[data-act='staff-pick']"))&&e.contains(at)){t.preventDefault();var et=e.querySelector("[data-staff-file]");et&&et.click()}else{var at;if((at=t.target.closest("[data-staff-pick]"))&&e.contains(at)){t.preventDefault();var rt=at.getAttribute("data-staff-pick");return e.setAttribute("data-staff-pick",e.getAttribute("data-staff-pick")===rt?"":rt),void(state.view&&S(e,state.view))}var nt=t.target.closest("[data-act='staff-sync']");if(nt&&e.contains(nt))return t.preventDefault(),nt.disabled=!0,void o("/api/hr/staff/sync",{method:"POST",body:{}}).then((function(t){u(e,t.added?"已从打卡带入 "+t.added+" 人，请在待同步中核对":"打卡里的运营人员都已经在花名册里",!1),D(e,state)})).catch((function(t){u(e,t.message,!0)})).then((function(){nt.disabled=!1}));var it=t.target.closest("[data-act='staff-edit']");if(it&&e.contains(it)){t.preventDefault();var lt=Number(it.getAttribute("data-id")),dt=(state.view&&state.view.staff||[]).filter((function(t){return Number(t.id)===lt}))[0],st=e.querySelector("form[data-form='staff']");dt&&st&&(st.hidden=!1,P(st,dt,state.view.staff),st.scrollIntoView&&st.scrollIntoView())}else{var ct=t.target.closest("[data-act='delete']");if(ct&&e.contains(ct)&&window.confirm(ct.getAttribute("data-kind")==="staff"?"从组织中心和智能人事员工名单删除？办理离职请编辑在职状态。":"删除这条记录？")){o("/api/hr/staff/"+encodeURIComponent(ct.getAttribute("data-id")),{method:"DELETE"}).then((function(){D(e,state)})).catch((function(t){u(e,t.message,!0)}))}}}}}}}})),bindStaffInline(e,state),bindRecruit(e,state),e.addEventListener("submit", async (event) => {
  const form = event.target.closest('form[data-form="staff"]');
  if (!form || !e.contains(form)) return;
  event.preventDefault();
  const id = form.getAttribute("data-staff-id");
  const person = (state.view?.staff || []).find((item) => String(item.id) === id);
  const button = form.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    await o(id ? "/api/hr/staff/" + encodeURIComponent(id) : "/api/hr/staff",
      { method: id ? "PUT" : "POST", body: staffFormBody(form, person) });
    form.reset();
    form.hidden = true;
    P(form, null);
    u(e, "已保存", false);
    await D(e, state);
    if (id) focusStaffProfileDetails(e, id);
  } catch (error) {
    u(e, error.message, true);
  } finally {
    button.disabled = false;
  }
}),e.addEventListener("compositionstart",(event)=>hrComposing.add(event.target)),
e.addEventListener("compositionend",(event)=>{
  const input=event.target;
  hrComposing.delete(input);
  setTimeout(()=>{if(!hrComposing.has(input))applyHrSearch(e,state,input)},0);
}),
e.addEventListener("input",(event)=>{
  if(!event.isComposing&&!hrComposing.has(event.target))applyHrSearch(e,state,event.target);
}),e.addEventListener("change",(function(t){var a=t.target;if(a&&e.contains(a))if(a.matches("[data-month], [data-range]"))D(e,state);else{if(a.matches("[data-staff-dept],[data-staff-state],[data-staff-level],[data-staff-from],[data-staff-to]"))return e.setAttribute(a.hasAttribute("data-staff-dept")?"data-staff-dept":a.hasAttribute("data-staff-state")?"data-staff-state":a.hasAttribute("data-staff-level")?"data-staff-level":a.hasAttribute("data-staff-from")?"data-staff-from":"data-staff-to",a.value),e.setAttribute("data-staff-page","1"),void(state.view&&"staff"===state.tab&&S(e,state.view));if(a.matches("[data-clock-date]")){
  if(readClockDate(e))D(e,state);
  return;
}
if(a.matches("[data-clock-leave-month]")){
  if(state.tab!=="clock"||!state.view||!a.validity.valid)return;
  const month=a.value||r().slice(0,7);
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return;
  a.value=month;
  e.setAttribute("data-clock-leave-month",month);
  renderClockLeave(e,clockView(e,state.view));
  return;
}
if(a.matches("[data-clock-leave-type]")){
  if(state.tab!=="clock"||!state.view)return;
  e.setAttribute("data-clock-leave-type",a.value);
  renderClockLeave(e,clockView(e,state.view));
  return;
}
if(a.matches("[data-clock-dept],[data-clock-status]")){
  e.setAttribute(a.hasAttribute("data-clock-dept")?"data-clock-dept":"data-clock-status",a.value);
  e.setAttribute("data-clock-page","1");
  if(state.view&&state.tab==="clock"&&!state.clockPending)renderClock(e,state.view,true);
  return;
}
if(a.matches("[data-org-status]"))return e.setAttribute("data-org-status",a.value),void(state.view&&C(e,state.view));if(a.matches("[data-org-pos]"))return e.setAttribute("data-org-pos",a.value),void(state.view&&C(e,state.view));if(a.matches("[data-org-move]")){var r=Number(a.getAttribute("data-org-move")),n=a.value;if(!r||!n||!state.view)return;o("/api/hr/staff/"+encodeURIComponent(r),{method:"PUT",body:{department:n,replace:!1}}).then((function(t){var a=(state.view.staff||[]).filter((function(t){return Number(t.id)===r}))[0];a&&(a.department=t.staff&&t.staff.department||n),u(e,"已调整部门",!1),C(e,state.view)})).catch((function(t){u(e,t.message,!0),D(e,state)}))}else{if(a.matches("[data-staff-file],[data-staff-leave-file]")){var f=a.files&&a.files[0];a.value="";if(f)importStaffFile(e,state,f,a.hasAttribute("data-staff-leave-file"))}else a.matches("[data-staff-status]")&&o("/api/hr/staff/"+encodeURIComponent(a.getAttribute("data-id")),{method:"PUT",body:{status:a.value,replace:!1}}).then((function(){u(e,"已保存",!1);D(e,state)})).catch((function(t){u(e,t.message,!0)}))}}})),o("/api/hr/status").then((function(status){var slot=e.querySelector("[data-usage]");if(!slot||!status||!status.usage)return;var usage=status.usage,text=(usage.months||[]).map((function(row){return row.month+" "+row.total+"/"+row.cap})).join("，");slot.textContent=(text||"本月还没有用量")+(usage.paused?"，调用已暂停":"")+"。每月到 "+(usage.stopAt||9000)+" 自动停，避免超过 "+(usage.cap||10000)})).catch((function(){})),D(e,state),function(){state.alive=!1,stopOrgConnections(e),stopRecruitTrend(e),window.removeEventListener("click",n,!0),e.innerHTML=""}},unmount:function(){}})}();
