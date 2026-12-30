firebase.initializeApp(RADAR_CONFIG.firebase);
const db = firebase.firestore();

const AUTODJ_RTDB_URL = "https://site-radar-fm-default-rtdb.firebaseio.com";
const R2_SIGN_ENDPOINT = "/api/upload-r2";
const ADMIN_UPLOAD_TOKEN = "";

let autodjAudioPicker = null;
let autodjListenersAttached = false;

function getAutodjDb() {
  try {
    return firebase.database(firebase.app(), AUTODJ_RTDB_URL);
  } catch (_) {
    return firebase.database();
  }
}

let presenceTimerId = null;

const WEEKDAYS_META = [
  { key: "seg", label: "Seg" },
  { key: "ter", label: "Ter" },
  { key: "qua", label: "Qua" },
  { key: "qui", label: "Qui" },
  { key: "sex", label: "Sex" },
  { key: "sab", label: "Sáb" },
  { key: "dom", label: "Dom" }
];

const TAB_COLLECTIONS_MAP = {
  overview: ["news", "track_votes", "site_visits_daily", "site_presence"],
  votes: ["track_votes"],
  banners: ["banners"],
  promos: ["promos"],
  news: ["news", "news_tags"],
  artists: ["artists"],
  launch: ["launch"],
  topHits: ["topHits"],
  schedule: ["schedule"],
  autodj: [],
  feed: ["feed"],
  listeners: ["listeners"],
  settings: []
};

const activeUnsubs = new Map();

const adminState = {
  tab: "overview",
  tabFilter: "all",
  settings: { ...RADAR_CONFIG.defaultSettings },
  banners: [],
  promos: [],
  news: [],
  newsTags: [],
  artists: [],
  launch: { ...DEFAULT_CONTENT.launch },
  topHits: [],
  schedule: [],
  feed: [],
  listeners: [],
  trackVotes: [],
  dailyVisits: {},
  presenceSessions: [],
  onlineCount: 0,
  uploadTargetInputId: null,
  isUploadingImage: false,
  autodjConfig: { vinheta_a_cada_n_musicas: 2, usar_vinheta_antes_do_pedido: true, uploadEndpoint: "" },
  autodjBlocks: [],
  autodjTracks: [],
  autodjJingles: [],
  autodjNowPlaying: null,
  autodjQueue: [],
  autodjListeners: [],
  autodjSearch: "",
  autodjUploadTarget: null
};

function escapeAttr(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtml(val) {
  return escapeAttr(val);
}

function getAutodjTrackTitle(track) {
  return String(track?.titulo || track?.title || track?.nome || track?.id || "Sem título").trim();
}

function getAutodjTrackArtist(track) {
  return String(track?.artista || track?.artist || "Radar FM").trim();
}

function getAutodjTrackCategory(track) {
  return String(track?.categoria || track?.genre || "hits").trim();
}

function getAutodjTrackDuration(track) {
  return Number(track?.duracao ?? track?.duration ?? 180) || 180;
}

function slugAutodjId(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 80);
}

function setAutodjProgress(visible, label = "", pct = 0) {
  const wrap = document.getElementById("uploadProgressWrap");
  const bar = document.getElementById("uploadProgressBar");
  const pctEl = document.getElementById("uploadPercentText");
  const statusEl = document.getElementById("uploadStatusText");
  if (!wrap) return;
  wrap.classList.toggle("active", Boolean(visible));
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  if (bar) bar.style.width = `${clamped}%`;
  if (pctEl) pctEl.textContent = `${clamped}%`;
  if (statusEl && label) statusEl.textContent = label;
}

function syncAutodjWorkspaceVisibility() {
  const isAutodj = adminState.tab === "autodj";
  const kpi = document.getElementById("autodjKpiGrid");
  const summary = document.getElementById("listaOuvintesResumo");
  const workspace = document.getElementById("autodjWorkspace");

  const setDisp = (el, val) => {
    if (!el) return;
    if (isAutodj) el.style.setProperty("display", val, "important");
    else el.style.setProperty("display", "none", "important");
  };

  setDisp(kpi, "grid");
  setDisp(summary, "block");
  setDisp(workspace, "grid");
}

function updateAutodjWorkspaceDom() {
  const totalEl = document.getElementById("metricTotalMusicas");
  const listenersEl = document.getElementById("metricOuvintes");
  const nowEl = document.getElementById("metricNoAr");
  const queueEl = document.getElementById("metricFila");
  const summaryEl = document.getElementById("listaOuvintesResumo");
  const tbody = document.getElementById("tabelaMusicasBody");
  const jinglesTbody = document.getElementById("tabelaVinhetasBody");

  if (totalEl) totalEl.textContent = String(adminState.autodjTracks.length);
  if (listenersEl) listenersEl.textContent = String(adminState.autodjListeners.length);
  if (queueEl) queueEl.textContent = String(adminState.autodjQueue.length);

  const np = adminState.autodjNowPlaying;
  if (nowEl) {
    const npTitle = np ? getAutodjTrackTitle(np) : "";
    const npArtist = np ? getAutodjTrackArtist(np) : "";
    nowEl.textContent = npTitle ? `${npArtist} - ${npTitle}` : "Offline";
  }

  if (summaryEl) {
    if (!adminState.autodjListeners.length) {
      summaryEl.textContent = "Nenhum ouvinte conectado no AutoDJ no momento.";
    } else {
      const detalhes = adminState.autodjListeners.slice(0, 8).map((l, idx) => {
        const local = [l.cidade || l.city, l.estado || l.region || l.pais || l.country].filter(Boolean).join(", ");
        const info = local || l.dispositivo || l.deviceType || l.os || "Online";
        return `#${idx + 1} ${info}`;
      });
      summaryEl.textContent = `Ouvintes ao vivo: ${detalhes.join(" · ")}`;
    }
  }

  if (tbody) {
    if (!adminState.autodjTracks.length) {
      tbody.innerHTML = `<tr><td colspan="3" style="color:var(--muted)">Nenhuma música na biblioteca.</td></tr>`;
    } else {
      const sorted = adminState.autodjTracks
        .slice()
        .sort((a, b) => getAutodjTrackTitle(a).localeCompare(getAutodjTrackTitle(b), "pt-BR"));

      tbody.innerHTML = sorted.map(t => {
        const title = getAutodjTrackTitle(t);
        const artist = getAutodjTrackArtist(t);
        const cat = getAutodjTrackCategory(t);
        const dur = getAutodjTrackDuration(t);
        return `
          <tr>
            <td>
              <strong>${escapeHtml(title)}</strong><br>
              <small style="color:var(--muted)">${escapeHtml(artist)} · ${dur}s</small>
            </td>
            <td><span class="badge-pill">${escapeHtml(cat)}</span></td>
            <td style="white-space:nowrap">
              <button type="button" class="btn-secondary" onclick="pushTrackToLive('${escapeAttr(t.id)}')">No Ar</button>
              <button type="button" class="btn-danger" onclick="deleteAutodjNode('autodj/biblioteca/${escapeAttr(t.id)}')">X</button>
            </td>
          </tr>
        `;
      }).join("");
    }
  }

  if (jinglesTbody) {
    if (!adminState.autodjJingles.length) {
      jinglesTbody.innerHTML = `<tr><td colspan="3" style="color:var(--muted)">Sem vinhetas.</td></tr>`;
    } else {
      jinglesTbody.innerHTML = adminState.autodjJingles.map(j => `
        <tr>
          <td><strong>${escapeHtml(getAutodjTrackTitle(j))}</strong></td>
          <td><span class="badge-pill">${escapeHtml(j.tipo || "geral")}</span></td>
          <td><button type="button" class="btn-danger" onclick="deleteAutodjNode('autodj/vinhetas/${escapeAttr(j.id)}')">X</button></td>
        </tr>
      `).join("");
    }
  }
}

async function skipAutodjTrack(insertJingleFirst = false) {
  const rdb = getAutodjDb();
  const queue = adminState.autodjQueue.slice();
  const lib = adminState.autodjTracks.filter(t => t.active !== false && t.url);
  if (!lib.length && !queue.length) {
    notify("Nenhuma música disponível na fila ou biblioteca.");
    return;
  }

  const countSinceJingle = Number(adminState.autodjNowPlaying?.musicasDesdeUltimaVinheta || 0) + 1;
  const everyN = Math.max(1, Number(adminState.autodjConfig?.vinheta_a_cada_n_musicas || 2));
  const jingles = adminState.autodjJingles.filter(j => j.url);

  if ((insertJingleFirst || countSinceJingle >= everyN) && jingles.length) {
    const jingle = jingles[Math.floor(Math.random() * jingles.length)];
    await rdb.ref("autodj/estado_atual").set({
      tipo: "vinheta",
      id: jingle.id,
      titulo: getAutodjTrackTitle(jingle),
      artista: "Radar FM 87.9",
      url: jingle.url,
      duracao: Number(jingle.duracao || 7),
      iniciadoEm: Date.now(),
      active: true,
      musicasDesdeUltimaVinheta: 0
    });
    notify(`Vinheta "${getAutodjTrackTitle(jingle)}" enviada para o ar.`);
    return;
  }

  if (queue.length) {
    const nextReq = queue[0];
    await rdb.ref(`autodj/fila_pedidos/${nextReq.id}`).remove();
    await rdb.ref("autodj/estado_atual").set({
      tipo: "pedido",
      id: nextReq.trackId || nextReq.id,
      titulo: getAutodjTrackTitle(nextReq),
      artista: getAutodjTrackArtist(nextReq),
      url: nextReq.url,
      duracao: getAutodjTrackDuration(nextReq),
      iniciadoEm: Date.now(),
      active: true,
      pedidoPor: nextReq.ouvinte || nextReq.nome || "Ouvinte",
      musicasDesdeUltimaVinheta: countSinceJingle
    });
    notify(`Pedido de ${nextReq.ouvinte || "ouvinte"} entrou no ar.`);
    return;
  }

  const activeBlock = getActiveScheduleBlock(adminState.autodjBlocks);
  const catFilter = activeBlock?.category ? String(activeBlock.category).toLowerCase() : "";
  const pool = catFilter
    ? lib.filter(t => getAutodjTrackCategory(t).toLowerCase() === catFilter)
    : lib;
  const chosenPool = pool.length ? pool : lib;
  const chosen = chosenPool[Math.floor(Math.random() * chosenPool.length)];
  await pushTrackToLive(chosen.id);
}

async function stopAutodjLive() {
  await getAutodjDb().ref("autodj/estado_atual").update({ active: false, pausadoEm: Date.now() });
  notify("AutoDJ marcado como offline/pausado.");
}

