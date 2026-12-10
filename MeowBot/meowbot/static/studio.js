"use strict";

const $ = id => document.getElementById(id);
const breeds = {
  tuxedo: "奶牛猫",
  ginger: "橘猫",
  silver: "银渐层",
  calico: "三花猫",
  blue: "蓝猫"
};
const voices = {
  observant: "安静的观察者",
  playful: "机灵的同桌",
  practical: "可靠的搭档"
};
const states = {
  digital: "电子原件",
  queued: "等待发送",
  sending: "发送中",
  submitted: "已送出",
  confirmed: "已确认出纸",
  unknown: "发送中断，请检查实物，避免重印",
  failed: "未能启动发送",
  expired: "已过发送时间"
};
let data,
  previous = "",
  first = true,
  pose = "idle",
  poseTimer,
  sleepTimer,
  toastTimer,
  pending = false,
  editor = null,
  editingProfile = false,
  refreshId = 0;
let retryTurn = null;
function elem(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function feedback(text) {
  $("feedback").textContent = text;
  $("feedback").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("feedback").hidden = true, 4800);
}
function safe(fn) {
  return async e => {
    try {
      await fn(e);
    } catch (error) {
      feedback(error.message || "请求未完成");
    }
  };
}
async function api(path, method = "GET", body) {
  const options = {
    method,
    headers: {
      "X-MeowBot": "studio"
    }
  };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const r = await fetch("/api/" + path, options);
  const value = await r.json();
  if (!r.ok) {
    const d = value.detail;
    throw new Error(Array.isArray(d) ? d.map(x => x.msg).join(" · ") : d || "请求失败");
  }
  return value;
}
function button(label, fn, cls = "quietbtn") {
  const b = elem("button", label, cls);
  b.type = "button";
  b.onclick = safe(fn);
  return b;
}
function page(id) {
  for (const el of document.querySelectorAll(".page")) el.hidden = el.id !== id;
  for (const b of document.querySelectorAll("nav button")) {
    if (b.dataset.page === id) b.setAttribute("aria-current", "page");else b.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => page(b.dataset.page));
function paint() {
  if (!data) return;
  const p = data.profile;
  $("cat-image").src = "/static/cats/" + p.breed + "-" + pose + ".webp";
  $("cat-image").alt = p.name + " · " + breeds[p.breed];
  $("cat-state").textContent = pending ? "正在琢磨怎么回你…" : {
    idle: "在桌边等你",
    greet: "向你抬了抬爪",
    stretch: "正伸一个长长的懒腰",
    sleep: "在工位打盹"
  }[pose];
}
function move(next, duration) {
  clearTimeout(poseTimer);
  clearTimeout(sleepTimer);
  pose = next;
  paint();
  if (duration) poseTimer = setTimeout(() => move("idle"), duration);
  if (next === "idle") sleepTimer = setTimeout(() => move("sleep"), 60000);
}
$("pet").onclick = () => move("greet", 2500);
$("pose").onclick = () => move("stretch", 3000);
function when(ts) {
  return new Date(ts * 1000).toLocaleString("zh-CN", {
    timeZone: data.profile.timezone,
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}
function empty(parent, text) {
  parent.append(elem("p", text, "empty"));
}
function showMessages() {
  const root = $("chat"),
    stick = root.scrollHeight - root.scrollTop - root.clientHeight < 48;
  root.replaceChildren();
  if (!data.messages.length) empty(root, "工位开着。打声招呼，或者留一句想让它记住的事。");
  for (const m of data.messages) {
    const row = elem("div", undefined, "msg " + m.role);
    row.append(elem("small", m.role === "user" ? "你" : data.profile.name), document.createTextNode(m.text));
    root.append(row);
  }
  if (stick || first) root.scrollTop = root.scrollHeight;
}
function draw() {
  const p = data.profile;
  $("cat-name").textContent = p.name;
  document.title = p.name + "的工位 · Dearbit.";
  $("breed-text").textContent = breeds[p.breed];
  $("voice-text").textContent = voices[p.voice];
  paint();
  $("mode").textContent = data.model.mode === "local" ? "本地基础模式" : "DeepSeek · " + data.model.model;
  $("device").textContent = (data.device.ready ? "已配置打印目标 " + data.device.target : "电子信匣模式 · 尚未绑定驱动") + "。串口：" + data.device.serial + "。" + Object.entries(data.workers).map(([k, v]) => k + "：" + v).join(" ");
  showMessages();
  const sr = $("suggestions");
  sr.replaceChildren();
  for (const s of data.suggestions) {
    const n = elem("div", undefined, "suggest");
    n.append(elem("p", (s.kind === "remember" ? "记下这条 · " : "添加提醒 · ") + s.text + (s.due ? " · " + when(Date.parse(s.due) / 1000) : "")));
    for (const [a, label] of [["accept", "同意"], ["dismiss", "略过"]]) n.append(button(label, async () => {
      await api("suggestions/" + s.id + "/" + a, "POST");
      await refresh();
    }, "little"));
    sr.append(n);
  }
  const rm = $("reminders");
  rm.replaceChildren();
  if (!data.reminders.length) empty(rm, "还没有待提醒的事。");
  for (const r of data.reminders) {
    const n = elem("li");
    n.append(elem("span", when(r.due) + " · " + r.text), button("取消", async () => {
      await api("reminders/" + r.id, "DELETE");
      await refresh();
    }, "little"));
    rm.append(n);
  }
  const mm = $("memories");
  mm.replaceChildren();
  if (!data.memories.length) empty(mm, "你点头留下的事，会记在这里。");
  for (const m of data.memories) {
    const n = elem("li"),
      a = elem("div", undefined, "actions");
    a.append(button("修改", () => edit("memory", m), "little"), button("忘记", async () => {
      if (!confirm("从长期记忆移除这条？")) return;
      await api("memories/" + m.id, "DELETE");
      await refresh();
    }, "little"));
    n.append(elem("span", m.text), a);
    mm.append(n);
  }
  const all = $("letter-list");
  all.replaceChildren();
  if (!data.letters.length) empty(all, "第一封信会放在这里。");
  for (const l of data.letters) {
    const n = elem("article", undefined, "letter"),
      f = elem("figure"),
      img = elem("img");
    img.src = "/api/letters/" + l.id + "/image";
    img.alt = l.title + " · 黑白小票";
    img.loading = "lazy";
    f.append(img);
    const a = elem("div", undefined, "actions"),
      download = elem("a", "存 PNG", "little");
    download.href = img.src;
    download.download = l.id + ".png";
    a.append(download);
    if (!l.state && data.device.ready) a.append(button("打印", async () => {
      await api("letters/" + l.id + "/print", "POST");
      await refresh();
    }));
    if (l.state === "unknown") a.append(button("纸已经出来了", async () => {
      await api("jobs/" + l.job + "/confirm", "POST", {attempt:l.attempt});
      await refresh();
    }));
    if (data.device.ready && ["confirmed", "submitted", "unknown", "failed", "expired"].includes(l.state)) a.append(button(["submitted","confirmed"].includes(l.state)?"没出纸？重新发送":l.state==="unknown"?"确认没出纸，重新发送":"重新发送", async () => {
      await api("jobs/" + l.job + "/retry", "POST", {attempt:l.attempt});
      await refresh();
    }));
    n.append(f, elem("strong", l.title), elem("small", when(l.created) + " · " + states[l.state || "digital"]));
    if (l.detail && l.state !== "submitted") n.append(elem("small", l.detail));
    n.append(a);
    all.append(n);
  }
  if (!editingProfile) {
    const form = $("profile-form");
    for (const [key, v] of Object.entries(p)) form.elements.namedItem(key).value = Array.isArray(v) ? v.join(", ") : v;
  }
  if (first) $("model-form").elements.model.value = data.model.model;
}
async function refresh() {
  const id = ++refreshId;
  const next = await api("state");
  if (id !== refreshId) return;
  const encoded = JSON.stringify(next);
  if (encoded !== previous) {
    data = next;
    draw();
    previous = encoded;
    first = false;
  }
}
async function turn(event, text) {
  if (pending) throw new Error("上一封还在写。");
  const sig = JSON.stringify([event, text]);
  if (!retryTurn || retryTurn.sig !== sig) retryTurn = {
    sig,
    id: crypto.randomUUID()
  };
  pending = true;
  $("send").disabled = true;
  paint();
  try {
    const r = await api("turn", "POST", {
      request_id: retryTurn.id,
      event,
      text
    });
    await refresh();
    retryTurn = null;
    if (r.letter) feedback(r.state === "queued" ? "小票已进入打印队列" : "新纸条已存进信匣");
    return r;
  } finally {
    pending = false;
    $("send").disabled = false;
    move("greet", 1800);
  }
}
$("composer").onsubmit = safe(async e => {
  e.preventDefault();
  const v = $("message").value.trim();
  if (v) {
    await turn("chat", v);
    $("message").value = "";
    $("chat").scrollTop = $("chat").scrollHeight;
  }
});
function edit(kind, m) {
  editor = {
    kind,
    m
  };
  $("editor").reset();
  const isDate = kind === "reminder";
  $("date-row").hidden = !isDate;
  $("edit-date").required = isDate;
  $("edit-value").required = kind !== "letter";
  $("edit-value").maxLength = kind === "letter" ? 1000 : 180;
  $("edit-title").textContent = kind === "letter" ? "写一张纸条" : kind === "memory" ? m ? "修改记忆" : "留下记忆" : "添加提醒";
  $("edit-value").placeholder = kind === "letter" ? "它可以自由发挥，也可以给它一个题目。" : "";
  $("edit-value").value = m?.text || "";
  $("edit-save").textContent = kind === "letter" ? "写给我" : "保存";
  $("dialog").showModal();
  $("edit-value").focus();
}
$("new-letter").onclick = $("also-letter").onclick = () => edit("letter");
$("add-memory").onclick = () => edit("memory");
$("new-reminder").onclick = () => edit("reminder");
$("close-dialog").onclick = () => $("dialog").close();
$("editor").onsubmit = safe(async e => {
  e.preventDefault();
  const {
      kind,
      m
    } = editor,
    v = $("edit-value").value.trim(),
    b = $("edit-save");
  b.disabled = true;
  try {
    if (kind === "letter") {
      await turn("letter", v);
      page("letters");
    } else if (kind === "reminder") {
      await api("reminders", "POST", {
        text: v,
        due: new Date($("edit-date").value).toISOString()
      });
    } else await api("memories" + (m ? "/" + m.id : ""), m ? "PUT" : "POST", {
      text: v
    });
    $("dialog").close();
    await refresh();
  } finally {
    b.disabled = false;
  }
});
$("profile-form").oninput = () => {
  editingProfile = true;
};
$("profile-form").onsubmit = safe(async e => {
  e.preventDefault();
  const p = Object.fromEntries(new FormData(e.target));
  p.paper_limit = Number(p.paper_limit);
  for (const k of ["chat_times", "paper_times"]) p[k] = p[k].split(/[,，\s]+/).filter(Boolean);
  await api("profile", "PUT", p);
  editingProfile = false;
  await refresh();
  feedback("相处设置已保存");
});
$("model-form").onsubmit = safe(async e => {
  e.preventDefault();
  await api("model", "PUT", Object.fromEntries(new FormData(e.target)));
  e.target.elements.key.value = "";
  await refresh();
  feedback("密钥已载入，本次对话将调用该模型");
});
$("local-mode").onclick = safe(async () => {
  await api("model", "PUT", {
    key: "",
    model: $("model-form").elements.model.value
  });
  $("model-form").elements.key.value = "";
  await refresh();
  feedback("已切回本地基础模式");
});
safe(async () => {
  await refresh();
  move("idle");
})();
setInterval(() => {
  if (!document.hidden && !pending && !$("dialog").open) refresh().catch(() => {
    $("mode").textContent = "正在重连工位";
    previous = "";
  });
}, 3200);


$("mail-select").onclick = () => $("mail-file").click();
$("mail-file").onchange = safe(async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 24 * 1024) throw new Error("请选择不超过 24 KiB 的纯文本 EML 邮件");
  const response = await fetch("/api/import/mail", {
    method: "POST", headers: {"X-MeowBot":"studio","Content-Type":"application/octet-stream"},
    body: await file.arrayBuffer()
  });
  if (!response.ok) throw new Error((await response.json()).detail || "读不到这封邮件");
  await refresh();
  feedback("邮件摘录已存入信匣");
});
