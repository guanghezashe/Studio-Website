(function () {
  "use strict";

  var STORAGE_KEY = "guangheProjectsDraftV2";
  var state = {
    projects: [],
    selected: 0,
    dirty: false,
    serverReady: false,
    busy: false,
    posterPreview: "",
    mediaPreview: "",
    sections: [],
    sectionPreviews: {}
  };

  function $(selector) {
    return document.querySelector(selector);
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (key) {
      if (key === "class") node.className = attrs[key];
      else if (key === "text") node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    return node;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function readInitialProjects() {
    try {
      var draft = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (Array.isArray(draft) && draft.length) return draft;
    } catch (error) {
      console.warn("草稿读取失败。", error);
    }
    return Array.isArray(window.allProjects) ? clone(window.allProjects) : [];
  }

  function setStatus(message) {
    $("#adminStatus").textContent = message || "";
  }

  function setDirty(dirty) {
    state.dirty = dirty;
    $("#draftState").textContent = dirty ? "有未保存修改" : "已同步";
  }

  function normalizeTags(value) {
    return String(value || "")
      .split(/[,，、]/)
      .map(function (tag) { return tag.trim(); })
      .filter(Boolean);
  }

  function safeFileName(file) {
    var raw = file && file.name ? file.name : "asset";
    return raw.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-");
  }

  function uploadPath(file) {
    var folder = slugify($("#titleInput") && $("#titleInput").value) || "未分类作品";
    return "projects/uploads/" + folder + "/" + safeFileName(file);
  }

  function setBusy(busy) {
    state.busy = busy;
    ["#saveWebsiteBtn", "#saveWebsiteToolbarBtn", "#buildDeployBtn"].forEach(function (selector) {
      var button = $(selector);
      if (button) button.disabled = busy || !state.serverReady;
    });
  }

  async function requestJson(url, options) {
    var response = await fetch(url, options || {});
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || ("请求失败（" + response.status + "）"));
    return data;
  }

  async function uploadAsset(file) {
    if (!state.serverReady) throw new Error("本地文件服务未连接，请使用 npm run dev 打开后台");
    var title = $("#titleInput").value.trim() || "未分类作品";
    var folder = slugify(title) || "未分类作品";
    var query = new URLSearchParams({ project: folder, filename: safeFileName(file) });
    return requestJson("/__studio/upload?" + query.toString(), {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file
    });
  }

  function slugify(value) {
    var text = String(value || "").trim().toLowerCase();
    if (!text) return "";
    return text
      .replace(/\s+/g, "-")
      .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/-+/g, "-");
  }

  function currentProject() {
    return state.projects[state.selected] || null;
  }

  function blankProject() {
    return {
      title: "新作品",
      cat: "video",
      workType: "animation",
      tags: ["视频"],
      desc: "",
      poster: "",
      video: "",
      h: 420,
      detail: {
        date: "",
        role: "",
        gallery: [],
        sections: [],
        desc: "",
        client: ""
      }
    };
  }

  function inferWorkType(project) {
    if (["animation", "selling-point", "still"].indexOf(project.workType) >= 0) return project.workType;
    if (!project.video) return "still";
    var text = [project.title, project.desc].concat(project.tags || []).join(" ");
    return /面料|防水|透气|透湿|凉感|蓄热|抗菌|吸湿|排汗|无氨|三防|蛋白丝|冰盾|通风|防撞|拆解|编织|材质|科技/.test(text)
      ? "selling-point"
      : "animation";
  }

  function projectMatches(project, query) {
    if (!query) return true;
    var detail = project.detail || {};
    var haystack = [
      project.title,
      project.desc,
      (project.tags || []).join(" "),
      detail.client,
      detail.role,
      detail.desc
    ].join(" ").toLowerCase();
    return haystack.indexOf(query.toLowerCase()) >= 0;
  }

  function normalizeSections(sections) {
    if (!Array.isArray(sections)) return [];
    return sections.map(function (section) {
      if (!section || typeof section !== "object") return null;
      if (section.type === "text") {
        return {
          type: "text",
          heading: section.heading || "",
          body: section.body || ""
        };
      }
      if (section.type === "image" || section.type === "gif") {
        return {
          type: section.type,
          src: section.src || "",
          alt: section.alt || "",
          caption: section.caption || ""
        };
      }
      if (section.type === "grid") {
        var items = Array.isArray(section.items) ? section.items.slice(0, 2) : [];
        while (items.length < 2) items.push({});
        return {
          type: "grid",
          items: items.map(function (item) {
            return {
              src: item.src || "",
              alt: item.alt || "",
              caption: item.caption || ""
            };
          })
        };
      }
      return null;
    }).filter(Boolean);
  }

  function blankSection(type) {
    if (type === "text") return { type: "text", heading: "", body: "" };
    if (type === "grid") {
      return {
        type: "grid",
        items: [
          { src: "", alt: "", caption: "" },
          { src: "", alt: "", caption: "" }
        ]
      };
    }
    return { type: "image", src: "", alt: "", caption: "" };
  }

  function cleanSection(section) {
    if (!section || !section.type) return null;
    if (section.type === "text") {
      var heading = String(section.heading || "").trim();
      var body = String(section.body || "").trim();
      if (!heading && !body) return null;
      return { type: "text", heading: heading, body: body };
    }
    if (section.type === "image" || section.type === "gif") {
      var src = String(section.src || "").trim();
      if (!src) return null;
      return {
        type: section.type,
        src: src,
        alt: String(section.alt || "").trim(),
        caption: String(section.caption || "").trim()
      };
    }
    if (section.type === "grid") {
      var items = (section.items || []).map(function (item) {
        return {
          src: String(item.src || "").trim(),
          alt: String(item.alt || "").trim(),
          caption: String(item.caption || "").trim()
        };
      }).filter(function (item) {
        return item.src;
      }).slice(0, 2);
      if (!items.length) return null;
      return { type: "grid", items: items };
    }
    return null;
  }

  function renderList() {
    var list = $("#projectList");
    var query = $("#projectSearch").value.trim();
    list.textContent = "";
    $("#projectCount").textContent = String(state.projects.length);

    state.projects.forEach(function (project, index) {
      if (!projectMatches(project, query)) return;
      var row = el("button", {
        class: "project-row" + (index === state.selected ? " active" : ""),
        type: "button"
      });
      if (project.poster) {
        row.appendChild(el("img", { src: project.poster, alt: "" }));
      } else {
        row.appendChild(el("span", { class: "row-fallback", text: project.icon || "作品" }));
      }
      var copy = el("span");
      copy.appendChild(el("strong", { text: project.title || "未命名作品" }));
      copy.appendChild(el("span", { text: (project.tags || []).join(" · ") || project.cat || "未分类" }));
      row.appendChild(copy);
      row.addEventListener("click", function () {
        state.selected = index;
        state.posterPreview = "";
        state.mediaPreview = "";
        fillForm(project);
        renderAll();
      });
      list.appendChild(row);
    });
  }

  function fillForm(project) {
    var detail = project.detail || {};
    $("#editorTitle").textContent = project.title || "新建作品";
    $("#titleInput").value = project.title || "";
    $("#catInput").value = project.cat || "video";
    $("#workTypeInput").value = inferWorkType(project);
    $("#tagsInput").value = (project.tags || []).join(", ");
    $("#dateInput").value = detail.date || "";
    $("#clientInput").value = detail.client || "";
    $("#roleInput").value = detail.role || "";
    $("#descInput").value = project.desc || "";
    $("#detailDescInput").value = detail.desc || "";
    $("#posterInput").value = project.poster || "";
    $("#videoInput").value = project.video || "";
    $("#iconInput").value = project.icon || "";
    $("#bgInput").value = project.bg || "";
    state.sections = normalizeSections(detail.sections);
    state.sectionPreviews = {};
    renderSectionsEditor();
    renderPreview();
  }

  function collectForm() {
    var existing = currentProject() || blankProject();
    var detail = existing.detail || {};
    var title = $("#titleInput").value.trim() || "未命名作品";
    var sections = normalizeSections(state.sections).map(cleanSection).filter(Boolean);
    return {
      h: existing.h || 420,
      tags: normalizeTags($("#tagsInput").value),
      cat: $("#catInput").value,
      workType: $("#workTypeInput").value,
      desc: $("#descInput").value.trim(),
      detail: {
        date: $("#dateInput").value.trim(),
        role: $("#roleInput").value.trim(),
        gallery: detail.gallery || [],
        sections: sections,
        desc: $("#detailDescInput").value.trim(),
        client: $("#clientInput").value.trim()
      },
      slug: slugify(title),
      title: title,
      poster: $("#posterInput").value.trim(),
      video: $("#videoInput").value.trim(),
      icon: $("#iconInput").value.trim(),
      bg: $("#bgInput").value.trim()
    };
  }

  function cleanProject(project) {
    var output = clone(project);
    if (!output.poster) delete output.poster;
    if (!output.video) delete output.video;
    if (!output.icon) delete output.icon;
    if (!output.bg) delete output.bg;
    if (!Array.isArray(output.tags)) output.tags = [];
    if (!output.tags.length) output.tags = [categoryLabel(output.cat)];
    if (!output.slug) output.slug = slugify(output.title);
    if (output.detail) {
      output.detail.sections = normalizeSections(output.detail.sections).map(cleanSection).filter(Boolean);
      if (!output.detail.sections.length) delete output.detail.sections;
      if (Array.isArray(output.detail.gallery) && !output.detail.gallery.length) delete output.detail.gallery;
    }
    return output;
  }

  function categoryLabel(cat) {
    return {
      video: "视频",
      brand: "品牌",
      web: "网站",
      app: "应用",
      ai: "AI"
    }[cat] || "作品";
  }

  function renderPosterPreview() {
    var wrap = $("#posterPreview");
    var project = collectForm();
    var src = state.posterPreview || project.poster;
    wrap.textContent = "";
    if (src) {
      wrap.appendChild(el("img", { src: src, alt: project.title + " 封面预览" }));
    } else {
      wrap.appendChild(el("div", { class: "empty-preview", text: "暂无封面" }));
    }
  }

  function setSectionDirty(message) {
    setDirty(true);
    renderPreview();
    if (message) setStatus(message);
  }

  function makeTextInput(labelText, value, onInput) {
    var label = el("label", { text: labelText });
    var input = el("input", { type: "text" });
    input.value = value || "";
    input.addEventListener("input", function () {
      onInput(input.value);
      setSectionDirty();
    });
    label.appendChild(input);
    return label;
  }

  function makeTextarea(labelText, value, onInput) {
    var label = el("label", { text: labelText });
    var textarea = el("textarea", { rows: "4" });
    textarea.value = value || "";
    textarea.addEventListener("input", function () {
      onInput(textarea.value);
      setSectionDirty();
    });
    label.appendChild(textarea);
    return label;
  }

  function makeSectionFileButton(index, itemIndex, onPath) {
    var label = el("label", { class: "btn btn-secondary file-button", text: "选择图片/GIF" });
    var input = el("input", { type: "file", accept: "image/*,.gif" });
    input.addEventListener("change", async function (event) {
      var file = event.target.files[0];
      if (!file) return;
      var key = itemIndex === null ? String(index) : index + "-" + itemIndex;
      state.sectionPreviews[key] = URL.createObjectURL(file);
      renderSectionsEditor();
      renderPreview();
      setStatus("正在归档详情素材…");
      try {
        var result = await uploadAsset(file);
        onPath(result.path);
        state.sectionPreviews[key] = result.path;
        renderSectionsEditor();
        renderPreview();
        setDirty(true);
        setStatus("详情素材已归档到 " + result.path);
      } catch (error) {
        setStatus("详情素材保存失败：" + error.message);
      }
    });
    label.appendChild(input);
    return label;
  }

  function sectionPreviewNode(index, itemIndex, src, alt) {
    var key = itemIndex === null ? String(index) : index + "-" + itemIndex;
    var previewSrc = state.sectionPreviews[key] || src;
    var wrap = el("div", { class: "section-media-preview" });
    if (previewSrc) {
      wrap.appendChild(el("img", { src: previewSrc, alt: alt || "详情素材预览" }));
    } else {
      wrap.appendChild(el("span", { text: "暂无素材" }));
    }
    return wrap;
  }

  function renderSectionsEditor() {
    var list = $("#detailSectionList");
    if (!list) return;
    list.textContent = "";
    if (!state.sections.length) {
      list.appendChild(el("p", {
        class: "empty-sections",
        text: "还没有详情模块。可以先添加一段项目说明，再添加静帧或 GIF。"
      }));
      return;
    }

    state.sections.forEach(function (section, index) {
      var row = el("article", { class: "detail-section-row", "data-section-index": String(index) });
      var head = el("div", { class: "section-row-head" });
      var title = {
        text: "文字模块",
        image: "图片/GIF 模块",
        gif: "图片/GIF 模块",
        grid: "双列图片模块"
      }[section.type] || "详情模块";
      head.appendChild(el("strong", { text: (index + 1) + ". " + title }));

      var actions = el("div", { class: "section-row-actions" });
      [
        ["上移", function () {
          if (index <= 0) return;
          var item = state.sections.splice(index, 1)[0];
          state.sections.splice(index - 1, 0, item);
          renderSectionsEditor();
          setSectionDirty("模块已上移。");
        }],
        ["下移", function () {
          if (index >= state.sections.length - 1) return;
          var item = state.sections.splice(index, 1)[0];
          state.sections.splice(index + 1, 0, item);
          renderSectionsEditor();
          setSectionDirty("模块已下移。");
        }],
        ["删除", function () {
          state.sections.splice(index, 1);
          renderSectionsEditor();
          setSectionDirty("模块已删除。");
        }]
      ].forEach(function (pair) {
        var button = el("button", { class: "mini-action", type: "button", text: pair[0] });
        button.addEventListener("click", pair[1]);
        actions.appendChild(button);
      });
      head.appendChild(actions);
      row.appendChild(head);

      if (section.type === "text") {
        row.appendChild(makeTextInput("小标题", section.heading, function (value) {
          state.sections[index].heading = value;
        }));
        row.appendChild(makeTextarea("正文", section.body, function (value) {
          state.sections[index].body = value;
        }));
      } else if (section.type === "grid") {
        var grid = el("div", { class: "section-grid-editor" });
        section.items.forEach(function (item, itemIndex) {
          var cell = el("div", { class: "section-grid-cell" });
          cell.appendChild(sectionPreviewNode(index, itemIndex, item.src, item.alt));
          cell.appendChild(makeSectionFileButton(index, itemIndex, function (path) {
            state.sections[index].items[itemIndex].src = path;
          }));
          cell.appendChild(makeTextInput("图片路径", item.src, function (value) {
            state.sections[index].items[itemIndex].src = value;
          }));
          cell.appendChild(makeTextInput("替代文本", item.alt, function (value) {
            state.sections[index].items[itemIndex].alt = value;
          }));
          cell.appendChild(makeTextInput("说明", item.caption, function (value) {
            state.sections[index].items[itemIndex].caption = value;
          }));
          grid.appendChild(cell);
        });
        row.appendChild(grid);
      } else {
        row.appendChild(sectionPreviewNode(index, null, section.src, section.alt));
        row.appendChild(makeSectionFileButton(index, null, function (path) {
          state.sections[index].src = path;
          state.sections[index].type = /\.gif(\?|$)/i.test(path) ? "gif" : "image";
        }));
        row.appendChild(makeTextInput("图片/GIF 路径", section.src, function (value) {
          state.sections[index].src = value;
          state.sections[index].type = /\.gif(\?|$)/i.test(value) ? "gif" : "image";
        }));
        row.appendChild(makeTextInput("替代文本", section.alt, function (value) {
          state.sections[index].alt = value;
        }));
        row.appendChild(makeTextInput("说明", section.caption, function (value) {
          state.sections[index].caption = value;
        }));
      }
      list.appendChild(row);
    });
  }

  function renderPreview() {
    renderPosterPreview();
    var project = collectForm();
    var card = $("#adminPreview");
    card.textContent = "";
    var src = state.posterPreview || project.poster;
    if (src) {
      card.appendChild(el("img", { src: src, alt: project.title + " 预览" }));
    } else {
      card.appendChild(el("div", {
        class: "preview-fallback",
        text: project.icon || "作品",
        style: "background:" + (project.bg || "linear-gradient(135deg, #101010, #2f2f2f)")
      }));
    }
    var copy = el("div", { class: "preview-copy" });
    copy.appendChild(el("h3", { text: project.title }));
    copy.appendChild(el("p", { text: project.desc || (project.tags || []).join(" · ") }));
    card.appendChild(copy);

    var detailPreview = el("div", { class: "detail-preview" });
    detailPreview.appendChild(el("span", { text: "详情页预览" }));
    detailPreview.appendChild(el("strong", { text: project.title }));
    detailPreview.appendChild(el("p", { text: (project.detail && project.detail.desc) || "暂无详情描述" }));
    detailPreview.appendChild(el("small", {
      text: "图文模块：" + ((project.detail && project.detail.sections && project.detail.sections.length) || 0) + " 个"
    }));
    card.appendChild(detailPreview);
  }

  function renderAll() {
    renderList();
    renderPreview();
    $("#projectCount").textContent = String(state.projects.length);
  }

  function saveCurrentToList() {
    var project = cleanProject(collectForm());
    state.projects[state.selected] = project;
    fillForm(project);
    renderAll();
    setDirty(true);
    setStatus("已保存到当前列表；需要发布时请点击“保存到网站”。");
  }

  function saveDraft() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.projects));
    setDirty(false);
    setStatus("本机草稿已保存。刷新作品页即可预览。");
  }

  function websiteProjects() {
    return state.projects.map(cleanProject);
  }

  async function persistWebsite() {
    saveCurrentToList();
    var projects = websiteProjects();
    var result = await requestJson("/__studio/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(projects)
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    setDirty(false);
    return result;
  }

  async function saveWebsiteData() {
    if (!state.serverReady || state.busy) return;
    setBusy(true);
    setStatus("正在写入网站作品数据…");
    try {
      var result = await persistWebsite();
      setStatus("已写入网站数据，共 " + result.count + " 个作品。刷新作品页即可查看。");
    } catch (error) {
      setStatus("保存失败：" + error.message);
    } finally {
      setBusy(false);
    }
  }

  async function buildDeployFolder() {
    if (!state.serverReady || state.busy) return;
    setBusy(true);
    setStatus("正在保存数据并生成部署文件夹，请稍候…");
    try {
      await persistWebsite();
      var result = await requestJson("/__studio/build", { method: "POST" });
      setStatus("完成：" + result.message + "。请上传项目根目录中的 dist 文件夹。");
    } catch (error) {
      setStatus("生成失败：" + error.message);
    } finally {
      setBusy(false);
    }
  }

  async function checkLocalApi() {
    var indicator = $("#localApiState");
    try {
      var result = await requestJson("/__studio/status");
      state.serverReady = Boolean(result.ready);
      indicator.textContent = "本地文件服务已连接 · 素材目录：" + result.uploadFolder + " · 部署目录：" + result.deployFolder;
      indicator.classList.add("is-ready");
    } catch (error) {
      state.serverReady = false;
      indicator.textContent = "本地文件服务未连接。请通过 npm run dev 启动后再管理作品。";
      indicator.classList.remove("is-ready");
    }
    setBusy(false);
  }

  function clearDraft() {
    localStorage.removeItem(STORAGE_KEY);
    state.projects = Array.isArray(window.allProjects) ? clone(window.allProjects) : [];
    state.selected = 0;
    fillForm(currentProject() || blankProject());
    setDirty(false);
    renderAll();
    setStatus("已清除本机草稿，并恢复 data.js 内容。");
  }

  function download(filename, content, type) {
    var blob = new Blob([content], { type: type || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = el("a", { href: url, download: filename });
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function exportDataJs() {
    var code = "var allProjects = " + JSON.stringify(state.projects.map(cleanProject), null, 2) + ";\n";
    download("data.js", code, "application/javascript;charset=utf-8");
    setStatus("已导出 data.js。把它替换到 projects/data.js 即可上线。");
  }

  function exportJson() {
    download("projects.json", JSON.stringify(state.projects.map(cleanProject), null, 2), "application/json;charset=utf-8");
    setStatus("已导出 JSON。");
  }

  function importJson(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || "[]"));
        if (!Array.isArray(data)) throw new Error("JSON 必须是作品数组。");
        state.projects = data;
        state.selected = 0;
        state.posterPreview = "";
        state.mediaPreview = "";
        fillForm(currentProject() || blankProject());
        setDirty(true);
        renderAll();
        setStatus("JSON 已导入。");
      } catch (error) {
        setStatus("导入失败：" + error.message);
      }
    };
    reader.readAsText(file, "utf-8");
  }

  async function handlePosterFile(file) {
    if (!file) return;
    state.posterPreview = URL.createObjectURL(file);
    renderPreview();
    setStatus("正在归档封面…");
    try {
      var result = await uploadAsset(file);
      $("#posterInput").value = result.path;
      state.posterPreview = result.path;
      renderPreview();
      setDirty(true);
      setStatus("封面已归档到 " + result.path);
    } catch (error) {
      setStatus("封面保存失败：" + error.message);
    }
  }

  async function handleMediaFile(file) {
    if (!file) return;
    if (file.type.indexOf("image/") === 0) return handlePosterFile(file);
    setStatus("正在归档内容文件…较大的视频可能需要一些时间。");
    try {
      var result = await uploadAsset(file);
      if (file.type.indexOf("video/") === 0) {
        $("#videoInput").value = result.path;
        $("#catInput").value = "video";
        if (!$("#tagsInput").value.trim()) $("#tagsInput").value = "视频";
      }
      setDirty(true);
      renderPreview();
      setStatus("内容文件已归档到 " + result.path);
    } catch (error) {
      setStatus("内容文件保存失败：" + error.message);
    }
  }

  function bindEvents() {
    $("#projectForm").addEventListener("submit", function (event) {
      event.preventDefault();
      saveCurrentToList();
    });

    [
      "#titleInput", "#catInput", "#workTypeInput", "#tagsInput", "#dateInput", "#clientInput",
      "#roleInput", "#descInput", "#detailDescInput", "#posterInput",
      "#videoInput", "#iconInput", "#bgInput"
    ].forEach(function (selector) {
      $(selector).addEventListener("input", function () {
        renderPreview();
        setDirty(true);
      });
    });

    $("#projectSearch").addEventListener("input", renderList);
    $("#posterFileInput").addEventListener("change", function (event) {
      handlePosterFile(event.target.files[0]);
    });
    $("#mediaFileInput").addEventListener("change", function (event) {
      handleMediaFile(event.target.files[0]);
    });
    $("#addTextSectionBtn").addEventListener("click", function () {
      state.sections.push(blankSection("text"));
      renderSectionsEditor();
      setSectionDirty("已添加文字模块。");
    });
    $("#addImageSectionBtn").addEventListener("click", function () {
      state.sections.push(blankSection("image"));
      renderSectionsEditor();
      setSectionDirty("已添加图片/GIF 模块。");
    });
    $("#addGridSectionBtn").addEventListener("click", function () {
      state.sections.push(blankSection("grid"));
      renderSectionsEditor();
      setSectionDirty("已添加双列图片模块。");
    });
    $("#newProjectBtn").addEventListener("click", function () {
      state.projects.unshift(blankProject());
      state.selected = 0;
      state.posterPreview = "";
      state.sectionPreviews = {};
      fillForm(currentProject());
      setDirty(true);
      renderAll();
      setStatus("已创建新作品。");
    });
    $("#duplicateBtn").addEventListener("click", function () {
      var copy = clone(currentProject() || blankProject());
      copy.title = copy.title + " 副本";
      copy.slug = slugify(copy.title);
      state.projects.splice(state.selected + 1, 0, copy);
      state.selected += 1;
      fillForm(copy);
      setDirty(true);
      renderAll();
      setStatus("已复制作品。");
    });
    $("#deleteBtn").addEventListener("click", function () {
      if (!state.projects.length) return;
      var title = currentProject().title || "当前作品";
      if (!confirm("确定删除「" + title + "」吗？")) return;
      state.projects.splice(state.selected, 1);
      state.selected = Math.max(0, state.selected - 1);
      if (!state.projects.length) state.projects.push(blankProject());
      fillForm(currentProject());
      setDirty(true);
      renderAll();
      setStatus("已删除作品。");
    });
    $("#saveDraftBtn").addEventListener("click", function () {
      saveCurrentToList();
      saveDraft();
    });
    $("#saveWebsiteBtn").addEventListener("click", saveWebsiteData);
    $("#saveWebsiteToolbarBtn").addEventListener("click", saveWebsiteData);
    $("#buildDeployBtn").addEventListener("click", buildDeployFolder);
    $("#clearDraftBtn").addEventListener("click", function () {
      if (confirm("确定清除本机草稿吗？")) clearDraft();
    });
    $("#exportDataBtn").addEventListener("click", function () {
      saveCurrentToList();
      exportDataJs();
    });
    $("#exportJsonBtn").addEventListener("click", function () {
      saveCurrentToList();
      exportJson();
    });
    $("#importJsonInput").addEventListener("change", function (event) {
      importJson(event.target.files[0]);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    state.projects = readInitialProjects();
    if (!state.projects.length) state.projects.push(blankProject());
    fillForm(currentProject());
    bindEvents();
    renderAll();
    setDirty(false);
    checkLocalApi();
  });
})();