function renderAutodjAutomationConsole(container) {
  const np = adminState.autodjNowPlaying || {};
  const activeBlock = getActiveScheduleBlock(adminState.autodjBlocks);
  const cfg = adminState.autodjConfig || {};
  const searchQuery = String(adminState.autodjSearch || "").trim().toLowerCase();

  const filteredTracks = searchQuery
    ? adminState.autodjTracks.filter(t =>
        `${getAutodjTrackArtist(t)} ${getAutodjTrackTitle(t)} ${getAutodjTrackCategory(t)}`.toLowerCase().includes(searchQuery)
      )
    : adminState.autodjTracks;

  let consoleEl = container.querySelector("#autodjAutomationConsole");
  if (!consoleEl) {
    consoleEl = document.createElement("div");
    consoleEl.id = "autodjAutomationConsole";
    container.prepend(consoleEl);
  }

  consoleEl.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <h2>Console de Automação Ao Vivo (Radar FM 87.9)</h2>
        <span class="badge-pill">${escapeHtml(activeBlock ? `Bloco ativo: ${activeBlock.title}` : "Rotação livre")}</span>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px">
        <button type="button" class="btn-primary" onclick="skipAutodjTrack(false)">⏭ Próxima / Auto-Rodar</button>
        <button type="button" class="btn-secondary" onclick="skipAutodjTrack(true)">🎙 Disparar Vinheta Agora</button>
        <button type="button" class="btn-danger" onclick="stopAutodjLive()">⏹ Parar / Offline</button>
        <span style="font-size:0.84rem;color:var(--muted)">
          No ar: <strong>${escapeHtml(getAutodjTrackArtist(np))} - ${escapeHtml(getAutodjTrackTitle(np))}</strong>
          ${np.pedidoPor ? ` · Pedido de <strong>${escapeHtml(np.pedidoPor)}</strong>` : ""}
        </span>
      </div>

      <h3 style="margin:12px 0 8px;font-size:0.95rem">Fila de Pedidos dos Ouvintes (${adminState.autodjQueue.length})</h3>
      <table class="data-table">
        <thead><tr><th>Música</th><th>Ouvinte</th><th>Ação</th></tr></thead>
        <tbody>
          ${adminState.autodjQueue.length ? adminState.autodjQueue.map(q => `
            <tr>
              <td><strong>${escapeHtml(getAutodjTrackTitle(q))}</strong><br><small style="color:var(--muted)">${escapeHtml(getAutodjTrackArtist(q))}</small></td>
              <td>${escapeHtml(q.ouvinte || q.nome || "Ouvinte")}</td>
              <td><button type="button" class="btn-danger" onclick="deleteAutodjNode('autodj/fila_pedidos/${escapeAttr(q.id)}')">Remover</button></td>
            </tr>
          `).join("") : `<tr><td colspan="3" style="color:var(--muted)">Fila vazia no momento.</td></tr>`}
        </tbody>
      </table>
    </div>

    <div class="panel-card">
      <div class="panel-header">
        <h2>Busca Rápida na Biblioteca R2 (${filteredTracks.length}/${adminState.autodjTracks.length})</h2>
        <input type="search" class="field-input" style="max-width:280px" placeholder="Buscar artista, música ou estilo..." value="${escapeAttr(adminState.autodjSearch || "")}" oninput="adminState.autodjSearch=this.value;renderActiveTab()">
      </div>
      <table class="data-table">
        <thead><tr><th>Faixa</th><th>Estilo</th><th>Ação</th></tr></thead>
        <tbody>
          ${filteredTracks.slice(0, 25).map(t => `
            <tr>
              <td><strong>${escapeHtml(getAutodjTrackTitle(t))}</strong><br><small style="color:var(--muted)">${escapeHtml(getAutodjTrackArtist(t))}</small></td>
              <td><span class="badge-pill">${escapeHtml(getAutodjTrackCategory(t))}</span></td>
              <td><button type="button" class="btn-secondary" onclick="pushTrackToLive('${escapeAttr(t.id)}')">Tocar Agora</button></td>
            </tr>
          `).join("") || `<tr><td colspan="3" style="color:var(--muted)">Nenhuma faixa encontrada.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;

  let extraCard = container.querySelector("#autodjExtraScheduleCard");
  if (!extraCard) {
    extraCard = document.createElement("div");
    extraCard.id = "autodjExtraScheduleCard";
    container.appendChild(extraCard);
  }

  extraCard.innerHTML = `
    <div class="panel-card">
      <div class="panel-header"><h2>Regras do AutoDJ &amp; Endpoint de Upload (R2)</h2></div>
      <form onsubmit="saveAutodjConfig(event)">
        <div class="form-grid-2">
          <div class="field-group">
            <label>Vinheta a cada N músicas</label>
            <input type="number" min="1" max="20" class="field-input" id="adj_jingleEvery" value="${escapeAttr(cfg.vinheta_a_cada_n_musicas ?? 2)}">
          </div>
          <div class="field-group">
            <label>Endpoint de Upload MP3 (opcional — rota Vercel / Worker R2)</label>
            <input type="text" class="field-input" id="adj_uploadEndpoint" value="${escapeAttr(cfg.uploadEndpoint || "")}" placeholder="/api/upload-r2">
          </div>
        </div>
        <div class="field-group" style="display:flex;align-items:center;gap:8px">
          <input type="checkbox" id="adj_jingleRequest" ${cfg.usar_vinheta_antes_do_pedido !== false ? "checked" : ""}>
          <label for="adj_jingleRequest" style="margin:0">Disparar vinheta antes de música pedida</label>
        </div>
        <button type="submit" class="btn-primary">Salvar Regras do AutoDJ</button>
      </form>
    </div>

    <div class="panel-card">
      <div class="panel-header">
        <h2>Grade Pré-Programada (Início / Fim / Dias)</h2>
        <span class="badge-pill">${escapeHtml(activeBlock ? `Ativo: ${activeBlock.title}` : "Sem bloco ativo")}</span>
      </div>
      <form onsubmit="addAutodjBlock(event)" style="margin-bottom:18px">
        <div class="form-grid-2">
          <div class="field-group"><label>Nome do Bloco</label><input class="field-input" id="adj_blk_title" required placeholder="Ex.: Manhã Hits 87.9"></div>
          <div class="field-group"><label>Categoria / Estilo</label><input class="field-input" id="adj_blk_cat" value="hits" placeholder="hits, sertanejo, pop..."></div>
        </div>
        <div class="form-grid-2">
          <div class="field-group"><label>Início (HH:MM)</label><input type="time" class="field-input" id="adj_blk_start" value="08:00" required></div>
          <div class="field-group"><label>Fim (HH:MM)</label><input type="time" class="field-input" id="adj_blk_end" value="12:00" required></div>
        </div>
        <div class="field-group" style="display:flex;gap:12px;flex-wrap:wrap">
          ${WEEKDAYS_META.map(w => `<label style="display:inline-flex;align-items:center;gap:4px;font-size:0.82rem"><input type="checkbox" class="adj-day" value="${w.key}" checked> ${w.label}</label>`).join("")}
        </div>
        <button type="submit" class="btn-primary">+ Adicionar Bloco</button>
      </form>
      <table class="data-table">
        <thead><tr><th>Horário</th><th>Bloco</th><th>Categoria</th><th>Dias</th><th>Ação</th></tr></thead>
        <tbody>
          ${adminState.autodjBlocks.length ? adminState.autodjBlocks.map(b => `
            <tr>
              <td><strong>${escapeHtml(b.startTime)} – ${escapeHtml(b.endTime)}</strong></td>
              <td>${escapeHtml(b.title)}</td>
              <td><span class="badge-pill">${escapeHtml(b.category || "hits")}</span></td>
              <td>${escapeHtml(formatWeekdaysLabel(b.daysOfWeek))}</td>
              <td><button type="button" class="btn-danger" onclick="deleteAutodjNode('autodj/grade_blocos/${escapeAttr(b.id)}')">Excluir</button></td>
            </tr>
          `).join("") : `<tr><td colspan="5" style="color:var(--muted)">Nenhum bloco cadastrado.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

function isValidYoutubeUrl(rawUrl) {
  const clean = String(rawUrl || "").trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    return host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be";
  } catch (_) {
    return false;
  }
}

function getNewsViewsCount(article) {
  if (!article) return 0;
  const raw = article.views ?? article.viewCount ?? article.reads ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

function formatBannerDestinationLabel(rawLink) {
  const clean = String(rawLink || "").trim();
  if (!clean) return `<span style="color:var(--muted)">—</span>`;
  if (clean.startsWith("#")) {
    return `<span class="badge-pill">${escapeHtml(clean)}</span>`;
  }
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.replace(/^www\./i, "");
    return `<span class="badge-pill" title="${escapeAttr(clean)}">${escapeHtml(host || "Link externo")}</span>`;
  } catch (_) {
    return `<span class="badge-pill" title="${escapeAttr(clean)}">Link</span>`;
  }
}

function getBrasiliaDateKey(dateObj = new Date()) {
  const brDate = new Date(dateObj.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const y = brDate.getFullYear();
  const m = String(brDate.getMonth() + 1).padStart(2, "0");
  const d = String(brDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatFixedBrasiliaDate(timestampMs) {
  const ms = Number(timestampMs);
  if (!ms || Number.isNaN(ms)) return "";
  return new Date(ms).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo"
  });
}

function formatDateTimeBr(timestampMs) {
  const ms = Number(timestampMs);
  if (!ms || Number.isNaN(ms)) return "";
  return new Date(ms).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo"
  });
}

function toDatetimeLocalValue(rawVal) {
  if (!rawVal) return "";
  let ms = null;
  if (typeof rawVal === "object") {
    if (typeof rawVal.toMillis === "function") ms = rawVal.toMillis();
    else if (typeof rawVal.seconds === "number") ms = rawVal.seconds * 1000;
  } else if (typeof rawVal === "number") {
    ms = rawVal < 1e11 ? rawVal * 1000 : rawVal;
  } else if (typeof rawVal === "string") {
    const trimmed = rawVal.trim();
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) return trimmed.slice(0, 16);
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) ms = parsed;
  }
  if (!ms || Number.isNaN(ms)) return "";
  const dt = new Date(ms);
  const offsetMs = dt.getTimezoneOffset() * 60000;
  return new Date(ms - offsetMs).toISOString().slice(0, 16);
}

function parseDatetimeLocalToMs(localStr) {
  const clean = String(localStr || "").trim();
  if (!clean) return null;
  const parsed = Date.parse(clean);
  return Number.isNaN(parsed) ? null : parsed;
}

function getItemLifecycleStatus(item, nowMs = Date.now()) {
  if (!item) return "active";
  if (item.hidden === true || item.visible === false || item.active === false) {
    return "hidden";
  }
  const startLocal = toDatetimeLocalValue(item.startsAt || item.startAt);
  const endLocal = toDatetimeLocalValue(item.expiresAt || item.validUntil || item.endAt);
  const startMs = startLocal ? parseDatetimeLocalToMs(startLocal) : null;
  const endMs = endLocal ? parseDatetimeLocalToMs(endLocal) : null;

  if (startMs && nowMs < startMs) return "scheduled";
  if (endMs && nowMs > endMs) return "expired";
  return "active";
}

function getValidityBadgeHtml(item, nowMs = Date.now()) {
  if (!item) return "";
  const status = getItemLifecycleStatus(item, nowMs);
  if (status === "hidden") {
    return `<span class="badge-pill" style="background:#fee2e2;color:#991b1b">Oculto</span>`;
  }
  const startLocal = toDatetimeLocalValue(item.startsAt || item.startAt);
  const endLocal = toDatetimeLocalValue(item.expiresAt || item.validUntil || item.endAt);
  const startMs = startLocal ? parseDatetimeLocalToMs(startLocal) : null;
  const endMs = endLocal ? parseDatetimeLocalToMs(endLocal) : null;

  if (status === "scheduled" && startMs) {
    return `<span class="badge-pill" style="background:#fef3c7;color:#92400e">Agendado (${escapeHtml(formatDateTimeBr(startMs))})</span>`;
  }
  if (status === "expired" && endMs) {
    return `<span class="badge-pill" style="background:#fee2e2;color:#991b1b">Expirado (${escapeHtml(formatDateTimeBr(endMs))})</span>`;
  }
  if (endMs) {
    return `<span class="badge-pill" style="background:#dcfce7;color:#166534">Até ${escapeHtml(formatDateTimeBr(endMs))}</span>`;
  }
  return `<span class="badge-pill" style="background:#dcfce7;color:#166534">Ativo</span>`;
}

function applyLifecycleFilter(list, nowMs = Date.now()) {
  const filter = adminState.tabFilter || "all";
  if (filter === "all") return list;
  return list.filter(item => {
    const st = getItemLifecycleStatus(item, nowMs);
    if (filter === "inactive") return st === "hidden" || st === "expired";
    return st === filter;
  });
}

function renderLifecycleToolbarHtml(col, list, nowMs = Date.now()) {
  let activeCount = 0;
  let scheduledCount = 0;
  let inactiveCount = 0;
  let expiredVisibleCount = 0;

  list.forEach(item => {
    const st = getItemLifecycleStatus(item, nowMs);
    if (st === "active") activeCount += 1;
    else if (st === "scheduled") scheduledCount += 1;
    else {
      inactiveCount += 1;
      if (st === "expired") expiredVisibleCount += 1;
    }
  });

  const filter = adminState.tabFilter || "all";
  const btnStyle = key =>
    filter === key
      ? "padding:5px 10px;font-size:0.76rem;background:var(--primary,#0524a2);color:#fff;border-color:var(--primary,#0524a2)"
      : "padding:5px 10px;font-size:0.76rem";

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px">
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="btn-secondary" style="${btnStyle("all")}" onclick="setTabFilter('all')">Todos (${list.length})</button>
        <button type="button" class="btn-secondary" style="${btnStyle("active")}" onclick="setTabFilter('active')">Ativos (${activeCount})</button>
        <button type="button" class="btn-secondary" style="${btnStyle("scheduled")}" onclick="setTabFilter('scheduled')">Agendados (${scheduledCount})</button>
        <button type="button" class="btn-secondary" style="${btnStyle("inactive")}" onclick="setTabFilter('inactive')">Ocultos / Expirados (${inactiveCount})</button>
      </div>
      ${expiredVisibleCount > 0 ? `
        <button type="button" class="btn-secondary" style="padding:5px 10px;font-size:0.76rem;border-color:#fca5a5;color:#991b1b" onclick="hideExpiredItems('${escapeAttr(col)}')">
          Ocultar Expirados (${expiredVisibleCount})
        </button>
      ` : ""}
    </div>
  `;
}

function setTabFilter(filterKey) {
  adminState.tabFilter = filterKey || "all";
  renderActiveTab();
}

async function hideExpiredItems(col) {
  const list = Array.isArray(adminState[col]) ? adminState[col] : [];
  const nowMs = Date.now();
  const expiredTargets = list.filter(item => getItemLifecycleStatus(item, nowMs) === "expired");
  if (!expiredTargets.length) {
    notify("Nenhum item expirado para ocultar.");
    return;
  }
  try {
    const batch = db.batch();
    expiredTargets.forEach(item => {
      if (item.id) {
        batch.update(db.collection(col).doc(item.id), { hidden: true });
      }
    });
    await batch.commit();
    notify(`${expiredTargets.length} item(ns) expirado(s) ocultado(s).`);
  } catch (err) {
    notify("Erro ao ocultar itens expirados.");
  }
}

async function toggleItemHidden(col, id, currentHidden) {
  try {
    const nextHidden = !Boolean(currentHidden);
    await db.collection(col).doc(id).update({ hidden: nextHidden });
    notify(nextHidden ? "Item ocultado do site." : "Item visível novamente no site.");
  } catch (err) {
    notify("Erro ao alterar visibilidade.");
  }
}

async function toggleScheduleFeatured(id, currentFeatured) {
  try {
    const nextFeatured = !Boolean(currentFeatured);
    if (nextFeatured) {
      const batch = db.batch();
      adminState.schedule.forEach(s => {
        if (s.id && s.id !== id && s.featured) {
          batch.update(db.collection("schedule").doc(s.id), { featured: false });
        }
      });
      batch.update(db.collection("schedule").doc(id), { featured: true });
      await batch.commit();
      notify("Programa destacado no topo da grade.");
    } else {
      await db.collection("schedule").doc(id).update({ featured: false });
      notify("Destaque do programa removido.");
    }
  } catch (err) {
    notify("Erro ao atualizar destaque do programa.");
  }
}

function formatWeekdaysLabel(days) {
  if (!Array.isArray(days) || !days.length || days.length === 7) return "Todos os dias";
  const weekdaysOnly = ["seg", "ter", "qua", "qui", "sex"];
  if (days.length === 5 && weekdaysOnly.every(d => days.includes(d))) return "Seg a Sex";
  const weekendOnly = ["sab", "dom"];
  if (days.length === 2 && weekendOnly.every(d => days.includes(d))) return "Sáb e Dom";
  return WEEKDAYS_META.filter(w => days.includes(w.key)).map(w => w.label).join(", ");
}

function getSortedBanners() {
  return adminState.banners
    .slice()
    .sort((a, b) => (Number(a.order ?? 0) - Number(b.order ?? 0)));
}

async function persistBannerOrder(orderedBanners) {
  try {
    const batch = db.batch();
    for (let i = 0; i < orderedBanners.length; i++) {
      const b = orderedBanners[i];
      if (!b || !b.id) continue;
      const nextOrder = i + 1;
      b.order = nextOrder;
      batch.update(db.collection("banners").doc(b.id), { order: nextOrder });
    }
    await batch.commit();
    notify("Ordem dos banners atualizada.");
  } catch (err) {
    notify("Erro ao salvar ordem dos banners.");
  }
}

async function moveBannerInList(fromIdx, toIdx) {
  const list = getSortedBanners();
  if (fromIdx < 0 || fromIdx >= list.length || toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) {
    return;
  }
  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  adminState.banners = list;
  renderActiveTab();
  await persistBannerOrder(list);
}

function bindBannerTableDragAndDrop(container) {
  const tbody = container.querySelector("#bannersSortableTbody");
  if (!tbody) return;

  let draggedIdx = null;
  const rows = Array.from(tbody.querySelectorAll("tr[data-banner-idx]"));

  rows.forEach(row => {
    row.setAttribute("draggable", "true");
    row.style.cursor = "grab";

    row.addEventListener("dragstart", () => {
      draggedIdx = Number(row.dataset.bannerIdx);
      row.style.opacity = "0.55";
    });

    row.addEventListener("dragend", () => {
      row.style.opacity = "";
      rows.forEach(r => {
        r.style.borderTop = "";
        r.style.borderBottom = "";
      });
    });

    row.addEventListener("dragover", e => {
      e.preventDefault();
      row.style.borderTop = "2px solid var(--primary, #0524a2)";
    });

    row.addEventListener("dragleave", () => {
      row.style.borderTop = "";
    });

    row.addEventListener("drop", async e => {
      e.preventDefault();
      row.style.borderTop = "";
      const targetIdx = Number(row.dataset.bannerIdx);
      if (draggedIdx !== null && draggedIdx !== targetIdx) {
        const idxToMove = draggedIdx;
        draggedIdx = null;
        await moveBannerInList(idxToMove, targetIdx);
      }
    });
  });
}

function getLast7DaysKeys() {
  const keys = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    keys.push(getBrasiliaDateKey(dt));
  }
  return keys;
}

function normalizeTagKey(val) {
  return String(val || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function formatTagLabel(val) {
  return String(val || "").replace(/\s+/g, " ").trim().toUpperCase();
}

function formatSecondsDuration(sec) {
  const total = Math.max(0, Math.round(Number(sec || 0)));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  if (!mins) return `${rem}s`;
  return `${mins}m ${String(rem).padStart(2, "0")}s`;
}

function notify(msg) {
  const el = document.getElementById("adminToast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3200);
}

function closeEditorModal() {
  const modal = document.getElementById("editorModalBg");
  if (modal) modal.classList.remove("open");
}

function triggerImageUpload(targetInputId) {
  if (adminState.isUploadingImage) {
    notify("Aguarde o envio da imagem atual concluir.");
    return;
  }
  if (!adminState.settings.imgbbApiKey) {
    notify("Configure sua chave API do ImgBB na aba Configurações ou cole o link da imagem.");
    return;
  }
  adminState.uploadTargetInputId = targetInputId;
  const picker = document.getElementById("hiddenImagePicker");
  if (picker) picker.click();
}

function updateImagePreview(inputId, urlVal) {
  const previewWrap = document.getElementById(`${inputId}_preview`);
  if (!previewWrap) return;
  const cleanUrl = String(urlVal || "").trim();
  if (!cleanUrl) {
    previewWrap.style.display = "none";
    previewWrap.innerHTML = "";
    return;
  }
  previewWrap.style.display = "flex";
  previewWrap.innerHTML = `
    <img src="${escapeAttr(cleanUrl)}" alt="Pré-visualização" style="max-height:92px;max-width:180px;border-radius:8px;border:1px solid var(--border);object-fit:cover" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'">
    <span style="display:none;font-size:0.76rem;color:#991b1b">Não foi possível carregar a prévia desta URL.</span>
  `;
}

function imageInputBlock(id, label, value = "") {
  const safeVal = String(value || "").trim();
  return `
    <div class="field-group">
      <label>${escapeHtml(label)}</label>
      <div class="upload-row">
        <input type="text" class="field-input" id="${escapeAttr(id)}" value="${escapeAttr(safeVal)}" placeholder="https://..." oninput="updateImagePreview('${escapeAttr(id)}', this.value)" required>
        <button type="button" class="btn-secondary" onclick="triggerImageUpload('${escapeAttr(id)}')">Enviar Foto</button>
      </div>
      <div id="${escapeAttr(id)}_preview" style="display:${safeVal ? "flex" : "none"};align-items:center;gap:8px;margin-top:8px">
        ${safeVal ? `<img src="${escapeAttr(safeVal)}" alt="Pré-visualização" style="max-height:92px;max-width:180px;border-radius:8px;border:1px solid var(--border);object-fit:cover" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'"><span style="display:none;font-size:0.76rem;color:#991b1b">Não foi possível carregar a prévia desta URL.</span>` : ""}
      </div>
    </div>
  `;
}

function validityFieldsHtml(item = null) {
  const startVal = toDatetimeLocalValue(item?.startsAt || item?.startAt);
  const endVal = toDatetimeLocalValue(item?.expiresAt || item?.validUntil || item?.endAt);
  const isHidden = Boolean(item?.hidden === true || item?.visible === false);
  return `
    <div class="form-grid-2">
      <div class="field-group">
        <label>Início da Vigência (opcional)</label>
        <input type="datetime-local" class="field-input" id="f_startsAt" value="${escapeAttr(startVal)}">
      </div>
      <div class="field-group">
        <label>Fim da Vigência / Expiração (opcional)</label>
        <input type="datetime-local" class="field-input" id="f_expiresAt" value="${escapeAttr(endVal)}">
      </div>
    </div>
    <div class="field-group" style="display:flex;align-items:center;gap:8px">
      <input type="checkbox" id="f_hidden" ${isHidden ? "checked" : ""}>
      <label for="f_hidden" style="margin:0">Ocultar este item do site</label>
    </div>
  `;
}

function readValidityPayload() {
  return {
    startsAt: parseDatetimeLocalToMs(document.getElementById("f_startsAt")?.value),
    expiresAt: parseDatetimeLocalToMs(document.getElementById("f_expiresAt")?.value),
    hidden: Boolean(document.getElementById("f_hidden")?.checked)
  };
}

function buildArticlePhotoRowsHtml(photos = []) {
  const list = Array.isArray(photos) ? photos : [];
  if (!list.length) {
    return `<p style="font-size:0.8rem;color:var(--muted);margin-bottom:10px">Nenhuma foto extra no meio da matéria. Clique em "Adicionar Foto no Corpo" para inserir e arrastar onde preferir.</p>`;
  }
  return list.map((p, idx) => {
    const inputId = `f_mid_img_${idx}`;
    const capId = `f_mid_cap_${idx}`;
    const posId = `f_mid_pos_${idx}`;
    const safeUrl = String(p.url || "").trim();
    return `
      <div class="mid-photo-card" draggable="true" data-photo-idx="${idx}" style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:10px;cursor:grab">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">
          <span style="font-size:0.75rem;font-weight:700;color:var(--muted)">☰ Foto #${idx + 1} (arraste para reordenar)</span>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-secondary" data-move-photo="${idx},-1" style="padding:4px 8px;font-size:0.74rem">↑</button>
            <button type="button" class="btn-secondary" data-move-photo="${idx},1" style="padding:4px 8px;font-size:0.74rem">↓</button>
            <button type="button" class="btn-danger" data-remove-photo="${idx}">Remover</button>
          </div>
        </div>
        <div class="upload-row" style="margin-bottom:8px">
          <input type="text" class="field-input mid-photo-url" id="${inputId}" data-idx="${idx}" value="${escapeAttr(safeUrl)}" oninput="updateImagePreview('${inputId}', this.value)" placeholder="URL da foto no meio da matéria (https://...)">
          <button type="button" class="btn-secondary" onclick="triggerImageUpload('${inputId}')">Enviar Foto</button>
        </div>
        <div id="${inputId}_preview" style="display:${safeUrl ? "flex" : "none"};align-items:center;gap:8px;margin-bottom:8px">
          ${safeUrl ? `<img src="${escapeAttr(safeUrl)}" alt="Prévia" style="max-height:76px;max-width:150px;border-radius:6px;border:1px solid var(--border);object-fit:cover" onerror="this.style.display='none'">` : ""}
        </div>
        <div class="form-grid-2">
          <div class="field-group" style="margin-bottom:0">
            <label>Legenda da Foto (opcional)</label>
            <input type="text" class="field-input mid-photo-cap" id="${capId}" data-idx="${idx}" value="${escapeAttr(p.caption || "")}" placeholder="Ex.: Público no evento em Muriaé">
          </div>
          <div class="field-group" style="margin-bottom:0">
            <label>Posição após o parágrafo</label>
            <input type="number" min="1" class="field-input mid-photo-pos" id="${posId}" data-idx="${idx}" value="${escapeAttr(p.afterParagraph || (idx + 1) * 2)}">
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function collectArticlePhotoRows(form) {
  const cards = Array.from(form.querySelectorAll(".mid-photo-card"));
  return cards.map((card, i) => {
    const url = (card.querySelector(".mid-photo-url")?.value || "").trim();
    const caption = (card.querySelector(".mid-photo-cap")?.value || "").trim();
    const afterParagraph = Math.max(1, Number(card.querySelector(".mid-photo-pos")?.value || (i + 1) * 2));
    return { url, caption, afterParagraph };
  }).filter(item => item.url || item.caption);
}

function getKnownNewsTags() {
  const map = new Map();

  adminState.newsTags.forEach(t => {
    const raw = formatTagLabel(t.label || t.name || t.id);
    const key = normalizeTagKey(raw);
    if (key && !map.has(key)) map.set(key, raw);
  });

  adminState.news.forEach(n => {
    const list = Array.isArray(n.tags) && n.tags.length ? n.tags : (n.badge ? [n.badge] : []);
    list.forEach(tag => {
      const raw = formatTagLabel(tag);
      const key = normalizeTagKey(raw);
      if (key && !map.has(key)) map.set(key, raw);
    });
  });

  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

async function saveNewsTagsToDb(tagsList) {
  const cleanTags = [];
  const seen = new Set();

  tagsList.forEach(t => {
    const label = formatTagLabel(t);
    const key = normalizeTagKey(label);
    if (key && !seen.has(key)) {
      seen.add(key);
      cleanTags.push({ key, label });
    }
  });

  for (const tag of cleanTags) {
    try {
      const existing = adminState.newsTags.find(item => normalizeTagKey(item.label || item.key || item.id) === tag.key);
      if (existing) {
        await db.collection("news_tags").doc(existing.id).set({
          label: tag.label,
          key: tag.key,
          updatedAt: Date.now()
        }, { merge: true });
      } else {
        await db.collection("news_tags").add({
          label: tag.label,
          key: tag.key,
          createdAt: Date.now()
        });
      }
    } catch (err) {}
  }
}

async function seedDefaultData() {
  if (!confirm("Deseja gravar todos os conteúdos iniciais padrão no banco de dados Firebase?")) return;
  try {
    notify("Sincronizando dados iniciais...");
    await db.collection("site_data").doc("settings").set(RADAR_CONFIG.defaultSettings, { merge: true });
    await db.collection("site_data").doc("launch").set(DEFAULT_CONTENT.launch, { merge: true });

    const collections = ["banners", "promos", "artists", "news", "topHits", "schedule", "feed"];
    for (const col of collections) {
      for (const item of DEFAULT_CONTENT[col]) {
        const { id, ...payload } = item;
        await db.collection(col).doc(id).set(payload, { merge: true });
      }
    }
    notify("Conteúdo inicial gravado com sucesso.");
  } catch (err) {
    notify("Erro ao sincronizar dados iniciais.");
  }
}

async function deleteDoc(col, id) {
  if (!confirm("Confirma a exclusão permanente deste item?")) return;
  try {
    await db.collection(col).doc(id).delete();
    notify("Item removido.");
  } catch (err) {
    notify("Erro ao excluir item.");
  }
}

function getAggregatedTrackVotes() {
  const byKey = new Map();

  adminState.trackVotes.forEach(item => {
    const artist = (item.artist || "RADAR FM 87.9").trim();
    const title = (item.title || item.trackLabel || "A RÁDIO DE MURIAÉ").trim();
    const key = `${artist.toLowerCase()}___${title.toLowerCase()}`;

    const prev = byKey.get(key) || {
      docIds: [],
      artist,
      title,
      likes: 0,
      dislikes: 0,
      updatedAt: 0
    };

    if (item.id) prev.docIds.push(item.id);
    prev.likes += Number(item.likes || 0);
    prev.dislikes += Number(item.dislikes || 0);
    prev.updatedAt = Math.max(prev.updatedAt, Number(item.updatedAt || item.createdAt || 0));
    byKey.set(key, prev);
  });

  return Array.from(byKey.values()).sort((a, b) => (b.likes + b.dislikes) - (a.likes + a.dislikes));
}

async function deleteAggregatedTrackVote(docIdsCsv) {
  if (!confirm("Deseja zerar/remover o registro de votos desta música?")) return;
  try {
    const ids = (docIdsCsv || "").split(",").filter(Boolean);
    const batch = db.batch();
    ids.forEach(id => {
      batch.delete(db.collection("track_votes").doc(id));
    });
    await batch.commit();
    notify("Votos da música removidos.");
  } catch (err) {
    notify("Erro ao remover votos.");
  }
}

function renderVisitsChartHtml() {
  const keys = getLast7DaysKeys();
  const counts = keys.map(k => Number(adminState.dailyVisits[k] || 0));
  const maxVal = Math.max(1, ...counts);

  return `
    <div class="visits-chart">
      ${keys.map((key, idx) => {
        const val = counts[idx];
        const pct = Math.max(6, Math.round((val / maxVal) * 100));
        const label = `${key.slice(8, 10)}/${key.slice(5, 7)}`;
        return `
          <div class="visit-col">
            <span class="visit-val">${val}</span>
            <div class="visit-bar-track">
              <div class="visit-bar-fill" style="height:${pct}%"></div>
            </div>
            <span class="visit-day">${label}</span>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function getAudienceMetricsSummary() {
  const sessions = adminState.presenceSessions || [];
  let totalSec = 0;
  let timedCount = 0;
  const osMap = new Map();
  const countryMap = new Map();

  sessions.forEach(s => {
    const sec = Number(s.activeSeconds || 0);
    if (sec > 0) {
      totalSec += sec;
      timedCount += 1;
    }
    const osLabel = `${s.os || "Outro"} (${s.deviceType || "web"})`;
    osMap.set(osLabel, (osMap.get(osLabel) || 0) + 1);

    const countryLabel = s.country || "Brasil";
    countryMap.set(countryLabel, (countryMap.get(countryLabel) || 0) + 1);
  });

  const avgSeconds = timedCount > 0 ? Math.round(totalSec / timedCount) : 0;
  const topOs = Array.from(osMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topCountries = Array.from(countryMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);

  return { avgSeconds, topOs, topCountries };
}

function getActiveScheduleBlock(blocks, now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  const dayKeys = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
  const todayKey = dayKeys[now.getDay()];

  const toMin = hhmm => {
    const [h, m] = String(hhmm || "00:00").split(":").map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };

  return (blocks || []).find(b => {
    if (b.active === false) return false;
    if (Array.isArray(b.daysOfWeek) && b.daysOfWeek.length && !b.daysOfWeek.includes(todayKey)) return false;
    const start = toMin(b.startTime);
    const end = toMin(b.endTime);
    if (start <= end) return mins >= start && mins < end;
    return mins >= start || mins < end;
  }) || null;
}

async function uploadFileToR2WithProgress(file, folder, targetInputId, kind = "track") {
  const endpoint = String(adminState.autodjConfig?.uploadEndpoint || "").trim() || R2_SIGN_ENDPOINT;
  const cleanFolder = String(folder || "hits").trim().toLowerCase() || "hits";

  try {
    setAutodjProgress(true, `Solicitando envio de ${file.name}...`, 2);
    const signRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(ADMIN_UPLOAD_TOKEN ? { "x-admin-token": ADMIN_UPLOAD_TOKEN } : {})
      },
      body: JSON.stringify({
        filename: file.name,
        folder: cleanFolder,
        contentType: file.type || "audio/mpeg"
      })
    });

    if (!signRes.ok) throw new Error("Falha ao assinar URL R2");
    const signed = await signRes.json();

    if (signed?.uploadUrl) {
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", signed.uploadUrl);
        xhr.setRequestHeader("Content-Type", file.type || "audio/mpeg");

        xhr.upload.onprogress = ev => {
          if (!ev.lengthComputable) return;
          const pct = Math.round((ev.loaded / ev.total) * 100);
          setAutodjProgress(true, `Enviando ${file.name} para o R2...`, pct);
        };

        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.statusText)));
        xhr.onerror = () => reject(new Error("Erro de rede no upload R2"));
        xhr.send(file);
      });

      const finalUrl = signed.publicUrl || signed.url;
      const inputEl = document.getElementById(targetInputId);
      if (inputEl && finalUrl) inputEl.value = finalUrl;

      if (kind === "track") {
        const stem = file.name.replace(/\.mp3$/i, "");
        const [artistPart, titlePart] = stem.includes(" - ") ? stem.split(" - ", 2) : ["Radar FM", stem];
        const trackId = slugAutodjId(stem) || `track_${Date.now()}`;
        const durEl = document.getElementById("musicaDuracao");
        const titleEl = document.getElementById("musicaTitulo");
        if (titleEl && !titleEl.value.trim()) titleEl.value = `${artistPart.trim()} - ${titlePart.trim()}`;

        await getAutodjDb().ref(`autodj/biblioteca/${trackId}`).set({
          artist: artistPart.trim(),
          title: titlePart.trim(),
          artista: artistPart.trim(),
          titulo: titlePart.trim(),
          genre: cleanFolder,
          categoria: cleanFolder,
          duration: Number(durEl?.value) || 180,
          duracao: Number(durEl?.value) || 180,
          url: finalUrl,
          r2Key: signed.key || `${cleanFolder}/${file.name}`,
          source: "r2-upload",
          active: true
        });
      }

      setAutodjProgress(true, `Concluído: ${file.name}`, 100);
      notify("Áudio enviado para o R2 e salvo na biblioteca.");
      return;
    }

    if (signed?.url || signed?.publicUrl) {
      const inputEl = document.getElementById(targetInputId);
      if (inputEl) inputEl.value = signed.url || signed.publicUrl;
      setAutodjProgress(true, `Concluído: ${file.name}`, 100);
      notify("Áudio enviado e URL pública preenchida.");
      return;
    }

    throw new Error("Resposta inválida");
  } catch (_) {
    const blobUrl = URL.createObjectURL(file);
    const inputEl = document.getElementById(targetInputId);
    if (inputEl) inputEl.value = blobUrl;
    setAutodjProgress(true, `Prévia local: ${file.name}`, 100);
    notify("Prévia local (blob:) gerada. Verifique /api/upload-r2 na Vercel.");
  }
}

