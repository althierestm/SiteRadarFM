firebase.initializeApp(RADAR_CONFIG.firebase);
const db = firebase.firestore();

const AUTODJ_RTDB_URL = "https://site-radar-fm-default-rtdb.firebaseio.com";
const R2_SIGN_ENDPOINT = "/api/upload-r2";
const ADMIN_UPLOAD_TOKEN = "RadarFM@2026"; 

let autodjAudioPicker = null;
let autodjListenersAttached = false;
let adminCueAudio = null;
let adminCueTrackId = null;

function getAutodjDb() {
  try {
    return firebase.database(firebase.app(), AUTODJ_RTDB_URL);
  } catch (_) {
    return firebase.database();
  }
}

function getUploadHeaders() {
  const headers = { "Content-Type": "application/json" };
  const cfgToken = String(adminState.autodjConfig?.uploadToken || "").trim();
  const token = cfgToken || String(ADMIN_UPLOAD_TOKEN || "").trim();
  if (token) {
    headers["x-admin-token"] = token;
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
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
  autodjConfig: { vinheta_a_cada_n_musicas: 2, usar_vinheta_antes_do_pedido: true, uploadEndpoint: "", uploadToken: "" },
  autodjBlocks: [],
  autodjTracks: [],
  autodjJingles: [],
  autodjHistory: [],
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

function readAudioDurationSec(file) {
  return new Promise(resolve => {
    const tmpAudio = document.createElement("audio");
    const objUrl = URL.createObjectURL(file);
    tmpAudio.preload = "metadata";
    tmpAudio.src = objUrl;
    const done = val => {
      URL.revokeObjectURL(objUrl);
      resolve(Number.isFinite(val) && val > 2 ? Math.round(val) : 180);
    };
    tmpAudio.onloadedmetadata = () => done(tmpAudio.duration);
    tmpAudio.onerror = () => done(180);
    setTimeout(() => done(180), 4000);
  });
}

function refreshCueButtons() {
  document.querySelectorAll("[data-cue-id]").forEach(btn => {
    const isPlaying = btn.dataset.cueId === adminCueTrackId && adminCueAudio && !adminCueAudio.paused;
    btn.textContent = isPlaying ? "⏹ Parar" : "🎧 Ouvir";
    btn.style.borderColor = isPlaying ? "#dc2626" : "";
    btn.style.color = isPlaying ? "#dc2626" : "";
  });
}

function toggleAdminCue(trackId) {
  const track = adminState.autodjTracks.find(t => t.id === trackId);
  if (!track || !track.url) {
    notify("Áudio sem URL válida.");
    return;
  }

  if (!adminCueAudio) {
    adminCueAudio = new Audio();
    adminCueAudio.preload = "auto";
    adminCueAudio.onended = () => {
      adminCueTrackId = null;
      refreshCueButtons();
    };
  }

  if (adminCueTrackId === trackId && !adminCueAudio.paused) {
    adminCueAudio.pause();
    adminCueAudio.currentTime = 0;
    adminCueTrackId = null;
  } else {
    adminCueAudio.src = track.url;
    adminCueAudio.play().catch(() => notify("Clique novamente para liberar o áudio."));
    adminCueTrackId = trackId;
  }
  refreshCueButtons();
}

async function uploadBatchTracksToR2(fileList) {
  const files = Array.from(fileList || []).filter(f => f.type.startsWith("audio/") || /\.mp3$/i.test(f.name));
  if (!files.length) {
    notify("Selecione um ou mais arquivos MP3.");
    return;
  }

  const folder = (document.getElementById("adj_batch_cat")?.value || "hits").trim().toLowerCase() || "hits";
  const endpoint = String(adminState.autodjConfig?.uploadEndpoint || "").trim() || R2_SIGN_ENDPOINT;
  const listEl = document.getElementById("adjBatchProgressList");
  if (!listEl) return;

  listEl.innerHTML = "";
  const rdb = getAutodjDb();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const rowId = `up_row_${Date.now()}_${i}`;
    listEl.insertAdjacentHTML("beforeend", `
      <div id="${rowId}" style="margin-top:8px;padding:10px;border:1px solid var(--border);border-radius:8px;background:#f8fafc">
        <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:6px">
          <strong>${escapeHtml(file.name)}</strong>
          <span class="up-pct">0%</span>
        </div>
        <div style="height:8px;background:#e2e8f0;border-radius:999px;overflow:hidden">
          <div class="up-bar" style="height:100%;width:0%;background:#0524a2;transition:width .15s"></div>
        </div>
        <div class="up-msg" style="font-size:0.74rem;color:var(--muted);margin-top:4px">Lendo duração...</div>
      </div>
    `);

    const row = document.getElementById(rowId);
    const bar = row.querySelector(".up-bar");
    const pctEl = row.querySelector(".up-pct");
    const msgEl = row.querySelector(".up-msg");

    try {
      const durationSec = await readAudioDurationSec(file);
      msgEl.textContent = "Solicitando URL segura do R2...";

      const signRes = await fetch(endpoint, {
        method: "POST",
        headers: getUploadHeaders(),
        body: JSON.stringify({
          filename: file.name,
          folder,
          contentType: file.type || "audio/mpeg"
        })
      });

      if (!signRes.ok) throw new Error(`HTTP ${signRes.status} em ${endpoint}`);
      const signed = await signRes.json();
      if (!signed?.uploadUrl) throw new Error("Resposta sem uploadUrl");

      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", signed.uploadUrl);
        xhr.setRequestHeader("Content-Type", file.type || "audio/mpeg");
        xhr.upload.onprogress = ev => {
          if (!ev.lengthComputable) return;
          const pct = Math.round((ev.loaded / ev.total) * 100);
          bar.style.width = `${pct}%`;
          pctEl.textContent = `${pct}%`;
          msgEl.textContent = `Enviando para o Cloudflare R2... (${pct}%)`;
        };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Falha R2 (${xhr.status})`)));
        xhr.onerror = () => reject(new Error("Erro de rede no upload R2"));
        xhr.send(file);
      });

      const finalUrl = signed.publicUrl || signed.url;
      const stem = file.name.replace(/\.mp3$/i, "").trim();
      const [artistPart, titlePart] = stem.includes(" - ") ? stem.split(" - ", 2) : ["Radar FM", stem];
      const artist = artistPart.trim();
      const title = titlePart.trim();
      const trackId = slugAutodjId(stem) || `track_${Date.now()}_${i}`;

      await rdb.ref(`autodj/biblioteca/${trackId}`).set({
        artist,
        title,
        artista: artist,
        titulo: title,
        genre: folder,
        categoria: folder,
        duration: durationSec,
        duracao: durationSec,
        url: finalUrl,
        r2Key: signed.key || `${folder}/${file.name}`,
        source: "r2-batch",
        active: true,
        addedAt: Date.now()
      });

      bar.style.background = "#16a34a";
      bar.style.width = "100%";
      pctEl.textContent = "100%";
      msgEl.textContent = `✓ Salvo: ${artist} - ${title} (${durationSec}s)`;
    } catch (err) {
      bar.style.background = "#dc2626";
      msgEl.textContent = `Erro: ${err.message || "Falha no envio"}`;
    }
  }

  notify(`${files.length} arquivo(s) processado(s).`);
}

function openAutodjTrackModal(trackId) {
  const track = adminState.autodjTracks.find(t => t.id === trackId);
  if (!track) return;

  const modal = document.getElementById("editorModalBg");
  const titleEl = document.getElementById("editorModalTitle");
  const form = document.getElementById("editorModalForm");
  if (!modal || !titleEl || !form) return;

  titleEl.textContent = "Editar Faixa do AutoDJ";
  form.innerHTML = `
    <div class="form-grid-2">
      <div class="field-group"><label>Artista</label><input class="field-input" id="t_artist" value="${escapeAttr(getAutodjTrackArtist(track))}" required></div>
      <div class="field-group"><label>Título</label><input class="field-input" id="t_title" value="${escapeAttr(getAutodjTrackTitle(track))}" required></div>
    </div>
    <div class="form-grid-2">
      <div class="field-group"><label>Estilo / Pasta</label><input class="field-input" id="t_cat" value="${escapeAttr(getAutodjTrackCategory(track))}" required></div>
      <div class="field-group"><label>Duração (segundos)</label><input type="number" min="5" class="field-input" id="t_dur" value="${escapeAttr(getAutodjTrackDuration(track))}" required></div>
    </div>
    <div class="field-group" style="display:flex;align-items:center;gap:8px">
      <input type="checkbox" id="t_active" ${track.active !== false ? "checked" : ""}>
      <label for="t_active" style="margin:0">Ativa na rotação automática</label>
    </div>
    <button type="submit" class="btn-primary">Salvar Alterações</button>
  `;

  form.onsubmit = async e => {
    e.preventDefault();
    const artist = document.getElementById("t_artist").value.trim();
    const title = document.getElementById("t_title").value.trim();
    const cat = document.getElementById("t_cat").value.trim().toLowerCase() || "hits";
    const dur = Math.max(5, Number(document.getElementById("t_dur").value || 180));
    const active = Boolean(document.getElementById("t_active").checked);

    await getAutodjDb().ref(`autodj/biblioteca/${track.id}`).update({
      artista: artist,
      artist,
      titulo: title,
      title,
      categoria: cat,
      genre: cat,
      duracao: dur,
      duration: dur,
      active
    });
    closeEditorModal();
    notify("Faixa atualizada.");
  };

  modal.classList.add("open");
}

async function syncAllTrackDurations() {
  const targets = adminState.autodjTracks.filter(t => t.url && (!t.duracao || Number(t.duracao) === 180));
  if (!targets.length) {
    notify("Todas as faixas já possuem duração definida.");
    return;
  }
  notify(`Sincronizando duração de ${targets.length} faixa(s)...`);
  const rdb = getAutodjDb();
  let updated = 0;

  for (const trk of targets.slice(0, 40)) {
    const dur = await new Promise(resolve => {
      const a = new Audio();
      a.preload = "metadata";
      a.src = trk.url;
      const finish = v => resolve(Number.isFinite(v) && v > 5 ? Math.round(v) : null);
      a.onloadedmetadata = () => finish(a.duration);
      a.onerror = () => finish(null);
      setTimeout(() => finish(null), 3500);
    });
    if (dur) {
      await rdb.ref(`autodj/biblioteca/${trk.id}`).update({ duracao: dur, duration: dur });
      updated += 1;
    }
  }
  notify(`${updated} duração(ões) atualizada(s).`);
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
              <small style="color:var(--muted)">${escapeHtml(artist)} · ${dur}s ${t.active === false ? "· Pausada" : ""}</small>
            </td>
            <td><span class="badge-pill">${escapeHtml(cat)}</span></td>
            <td style="white-space:nowrap">
              <button type="button" class="btn-secondary" data-cue-id="${escapeAttr(t.id)}" onclick="toggleAdminCue('${escapeAttr(t.id)}')">🎧 Ouvir</button>
              <button type="button" class="btn-secondary" onclick="openAutodjTrackModal('${escapeAttr(t.id)}')">Editar</button>
              <button type="button" class="btn-secondary" onclick="pushTrackToLive('${escapeAttr(t.id)}')">No Ar</button>
              <button type="button" class="btn-danger" onclick="deleteAutodjNode('autodj/biblioteca/${escapeAttr(t.id)}')">X</button>
            </td>
          </tr>
        `;
      }).join("");
      refreshCueButtons();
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
  const startedAt = Date.now();

  if ((insertJingleFirst || countSinceJingle >= everyN) && jingles.length) {
    const jingle = jingles[Math.floor(Math.random() * jingles.length)];
    await rdb.ref("autodj/estado_atual").set({
      tipo: "vinheta",
      id: jingle.id,
      titulo: getAutodjTrackTitle(jingle),
      artista: "Radar FM 87.9",
      url: jingle.url,
      duracao: Number(jingle.duracao || 7),
      iniciadoEm: startedAt,
      startedAt,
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
      iniciadoEm: startedAt,
      startedAt,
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
  const currentId = adminState.autodjNowPlaying?.id || adminState.autodjNowPlaying?.trackId || "";
  const candidates = chosenPool.filter(t => t.id !== currentId);
  const finalPool = candidates.length ? candidates : chosenPool;
  const chosen = finalPool[Math.floor(Math.random() * finalPool.length)];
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
        <button type="button" class="btn-secondary" onclick="syncAllTrackDurations()">⏱ Sincronizar Durações</button>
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
        <h2>Subir Músicas (Individual ou em Lote → Cloudflare R2)</h2>
        <span class="badge-pill">Padrão: Artista - Música.mp3</span>
      </div>
      <div class="form-grid-2">
        <div class="field-group">
          <label>Pasta / Estilo no R2</label>
          <input type="text" class="field-input" id="adj_batch_cat" value="hits" placeholder="hits, sertanejo, pop, modao...">
        </div>
        <div class="field-group" style="display:flex;align-items:flex-end;gap:8px">
          <input type="file" id="adj_batch_files" accept="audio/mpeg,.mp3" multiple style="display:none" onchange="uploadBatchTracksToR2(this.files); this.value='';">
          <button type="button" class="btn-primary" onclick="document.getElementById('adj_batch_files').click()">+ Adicionar Música(s) MP3</button>
        </div>
      </div>
      <div id="adjBatchProgressList"></div>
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
              <td><strong>${escapeHtml(getAutodjTrackTitle(t))}</strong><br><small style="color:var(--muted)">${escapeHtml(getAutodjTrackArtist(t))} · ${getAutodjTrackDuration(t)}s</small></td>
              <td><span class="badge-pill">${escapeHtml(getAutodjTrackCategory(t))}</span></td>
              <td style="white-space:nowrap;display:flex;gap:6px">
                <button type="button" class="btn-secondary" data-cue-id="${escapeAttr(t.id)}" onclick="toggleAdminCue('${escapeAttr(t.id)}')">🎧 Ouvir</button>
                <button type="button" class="btn-secondary" onclick="openAutodjTrackModal('${escapeAttr(t.id)}')">Editar</button>
                <button type="button" class="btn-secondary" onclick="pushTrackToLive('${escapeAttr(t.id)}')">Tocar Agora</button>
              </td>
            </tr>
          `).join("") || `<tr><td colspan="3" style="color:var(--muted)">Nenhuma faixa encontrada.</td></tr>`}
        </tbody>
      </table>
      ${adminState.autodjHistory.length ? `
        <h3 style="margin:18px 0 8px;font-size:0.95rem">Últimas Tocadas (Histórico)</h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${adminState.autodjHistory.slice().reverse().slice(0, 10).map(h => `
            <span class="badge-pill">${escapeHtml(getAutodjTrackArtist(h))} - ${escapeHtml(getAutodjTrackTitle(h))}</span>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
  refreshCueButtons();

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
        <div class="field-group">
          <label>Token de Upload R2 (opcional — sobrepõe ADMIN_UPLOAD_TOKEN)</label>
          <input type="password" class="field-input" id="adj_uploadToken" value="${escapeAttr(cfg.uploadToken || "")}" placeholder="Mesmo valor de ADMIN_UPLOAD_TOKEN">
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
  if (clean.startsWith("#")) return `<span class="badge-pill">${escapeHtml(clean)}</span>`;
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
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo"
  });
}

function formatDateTimeBr(timestampMs) {
  const ms = Number(timestampMs);
  if (!ms || Number.isNaN(ms)) return "";
  return new Date(ms).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo"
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
  if (item.hidden === true || item.visible === false || item.active === false) return "hidden";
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
  if (status === "hidden") return `<span class="badge-pill" style="background:#fee2e2;color:#991b1b">Oculto</span>`;
  const startLocal = toDatetimeLocalValue(item.startsAt || item.startAt);
  const endLocal = toDatetimeLocalValue(item.expiresAt || item.validUntil || item.endAt);
  const startMs = startLocal ? parseDatetimeLocalToMs(startLocal) : null;
  const endMs = endLocal ? parseDatetimeLocalToMs(endLocal) : null;
  if (status === "scheduled" && startMs) return `<span class="badge-pill" style="background:#fef3c7;color:#92400e">Agendado (${escapeHtml(formatDateTimeBr(startMs))})</span>`;
  if (status === "expired" && endMs) return `<span class="badge-pill" style="background:#fee2e2;color:#991b1b">Expirado (${escapeHtml(formatDateTimeBr(endMs))})</span>`;
  if (endMs) return `<span class="badge-pill" style="background:#dcfce7;color:#166534">Até ${escapeHtml(formatDateTimeBr(endMs))}</span>`;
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
  let activeCount = 0, scheduledCount = 0, inactiveCount = 0, expiredVisibleCount = 0;
  list.forEach(item => {
    const st = getItemLifecycleStatus(item, nowMs);
    if (st === "active") activeCount += 1;
    else if (st === "scheduled") scheduledCount += 1;
    else { inactiveCount += 1; if (st === "expired") expiredVisibleCount += 1; }
  });
  const filter = adminState.tabFilter || "all";
  const btnStyle = key => filter === key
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
      ${expiredVisibleCount > 0 ? `<button type="button" class="btn-secondary" style="padding:5px 10px;font-size:0.76rem;border-color:#fca5a5;color:#991b1b" onclick="hideExpiredItems('${escapeAttr(col)}')">Ocultar Expirados (${expiredVisibleCount})</button>` : ""}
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
  if (!expiredTargets.length) return notify("Nenhum item expirado para ocultar.");
  const batch = db.batch();
  expiredTargets.forEach(item => { if (item.id) batch.update(db.collection(col).doc(item.id), { hidden: true }); });
  await batch.commit();
  notify(`${expiredTargets.length} item(ns) expirado(s) ocultado(s).`);
}

async function toggleItemHidden(col, id, currentHidden) {
  const nextHidden = !Boolean(currentHidden);
  await db.collection(col).doc(id).update({ hidden: nextHidden });
  notify(nextHidden ? "Item ocultado do site." : "Item visível novamente no site.");
}

async function toggleScheduleFeatured(id, currentFeatured) {
  const nextFeatured = !Boolean(currentFeatured);
  const batch = db.batch();
  if (nextFeatured) {
    adminState.schedule.forEach(s => { if (s.id && s.id !== id && s.featured) batch.update(db.collection("schedule").doc(s.id), { featured: false }); });
    batch.update(db.collection("schedule").doc(id), { featured: true });
    await batch.commit();
    notify("Programa destacado no topo da grade.");
  } else {
    await db.collection("schedule").doc(id).update({ featured: false });
    notify("Destaque do programa removido.");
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
  return adminState.banners.slice().sort((a, b) => (Number(a.order ?? 0) - Number(b.order ?? 0)));
}

async function persistBannerOrder(orderedBanners) {
  const batch = db.batch();
  for (let i = 0; i < orderedBanners.length; i++) {
    const b = orderedBanners[i];
    if (!b?.id) continue;
    b.order = i + 1;
    batch.update(db.collection("banners").doc(b.id), { order: i + 1 });
  }
  await batch.commit();
  notify("Ordem dos banners atualizada.");
}

async function moveBannerInList(fromIdx, toIdx) {
  const list = getSortedBanners();
  if (fromIdx < 0 || fromIdx >= list.length || toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) return;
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
    row.addEventListener("dragstart", () => { draggedIdx = Number(row.dataset.bannerIdx); row.style.opacity = "0.55"; });
    row.addEventListener("dragend", () => { row.style.opacity = ""; rows.forEach(r => { r.style.borderTop = ""; }); });
    row.addEventListener("dragover", e => { e.preventDefault(); row.style.borderTop = "2px solid var(--primary, #0524a2)"; });
    row.addEventListener("dragleave", () => { row.style.borderTop = ""; });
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
  for (let i = 6; i >= 0; i--) keys.push(getBrasiliaDateKey(new Date(Date.now() - i * 86400000)));
  return keys;
}

function normalizeTagKey(val) {
  return String(val || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
}

function formatTagLabel(val) {
  return String(val || "").replace(/\s+/g, " ").trim().toUpperCase();
}

function formatSecondsDuration(sec) {
  const total = Math.max(0, Math.round(Number(sec || 0)));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return mins ? `${mins}m ${String(rem).padStart(2, "0")}s` : `${rem}s`;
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
  if (adminState.isUploadingImage) return notify("Aguarde o envio da imagem atual concluir.");
  if (!adminState.settings.imgbbApiKey) return notify("Configure sua chave API do ImgBB na aba Configurações ou cole o link da imagem.");
  adminState.uploadTargetInputId = targetInputId;
  document.getElementById("hiddenImagePicker")?.click();
}

function updateImagePreview(inputId, urlVal) {
  const previewWrap = document.getElementById(`${inputId}_preview`);
  if (!previewWrap) return;
  const cleanUrl = String(urlVal || "").trim();
  if (!cleanUrl) { previewWrap.style.display = "none"; previewWrap.innerHTML = ""; return; }
  previewWrap.style.display = "flex";
  previewWrap.innerHTML = `<img src="${escapeAttr(cleanUrl)}" alt="Pré-visualização" style="max-height:92px;max-width:180px;border-radius:8px;border:1px solid var(--border);object-fit:cover" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'"><span style="display:none;font-size:0.76rem;color:#991b1b">Não foi possível carregar a prévia desta URL.</span>`;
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
        ${safeVal ? `<img src="${escapeAttr(safeVal)}" alt="Pré-visualização" style="max-height:92px;max-width:180px;border-radius:8px;border:1px solid var(--border);object-fit:cover" onerror="this.style.display='none'">` : ""}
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
      <div class="field-group"><label>Início da Vigência (opcional)</label><input type="datetime-local" class="field-input" id="f_startsAt" value="${escapeAttr(startVal)}"></div>
      <div class="field-group"><label>Fim da Vigência / Expiração (opcional)</label><input type="datetime-local" class="field-input" id="f_expiresAt" value="${escapeAttr(endVal)}"></div>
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

async function seedDefaultData() {
  if (!confirm("Deseja gravar todos os conteúdos iniciais padrão no banco de dados Firebase?")) return;
  notify("Sincronizando dados iniciais...");
  await db.collection("site_data").doc("settings").set(RADAR_CONFIG.defaultSettings, { merge: true });
  await db.collection("site_data").doc("launch").set(DEFAULT_CONTENT.launch, { merge: true });
  for (const col of ["banners", "promos", "artists", "news", "topHits", "schedule", "feed"]) {
    for (const item of DEFAULT_CONTENT[col]) {
      const { id, ...payload } = item;
      await db.collection(col).doc(id).set(payload, { merge: true });
    }
  }
  notify("Conteúdo inicial gravado com sucesso.");
}

async function deleteDoc(col, id) {
  if (!confirm("Confirma a exclusão permanente deste item?")) return;
  await db.collection(col).doc(id).delete();
  notify("Item removido.");
}

function getAggregatedTrackVotes() {
  const byKey = new Map();
  adminState.trackVotes.forEach(item => {
    const artist = (item.artist || "RADAR FM 87.9").trim();
    const title = (item.title || item.trackLabel || "A RÁDIO DE MURIAÉ").trim();
    const key = `${artist.toLowerCase()}___${title.toLowerCase()}`;
    const prev = byKey.get(key) || { docIds: [], artist, title, likes: 0, dislikes: 0, updatedAt: 0 };
    if (item.id) prev.docIds.push(item.id);
    prev.likes += Number(item.likes || 0);
    prev.dislikes += Number(item.dislikes || 0);
    byKey.set(key, prev);
  });
  return Array.from(byKey.values()).sort((a, b) => (b.likes + b.dislikes) - (a.likes + a.dislikes));
}

async function deleteAggregatedTrackVote(docIdsCsv) {
  if (!confirm("Deseja zerar/remover o registro de votos desta música?")) return;
  const batch = db.batch();
  (docIdsCsv || "").split(",").filter(Boolean).forEach(id => batch.delete(db.collection("track_votes").doc(id)));
  await batch.commit();
  notify("Votos da música removidos.");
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
        return `<div class="visit-col"><span class="visit-val">${val}</span><div class="visit-bar-track"><div class="visit-bar-fill" style="height:${pct}%"></div></div><span class="visit-day">${key.slice(8, 10)}/${key.slice(5, 7)}</span></div>`;
      }).join("")}
    </div>
  `;
}

function getAudienceMetricsSummary() {
  const sessions = adminState.presenceSessions || [];
  let totalSec = 0, timedCount = 0;
  const osMap = new Map(), countryMap = new Map();
  sessions.forEach(s => {
    const sec = Number(s.activeSeconds || 0);
    if (sec > 0) { totalSec += sec; timedCount += 1; }
    const osLabel = `${s.os || "Outro"} (${s.deviceType || "web"})`;
    osMap.set(osLabel, (osMap.get(osLabel) || 0) + 1);
    const countryLabel = s.country || "Brasil";
    countryMap.set(countryLabel, (countryMap.get(countryLabel) || 0) + 1);
  });
  return {
    avgSeconds: timedCount > 0 ? Math.round(totalSec / timedCount) : 0,
    topOs: Array.from(osMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6),
    topCountries: Array.from(countryMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6)
  };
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
    const start = toMin(b.startTime), end = toMin(b.endTime);
    return start <= end ? (mins >= start && mins < end) : (mins >= start || mins < end);
  }) || null;
}

async function uploadFileToR2WithProgress(file, folder, targetInputId, kind = "track") {
  if (kind === "track") {
    return uploadBatchTracksToR2([file]);
  }
  const endpoint = String(adminState.autodjConfig?.uploadEndpoint || "").trim() || R2_SIGN_ENDPOINT;
  const cleanFolder = String(folder || "vinhetas").trim().toLowerCase() || "vinhetas";
  try {
    setAutodjProgress(true, `Solicitando envio de ${file.name}...`, 2);
    const signRes = await fetch(endpoint, {
      method: "POST",
      headers: getUploadHeaders(),
      body: JSON.stringify({ filename: file.name, folder: cleanFolder, contentType: file.type || "audio/mpeg" })
    });
    if (!signRes.ok) throw new Error(`HTTP ${signRes.status}`);
    const signed = await signRes.json();
    if (signed?.uploadUrl) {
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", signed.uploadUrl);
        xhr.setRequestHeader("Content-Type", file.type || "audio/mpeg");
        xhr.upload.onprogress = ev => { if (ev.lengthComputable) setAutodjProgress(true, `Enviando ${file.name}...`, Math.round((ev.loaded / ev.total) * 100)); };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.statusText)));
        xhr.onerror = () => reject(new Error("Erro de rede"));
        xhr.send(file);
      });
      const inputEl = document.getElementById(targetInputId);
      if (inputEl) inputEl.value = signed.publicUrl || signed.url || "";
      setAutodjProgress(true, `Concluído: ${file.name}`, 100);
      notify("Vinheta enviada para o R2.");
    }
  } catch (err) {
    setAutodjProgress(true, `Erro: ${err.message || "Falha no envio"}`, 0);
    notify(`Falha ao enviar vinheta para o R2 (${err.message || "erro"}).`);
  }
}

function bindAutodjWorkspaceForms() {
  const btnEnviarAudio = document.getElementById("btnEnviarAudio");
  const inputAudioFile = document.getElementById("inputAudioFile");
  if (btnEnviarAudio && inputAudioFile && !btnEnviarAudio.dataset.bound) {
    btnEnviarAudio.dataset.bound = "1";
    btnEnviarAudio.addEventListener("click", () => inputAudioFile.click());
    inputAudioFile.addEventListener("change", async e => {
      const files = e.target.files;
      e.target.value = "";
      if (files?.length) await uploadBatchTracksToR2(files);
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
      await getAutodjDb().ref("autodj/vinhetas").push({ titulo: nome, title: nome, tipo, intervalo, duracao: intervalo, url });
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
      if (file) await uploadFileToR2WithProgress(file, "vinhetas", "vinhetaUrl", "jingle");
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
    adminState.autodjBlocks = Object.entries(snap.val() || {}).map(([id, item]) => ({ id, ...item }));
    if (adminState.tab === "autodj") renderActiveTab();
  });
  rdb.ref("autodj/biblioteca").on("value", snap => {
    adminState.autodjTracks = Object.entries(snap.val() || {}).map(([id, item]) => ({ id, ...item }));
    updateAutodjWorkspaceDom();
    if (adminState.tab === "autodj") renderAutodjAutomationConsole(document.getElementById("cmsContent"));
  });
  rdb.ref("autodj/vinhetas").on("value", snap => {
    adminState.autodjJingles = Object.entries(snap.val() || {}).map(([id, item]) => ({ id, ...item }));
    updateAutodjWorkspaceDom();
  });
  rdb.ref("autodj/historico").limitToLast(10).on("value", snap => {
    adminState.autodjHistory = Object.entries(snap.val() || {}).map(([id, item]) => ({ id, ...item }));
    if (adminState.tab === "autodj") renderAutodjAutomationConsole(document.getElementById("cmsContent"));
  });
  rdb.ref("autodj/fila_pedidos").on("value", snap => {
    adminState.autodjQueue = Object.entries(snap.val() || {}).map(([id, item]) => ({ id, ...item }));
    updateAutodjWorkspaceDom();
    if (adminState.tab === "autodj") renderAutodjAutomationConsole(document.getElementById("cmsContent"));
  });
  rdb.ref("autodj/ouvintes").on("value", snap => {
    adminState.autodjListeners = Object.entries(snap.val() || {}).map(([id, item]) => ({ id, ...item }));
    updateAutodjWorkspaceDom();
  });
  rdb.ref("autodj/estado_atual").on("value", snap => {
    adminState.autodjNowPlaying = snap.val() || null;
    updateAutodjWorkspaceDom();
    if (adminState.tab === "autodj") renderAutodjAutomationConsole(document.getElementById("cmsContent"));
  });
}

async function saveAutodjConfig(e) {
  e.preventDefault();
  await getAutodjDb().ref("autodj/config").update({
    vinheta_a_cada_n_musicas: Math.max(1, Number(document.getElementById("adj_jingleEvery")?.value || 2)),
    usar_vinheta_antes_do_pedido: Boolean(document.getElementById("adj_jingleRequest")?.checked),
    uploadEndpoint: String(document.getElementById("adj_uploadEndpoint")?.value || "").trim(),
    uploadToken: String(document.getElementById("adj_uploadToken")?.value || "").trim()
  });
  notify("Configurações do AutoDJ salvas.");
}

async function addAutodjBlock(e) {
  e.preventDefault();
  const days = Array.from(document.querySelectorAll(".adj-day:checked")).map(el => el.value);
  await getAutodjDb().ref("autodj/grade_blocos").push({
    title: document.getElementById("adj_blk_title").value.trim(),
    startTime: document.getElementById("adj_blk_start").value,
    endTime: document.getElementById("adj_blk_end").value,
    category: document.getElementById("adj_blk_cat").value.trim().toLowerCase() || "hits",
    daysOfWeek: days.length ? days : WEEKDAYS_META.map(w => w.key),
    active: true
  });
  e.target.reset();
  notify("Bloco adicionado à programação.");
}

async function deleteAutodjNode(path) {
  if (!confirm("Remover este item do AutoDJ?")) return;
  await getAutodjDb().ref(path).remove();
  notify("Item removido do AutoDJ.");
}

async function pushTrackToLive(trackId) {
  const track = adminState.autodjTracks.find(t => t.id === trackId);
  if (!track) return;
  const titulo = getAutodjTrackTitle(track);
  const artista = getAutodjTrackArtist(track);
  const duracao = getAutodjTrackDuration(track);
  const startedAt = Date.now();
  const rdb = getAutodjDb();

  const payload = {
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
    iniciadoEm: startedAt,
    startedAt,
    active: true,
    pedidoPor: null,
    musicasDesdeUltimaVinheta: Number(adminState.autodjNowPlaying?.musicasDesdeUltimaVinheta || 0) + 1
  };

  await rdb.ref("autodj/estado_atual").set(payload);
  await rdb.ref("autodj/historico").push({ ...payload, playedAt: startedAt });
  notify(`"${titulo}" enviada para o ar sincronizado.`);
}

function renderActiveTab() {
  const container = document.getElementById("cmsContent");
  if (!container) return;
  const tab = adminState.tab;
  syncAutodjWorkspaceVisibility();

  if (tab === "autodj") {
    attachAutodjListeners();
    bindAutodjWorkspaceForms();
    updateAutodjWorkspaceDom();
    renderAutodjAutomationConsole(container);
    return;
  }

  container.querySelector("#autodjAutomationConsole")?.remove();
  container.querySelector("#autodjExtraScheduleCard")?.remove();

  if (tab === "overview") {
    const todayKey = getBrasiliaDateKey();
    const todayVisits = Number(adminState.dailyVisits[todayKey] || 0);
    const total7Days = getLast7DaysKeys().reduce((acc, k) => acc + Number(adminState.dailyVisits[k] || 0), 0);
    const totalVotes = getAggregatedTrackVotes().reduce((acc, v) => acc + v.likes + v.dislikes, 0);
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
        <div class="panel-header"><h2>Gráfico de Acessos Diários (Últimos 7 Dias)</h2><div style="display:flex;gap:8px;flex-wrap:wrap"><span class="badge-pill">Leituras em Matérias: ${totalNewsViews}</span><span class="badge-pill">Total de Votos: ${totalVotes}</span></div></div>
        ${renderVisitsChartHtml()}
      </div>
    `;
  }

  if (tab === "votes") {
    const rows = getAggregatedTrackVotes();
    container.innerHTML = `<div class="panel-card"><div class="panel-header"><h2>Votos por Música</h2><span class="badge-pill">${rows.length}</span></div><table class="data-table"><thead><tr><th>Música</th><th>Artista</th><th>Likes</th><th>Deslikes</th><th>Ações</th></tr></thead><tbody>${rows.map(r => `<tr><td><strong>${escapeHtml(r.title)}</strong></td><td>${escapeHtml(r.artist)}</td><td>${r.likes}</td><td>${r.dislikes}</td><td><button class="btn-danger" onclick="deleteAggregatedTrackVote('${escapeAttr(r.docIds.join(","))}')">Excluir</button></td></tr>`).join("")}</tbody></table></div>`;
  }

  if (tab === "settings") {
    const s = adminState.settings;
    container.innerHTML = `<div class="panel-card"><div class="panel-header"><h2>Configurações Gerais</h2></div><form id="settingsForm">${imageInputBlock("s_logo", "URL da Logo Oficial", s.logoUrl)}<div class="form-grid-2"><div class="field-group"><label>Chave API ImgBB</label><input class="field-input" id="s_imgbb" value="${escapeAttr(s.imgbbApiKey || "")}"></div><div class="field-group"><label>URL Streaming</label><input class="field-input" id="s_stream" value="${escapeAttr(s.streamUrl || "")}"></div></div><button type="submit" class="btn-primary">Salvar</button></form></div>`;
    document.getElementById("settingsForm").onsubmit = async e => {
      e.preventDefault();
      await db.collection("site_data").doc("settings").set({ logoUrl: document.getElementById("s_logo").value, imgbbApiKey: document.getElementById("s_imgbb").value.trim(), streamUrl: document.getElementById("s_stream").value }, { merge: true });
      notify("Configurações salvas.");
    };
  }
}

function attachCollectionListener(colKey) {
  if (activeUnsubs.has(colKey)) return;
  if (colKey === "track_votes") {
    activeUnsubs.set(colKey, db.collection("track_votes").onSnapshot(snap => { adminState.trackVotes = snap.docs.map(d => ({ id: d.id, ...d.data() })); if (adminState.tab === "votes" || adminState.tab === "overview") renderActiveTab(); }));
    return;
  }
  if (colKey === "site_visits_daily") {
    activeUnsubs.set(colKey, db.collection("site_visits_daily").onSnapshot(snap => { const map = {}; snap.docs.forEach(d => { const data = d.data() || {}; map[data.date || d.id] = Number(data.count || 0); }); adminState.dailyVisits = map; if (adminState.tab === "overview") renderActiveTab(); }));
    return;
  }
  if (colKey === "site_presence") {
    activeUnsubs.set(colKey, db.collection("site_presence").onSnapshot(snap => { const cutoff = Date.now() - 75000; let activeUsers = 0; const rows = []; snap.docs.forEach(d => { const data = d.data() || {}; rows.push({ id: d.id, ...data }); if (Number(data.lastSeen || 0) >= cutoff) activeUsers += 1; }); adminState.presenceSessions = rows; adminState.onlineCount = activeUsers; if (adminState.tab === "overview") renderActiveTab(); }));
    return;
  }
  activeUnsubs.set(colKey, db.collection(colKey).onSnapshot(snap => {
    adminState[colKey === "news_tags" ? "newsTags" : colKey] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderActiveTab();
  }));
}

function syncListenersForTab(tabName) {
  const needed = new Set(TAB_COLLECTIONS_MAP[tabName] || []);
  for (const [colKey, unsub] of activeUnsubs.entries()) {
    if (!needed.has(colKey)) { if (typeof unsub === "function") unsub(); activeUnsubs.delete(colKey); }
  }
  needed.forEach(colKey => attachCollectionListener(colKey));
}

function initAdminListeners() {
  db.collection("site_data").doc("settings").onSnapshot(d => { if (d.exists) adminState.settings = { ...adminState.settings, ...d.data() }; renderActiveTab(); });
  syncListenersForTab(adminState.tab);
  attachAutodjListeners();
  if (presenceTimerId) clearInterval(presenceTimerId);
  presenceTimerId = setInterval(() => { if (adminState.tab === "overview") renderActiveTab(); }, 15000);
}

function enterDashboard() {
  document.getElementById("loginScreen").style.display = "none";
  document.getElementById("cmsLayout")?.classList.add("active");
  initAdminListeners();
}

document.addEventListener("DOMContentLoaded", () => {
  if (sessionStorage.getItem("radar_admin_auth") === "1") enterDashboard();

  document.getElementById("loginForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const u = document.getElementById("loginUser").value.trim();
    const p = document.getElementById("loginPass").value;
    if (await sha256Hex(u) === await sha256Hex(decodeSeed(RADAR_CONFIG.authSeed.u)) && await sha256Hex(p) === await sha256Hex(decodeSeed(RADAR_CONFIG.authSeed.p))) {
      sessionStorage.setItem("radar_admin_auth", "1");
      enterDashboard();
    } else notify("Usuário ou senha inválidos.");
  });

  document.getElementById("logoutBtn")?.addEventListener("click", () => { sessionStorage.removeItem("radar_admin_auth"); window.location.reload(); });
  document.getElementById("seedFirebaseBtn")?.addEventListener("click", seedDefaultData);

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
