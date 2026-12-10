/* xm-module-academy 真实资料首页 */
(function () {
  const ASSET_VER = "live-content-20261210";
  const CSS_HREF = "/academy.css?v=" + ASSET_VER;

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function ensureCss() {
    const current = document.querySelector('link[href*="academy.css"]');
    if (current) {
      if (current.getAttribute("href") !== CSS_HREF) current.setAttribute("href", CSS_HREF);
      return;
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = CSS_HREF;
    document.head.appendChild(link);
  }

  function api(path) {
    return fetch(path, {
      credentials: "same-origin",
      headers: { Accept: "application/json" }
    }).then(function (res) {
      return res.json().catch(function () {
        return { ok: false, error: "接口 " + res.status };
      }).then(function (data) {
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || "接口 " + res.status);
        }
        return data;
      });
    });
  }

  function pageHead(title, lead) {
    return (
      '<header class="page-head academy-head"><h1>' +
      escapeHtml(title) +
      '</h1><p class="lead">' +
      escapeHtml(lead) +
      "</p></header>"
    );
  }

  function bootName() {
    const user = window.__xmBootUser || {};
    return user.displayName || user.username || "学员";
  }

  function watermarkText() {
    const now = new Date();
    const pad = function (n) {
      return String(n).padStart(2, "0");
    };
    const stamp =
      now.getFullYear() +
      "-" +
      pad(now.getMonth() + 1) +
      "-" +
      pad(now.getDate()) +
      " " +
      pad(now.getHours()) +
      ":" +
      pad(now.getMinutes());
    return bootName() + " · " + stamp;
  }

  function postJson(path, body) {
    return fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.json().catch(function () {
        return { ok: false, error: "接口 " + res.status };
      }).then(function (data) {
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || "接口 " + res.status);
        }
        return data;
      });
    });
  }

  function postForm(path, form) {
    return fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      body: form
    }).then(function (res) {
      return res.json().catch(function () {
        return { ok: false, error: "接口 " + res.status };
      }).then(function (data) {
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || "接口 " + res.status);
        }
        return data;
      });
    });
  }

  function mountShell(root, html) {
    ensureCss();
    root.innerHTML = '<main class="page academy-page">' + html + "</main>";
    return function unmount() {
      root.innerHTML = "";
    };
  }


  function dashboardPage() {
    return {
      mount: function (root) {
        const unmount = mountShell(root,
          '<div class="academy-dashboard">' +
          '<header class="academy-intro"><h1>甄选商学院</h1><p>学习运营课件、查阅工作流程、参加岗位练习。</p></header>' +
          '<nav class="academy-destinations" aria-label="商学院功能">' +
          '<a href="/academy/courses"><span>培训课程</span><strong id="academy-summary-courses">正在加载课件</strong><small>在线阅读课件<span aria-hidden="true">→</span></small></a>' +
          '<a href="/academy/exams"><span>培训考试</span><strong id="academy-summary-exams">正在加载试卷</strong><small>按岗位阶段练习<span aria-hidden="true">→</span></small></a>' +
          '<a href="/academy/handbook"><span>运营手册</span><strong id="academy-summary-handbook">正在加载手册</strong><small>查阅运营 SOP<span aria-hidden="true">→</span></small></a>' +
          '</nav>' +
          '<section class="academy-resources"><div class="academy-resource-head"><h2>学习资料</h2>' +
          '<label class="academy-find"><span>搜索课件或手册标题</span><input type="search" placeholder="例如：选品" id="academy-find" /></label></div>' +
          '<p class="academy-meta" id="academy-resource-status" role="status"></p><ul class="academy-resource-list" id="academy-resources"></ul></section></div>'
        );
        const page = root.querySelector(".academy-dashboard");
        const input = page.querySelector("#academy-find");
        const list = page.querySelector("#academy-resources");
        const status = page.querySelector("#academy-resource-status");
        let courses = [];
        let sections = [];
        let pending = 2;
        let failures = 0;

        function renderResources() {
          const query = input.value.trim().toLowerCase();
          const resources = [...courses, ...sections];
          const matches = query
            ? resources.filter((item) => item.title.toLowerCase().includes(query))
            : resources.slice(0, 6);
          list.innerHTML = matches.map((item) =>
            '<li><a href="' + escapeHtml(item.href) + '"><strong>' + escapeHtml(item.title) +
            '</strong><small>' + escapeHtml(item.label) + '</small><span aria-hidden="true">→</span></a></li>'
          ).join("");
          if (pending) {
            status.textContent = "正在加载资料…";
          } else if (failures) {
            status.textContent = "部分资料加载失败，请刷新重试。";
          } else if (!matches.length) {
            status.textContent = query ? "没有找到匹配的标题。" : "暂时没有已发布的课件或手册正文。";
          } else {
            status.textContent = "";
          }
        }

        function collectSections(nodes) {
          for (const node of nodes) {
            if (node.hasBody) {
              sections.push({
                title: node.title,
                label: "运营手册",
                href: "/academy/handbook?section=" + encodeURIComponent(node.id)
              });
            }
            collectSections(node.children || []);
          }
        }

        function loadSummary(path, target, format, isResource) {
          const summary = page.querySelector("#academy-summary-" + target);
          api(path).then((data) => {
            summary.textContent = format(data);
          }).catch(() => {
            summary.textContent = "暂时无法加载";
            if (isResource) failures += 1;
          }).finally(() => {
            if (isResource) {
              pending -= 1;
              renderResources();
            }
          });
        }

        input.addEventListener("input", renderResources);
        page.querySelector(".academy-destinations").addEventListener("click", (event) => {
          const link = event.target.closest("a");
          if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          if (typeof window.__xmGo === "function") {
            event.preventDefault();
            window.__xmGo(link.pathname);
          }
        });
        renderResources();
        loadSummary("/api/academy/courses", "courses", (data) => {
          courses = (data.items || []).filter((item) => item.published).map((item) => ({
            title: item.title,
            label: item.category ? "课件 · " + item.category : "课件",
            href: "/academy/courses?course=" + encodeURIComponent(item.id)
          }));
          return courses.length ? "已发布 " + courses.length + " 份课件" : "暂无已发布课件";
        }, true);
        loadSummary("/api/academy/exams/tracks", "exams", (data) => {
          const ready = (data.tracks || []).filter((item) => item.paperReady).length;
          return ready ? ready + " 个档位可练习" : "暂无可练习的试卷";
        });
        loadSummary("/api/academy/handbook/tree", "handbook", (data) => {
          collectSections(data.tree || []);
          return sections.length ? sections.length + " 个章节已有内容" : "暂无手册正文";
        }, true);
        return unmount;
      }
    };
  }

  function coursesPage() {
    return {
      mount: function (root) {
        const unmount = mountShell(
          root,
          pageHead("培训课程", "选择课件在线阅读。") +
            '<details class="academy-import"><summary>上传 PPTX 课件</summary>' +
            '<form id="academy-upload" class="academy-toolbar">' +
            '<label>标题 <input name="title" required maxlength="160" placeholder="课件标题" /></label>' +
            '<label>分类 <select name="category">' +
            '<option value="选品与商品">选品与商品</option>' +
            '<option value="流量与投放">流量与投放</option>' +
            '<option value="转化与页面">转化与页面</option>' +
            '<option value="数据与复盘">数据与复盘</option>' +
            '<option value="大促节奏">大促节奏</option>' +
            "</select></label>" +
            '<label><input type="checkbox" name="published" checked /> 发布</label>' +
            '<label>课件 <input type="file" name="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" required /></label>' +
            '<button type="submit">上传</button>' +
            "</form>" +
            '<p class="academy-status" id="academy-upload-status" role="status"></p></details>' +
            '<div class="academy-work">' +
            '<aside class="panel academy-side"><h2>课件目录</h2><div class="academy-course-list" id="academy-course-list"><p class="academy-empty">正在加载课件…</p></div></aside>' +
            '<section class="panel academy-main" id="academy-viewer"><p class="academy-empty">点左侧课件在线翻页。</p></section>' +
            "</div>"
        );
        let dead = false;
        let currentId = "";
        let pageCount = 0;
        let pageNo = 1;
        let pageRequest = 0;
        let pagePending = false;
        const viewer = root.querySelector("#academy-viewer");

        function renderList(items) {
          const box = root.querySelector("#academy-course-list");
          if (!items || !items.length) {
            box.innerHTML = '<p class="academy-empty">还没有课件。上传 PPTX 后出现在这里。</p>';
            return;
          }
          box.innerHTML = items
            .map(function (item) {
              return (
                '<button type="button" class="academy-course' +
                (item.id === currentId ? " is-on" : "") +
                '" data-id="' +
                escapeHtml(item.id) +
                '"><h3>' +
                escapeHtml(item.title) +
                '</h3><p class="academy-meta">' +
                escapeHtml(item.category) +
                " · " +
                escapeHtml(item.pageCount) +
                " 页 · " +
                (item.published ? "已发布" : "草稿") +
                "</p></button>"
              );
            })
            .join("");
        }

        function loadList() {
          return api("/api/academy/courses").then(function (data) {
            if (!dead) {
              renderList(data.items || []);
            }
            return data;
          });
        }

        function paintPage(data) {
          const panel = viewer;
          const page = data.page || {};
          const texts = (page.texts || [])
            .map(function (line) {
              return "<p>" + escapeHtml(line) + "</p>";
            })
            .join("");
          const images = (page.images || [])
            .map(function (img) {
              return (
                '<img src="' +
                escapeHtml(img.url) +
                '" alt="" draggable="false" />'
              );
            })
            .join("");
          const slide = page.slide && page.slide.url;
          const mark = watermarkText();
          const tiles = new Array(24).fill(escapeHtml(mark)).join(" ");
          panel.innerHTML =
            "<h2>" +
            escapeHtml(data.title || "在线翻页") +
            "</h2>" +
            '<p class="academy-meta">第 ' +
            escapeHtml(page.index) +
            " / " +
            escapeHtml(data.pageCount) +
            " 页 · 不可下载原件</p>" +
            '<div class="academy-viewer" id="academy-slide">' +
            '<div class="academy-slide-body">' +
            (slide ? '<img class="academy-slide-image" src="' + escapeHtml(slide) +
              '" alt="第 ' + escapeHtml(page.index) + ' 页课件" draggable="false" />' :
              images + texts || '<p class="academy-empty">本页暂无可预览内容。</p>') +
            "</div>" +
            '<div class="academy-wm" aria-hidden="true">' +
            tiles +
            "</div></div>" +
            '<div class="academy-actions">' +
            '<button type="button" class="ghost" data-nav="-1"' + (pageNo <= 1 ? ' disabled' : '') + '>上一页</button>' +
            '<button type="button" data-nav="1"' + (pageNo >= pageCount ? ' disabled' : '') + '>下一页</button>' +
            "</div>";
        }

        function openPage(id, index) {
          const request = ++pageRequest;
          pagePending = true;
          if (id !== currentId) viewer.innerHTML = '<p class="academy-empty">正在打开课件…</p>';
          return api("/api/academy/courses/" + encodeURIComponent(id) + "/pages/" + encodeURIComponent(index))
            .then(function (data) {
              if (dead || request !== pageRequest) {
                return;
              }
              currentId = id;
              pageCount = Number(data.pageCount) || 1;
              pageNo = Number((data.page && data.page.index) || index);
              paintPage(data);
              root.querySelectorAll(".academy-course").forEach(function (el) {
                el.classList.toggle("is-on", el.getAttribute("data-id") === id);
              });
            })
            .catch(function (err) {
              if (dead || request !== pageRequest) return;
              viewer.innerHTML =
                '<h2>在线翻页</h2><p class="academy-status error">' + escapeHtml(err.message) + "</p>";
            }).finally(function () {
              if (request === pageRequest) pagePending = false;
            });
        }

        const linkedCourse = new URLSearchParams(window.location.search).get("course");
        loadList().then(function () {
          if (!dead && linkedCourse && !pageRequest) return openPage(linkedCourse, 1);
        }).catch(function (err) {
          const box = root.querySelector("#academy-course-list");
          if (box) {
            box.innerHTML = '<p class="academy-status error">' + escapeHtml(err.message) + "</p>";
          }
        });

        root.querySelector("#academy-upload").addEventListener("submit", function (ev) {
          ev.preventDefault();
          const formEl = ev.currentTarget;
          const submit = formEl.querySelector("button[type=submit]");
          if (submit.disabled) return;
          const status = root.querySelector("#academy-upload-status");
          const fileInput = formEl.querySelector('input[type="file"]');
          const file = fileInput && fileInput.files && fileInput.files[0];
          if (file && /\.ppt$/i.test(file.name) && !/\.pptx$/i.test(file.name)) {
            status.textContent = "请另存为 .pptx 再上传（不支持旧版 .ppt）";
            status.className = "academy-status error";
            return;
          }
          const fd = new FormData();
          fd.append("title", formEl.elements.title.value);
          fd.append("category", formEl.elements.category.value);
          fd.append("published", formEl.elements.published.checked ? "true" : "false");
          if (file) {
            fd.append("file", file, file.name);
          }
          submit.disabled = true;
          status.textContent = "正在解析…";
          status.className = "academy-status";
          postForm("/api/academy/courses", fd)
            .then(function (data) {
              if (dead) return;
              status.textContent = "课件已导入。";
              formEl.reset();
              formEl.elements.published.checked = true;
              return loadList().then(function () {
                if (!dead && data.course && data.course.id) {
                  openPage(data.course.id, 1);
                }
              });
            })
            .catch(function (err) {
              status.textContent = err.message;
              status.className = "academy-status error";
            }).finally(function () {
              submit.disabled = false;
            });
        });

        root.querySelector("#academy-course-list").addEventListener("click", function (ev) {
          const btn = ev.target.closest("[data-id]");
          if (!btn) {
            return;
          }
          openPage(btn.getAttribute("data-id"), 1);
        });

        root.querySelector("#academy-viewer").addEventListener("click", function (ev) {
          const btn = ev.target.closest("[data-nav]");
          if (!btn || !currentId || pagePending) {
            return;
          }
          const next = pageNo + Number(btn.getAttribute("data-nav"));
          if (next < 1 || next > pageCount) {
            return;
          }
          openPage(currentId, next);
        });

        viewer.addEventListener("contextmenu", function (ev) {
          if (ev.target.closest(".academy-viewer")) {
            ev.preventDefault();
          }
        });
        viewer.addEventListener("dragstart", function (ev) {
          if (ev.target.closest(".academy-viewer")) {
            ev.preventDefault();
          }
        });

        return function () {
          dead = true;
          unmount();
        };
      }
    };
  }


  function examsPage() {
    return {
      mount: function (root) {
        const unmount = mountShell(root,
          pageHead("培训考试", "按岗位阶段在线练习，交卷后即时判分。练习成绩暂不计入晋升。") +
          '<div class="academy-tracks" id="academy-tracks" aria-label="考试档位"></div>' +
          '<section class="panel academy-paper" id="academy-paper"><p class="academy-empty">请选择一个考试档位。</p></section>'
        );
        const tracks = root.querySelector("#academy-tracks");
        const panel = root.querySelector("#academy-paper");
        let dead = false;
        let selected = "";
        let request = 0;
        let timer = null;

        function stopTimer() {
          window.clearInterval(timer);
          timer = null;
        }

        function showError(element, error) {
          element.innerHTML = '<p class="academy-status error">' + escapeHtml(error.message) + '</p>';
        }

        function loadTracks() {
          return api("/api/academy/exams/tracks").then((data) => {
            if (dead) return;
            tracks.innerHTML = (data.tracks || []).map((track) =>
              '<button type="button" class="academy-track" data-id="' + escapeHtml(track.id) +
              '"><strong>' + escapeHtml(track.name) + '</strong><span class="academy-meta">' +
              escapeHtml(track.minutes) + ' 分钟 · ' + escapeHtml(track.passScore) + ' 分及格</span><small>' +
              (track.paperReady ? escapeHtml(track.importedQuestions) + ' 题 · 可练习' : '未导入试卷') +
              '</small></button>'
            ).join("") || '<p class="academy-empty">暂无考试档位。</p>';
            highlightTrack();
          }).catch((error) => showError(tracks, error));
        }

        function highlightTrack() {
          tracks.querySelectorAll("[data-id]").forEach((button) => {
            const active = button.dataset.id === selected;
            button.classList.toggle("is-on", active);
            button.setAttribute("aria-pressed", String(active));
          });
        }

        function showResult(result) {
          panel.innerHTML = '<h2>练习结果</h2><p>' + escapeHtml(result.score) + ' 分 · ' +
            (result.passed ? "及格" : "未及格") + ' · 答对 ' + escapeHtml(result.correct) + ' / ' +
            escapeHtml(result.total) + ' 题</p><ol class="academy-answer-details">' +
            (result.detail || []).map((item) =>
              '<li>' + escapeHtml(item.stem) + '<br /><small>你的答案 ' + escapeHtml(item.picked || "未答") +
              ' · 正确答案 ' + escapeHtml(item.answer) + '</small></li>'
            ).join("") + '</ol><div class="academy-actions"><button type="button" id="academy-practice-return">返回试卷</button></div>';
          panel.querySelector("#academy-practice-return").addEventListener("click", () => openTrack(selected));
        }

        function takePaper(track, paper, currentRequest) {
          const deadline = Date.now() + Number(track.minutes) * 60000;
          panel.innerHTML = '<h2>' + escapeHtml(track.name) + '</h2><div class="academy-timer" role="timer"></div>' +
            '<form id="academy-exam-form">' + paper.questions.map((question) => {
              const name = "q-" + escapeHtml(question.index);
              return '<fieldset class="academy-q"><legend>' + escapeHtml(question.index) + '. ' + escapeHtml(question.stem) +
                '</legend>' + question.options.map((option) =>
                  '<label><input type="radio" name="' + name + '" value="' + escapeHtml(option.key) + '" /> ' +
                  escapeHtml(option.key) + '. ' + escapeHtml(option.text) + '</label>'
                ).join("") + '</fieldset>';
            }).join("") + '<div class="academy-actions"><button type="submit">交卷</button></div>' +
            '<p class="academy-status" role="status"></p></form>';
          const form = panel.querySelector("form");
          const submit = form.querySelector("button[type=submit]");
          const status = form.querySelector('[role="status"]');
          const clock = panel.querySelector('[role="timer"]');
          let frozenAnswers;

          async function submitPaper() {
            if (submit.disabled || dead || request !== currentRequest) return;
            if (!frozenAnswers) {
              frozenAnswers = Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name.slice(2), value]));
              form.querySelectorAll("input").forEach((input) => { input.disabled = true; });
            }
            stopTimer();
            submit.disabled = true;
            status.className = "academy-status";
            status.textContent = "正在判分…";
            try {
              const response = await postJson("/api/academy/exams/tracks/" + encodeURIComponent(track.id) + "/submit", {
                answers: frozenAnswers
              });
              if (!dead && currentRequest === request) showResult(response.result);
            } catch (error) {
              status.textContent = error.message;
              status.className = "academy-status error";
              submit.disabled = false;
              submit.textContent = "重试交卷";
            }
          }

          function tick() {
            const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
            clock.textContent = "剩余 " + String(Math.floor(remaining / 60)).padStart(2, "0") + ":" +
              String(remaining % 60).padStart(2, "0");
            if (!remaining) submitPaper();
          }

          form.addEventListener("submit", (event) => {
            event.preventDefault();
            submitPaper();
          });
          timer = window.setInterval(tick, 1000);
          tick();
        }

        async function openTrack(id) {
          stopTimer();
          const currentRequest = ++request;
          selected = id;
          highlightTrack();
          panel.innerHTML = '<p class="academy-empty">正在打开试卷…</p>';
          try {
            const { track, paper } = await api("/api/academy/exams/tracks/" + encodeURIComponent(id));
            if (dead || currentRequest !== request) return;
            const ready = Boolean(paper?.ready && paper.questions?.length);
            panel.innerHTML = '<h2>' + escapeHtml(track.name) + '</h2>' +
              (ready ? '<p class="academy-meta">' + escapeHtml(paper.questionCount) + ' 题 · ' + escapeHtml(track.minutes) +
                ' 分钟 · 到时交卷</p><div class="academy-actions"><button type="button" id="academy-exam-start">开始练习</button></div>' :
                '<p class="academy-empty">这一档还没有试卷。</p>') +
              (ready ? '' : '<details class="academy-import"><summary>导入试卷</summary><form class="academy-upload">' +
              '<a href="/academy-exam-template.csv" download>下载导入模板</a>' +
              '<label>试卷 <input type="file" name="file" accept=".xlsx,.csv,.json,.docx,.txt" required /></label>' +
              '<button type="submit">导入这一档</button>' +
              '<p class="academy-status" role="status"></p></form></details>');

            panel.querySelector("#academy-exam-start")?.addEventListener("click", () => takePaper(track, paper, currentRequest));
            const form = panel.querySelector("form");
            form?.addEventListener("submit", async (event) => {
              event.preventDefault();
              const button = form.querySelector("button[type=submit]");
              const status = form.querySelector('[role="status"]');
              if (button.disabled) return;
              button.disabled = true;
              status.textContent = "正在导入试卷…";
              const data = new FormData(form);
              data.set("trackId", id);
              try {
                await postForm("/api/academy/exams/papers", data);
                if (dead) return;
                await loadTracks();
                if (!dead && currentRequest === request) await openTrack(id);
              } catch (error) {
                status.textContent = error.message;
                status.className = "academy-status error";
              } finally {
                button.disabled = false;
              }
            });
          } catch (error) {
            if (!dead && currentRequest === request) showError(panel, error);
          }
        }

        tracks.addEventListener("click", (event) => {
          const button = event.target.closest("[data-id]");
          if (!button) return;
          if (panel.querySelector("#academy-exam-form") && !window.confirm("离开后将丢弃当前作答。是否继续？")) return;
          openTrack(button.dataset.id);
        });
        loadTracks();
        return () => {
          dead = true;
          stopTimer();
          unmount();
        };
      }
    };
  }

  function handbookPage() {
    return {
      mount: function (root) {
        const unmount = mountShell(root,
          pageHead("运营手册", "选择章节，查阅运营流程和作业标准。") +
          '<div class="academy-work academy-work-book">' +
          '<aside class="panel academy-side"><h2>章节目录</h2><nav class="academy-tree" id="academy-tree" aria-label="手册章节"></nav></aside>' +
          '<section class="panel academy-main" id="academy-section"><p class="academy-empty">请选择一个章节。</p></section></div>'
        );
        const tree = root.querySelector("#academy-tree");
        const panel = root.querySelector("#academy-section");
        let dead = false;
        let canEdit = false;
        let activeSection;
        let sectionRequest = 0;
        let saving = false;

        function renderBody(text) {
          return text.split("\n").filter((line) => line.trim()).map((line) => {
            const image = line.match(/^!\[(.*?)\]\((\/api\/academy\/handbook\/media\/[A-Za-z0-9._-]+)\)$/);
            if (image) {
              return '<p><img src="' + escapeHtml(image[2]) + '" alt="' + escapeHtml(image[1]) + '" /></p>';
            }
            return "<p>" + escapeHtml(line) + "</p>";
          }).join("");
        }

        function treeHtml(nodes) {
          return nodes.map((node) =>
            '<div class="academy-tree-group"><button type="button" class="academy-tree-item" data-id="' +
            escapeHtml(node.id) + '">' + escapeHtml(node.title) + '</button>' +
            ((node.children || []).length ? '<div class="academy-tree-kids">' + treeHtml(node.children) + '</div>' : '') +
            '</div>'
          ).join("");
        }

        function highlightSection() {
          tree.querySelectorAll("[data-id]").forEach((button) => {
            const active = activeSection?.id === button.dataset.id;
            button.classList.toggle("is-on", active);
            button.setAttribute("aria-current", active ? "true" : "false");
          });
        }

        function loadTree() {
          return api("/api/academy/handbook/tree").then((data) => {
            if (dead) return;
            canEdit = Boolean(data.canEdit);
            const nodes = data.tree || [];
            tree.innerHTML = nodes.length ? treeHtml(nodes) : '<p class="academy-empty">暂无章节。</p>';
            highlightSection();
          }).catch((error) => {
            tree.innerHTML = '<p class="academy-status error">' + escapeHtml(error.message) + '</p>';
          });
        }

        function renderSection(section, message = "", editOpen = false) {
          activeSection = section;
          panel.innerHTML =
            '<article class="academy-handbook-reading"><h2>' + escapeHtml(section.title) + '</h2>' +
            (section.body ? renderBody(section.body) : '<p class="academy-empty">该章节暂无正文。</p>') + '</article>' +
            (canEdit ?
              '<details class="academy-import"' + (editOpen ? ' open' : '') + '><summary>编辑本节</summary>' +
              '<div class="academy-editor"><form data-action="save"><label for="academy-section-title">标题</label><input id="academy-section-title" class="academy-title-input" name="title" required maxlength="160" value="' +
              escapeHtml(section.title) + '" /><label for="academy-section-body">正文</label><textarea id="academy-section-body" name="body" rows="9">' + escapeHtml(section.body) +
              '</textarea><div class="academy-tools"><button type="submit">保存正文</button></div></form>' +
              '<form class="academy-tools" data-action="branch"><label>下级章节 <input name="title" required maxlength="160" /></label><button type="submit">添加</button></form>' +
              '<form class="academy-tools" data-action="image"><label>插图 <input type="file" name="file" required accept="image/png,image/jpeg,image/gif,image/webp" /></label><button type="submit">插入</button></form>' +
              '<p class="academy-status" role="status">' + escapeHtml(message) + '</p></div></details>' : '');
          highlightSection();
        }

        async function openSection(id) {
          const request = ++sectionRequest;
          panel.innerHTML = '<p class="academy-empty">正在加载章节…</p>';
          try {
            const data = await api("/api/academy/handbook/sections/" + encodeURIComponent(id));
            if (!dead && request === sectionRequest) renderSection(data.section);
          } catch (error) {
            if (!dead && request === sectionRequest) panel.innerHTML = '<p class="academy-status error">' + escapeHtml(error.message) + '</p>';
          }
        }

        function hasUnsavedText() {
          const form = panel.querySelector('[data-action="save"]');
          return form && (form.elements.title.value !== activeSection.title || form.elements.body.value !== activeSection.body);
        }

        tree.addEventListener("click", (event) => {
          const button = event.target.closest("[data-id]");
          if (!button || saving) return;
          if (hasUnsavedText() && !window.confirm("本节还有未保存的修改，离开后将丢失。是否继续？")) return;
          openSection(button.dataset.id);
        });

        panel.addEventListener("submit", async (event) => {
          const form = event.target;
          const action = form.dataset.action;
          if (!action) return;
          event.preventDefault();
          if (!canEdit || !activeSection || saving) return;
          const status = panel.querySelector('[role="status"]');
          if (action === "image" && hasUnsavedText()) {
            status.textContent = "请先保存正在编辑的正文。";
            return;
          }
          saving = true;
          const button = form.querySelector("button[type=submit]");
          button.disabled = true;
          status.className = "academy-status";
          status.textContent = "正在保存…";
          const id = activeSection.id;
          const path = "/api/academy/handbook/sections/" + encodeURIComponent(id);
          try {
            if (action === "branch") {
              await postJson("/api/academy/handbook/branches", { parentId: id, title: form.elements.title.value });
              form.reset();
              status.textContent = "下级章节已添加。";
            } else {
              const data = action === "image"
                ? await postForm(path + "/images", new FormData(form))
                : await postJson(path, { title: form.elements.title.value, body: form.elements.body.value });
              if (!dead) renderSection(data.section, action === "image" ? "插图已保存。" : "正文已保存。", true);
            }
            if (!dead) await loadTree();
          } catch (error) {
            status.textContent = error.message;
            status.className = "academy-status error";
          } finally {
            saving = false;
            button.disabled = false;
          }
        });

        const linkedSection = new URLSearchParams(window.location.search).get("section");
        loadTree().then(() => {
          if (!dead && linkedSection && !sectionRequest) openSection(linkedSection);
        });
        return () => {
          dead = true;
          unmount();
        };
      }
    };
  }

  window.XmModules = window.XmModules || {};
  const courses = coursesPage();
  window.XmModules["/academy"] = dashboardPage();
  window.XmModules["/academy/courses"] = courses;
  window.XmModules["/academy/exams"] = examsPage();
  window.XmModules["/academy/handbook"] = handbookPage();
})();