function triggerAutodjAudioUpload(kind, targetInputId) {
  adminState.autodjUploadTarget = { kind, targetInputId };
  if (!autodjAudioPicker) {
    autodjAudioPicker = document.createElement("input");
    autodjAudioPicker.type = "file";
    autodjAudioPicker.accept = "audio/*";
    autodjAudioPicker.style.display = "none";
    document.body.appendChild(autodjAudioPicker);

    autodjAudioPicker.addEventListener("change", async e => {
      const file = e.target.files?.[0];
      const ctx = adminState.autodjUploadTarget;
      e.target.value = "";
      if (!file || !ctx) return;

      const folder = ctx.kind === "jingle"
        ? "vinhetas"
        : (document.getElementById("musicaCategoria")?.value || "hits").trim().toLowerCase();

      await uploadFileToR2WithProgress(file, folder, ctx.targetInputId, ctx.kind);
    });
  }
  autodjAudioPicker.click();
}

function bindAutodjWorkspaceForms() {
  const formMusica = document.getElementById("formMusica");
  if (formMusica && !formMusica.dataset.bound) {
    formMusica.dataset.bound = "1";
    formMusica.addEventListener("submit", async e => {
      e.preventDefault();
      const rawTitle = (document.getElementById("musicaTitulo")?.value || "").trim();
      const folder = (document.getElementById("musicaCategoria")?.value || "hits").trim().toLowerCase() || "hits";
      const dur = Math.max(10, Number(document.getElementById("musicaDuracao")?.value || 180));
      const url = (document.getElementById("musicaUrl")?.value || "").trim();
      if (!rawTitle || !url) return;

      const [artistPart, titlePart] = rawTitle.includes(" - ") ? rawTitle.split(" - ", 2) : ["Radar FM", rawTitle];
      const trackId = slugAutodjId(rawTitle) || `track_${Date.now()}`;

      await getAutodjDb().ref(`autodj/biblioteca/${trackId}`).set({
        artist: artistPart.trim(),
        title: titlePart.trim(),
        artista: artistPart.trim(),
        titulo: titlePart.trim(),
        genre: folder,
        categoria: folder,
        duration: dur,
        duracao: dur,
        url,
        source: "admin",
        active: true
      });
      formMusica.reset();
      const catEl = document.getElementById("musicaCategoria");
      const durEl = document.getElementById("musicaDuracao");
      if (catEl) catEl.value = "hits";
      if (durEl) durEl.value = "180";
      notify("Música salva na biblioteca.");
    });
  }

  const btnEnviarAudio = document.getElementById("btnEnviarAudio");
  const inputAudioFile = document.getElementById("inputAudioFile");
  if (btnEnviarAudio && inputAudioFile && !btnEnviarAudio.dataset.bound) {
    btnEnviarAudio.dataset.bound = "1";
    btnEnviarAudio.addEventListener("click", () => inputAudioFile.click());
    inputAudioFile.addEventListener("change", async e => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      const folder = (document.getElementById("musicaCategoria")?.value || "hits").trim().toLowerCase() || "hits";
      await uploadFileToR2WithProgress(file, folder, "musicaUrl", "track");
    });
  }

  const formVinheta = document.getElementById("formVinheta");
  if (formVinheta && !formVinheta.dataset.bound) {
    formVinheta.dataset.bound = "1";
    formVinheta.addEventListener("submit", async e => {
      e.preventDefault();
      const tipo = document.getElementById("vinhetaTipo")?.value || "intervalo";
      const intervalo = Math.max(1, Number(document.getElementById("vinhetaIntervalo")?.value || 7));
      const nome = (document.getElementById("vinhetaNome")?.value || "").trim() || "Vinheta Radar FM";
      const url = (document.getElementById("vinhetaUrl")?.value || "").trim();
      if (!url) return;

      await getAutodjDb().ref("autodj/vinhetas").push({
        titulo: nome,
        title: nome,
        tipo,
        intervalo,
        duracao: intervalo,
        url
      });
      formVinheta.reset();
      notify("Vinheta salva no AutoDJ.");
    });
  }

  const btnEnviarVinheta = document.getElementById("btnEnviarVinheta");
  const inputVinhetaFile = document.getElementById("inputVinhetaFile");
  if (btnEnviarVinheta && inputVinhetaFile && !btnEnviarVinheta.dataset.bound) {
    btnEnviarVinheta.dataset.bound = "1";
    btnEnviarVinheta.addEventListener("click", () => inputVinhetaFile.click());
    inputVinhetaFile.addEventListener("change", async e => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      await uploadFileToR2WithProgress(file, "vinhetas", "vinhetaUrl", "jingle");
    });
  }
}

function attachAutodjListeners() {
  if (autodjListenersAttached) return;
  autodjListenersAttached = true;
  const rdb = getAutodjDb();

  rdb.ref("autodj/config").on("value", snap => {
    adminState.autodjConfig = { ...adminState.autodjConfig, ...(snap.val() || {}) };
    if (adminState.tab === "autodj") renderActiveTab();
  });

  rdb.ref("autodj/grade_blocos").on("value", snap => {
    const val = snap.val() || {};
    adminState.autodjBlocks = Object.entries(val).map(([id, item]) => ({ id, ...item }));
    if (adminState.tab === "autodj") renderActiveTab();
  });

  rdb.ref("autodj/biblioteca").on("value", snap => {
    const val = snap.val() || {};
    adminState.autodjTracks = Object.entries(val).map(([id, item]) => ({ id, ...item }));
    updateAutodjWorkspaceDom();
    if (adminState.tab === "autodj") {
      const container = document.getElementById("cmsContent");
      if (container) renderAutodjAutomationConsole(container);
    }
  });

  rdb.ref("autodj/vinhetas").on("value", snap => {
    const val = snap.val() || {};
    adminState.autodjJingles = Object.entries(val).map(([id, item]) => ({ id, ...item }));
    updateAutodjWorkspaceDom();
  });

  rdb.ref("autodj/fila_pedidos").on("value", snap => {
    const val = snap.val() || {};
    adminState.autodjQueue = Object.entries(val).map(([id, item]) => ({ id, ...item }));
    updateAutodjWorkspaceDom();
    if (adminState.tab === "autodj") {
      const container = document.getElementById("cmsContent");
      if (container) renderAutodjAutomationConsole(container);
    }
  });

  rdb.ref("autodj/ouvintes").on("value", snap => {
    const val = snap.val() || {};
    adminState.autodjListeners = Object.entries(val).map(([id, item]) => ({ id, ...item }));
    updateAutodjWorkspaceDom();
  });

  rdb.ref("autodj/estado_atual").on("value", snap => {
    adminState.autodjNowPlaying = snap.val() || null;
    updateAutodjWorkspaceDom();
    if (adminState.tab === "autodj") {
      const container = document.getElementById("cmsContent");
      if (container) renderAutodjAutomationConsole(container);
    }
  });
}

async function saveAutodjConfig(e) {
  e.preventDefault();
  const cfg = {
    vinheta_a_cada_n_musicas: Math.max(1, Number(document.getElementById("adj_jingleEvery")?.value || 2)),
    usar_vinheta_antes_do_pedido: Boolean(document.getElementById("adj_jingleRequest")?.checked),
    uploadEndpoint: String(document.getElementById("adj_uploadEndpoint")?.value || "").trim()
  };
  await getAutodjDb().ref("autodj/config").update(cfg);
  notify("Configurações do AutoDJ salvas.");
}

async function addAutodjBlock(e) {
  e.preventDefault();
  const days = Array.from(document.querySelectorAll(".adj-day:checked")).map(el => el.value);
  const payload = {
    title: document.getElementById("adj_blk_title").value.trim(),
    startTime: document.getElementById("adj_blk_start").value,
    endTime: document.getElementById("adj_blk_end").value,
    category: document.getElementById("adj_blk_cat").value.trim().toLowerCase() || "hits",
    daysOfWeek: days.length ? days : WEEKDAYS_META.map(w => w.key),
    active: true
  };
  await getAutodjDb().ref("autodj/grade_blocos").push(payload);
  e.target.reset();
  notify("Bloco adicionado à programação.");
}

async function deleteAutodjNode(path) {
  if (!confirm("Remover este item do AutoDJ?")) return;
  await getAutodjDb().ref(path).remove();
  notify("Item removido do AutoDJ.");
}

async function addAutodjTrack(e) {
  e.preventDefault();
  const titulo = document.getElementById("adj_trk_title").value.trim();
  const artista = document.getElementById("adj_trk_artist").value.trim();
  const categoria = document.getElementById("adj_trk_cat").value.trim().toLowerCase() || "hits";
  const duracao = Math.max(10, Number(document.getElementById("adj_trk_dur").value || 180));
  const url = document.getElementById("adj_trk_url").value.trim();
  const trackId = slugAutodjId(`${artista} - ${titulo}`) || `track_${Date.now()}`;

  await getAutodjDb().ref(`autodj/biblioteca/${trackId}`).set({
    titulo,
    artista,
    title: titulo,
    artist: artista,
    categoria,
    genre: categoria,
    duracao,
    duration: duracao,
    url,
    active: true
  });
  e.target.reset();
  notify("Música adicionada à biblioteca.");
}

async function addAutodjJingle(e) {
  e.preventDefault();
  const titulo = document.getElementById("adj_jgl_title").value.trim();
  const payload = {
    titulo,
    title: titulo,
    tipo: document.getElementById("adj_jgl_type").value,
    duracao: Math.max(2, Number(document.getElementById("adj_jgl_dur").value || 7)),
    url: document.getElementById("adj_jgl_url").value.trim()
  };
  await getAutodjDb().ref("autodj/vinhetas").push(payload);
  e.target.reset();
  notify("Vinheta adicionada ao AutoDJ.");
}

async function pushTrackToLive(trackId) {
  const track = adminState.autodjTracks.find(t => t.id === trackId);
  if (!track) return;
  const titulo = getAutodjTrackTitle(track);
  const artista = getAutodjTrackArtist(track);
  const duracao = getAutodjTrackDuration(track);

  await getAutodjDb().ref("autodj/estado_atual").set({
    tipo: "musica",
    id: track.id,
    trackId: track.id,
    titulo,
    artista,
    title: titulo,
    artist: artista,
    url: track.url,
    duracao,
    duration: duracao,
    iniciadoEm: Date.now(),
    startedAt: Date.now(),
    active: true,
    pedidoPor: null,
    musicasDesdeUltimaVinheta: Number(adminState.autodjNowPlaying?.musicasDesdeUltimaVinheta || 0) + 1
  });
  notify(`"${titulo}" enviada para o ar sincronizado.`);
}

function openCollectionModal(col, item = null) {
  const form = document.getElementById("editorModalForm");
  const titleEl = document.getElementById("editorModalTitle");
  const isEdit = Boolean(item);

  if (col === "banners") {
    titleEl.textContent = isEdit ? "Editar Banner Principal" : "Novo Banner Principal";
    const defaultOrder = isEdit
      ? (item?.order ?? 1)
      : (adminState.banners.reduce((max, b) => Math.max(max, Number(b.order || 0)), 0) + 1);
    const currentDurationSec = Number(
      item?.durationSeconds ??
      item?.slideDurationSeconds ??
      item?.durationSec ??
      item?.duration ??
      item?.seconds ??
      7
    ) || 7;
    const isNewTab = Boolean(
      item?.openInNewTab === true ||
      item?.newTab === true ||
      item?.targetBlank === true ||
      String(item?.target || "").toLowerCase().trim() === "_blank"
    );

    form.innerHTML = `
      <div class="field-group"><label>Etiqueta Superior (opcional)</label><input class="field-input" id="f_tag" value="${escapeAttr(item?.tag || "")}" placeholder="Deixe vazio para slide sem etiqueta"></div>
      <div class="field-group"><label>Título Principal (opcional)</label><input class="field-input" id="f_title" value="${escapeAttr(item?.title || "")}" placeholder="Deixe vazio para exibir apenas a imagem"></div>
      <div class="form-grid-2">
        <div class="field-group"><label>Texto do Botão (opcional)</label><input class="field-input" id="f_btn" value="${escapeAttr(item?.buttonText || "")}" placeholder="Ex.: VER PROMOÇÃO (opcional)"></div>
        <div class="field-group"><label>Link de Destino (opcional)</label><input class="field-input" id="f_link" value="${escapeAttr(item?.buttonLink || "")}" placeholder="https://... ou #promocoes"></div>
      </div>
      <div class="field-group" style="display:flex;align-items:center;gap:8px">
        <input type="checkbox" id="f_newTab" ${isNewTab ? "checked" : ""}>
        <label for="f_newTab" style="margin:0">Abrir link em nova aba</label>
      </div>
      ${imageInputBlock("f_img", "Imagem de Fundo (16:9)", item?.image || "")}
      <div class="form-grid-2">
        <div class="field-group"><label>Tempo do Slide (segundos)</label><input type="number" min="2" max="120" class="field-input" id="f_duration" value="${escapeAttr(currentDurationSec)}" required></div>
        <div class="field-group"><label>Ordem de Exibição</label><input type="number" class="field-input" id="f_order" value="${escapeAttr(defaultOrder)}"></div>
      </div>
      ${validityFieldsHtml(item)}
      <button type="submit" class="btn-primary">Salvar Banner</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      try {
        const durNum = Number(document.getElementById("f_duration").value);
        const safeDuration = Number.isFinite(durNum) && durNum >= 2 && durNum <= 120 ? durNum : 7;
        const payload = {
          tag: (document.getElementById("f_tag").value || "").trim(),
          title: (document.getElementById("f_title").value || "").trim(),
          buttonText: (document.getElementById("f_btn").value || "").trim(),
          buttonLink: (document.getElementById("f_link").value || "").trim(),
          openInNewTab: Boolean(document.getElementById("f_newTab").checked),
          image: (document.getElementById("f_img").value || "").trim(),
          durationSeconds: safeDuration,
          order: Number(document.getElementById("f_order").value),
          ...readValidityPayload()
        };
        isEdit ? await db.collection("banners").doc(item.id).update(payload) : await db.collection("banners").add(payload);
        closeEditorModal();
        notify("Banner salvo.");
      } catch (err) {
        notify("Erro ao salvar banner.");
      }
    };
  }

  if (col === "promos") {
    titleEl.textContent = isEdit ? "Editar Promoção" : "Nova Promoção";
    form.innerHTML = `
      <div class="field-group"><label>Título da Promoção</label><input class="field-input" id="f_title" value="${escapeAttr(item?.title || "")}" required></div>
      <div class="field-group"><label>Descrição Breve</label><input class="field-input" id="f_sub" value="${escapeAttr(item?.subtitle || "")}"></div>
      <div class="field-group"><label>Link de Ação</label><input class="field-input" id="f_link" value="${escapeAttr(item?.link || "#radar-maniacos")}" required></div>
      ${imageInputBlock("f_img", "Banner da Promoção (16:9)", item?.image || "")}
      <div class="field-group"><label>Ordem</label><input type="number" class="field-input" id="f_order" value="${escapeAttr(item?.order || 1)}"></div>
      ${validityFieldsHtml(item)}
      <button type="submit" class="btn-primary">Salvar Promoção</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      try {
        const payload = {
          title: document.getElementById("f_title").value,
          subtitle: document.getElementById("f_sub").value,
          link: document.getElementById("f_link").value,
          image: document.getElementById("f_img").value,
          order: Number(document.getElementById("f_order").value),
          ...readValidityPayload()
        };
        isEdit ? await db.collection("promos").doc(item.id).update(payload) : await db.collection("promos").add(payload);
        closeEditorModal();
        notify("Promoção salva.");
      } catch (err) {
        notify("Erro ao salvar promoção.");
      }
    };
  }

  if (col === "news") {
    titleEl.textContent = isEdit ? "Editar Matéria" : "Publicar Nova Matéria";
    const initialTags = Array.isArray(item?.tags) && item.tags.length
      ? item.tags.map(formatTagLabel).filter(Boolean)
      : [formatTagLabel(item?.badge || "NOTÍCIAS")].filter(Boolean);
    let selectedTags = [...initialTags];
    let midPhotos = Array.isArray(item?.midPhotos) ? item.midPhotos.map(p => ({ ...p })) : [];
    const fixedPublishedAt = item?.publishedAt || item?.createdAt || Date.now();
    const fixedDateDefault = item?.dateLabel && item.dateLabel.trim().toLowerCase() !== "hoje"
      ? item.dateLabel
      : formatFixedBrasiliaDate(fixedPublishedAt);

    form.innerHTML = `
      <div class="form-grid-2">
        <div class="field-group">
          <label>Editoria do Portal</label>
          <select class="field-input" id="f_sec">
            <option value="ultimas" ${item?.section === "ultimas" ? "selected" : ""}>Últimas Notícias</option>
            <option value="musica" ${item?.section === "musica" ? "selected" : ""}>Mundo da Música</option>
            <option value="institucional" ${item?.section === "institucional" ? "selected" : ""}>Radar FM 87.9 Muriaé</option>
          </select>
        </div>
        <div class="field-group">
          <label>Adicionar Selo / Chapéu (digite para sugerir ou criar)</label>
          <div style="display:flex;gap:8px;position:relative">
            <input class="field-input" id="f_badge" placeholder="Ex.: EVENTOS, POLÍTICA, ESPORTES..." autocomplete="off">
            <button type="button" class="btn-secondary" id="f_addTagBtn">+ Selo</button>
          </div>
          <div id="f_tagSuggestions" style="display:none;flex-wrap:wrap;gap:6px;margin-top:8px"></div>
        </div>
      </div>

      <div class="field-group">
        <label>Selos Aplicados Nesta Matéria (o 1º será o selo principal)</label>
        <div id="f_selectedTagsBox" style="display:flex;flex-wrap:wrap;gap:8px;min-height:34px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:#f8fafc"></div>
      </div>

      <div class="field-group"><label>Manchete (Título)</label><input class="field-input" id="f_title" value="${escapeAttr(item?.title || "")}" required></div>
      <div class="field-group"><label>Subtítulo</label><input class="field-input" id="f_sub" value="${escapeAttr(item?.subtitle || "")}"></div>
      ${imageInputBlock("f_img", "Foto de Capa", item?.image || "")}

      <div class="field-group">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap">
          <label style="margin:0">Texto Completo da Matéria</label>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn-secondary" id="f_fmtBoldBtn" style="padding:4px 10px;font-size:0.74rem;font-weight:700">Negrito</button>
            <button type="button" class="btn-secondary" id="f_fmtParaBtn" style="padding:4px 10px;font-size:0.74rem">Novo Parágrafo</button>
          </div>
        </div>
        <textarea class="field-input" id="f_content" rows="7" required>${escapeHtml(item?.content || "")}</textarea>
      </div>

      <div class="field-group">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;flex-wrap:wrap">
          <label style="margin:0">Fotos no Meio da Matéria</label>
          <button type="button" class="btn-secondary" id="f_addPhotoBtn">+ Adicionar Foto no Corpo</button>
        </div>
        <div id="f_midPhotosList"></div>
      </div>

      <div class="field-group">
        <label>HTML / Incorporar (opcional — vídeo, post, player)</label>
        <textarea class="field-input" id="f_embed" rows="2" placeholder="Cole aqui código <iframe> ou HTML de incorporação...">${escapeHtml(item?.embedHtml || "")}</textarea>
      </div>

      <div class="form-grid-2">
        <div class="field-group">
          <label>Autor da Matéria (vazio = Redação Radar)</label>
          <input class="field-input" id="f_author" value="${escapeAttr(item?.author || "")}" placeholder="Redação Radar">
        </div>
        <div class="field-group">
          <label>Data Fixada de Publicação</label>
          <input class="field-input" id="f_date" value="${escapeAttr(fixedDateDefault)}">
        </div>
      </div>

      <div class="field-group">
        <label>SEO / Meta Descrição para o Google (opcional)</label>
        <input class="field-input" id="f_seo" value="${escapeAttr(item?.seoDescription || "")}" maxlength="160" placeholder="Resumo direto para mecanismos de busca (até 160 caracteres)">
      </div>

      ${validityFieldsHtml(item)}

      <div class="field-group" style="display:flex;align-items:center;gap:8px">
        <input type="checkbox" id="f_feat" ${item?.featured ? "checked" : ""}>
        <label for="f_feat" style="margin:0">Manchete Principal Grande (Últimas Notícias)</label>
      </div>
      <button type="submit" class="btn-primary">Publicar Matéria</button>
    `;

    const titleInput = document.getElementById("f_title");
    const badgeInput = document.getElementById("f_badge");
    const suggestionsBox = document.getElementById("f_tagSuggestions");
    const selectedTagsBox = document.getElementById("f_selectedTagsBox");
    const contentArea = document.getElementById("f_content");
    const midPhotosList = document.getElementById("f_midPhotosList");
    let tagUiActive = false;

    function renderSelectedTags() {
      if (!selectedTags.length) {
        selectedTagsBox.innerHTML = `<span style="font-size:0.78rem;color:var(--muted)">Nenhum selo selecionado (usará NOTÍCIAS).</span>`;
        return;
      }
      selectedTagsBox.innerHTML = selectedTags.map((tag, idx) => `
        <span class="badge-pill" style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px">
          <span>${idx === 0 ? "★ " : ""}${escapeHtml(tag)}</span>
          <button type="button" data-del-tag="${idx}" style="font-weight:800;color:inherit;line-height:1">×</button>
        </span>
      `).join("");
    }

    function renderTagSuggestions() {
      const qKey = normalizeTagKey(badgeInput.value);
      const titleKey = normalizeTagKey(titleInput.value);
      const allKnown = getKnownNewsTags();

      if (!tagUiActive && !qKey && !titleKey) {
        suggestionsBox.style.display = "none";
        suggestionsBox.innerHTML = "";
        return;
      }

      const matches = allKnown.filter(tag => {
        const tKey = normalizeTagKey(tag);
        if (selectedTags.some(s => normalizeTagKey(s) === tKey)) return false;
        if (qKey) return tKey.includes(qKey);
        if (titleKey) {
          const words = titleKey.split(/\s+/).filter(w => w.length >= 4);
          return words.some(w => tKey.includes(w) || w.includes(tKey));
        }
        return true;
      }).slice(0, 8);

      const exactMatch = allKnown.find(tag => normalizeTagKey(tag) === qKey);
      let html = matches.map(tag => `
        <button type="button" class="btn-secondary" data-pick-tag="${escapeAttr(tag)}" style="padding:4px 10px;font-size:0.74rem">${escapeHtml(tag)}</button>
      `).join("");

      if (qKey && !exactMatch) {
        const typedLabel = formatTagLabel(badgeInput.value);
        html += `
          <button type="button" class="btn-secondary" data-pick-tag="${escapeAttr(typedLabel)}" style="padding:4px 10px;font-size:0.74rem;border-color:var(--primary);color:var(--primary)">
            Criar selo "${escapeHtml(typedLabel)}"
          </button>
        `;
      }

      suggestionsBox.innerHTML = html;
      suggestionsBox.style.display = html ? "flex" : "none";
    }

    function addTagValue(rawVal) {
      const cleanLabel = formatTagLabel(rawVal);
      const cleanKey = normalizeTagKey(cleanLabel);
      if (!cleanKey) return;

      const existingKnown = getKnownNewsTags().find(t => normalizeTagKey(t) === cleanKey);
      const finalLabel = existingKnown || cleanLabel;

      if (!selectedTags.some(s => normalizeTagKey(s) === cleanKey)) {
        selectedTags.push(finalLabel);
      }
      badgeInput.value = "";
      renderSelectedTags();
      renderTagSuggestions();
    }

    function bindPhotoDragAndDrop() {
      let draggedIdx = null;
      midPhotosList.querySelectorAll(".mid-photo-card").forEach(card => {
        card.addEventListener("dragstart", () => {
          draggedIdx = Number(card.dataset.photoIdx);
        });
        card.addEventListener("dragover", e => {
          e.preventDefault();
        });
        card.addEventListener("drop", e => {
          e.preventDefault();
          const targetIdx = Number(card.dataset.photoIdx);
          if (draggedIdx === null || draggedIdx === targetIdx) return;
          midPhotos = collectArticlePhotoRows(form);
          const [moved] = midPhotos.splice(draggedIdx, 1);
          midPhotos.splice(targetIdx, 0, moved);
          draggedIdx = null;
          renderMidPhotos();
        });
      });
    }

    function renderMidPhotos() {
      midPhotosList.innerHTML = buildArticlePhotoRowsHtml(midPhotos);
      bindPhotoDragAndDrop();
    }

    document.getElementById("f_addTagBtn").addEventListener("click", () => addTagValue(badgeInput.value));
    badgeInput.addEventListener("focus", () => {
      tagUiActive = true;
      renderTagSuggestions();
    });
    badgeInput.addEventListener("input", () => {
      tagUiActive = true;
      renderTagSuggestions();
    });
    titleInput.addEventListener("input", () => {
      renderTagSuggestions();
    });
    badgeInput.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        addTagValue(badgeInput.value);
      }
    });

    suggestionsBox.addEventListener("click", e => {
      const btn = e.target.closest("[data-pick-tag]");
      if (btn) addTagValue(btn.dataset.pickTag);
    });

    selectedTagsBox.addEventListener("click", e => {
      const btn = e.target.closest("[data-del-tag]");
      if (btn) {
        selectedTags.splice(Number(btn.dataset.delTag), 1);
        renderSelectedTags();
        renderTagSuggestions();
      }
    });

    document.getElementById("f_fmtBoldBtn").addEventListener("click", () => {
      const start = contentArea.selectionStart || 0;
      const end = contentArea.selectionEnd || 0;
      const selected = contentArea.value.slice(start, end) || "texto em negrito";
      const wrapped = `<strong>${selected}</strong>`;
      contentArea.value = contentArea.value.slice(0, start) + wrapped + contentArea.value.slice(end);
      contentArea.focus();
    });

    document.getElementById("f_fmtParaBtn").addEventListener("click", () => {
      const pos = contentArea.selectionEnd || contentArea.value.length;
      contentArea.value = contentArea.value.slice(0, pos) + "\n\n" + contentArea.value.slice(pos);
      contentArea.focus();
    });

    document.getElementById("f_addPhotoBtn").addEventListener("click", () => {
      midPhotos = collectArticlePhotoRows(form);
      midPhotos.push({ url: "", caption: "", afterParagraph: (midPhotos.length + 1) * 2 });
      renderMidPhotos();
    });

    midPhotosList.addEventListener("click", e => {
      const moveBtn = e.target.closest("[data-move-photo]");
      if (moveBtn) {
        const [idxStr, dirStr] = moveBtn.dataset.movePhoto.split(",");
        const idx = Number(idxStr);
        const dir = Number(dirStr);
        midPhotos = collectArticlePhotoRows(form);
        const nextIdx = idx + dir;
        if (nextIdx >= 0 && nextIdx < midPhotos.length) {
          const [moved] = midPhotos.splice(idx, 1);
          midPhotos.splice(nextIdx, 0, moved);
          renderMidPhotos();
        }
        return;
      }

      const remBtn = e.target.closest("[data-remove-photo]");
      if (remBtn) {
        midPhotos = collectArticlePhotoRows(form);
        midPhotos.splice(Number(remBtn.dataset.removePhoto), 1);
        renderMidPhotos();
      }
    });

    renderSelectedTags();
    renderMidPhotos();

    form.onsubmit = async e => {
      e.preventDefault();
      try {
        if (badgeInput.value.trim()) {
          addTagValue(badgeInput.value);
        }
        const finalTags = selectedTags.length ? [...selectedTags] : ["NOTÍCIAS"];
        const finalPhotos = collectArticlePhotoRows(form).filter(p => p.url);
        const authorVal = (document.getElementById("f_author").value || "").trim() || "Redação Radar";
        const rawDateVal = (document.getElementById("f_date").value || "").trim();
        const dateLabelVal = rawDateVal && rawDateVal.toLowerCase() !== "hoje"
          ? rawDateVal
          : formatFixedBrasiliaDate(fixedPublishedAt);

        const payload = {
          section: document.getElementById("f_sec").value,
          badge: finalTags[0],
          tags: finalTags,
          author: authorVal,
          title: document.getElementById("f_title").value,
          subtitle: document.getElementById("f_sub").value,
          seoDescription: document.getElementById("f_seo").value.trim(),
          image: document.getElementById("f_img").value,
          content: document.getElementById("f_content").value,
          embedHtml: document.getElementById("f_embed").value.trim(),
          midPhotos: finalPhotos,
          dateLabel: dateLabelVal,
          publishedAt: fixedPublishedAt,
          featured: document.getElementById("f_feat").checked,
          createdAt: item?.createdAt || fixedPublishedAt,
          views: isEdit ? getNewsViewsCount(item) : 0,
          ...readValidityPayload()
        };

        await saveNewsTagsToDb(finalTags);
        isEdit ? await db.collection("news").doc(item.id).update(payload) : await db.collection("news").add(payload);
        closeEditorModal();
        notify("Matéria publicada.");
      } catch (err) {
        notify("Erro ao publicar matéria.");
      }
    };
  }

  if (col === "artists") {
    titleEl.textContent = isEdit ? "Editar Artista" : "Novo Artista em Alta";
    form.innerHTML = `
      <div class="field-group"><label>Nome do Artista / Dupla</label><input class="field-input" id="f_name" value="${escapeAttr(item?.name || "")}" required></div>
      ${imageInputBlock("f_img", "Foto Circular do Artista", item?.image || "")}
      <div class="field-group"><label>Ordem</label><input type="number" class="field-input" id="f_order" value="${escapeAttr(item?.order || 1)}"></div>
      ${validityFieldsHtml(item)}
      <button type="submit" class="btn-primary">Salvar Artista</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      try {
        const payload = {
          name: document.getElementById("f_name").value,
          image: document.getElementById("f_img").value,
          order: Number(document.getElementById("f_order").value),
          ...readValidityPayload()
        };
        isEdit ? await db.collection("artists").doc(item.id).update(payload) : await db.collection("artists").add(payload);
        closeEditorModal();
        notify("Artista salvo.");
      } catch (err) {
        notify("Erro ao salvar artista.");
      }
    };
  }

  if (col === "topHits") {
    titleEl.textContent = isEdit ? "Editar Música do Ranking" : "Nova Música no Ranking";
    form.innerHTML = `
      <div class="field-group"><label>Posição (1 a 10)</label><input type="number" class="field-input" id="f_pos" value="${escapeAttr(item?.position || 1)}" required></div>
      <div class="field-group"><label>Nome da Música</label><input class="field-input" id="f_title" value="${escapeAttr(item?.title || "")}" required></div>
      <div class="field-group"><label>Artista</label><input class="field-input" id="f_art" value="${escapeAttr(item?.artist || "")}" required></div>
      ${imageInputBlock("f_img", "Capa do Single / Álbum", item?.image || "")}
      <div class="field-group">
        <label>Link do Clipe no YouTube (toca no espaço Lançamento ao clicar)</label>
        <input type="url" class="field-input" id="f_yt" value="${escapeAttr(item?.youtubeUrl || "")}" placeholder="https://www.youtube.com/watch?v=... ou https://youtu.be/...">
      </div>
      ${validityFieldsHtml(item)}
      <button type="submit" class="btn-primary">Salvar Posição</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const ytUrl = document.getElementById("f_yt").value.trim();
      if (ytUrl && !isValidYoutubeUrl(ytUrl)) {
        notify("Informe um link válido do YouTube (youtube.com ou youtu.be).");
        return;
      }
      try {
        const payload = {
          position: Number(document.getElementById("f_pos").value),
          title: document.getElementById("f_title").value,
          artist: document.getElementById("f_art").value,
          image: document.getElementById("f_img").value,
          youtubeUrl: ytUrl,
          ...readValidityPayload()
        };
        isEdit ? await db.collection("topHits").doc(item.id).update(payload) : await db.collection("topHits").add(payload);
        closeEditorModal();
        notify("Ranking atualizado.");
      } catch (err) {
        notify("Erro ao salvar posição.");
      }
    };
  }

  if (col === "schedule") {
    titleEl.textContent = isEdit ? "Editar Programa" : "Novo Programa na Grade";
    const activeDays = Array.isArray(item?.daysOfWeek) && item.daysOfWeek.length
      ? item.daysOfWeek
      : WEEKDAYS_META.map(w => w.key);

    form.innerHTML = `
      <div class="form-grid-2">
        <div class="field-group"><label>Horário Início (HH:MM)</label><input class="field-input" id="f_start" value="${escapeAttr(item?.startTime || "09:00")}" required></div>
        <div class="field-group"><label>Horário Término (HH:MM)</label><input class="field-input" id="f_end" value="${escapeAttr(item?.endTime || "12:00")}" required></div>
      </div>
      <div class="field-group">
        <label>Dias de Exibição</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:#f8fafc">
          ${WEEKDAYS_META.map(w => `
            <label style="display:inline-flex;align-items:center;gap:5px;margin:0;font-size:0.82rem;cursor:pointer">
              <input type="checkbox" class="f-sched-day" value="${w.key}" ${activeDays.includes(w.key) ? "checked" : ""}>
              <span>${w.label}</span>
            </label>
          `).join("")}
        </div>
      </div>
      <div class="field-group"><label>Nome do Programa</label><input class="field-input" id="f_title" value="${escapeAttr(item?.title || "")}" required></div>
      <div class="field-group"><label>Descrição</label><textarea class="field-input" id="f_desc" rows="3" required>${escapeHtml(item?.description || "")}</textarea></div>
      <div class="field-group"><label>Nome do Locutor</label><input class="field-input" id="f_host" value="${escapeAttr(item?.host || "Althieres Dias")}" required></div>
      ${imageInputBlock("f_img", "Foto do Locutor", item?.hostImage || "")}
      <div class="field-group"><label>Ordem</label><input type="number" class="field-input" id="f_order" value="${escapeAttr(item?.order || 1)}"></div>
      <div class="field-group" style="display:flex;align-items:center;gap:8px">
        <input type="checkbox" id="f_schedFeatured" ${item?.featured ? "checked" : ""}>
        <label for="f_schedFeatured" style="margin:0">Destacar programa na grade</label>
      </div>
      ${validityFieldsHtml(item)}
      <button type="submit" class="btn-primary">Salvar Programa</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const selectedDays = Array.from(form.querySelectorAll(".f-sched-day:checked")).map(cb => cb.value);
      if (!selectedDays.length) {
        notify("Selecione pelo menos um dia da semana.");
        return;
      }
      try {
        const payload = {
          startTime: document.getElementById("f_start").value,
          endTime: document.getElementById("f_end").value,
          daysOfWeek: selectedDays,
          title: document.getElementById("f_title").value,
          description: document.getElementById("f_desc").value,
          host: document.getElementById("f_host").value,
          hostImage: document.getElementById("f_img").value,
          order: Number(document.getElementById("f_order").value),
          featured: Boolean(document.getElementById("f_schedFeatured").checked),
          ...readValidityPayload()
        };
        isEdit ? await db.collection("schedule").doc(item.id).update(payload) : await db.collection("schedule").add(payload);
        closeEditorModal();
        notify("Programação atualizada.");
      } catch (err) {
        notify("Erro ao salvar programa.");
      }
    };
  }

  if (col === "feed") {
    titleEl.textContent = isEdit ? "Editar Post do Feed" : "Novo Card no Tá no Feed";
    form.innerHTML = `
      <div class="field-group"><label>Legenda Curta</label><input class="field-input" id="f_cap" value="${escapeAttr(item?.caption || "")}" required></div>
      ${imageInputBlock("f_img", "Imagem Vertical (9:16)", item?.image || "")}
      <div class="field-group"><label>Link do Post / Reel (@radartvmg)</label><input class="field-input" id="f_link" value="${escapeAttr(item?.link || "https://instagram.com/radartvmg")}" required></div>
      <div class="field-group"><label>Ordem</label><input type="number" class="field-input" id="f_order" value="${escapeAttr(item?.order || 1)}"></div>
      ${validityFieldsHtml(item)}
      <button type="submit" class="btn-primary">Salvar Card</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      try {
        const payload = {
          caption: document.getElementById("f_cap").value,
          image: document.getElementById("f_img").value,
          link: document.getElementById("f_link").value,
          order: Number(document.getElementById("f_order").value),
          ...readValidityPayload()
        };
        isEdit ? await db.collection("feed").doc(item.id).update(payload) : await db.collection("feed").add(payload);
        closeEditorModal();
        notify("Feed atualizado.");
      } catch (err) {
        notify("Erro ao salvar card.");
      }
    };
  }

  document.getElementById("editorModalBg").classList.add("open");
}

function exportListenersCsv() {
  if (!adminState.listeners.length) {
    notify("Nenhum ouvinte cadastrado ainda.");
    return;
  }
  const rows = [["Email", "WhatsApp", "Data"]];
  adminState.listeners.forEach(l => {
    rows.push([l.email, l.phone, new Date(l.createdAt || Date.now()).toLocaleString("pt-BR")]);
  });
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "radar_maniacos_ouvintes.csv";
  link.click();
}

function runListenerRaffle() {
  if (!adminState.listeners.length) {
    notify("Não há ouvintes cadastrados para sortear.");
    return;
  }
  const winner = adminState.listeners[Math.floor(Math.random() * adminState.listeners.length)];
  const box = document.getElementById("raffleResultBox");
  if (box) {
    box.innerHTML = `
      <div style="background:#eef2ff;border:1px solid #c7d2fe;padding:18px;border-radius:10px;margin-top:16px">
        <div style="font-size:0.75rem;font-weight:800;color:var(--primary);text-transform:uppercase">Ouvinte Sorteado</div>
        <div style="font-size:1.15rem;font-weight:800;margin:4px 0">${escapeHtml(winner.email)}</div>
        <div style="font-size:0.95rem;font-weight:600">WhatsApp: ${escapeHtml(winner.phone)}</div>
      </div>
    `;
  }
}

function renderActiveTab() {
  const container = document.getElementById("cmsContent");
  if (!container) return;
  const tab = adminState.tab;
  const nowMs = Date.now();
  syncAutodjWorkspaceVisibility();

  if (tab === "autodj") {
    attachAutodjListeners();
    bindAutodjWorkspaceForms();
    updateAutodjWorkspaceDom();
    renderAutodjAutomationConsole(container);
    return;
  }

  const autoConsole = container.querySelector("#autodjAutomationConsole");
  if (autoConsole) autoConsole.remove();
  const extraCard = container.querySelector("#autodjExtraScheduleCard");
  if (extraCard) extraCard.remove();

  if (tab === "overview") {
    const todayKey = getBrasiliaDateKey();
    const todayVisits = Number(adminState.dailyVisits[todayKey] || 0);
    const total7Days = getLast7DaysKeys().reduce((acc, k) => acc + Number(adminState.dailyVisits[k] || 0), 0);
    const aggregatedVotes = getAggregatedTrackVotes();
    const totalVotes = aggregatedVotes.reduce((acc, v) => acc + v.likes + v.dislikes, 0);
    const totalNewsViews = adminState.news.reduce((acc, n) => acc + getNewsViewsCount(n), 0);
    const metrics = getAudienceMetricsSummary();

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><span>Online no Momento</span><strong>${adminState.onlineCount}</strong></div>
        <div class="kpi-card"><span>Acessos Hoje</span><strong>${todayVisits}</strong></div>
        <div class="kpi-card"><span>Acessos (7 Dias)</span><strong>${total7Days}</strong></div>
        <div class="kpi-card"><span>Tempo Médio na Página</span><strong>${formatSecondsDuration(metrics.avgSeconds)}</strong></div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2>Gráfico de Acessos Diários (Últimos 7 Dias)</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <span class="badge-pill">Leituras em Matérias: ${totalNewsViews}</span>
            <span class="badge-pill">Total de Votos: ${totalVotes}</span>
          </div>
        </div>
        ${renderVisitsChartHtml()}
      </div>

      <div class="form-grid-2">
        <div class="panel-card">
          <div class="panel-header"><h2>Aparelhos e Sistemas</h2></div>
          ${metrics.topOs.length ? metrics.topOs.map(([label, qty]) => `
            <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);font-size:0.86rem">
              <span>${escapeHtml(label)}</span>
              <strong>${qty}</strong>
            </div>
          `).join("") : `<p style="font-size:0.84rem;color:var(--muted)">Aguardando dados de sessões.</p>`}
        </div>

        <div class="panel-card">
          <div class="panel-header"><h2>Países que Entraram</h2></div>
          ${metrics.topCountries.length ? metrics.topCountries.map(([country, qty]) => `
            <div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);font-size:0.86rem">
              <span>${escapeHtml(country)}</span>
              <strong>${qty}</strong>
            </div>
          `).join("") : `<p style="font-size:0.84rem;color:var(--muted)">Aguardando dados de sessões.</p>`}
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header"><h2>Status da Transmissão e Integrações</h2></div>
        <p style="font-size:0.9rem;color:#334155;line-height:1.7">
          <strong>Streaming Ativo:</strong> ${escapeHtml(adminState.settings.streamUrl)}<br>
          <strong>Metadados RDS:</strong> ${escapeHtml(adminState.settings.rdsUrl)}<br>
          <strong>Upload Direto ImgBB:</strong> ${adminState.settings.imgbbApiKey ? "Configurado e ativo" : "Aguardando chave API na aba Configurações"}
        </p>
      </div>
    `;
  }

  if (tab === "votes") {
    const rows = getAggregatedTrackVotes();
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Votos por Música (Acumulado Sem Duplicar Linhas)</h2>
          <span class="badge-pill">${rows.length} música(s)</span>
        </div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Música</th>
              <th>Artista</th>
              <th>Likes</th>
              <th>Deslikes</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            ${rows.length ? rows.map(r => `
              <tr>
                <td><strong>${escapeHtml(r.title)}</strong></td>
                <td>${escapeHtml(r.artist)}</td>
                <td><span class="badge-pill badge-like">Like: ${r.likes}</span></td>
                <td><span class="badge-pill badge-dislike">Deslike: ${r.dislikes}</span></td>
                <td>
                  <button class="btn-danger" onclick="deleteAggregatedTrackVote('${escapeAttr(r.docIds.join(","))}')">Excluir</button>
                </td>
              </tr>
            `).join("") : `<tr><td colspan="5" style="color:var(--muted)">Nenhum voto registrado ainda.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "banners") {
    const allSorted = getSortedBanners();
    const visibleBanners = applyLifecycleFilter(allSorted, nowMs);
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Banners Principais do Topo (Hero)</h2>
          <button class="btn-primary" onclick="openCollectionModal('banners')">Novo Banner</button>
        </div>
        ${renderLifecycleToolbarHtml("banners", allSorted, nowMs)}
        <p style="font-size:0.8rem;color:var(--muted);margin-bottom:12px">Arraste uma linha para reordenar os slides ou use as setas. Título, etiqueta e botão são opcionais.</p>
        <div style="overflow-x:auto">
          <table class="data-table">
            <thead><tr><th>Ordem</th><th>Imagem</th><th>Etiqueta</th><th>Título</th><th>Tempo</th><th>Destino</th><th>Vigência / Status</th><th>Ações</th></tr></thead>
            <tbody id="bannersSortableTbody">
              ${visibleBanners.length ? visibleBanners.map(b => {
                const realIdx = allSorted.findIndex(item => item.id === b.id);
                const isHidden = Boolean(b.hidden === true || b.visible === false);
                const tagText = String(b.tag || "").trim();
                const titleText = String(b.title || "").trim();
                const durVal = Number(b.durationSeconds ?? b.duration ?? 7) || 7;
                const newTab = Boolean(b.openInNewTab || b.newTab || b.targetBlank);
                const linkText = String(b.buttonLink || "").trim();
                const destHtml = linkText
                  ? `<span style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap">${formatBannerDestinationLabel(linkText)}${newTab ? `<span class="badge-pill">Nova aba</span>` : ""}</span>`
                  : `<span style="color:var(--muted)">—</span>`;
                return `
                  <tr data-banner-idx="${realIdx}">
                    <td style="white-space:nowrap">
                      <span style="margin-right:6px;color:var(--muted);font-weight:700">☰ ${realIdx + 1}</span>
                      <button type="button" class="btn-secondary" style="padding:3px 7px;font-size:0.72rem" ${realIdx === 0 ? "disabled" : ""} onclick="moveBannerInList(${realIdx},${realIdx - 1})">↑</button>
                      <button type="button" class="btn-secondary" style="padding:3px 7px;font-size:0.72rem" ${realIdx === allSorted.length - 1 ? "disabled" : ""} onclick="moveBannerInList(${realIdx},${realIdx + 1})">↓</button>
                    </td>
                    <td><img class="thumb-mini" src="${escapeAttr(b.image)}" alt=""></td>
                    <td>${tagText ? `<span class="badge-pill">${escapeHtml(tagText)}</span>` : `<span style="color:var(--muted);font-size:0.76rem">Sem etiqueta</span>`}</td>
                    <td>${titleText ? `<strong>${escapeHtml(titleText)}</strong>` : `<span style="color:var(--muted);font-size:0.78rem">Apenas imagem</span>`}</td>
                    <td><span class="badge-pill">${durVal}s</span></td>
                    <td style="max-width:220px;overflow:hidden;text-overflow:ellipsis">${destHtml}</td>
                    <td>${getValidityBadgeHtml(b, nowMs)}</td>
                    <td style="white-space:nowrap">
                      <div style="display:flex;gap:6px;flex-wrap:nowrap">
                        <button class="btn-secondary" onclick="toggleItemHidden('banners','${escapeAttr(b.id)}',${isHidden})">${isHidden ? "Exibir" : "Ocultar"}</button>
                        <button class="btn-secondary" onclick='openCollectionModal("banners", ${escapeAttr(JSON.stringify(b))})'>Editar</button>
                        <button class="btn-danger" onclick="deleteDoc('banners','${escapeAttr(b.id)}')">Excluir</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join("") : `<tr><td colspan="8" style="color:var(--muted)">Nenhum banner encontrado neste filtro.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    bindBannerTableDragAndDrop(container);
  }

  if (tab === "promos") {
    const allSorted = adminState.promos.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const filteredList = applyLifecycleFilter(allSorted, nowMs);
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Cards de Promoções e Parceiros</h2>
          <button class="btn-primary" onclick="openCollectionModal('promos')">Nova Promoção</button>
        </div>
        ${renderLifecycleToolbarHtml("promos", allSorted, nowMs)}
        <table class="data-table">
          <thead><tr><th>Ordem</th><th>Banner</th><th>Título</th><th>Link</th><th>Vigência / Status</th><th>Ações</th></tr></thead>
          <tbody>
            ${filteredList.length ? filteredList.map(p => {
              const isHidden = Boolean(p.hidden === true || p.visible === false);
              return `
                <tr>
                  <td>${p.order || 1}</td>
                  <td><img class="thumb-mini" src="${escapeAttr(p.image)}" alt=""></td>
                  <td><strong>${escapeHtml(p.title)}</strong></td>
                  <td>${escapeHtml(p.link)}</td>
                  <td>${getValidityBadgeHtml(p, nowMs)}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn-secondary" onclick="toggleItemHidden('promos','${escapeAttr(p.id)}',${isHidden})">${isHidden ? "Exibir" : "Ocultar"}</button>
                    <button class="btn-secondary" onclick='openCollectionModal("promos", ${escapeAttr(JSON.stringify(p))})'>Editar</button>
                    <button class="btn-danger" onclick="deleteDoc('promos','${escapeAttr(p.id)}')">Excluir</button>
                  </td>
                </tr>
              `;
            }).join("") : `<tr><td colspan="6" style="color:var(--muted)">Nenhuma promoção encontrada neste filtro.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "news") {
    const allSorted = adminState.news.slice().sort((a, b) => (b.publishedAt || b.createdAt || 0) - (a.publishedAt || a.createdAt || 0));
    const filteredList = applyLifecycleFilter(allSorted, nowMs);
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Matérias e Editorias do Site</h2>
          <button class="btn-primary" onclick="openCollectionModal('news')">Publicar Matéria</button>
        </div>
        ${renderLifecycleToolbarHtml("news", allSorted, nowMs)}
        <table class="data-table">
          <thead><tr><th>Capa</th><th>Editoria</th><th>Selos</th><th>Manchete</th><th>Visualizações</th><th>Autor</th><th>Data</th><th>Vigência / Status</th><th>Ações</th></tr></thead>
          <tbody>
            ${filteredList.length ? filteredList.map(n => {
              const tags = Array.isArray(n.tags) && n.tags.length ? n.tags : [n.badge || "NOTÍCIAS"];
              const fixedDate = (n.dateLabel && n.dateLabel.trim().toLowerCase() !== "hoje")
                ? n.dateLabel
                : formatFixedBrasiliaDate(n.publishedAt || n.createdAt || Date.now());
              const isHidden = Boolean(n.hidden === true || n.visible === false);
              const viewsCount = getNewsViewsCount(n);
              return `
                <tr>
                  <td><img class="thumb-mini" src="${escapeAttr(n.image)}" alt=""></td>
                  <td><span class="badge-pill">${escapeHtml(n.section || "ultimas")}</span></td>
                  <td>${tags.map(t => `<span class="badge-pill" style="margin:2px">${escapeHtml(t)}</span>`).join("")}</td>
                  <td><strong>${escapeHtml(n.title)}</strong></td>
                  <td><span class="badge-pill">${viewsCount}</span></td>
                  <td>${escapeHtml(n.author || "Redação Radar")}</td>
                  <td>${escapeHtml(fixedDate)}</td>
                  <td>${getValidityBadgeHtml(n, nowMs)}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn-secondary" onclick="toggleItemHidden('news','${escapeAttr(n.id)}',${isHidden})">${isHidden ? "Exibir" : "Ocultar"}</button>
                    <button class="btn-secondary" onclick='openCollectionModal("news", ${escapeAttr(JSON.stringify(n))})'>Editar</button>
                    <button class="btn-danger" onclick="deleteDoc('news','${escapeAttr(n.id)}')">Excluir</button>
                  </td>
                </tr>
              `;
            }).join("") : `<tr><td colspan="9" style="color:var(--muted)">Nenhuma matéria encontrada neste filtro.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "artists") {
    const allSorted = adminState.artists.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const filteredList = applyLifecycleFilter(allSorted, nowMs);
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Artistas em Alta</h2>
          <button class="btn-primary" onclick="openCollectionModal('artists')">Adicionar Artista</button>
        </div>
        ${renderLifecycleToolbarHtml("artists", allSorted, nowMs)}
        <table class="data-table">
          <thead><tr><th>Ordem</th><th>Foto</th><th>Nome</th><th>Vigência / Status</th><th>Ações</th></tr></thead>
          <tbody>
            ${filteredList.length ? filteredList.map(a => {
              const isHidden = Boolean(a.hidden === true || a.visible === false);
              return `
                <tr>
                  <td>${a.order || 1}</td>
                  <td><img class="thumb-mini" style="border-radius:50%;width:44px;height:44px" src="${escapeAttr(a.image)}" alt=""></td>
                  <td><strong>${escapeHtml(a.name)}</strong></td>
                  <td>${getValidityBadgeHtml(a, nowMs)}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn-secondary" onclick="toggleItemHidden('artists','${escapeAttr(a.id)}',${isHidden})">${isHidden ? "Exibir" : "Ocultar"}</button>
                    <button class="btn-secondary" onclick='openCollectionModal("artists", ${escapeAttr(JSON.stringify(a))})'>Editar</button>
                    <button class="btn-danger" onclick="deleteDoc('artists','${escapeAttr(a.id)}')">Excluir</button>
                  </td>
                </tr>
              `;
            }).join("") : `<tr><td colspan="5" style="color:var(--muted)">Nenhum artista encontrado neste filtro.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "launch") {
    const l = adminState.launch;
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header"><h2>Seção Lançamento (Clipe em Destaque)</h2></div>
        <form id="launchForm">
          <div class="field-group"><label>Etiqueta</label><input class="field-input" id="l_kicker" value="${escapeAttr(l.kicker || "")}" required></div>
          <div class="field-group"><label>Título do Lançamento</label><input class="field-input" id="l_title" value="${escapeAttr(l.title || "")}" required></div>
          ${imageInputBlock("l_img", "Imagem Panorâmica de Fundo", l.image || "")}
          <div class="form-grid-2">
            <div class="field-group"><label>Link do Clipe no YouTube</label><input class="field-input" id="l_yt" value="${escapeAttr(l.youtubeUrl || "")}" required></div>
            <div class="field-group"><label>Link do Canal (@radartvmg)</label><input class="field-input" id="l_ch" value="${escapeAttr(l.channelUrl || "")}" required></div>
          </div>
          <button type="submit" class="btn-primary">Salvar Lançamento</button>
        </form>
      </div>
    `;
    document.getElementById("launchForm").onsubmit = async e => {
      e.preventDefault();
      const ytUrl = document.getElementById("l_yt").value.trim();
      if (!isValidYoutubeUrl(ytUrl)) {
        notify("Informe um link válido do YouTube (youtube.com ou youtu.be).");
        return;
      }
      try {
        await db.collection("site_data").doc("launch").set({
          kicker: document.getElementById("l_kicker").value,
          title: document.getElementById("l_title").value,
          image: document.getElementById("l_img").value,
          youtubeUrl: ytUrl,
          channelUrl: document.getElementById("l_ch").value
        });
        notify("Seção Lançamento atualizada.");
      } catch (err) {
        notify("Erro ao salvar lançamento.");
      }
    };
  }

  if (tab === "topHits") {
    const allSorted = adminState.topHits.slice().sort((a, b) => a.position - b.position);
    const filteredList = applyLifecycleFilter(allSorted, nowMs);
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>As Mais Tocadas da Semana</h2>
          <button class="btn-primary" onclick="openCollectionModal('topHits')">Adicionar Música</button>
        </div>
        ${renderLifecycleToolbarHtml("topHits", allSorted, nowMs)}
        <table class="data-table">
          <thead><tr><th>Posição</th><th>Capa</th><th>Música</th><th>Artista</th><th>Clipe (YouTube)</th><th>Vigência / Status</th><th>Ações</th></tr></thead>
          <tbody>
            ${filteredList.length ? filteredList.map(t => {
              const isHidden = Boolean(t.hidden === true || t.visible === false);
              return `
                <tr>
                  <td><strong>#${t.position}</strong></td>
                  <td><img class="thumb-mini" src="${escapeAttr(t.image)}" alt=""></td>
                  <td><strong>${escapeHtml(t.title)}</strong></td>
                  <td>${escapeHtml(t.artist)}</td>
                  <td>${t.youtubeUrl ? `<a href="${escapeAttr(t.youtubeUrl)}" target="_blank" rel="noopener" class="badge-pill">YouTube</a>` : `<span style="color:var(--muted);font-size:0.76rem">Sem link</span>`}</td>
                  <td>${getValidityBadgeHtml(t, nowMs)}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn-secondary" onclick="toggleItemHidden('topHits','${escapeAttr(t.id)}',${isHidden})">${isHidden ? "Exibir" : "Ocultar"}</button>
                    <button class="btn-secondary" onclick='openCollectionModal("topHits", ${escapeAttr(JSON.stringify(t))})'>Editar</button>
                    <button class="btn-danger" onclick="deleteDoc('topHits','${escapeAttr(t.id)}')">Excluir</button>
                  </td>
                </tr>
              `;
            }).join("") : `<tr><td colspan="7" style="color:var(--muted)">Nenhuma música encontrada neste filtro.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "schedule") {
    const allSorted = adminState.schedule.slice().sort((a, b) => {
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      return (a.order || 0) - (b.order || 0);
    });
    const filteredList = applyLifecycleFilter(allSorted, nowMs);
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Grade de Programação Diária</h2>
          <button class="btn-primary" onclick="openCollectionModal('schedule')">Novo Programa</button>
        </div>
        ${renderLifecycleToolbarHtml("schedule", allSorted, nowMs)}
        <table class="data-table">
          <thead><tr><th>Horário</th><th>Dias</th><th>Foto</th><th>Programa</th><th>Locutor</th><th>Vigência / Status</th><th>Ações</th></tr></thead>
          <tbody>
            ${filteredList.length ? filteredList.map(s => {
              const isHidden = Boolean(s.hidden === true || s.visible === false);
              const isFeatured = Boolean(s.featured);
              return `
                <tr>
                  <td><strong>${escapeHtml(s.startTime)} - ${escapeHtml(s.endTime)}</strong></td>
                  <td><span class="badge-pill">${escapeHtml(formatWeekdaysLabel(s.daysOfWeek))}</span></td>
                  <td><img class="thumb-mini" style="border-radius:50%;width:44px;height:44px" src="${escapeAttr(s.hostImage)}" alt=""></td>
                  <td>
                    <strong>${escapeHtml(s.title)}</strong>
                    ${isFeatured ? `<span class="badge-pill" style="margin-left:6px;background:#dbeafe;color:#1e40af">★ Destaque</span>` : ""}
                  </td>
                  <td>${escapeHtml(s.host)}</td>
                  <td>${getValidityBadgeHtml(s, nowMs)}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn-secondary" style="${isFeatured ? "border-color:#2563eb;color:#1d4ed8;font-weight:700" : ""}" onclick="toggleScheduleFeatured('${escapeAttr(s.id)}',${isFeatured})">${isFeatured ? "★ Destacado" : "Destacar"}</button>
                    <button class="btn-secondary" onclick="toggleItemHidden('schedule','${escapeAttr(s.id)}',${isHidden})">${isHidden ? "Exibir" : "Ocultar"}</button>
                    <button class="btn-secondary" onclick='openCollectionModal("schedule", ${escapeAttr(JSON.stringify(s))})'>Editar</button>
                    <button class="btn-danger" onclick="deleteDoc('schedule','${escapeAttr(s.id)}')">Excluir</button>
                  </td>
                </tr>
              `;
            }).join("") : `<tr><td colspan="7" style="color:var(--muted)">Nenhum programa encontrado neste filtro.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "feed") {
    const allSorted = adminState.feed.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const filteredList = applyLifecycleFilter(allSorted, nowMs);
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Tá no Feed! (@radartvmg)</h2>
          <button class="btn-primary" onclick="openCollectionModal('feed')">Novo Card</button>
        </div>
        ${renderLifecycleToolbarHtml("feed", allSorted, nowMs)}
        <table class="data-table">
          <thead><tr><th>Ordem</th><th>Imagem</th><th>Legenda</th><th>Vigência / Status</th><th>Ações</th></tr></thead>
          <tbody>
            ${filteredList.length ? filteredList.map(f => {
              const isHidden = Boolean(f.hidden === true || f.visible === false);
              return `
                <tr>
                  <td>${f.order || 1}</td>
                  <td><img class="thumb-mini" src="${escapeAttr(f.image)}" alt=""></td>
                  <td>${escapeHtml(f.caption)}</td>
                  <td>${getValidityBadgeHtml(f, nowMs)}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn-secondary" onclick="toggleItemHidden('feed','${escapeAttr(f.id)}',${isHidden})">${isHidden ? "Exibir" : "Ocultar"}</button>
                    <button class="btn-secondary" onclick='openCollectionModal("feed", ${escapeAttr(JSON.stringify(f))})'>Editar</button>
                    <button class="btn-danger" onclick="deleteDoc('feed','${escapeAttr(f.id)}')">Excluir</button>
                  </td>
                </tr>
              `;
            }).join("") : `<tr><td colspan="5" style="color:var(--muted)">Nenhum card encontrado neste filtro.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "listeners") {
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Ouvintes Cadastrados — Radar Maníacos (${adminState.listeners.length})</h2>
          <div style="display:flex;gap:10px">
            <button class="btn-secondary" onclick="exportListenersCsv()">Exportar Planilha CSV</button>
            <button class="btn-primary" onclick="runListenerRaffle()">Sortear Ouvinte Ao Vivo</button>
          </div>
        </div>
        <div id="raffleResultBox"></div>
        <table class="data-table" style="margin-top:16px">
          <thead><tr><th>E-mail</th><th>WhatsApp</th><th>Data de Cadastro</th><th>Ações</th></tr></thead>
          <tbody>
            ${adminState.listeners.map(l => `
              <tr>
                <td><strong>${escapeHtml(l.email)}</strong></td>
                <td>${escapeHtml(l.phone)}</td>
                <td>${escapeHtml(new Date(l.createdAt || Date.now()).toLocaleString("pt-BR"))}</td>
                <td><button class="btn-danger" onclick="deleteDoc('listeners','${escapeAttr(l.id)}')">Remover</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "settings") {
    const s = adminState.settings;
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header"><h2>Configurações Gerais, Áudio, ImgBB e Contatos</h2></div>
        <form id="settingsForm">
          <div class="form-grid-2">
            <div class="field-group"><label>Nome da Emissora</label><input class="field-input" id="s_name" value="${escapeAttr(s.stationName)}"></div>
            <div class="field-group"><label>Identificação Praça / Frequência</label><input class="field-input" id="s_city" value="${escapeAttr(s.cityLabel)}"></div>
          </div>
          ${imageInputBlock("s_logo", "URL da Logo Oficial", s.logoUrl)}
          <div class="form-grid-2">
            <div class="field-group"><label>URL do Streaming Ao Vivo (Zeno.fm)</label><input class="field-input" id="s_stream" value="${escapeAttr(s.streamUrl)}"></div>
            <div class="field-group"><label>URL API RDS (Metadados Zeno.fm)</label><input class="field-input" id="s_rds" value="${escapeAttr(s.rdsUrl)}"></div>
          </div>
          <div class="form-grid-2">
            <div class="field-group"><label>Chave API ImgBB (Para upload direto de fotos)</label><input class="field-input" id="s_imgbb" value="${escapeAttr(s.imgbbApiKey || "")}" placeholder="Cole sua API Key gratuita do imgbb.com aqui"></div>
            <div class="field-group"><label>Link do Aplicativo (QR Code)</label><input class="field-input" id="s_app" value="${escapeAttr(s.appUrl)}"></div>
          </div>
          <div class="form-grid-2">
            <div class="field-group"><label>WhatsApp / Comercial / Administrativo</label><input class="field-input" id="s_wa" value="${escapeAttr(s.whatsapp)}"></div>
            <div class="field-group"><label>Arroba Instagram</label><input class="field-input" id="s_ig" value="${escapeAttr(s.instagramHandle)}"></div>
          </div>
          <div class="form-grid-2">
            <div class="field-group"><label>Endereço Linha 1</label><input class="field-input" id="s_addr1" value="${escapeAttr(s.addressLine1)}"></div>
            <div class="field-group"><label>Endereço Linha 2</label><input class="field-input" id="s_addr2" value="${escapeAttr(s.addressLine2)}"></div>
          </div>
          <div class="field-group"><label>Texto Institucional (A Radar)</label><textarea class="field-input" id="s_about" rows="4">${escapeHtml(s.aboutText || "")}</textarea></div>
          <div class="form-grid-2">
            <div class="field-group"><label>Título Seção Cadastro</label><input class="field-input" id="s_mtitle" value="${escapeAttr(s.promoClubTitle)}"></div>
            <div class="field-group"><label>Subtítulo Seção Cadastro</label><input class="field-input" id="s_msub" value="${escapeAttr(s.promoClubSubtitle)}"></div>
          </div>
          <button type="submit" class="btn-primary">Salvar Todas as Configurações</button>
        </form>
      </div>
    `;
    document.getElementById("settingsForm").onsubmit = async e => {
      e.preventDefault();
      try {
        const phoneVal = document.getElementById("s_wa").value;
        const updated = {
          stationName: document.getElementById("s_name").value,
          cityLabel: document.getElementById("s_city").value,
          logoUrl: document.getElementById("s_logo").value,
          streamUrl: document.getElementById("s_stream").value,
          rdsUrl: document.getElementById("s_rds").value,
          imgbbApiKey: document.getElementById("s_imgbb").value.trim(),
          appUrl: document.getElementById("s_app").value,
          whatsapp: phoneVal,
          phoneCommercial: phoneVal,
          phoneAdmin: phoneVal,
          instagramHandle: document.getElementById("s_ig").value,
          addressLine1: document.getElementById("s_addr1").value,
          addressLine2: document.getElementById("s_addr2").value,
          aboutText: document.getElementById("s_about").value,
          promoClubTitle: document.getElementById("s_mtitle").value,
          promoClubSubtitle: document.getElementById("s_msub").value
        };
        await db.collection("site_data").doc("settings").set(updated, { merge: true });
        adminState.settings = { ...adminState.settings, ...updated };
        notify("Configurações salvas e aplicadas ao portal.");
      } catch (err) {
        notify("Erro ao salvar configurações.");
      }
    };
  }
}

function attachCollectionListener(colKey) {
  if (activeUnsubs.has(colKey)) return;

  if (colKey === "launch") {
    const unsub = db.collection("site_data").doc("launch").onSnapshot(d => {
      if (d.exists) adminState.launch = { ...adminState.launch, ...d.data() };
      if (adminState.tab === "launch") renderActiveTab();
    });
    activeUnsubs.set(colKey, unsub);
    return;
  }

  if (colKey === "track_votes") {
    const unsub = db.collection("track_votes").onSnapshot(snap => {
      adminState.trackVotes = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (adminState.tab === "votes" || adminState.tab === "overview") renderActiveTab();
    });
    activeUnsubs.set(colKey, unsub);
    return;
  }

  if (colKey === "site_visits_daily") {
    const unsub = db.collection("site_visits_daily").onSnapshot(snap => {
      const map = {};
      snap.docs.forEach(d => {
        const data = d.data() || {};
        map[data.date || d.id] = Number(data.count || 0);
      });
      adminState.dailyVisits = map;
      if (adminState.tab === "overview") renderActiveTab();
    });
    activeUnsubs.set(colKey, unsub);
    return;
  }

  if (colKey === "site_presence") {
    const unsub = db.collection("site_presence").onSnapshot(snap => {
      const cutoff = Date.now() - 75000;
      let activeUsers = 0;
      const rows = [];
      snap.docs.forEach(d => {
        const data = d.data() || {};
        rows.push({ id: d.id, ...data });
        const lastSeen = Number(data.lastSeen || 0);
        if (lastSeen >= cutoff) activeUsers += 1;
      });
      adminState.presenceSessions = rows;
      adminState.onlineCount = activeUsers;
      if (adminState.tab === "overview") renderActiveTab();
    });
    activeUnsubs.set(colKey, unsub);
    return;
  }

  const unsub = db.collection(colKey).onSnapshot(snap => {
    const stateKey = colKey === "news_tags" ? "newsTags" : colKey;
    adminState[stateKey] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderActiveTab();
  });
  activeUnsubs.set(colKey, unsub);
}

function syncListenersForTab(tabName) {
  const needed = new Set(TAB_COLLECTIONS_MAP[tabName] || []);
  for (const [colKey, unsub] of activeUnsubs.entries()) {
    if (!needed.has(colKey)) {
      if (typeof unsub === "function") unsub();
      activeUnsubs.delete(colKey);
    }
  }
  needed.forEach(colKey => attachCollectionListener(colKey));
}

function initAdminListeners() {
  db.collection("site_data").doc("settings").onSnapshot(d => {
    if (d.exists) adminState.settings = { ...adminState.settings, ...d.data() };
    renderActiveTab();
  });

  syncListenersForTab(adminState.tab);
  attachAutodjListeners();

  if (presenceTimerId) clearInterval(presenceTimerId);
  presenceTimerId = setInterval(() => {
    if (adminState.tab === "overview") renderActiveTab();
  }, 15000);
}

function enterDashboard() {
  const loginScreen = document.getElementById("loginScreen");
  const cmsLayout = document.getElementById("cmsLayout");
  if (loginScreen) loginScreen.style.display = "none";
  if (cmsLayout) cmsLayout.classList.add("active");
  initAdminListeners();
}

document.addEventListener("DOMContentLoaded", () => {
  const imagePicker = document.getElementById("hiddenImagePicker");
  if (imagePicker) {
    imagePicker.addEventListener("change", async e => {
      const file = e.target.files[0];
      const targetInputId = adminState.uploadTargetInputId;
      if (!file || !targetInputId) return;

      adminState.isUploadingImage = true;
      notify("Enviando imagem...");
      const formData = new FormData();
      formData.append("image", file);
      try {
        const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(adminState.settings.imgbbApiKey)}`, {
          method: "POST",
          body: formData
        });
        const data = await res.json();
        if (data.success && data.data && data.data.url) {
          const targetEl = document.getElementById(targetInputId);
          if (targetEl) {
            targetEl.value = data.data.url;
            targetEl.dispatchEvent(new Event("input", { bubbles: true }));
          }
          notify("Imagem enviada com sucesso.");
        } else {
          notify("Falha ao enviar imagem. Verifique sua chave ImgBB.");
        }
      } catch (err) {
        notify("Erro de conexão ao enviar imagem.");
      } finally {
        adminState.isUploadingImage = false;
        adminState.uploadTargetInputId = null;
        e.target.value = "";
      }
    });
  }

  if (sessionStorage.getItem("radar_admin_auth") === "1") {
    enterDashboard();
  }

  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async e => {
      e.preventDefault();
      const u = document.getElementById("loginUser").value.trim();
      const p = document.getElementById("loginPass").value;
      const expectedU = await sha256Hex(decodeSeed(RADAR_CONFIG.authSeed.u));
      const expectedP = await sha256Hex(decodeSeed(RADAR_CONFIG.authSeed.p));
      const inputU = await sha256Hex(u);
      const inputP = await sha256Hex(p);

      if (inputU === expectedU && inputP === expectedP) {
        sessionStorage.setItem("radar_admin_auth", "1");
        enterDashboard();
      } else {
        notify("Usuário ou senha inválidos.");
      }
    });
  }

  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      sessionStorage.removeItem("radar_admin_auth");
      window.location.reload();
    });
  }

  const seedBtn = document.getElementById("seedFirebaseBtn");
  if (seedBtn) {
    seedBtn.addEventListener("click", seedDefaultData);
  }

  document.querySelectorAll(".nav-tab").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-tab").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      adminState.tab = btn.dataset.tab;
      adminState.tabFilter = "all";
      const heading = document.getElementById("pageHeading");
      if (heading) heading.textContent = btn.textContent;
      syncListenersForTab(adminState.tab);
      renderActiveTab();
    });
  });
});
