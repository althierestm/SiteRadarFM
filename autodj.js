(function () {
  const RTDB_URL = "https://site-radar-fm-default-rtdb.firebaseio.com";
  const SHUFFLE_STORAGE_KEY = "radar_autodj_shuffle_bag_v1";

  const state = {
    db: null,
    serverOffsetMs: 0,
    config: { vinheta_a_cada_n_musicas: 2, usar_vinheta_antes_do_pedido: true },
    blocks: [],
    library: [],
    jingles: [],
    queue: [],
    nowPlaying: null,
    muted: false,
    advancing: false,
    lastAdvancedKey: "",
    playedIdsInCycle: [],
    listenerId: "",
    heartbeatId: null,
    advanceWatchId: null,
    audio: null,
    els: {}
  };

  function getOrCreateListenerId() {
    const key = "radar_autodj_listener_id";
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = "ouv_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
      sessionStorage.setItem(key, id);
    }
    return id;
  }

  function loadPlayedCycle() {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(SHUFFLE_STORAGE_KEY) || "[]");
      state.playedIdsInCycle = Array.isArray(parsed) ? parsed.map(String) : [];
    } catch (_) {
      state.playedIdsInCycle = [];
    }
  }

  function savePlayedCycle() {
    try {
      sessionStorage.setItem(SHUFFLE_STORAGE_KEY, JSON.stringify(state.playedIdsInCycle));
    } catch (_) {}
  }

  function markTrackPlayed(trackId) {
    const id = cleanStr(trackId, "");
    if (!id) return;
    if (!state.playedIdsInCycle.includes(id)) {
      state.playedIdsInCycle.push(id);
    }
    const validIds = new Set(state.library.filter(t => t.active && t.url).map(t => t.id));
    if (validIds.size > 1 && state.playedIdsInCycle.filter(x => validIds.has(x)).length >= validIds.size) {
      state.playedIdsInCycle = [id];
    }
    savePlayedCycle();
  }

  function nowServerMs() {
    return Date.now() + (Number(state.serverOffsetMs) || 0);
  }

  function cleanStr(v, fallback = "") {
    if (v === undefined || v === null) return fallback;
    const s = String(v).trim();
    return s || fallback;
  }

  function sanitizeRtdbPayload(obj) {
    const out = {};
    Object.entries(obj || {}).forEach(([k, v]) => {
      if (v === undefined) return;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        out[k] = sanitizeRtdbPayload(v);
      } else {
        out[k] = v;
      }
    });
    return out;
  }

  function normalizeSearchText(v) {
    return String(v || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeTrack(id, raw) {
    const d = raw || {};
    const titulo = cleanStr(d.titulo || d.title || d.nome, "Sem título");
    const artista = cleanStr(d.artista || d.artist, "Radar FM 87.9");
    const url = cleanStr(d.url || d.audioUrl || d.src, "");
    const durNum = Number(d.duracao ?? d.duration ?? 180);
    const duracao = Number.isFinite(durNum) && durNum >= 5 ? durNum : 180;
    const categoria = cleanStr(d.categoria || d.genre, "hits").toLowerCase();
    return {
      id: cleanStr(id || d.id, "trk_" + Date.now()),
      titulo,
      artista,
      url,
      duracao,
      categoria,
      ouvinte: cleanStr(d.ouvinte || d.nome, ""),
      active: d.active !== false
    };
  }

  function normalizeJingle(id, raw) {
    const d = raw || {};
    const durNum = Number(d.duracao ?? d.intervalo ?? 7);
    return {
      id: cleanStr(id || d.id, "jgl_" + Date.now()),
      titulo: cleanStr(d.titulo || d.title || d.nome, "Vinheta Radar FM"),
      tipo: cleanStr(d.tipo, "intervalo"),
      url: cleanStr(d.url || d.audioUrl, ""),
      duracao: Number.isFinite(durNum) && durNum >= 2 ? durNum : 7
    };
  }

  function setStatusError(msg) {
    if (!state.els.errorBox) return;
    if (!msg) {
      state.els.errorBox.style.display = "none";
      state.els.errorBox.textContent = "";
      return;
    }
    state.els.errorBox.style.display = "block";
    state.els.errorBox.textContent = msg;
  }

  function getActiveBlock() {
    const now = new Date(nowServerMs());
    const mins = now.getHours() * 60 + now.getMinutes();
    const dayKeys = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
    const today = dayKeys[now.getDay()];
    const toMin = hhmm => {
      const [h, m] = String(hhmm || "00:00").split(":").map(Number);
      return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
    };
    return state.blocks.find(b => {
      if (b.active === false) return false;
      if (Array.isArray(b.daysOfWeek) && b.daysOfWeek.length && !b.daysOfWeek.includes(today)) return false;
      const start = toMin(b.startTime);
      const end = toMin(b.endTime);
      return start <= end ? (mins >= start && mins < end) : (mins >= start || mins < end);
    }) || null;
  }

  function pickNextLibraryTrack() {
    const valid = state.library.filter(t => t.active && t.url);
    if (!valid.length) return null;

    const currentId = cleanStr(state.nowPlaying?.id || state.nowPlaying?.trackId, "");
    const playedSet = new Set(state.playedIdsInCycle);
    if (currentId) playedSet.add(currentId);

    const block = getActiveBlock();
    const cat = block?.category ? cleanStr(block.category).toLowerCase() : "";
    const catPool = cat ? valid.filter(t => t.categoria === cat) : valid;

    let candidates = catPool.filter(t => !playedSet.has(t.id));
    if (!candidates.length) candidates = valid.filter(t => !playedSet.has(t.id));

    if (!candidates.length) {
      state.playedIdsInCycle = currentId ? [currentId] : [];
      savePlayedCycle();
      const fallback = catPool.filter(t => t.id !== currentId);
      candidates = fallback.length ? fallback : valid.filter(t => t.id !== currentId);
    }

    if (!candidates.length) candidates = valid;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function buildNextEstadoPayload(prev) {
    const prevCount = Number(prev?.musicasDesdeUltimaVinheta || 0);
    const everyN = Math.max(1, Number(state.config?.vinheta_a_cada_n_musicas || 2));
    const useJingleBeforeReq = state.config?.usar_vinheta_antes_do_pedido !== false;
    const startedAt = nowServerMs();

    const validJingles = state.jingles.filter(j => j.url);
    const validQueue = state.queue.filter(q => q.url);

    let rawPayload = null;
    let consumedQueueId = null;

    if (validQueue.length && useJingleBeforeReq && prev?.tipo !== "vinheta" && validJingles.length) {
      const j = validJingles[Math.floor(Math.random() * validJingles.length)];
      rawPayload = {
        tipo: "vinheta",
        id: j.id,
        trackId: j.id,
        titulo: j.titulo,
        artista: "Radar FM 87.9",
        url: j.url,
        duracao: j.duracao,
        iniciadoEm: startedAt,
        startedAt,
        active: true,
        pedidoPor: null,
        musicasDesdeUltimaVinheta: 0
      };
    } else if (validQueue.length) {
      const req = validQueue[0];
      rawPayload = {
        tipo: "pedido",
        id: req.trackId || req.id,
        trackId: req.trackId || req.id,
        titulo: req.titulo,
        artista: req.artista,
        url: req.url,
        duracao: req.duracao,
        iniciadoEm: startedAt,
        startedAt,
        active: true,
        pedidoPor: cleanStr(req.ouvinte, "Ouvinte"),
        musicasDesdeUltimaVinheta: prevCount + 1
      };
      consumedQueueId = req.id;
    } else if (prev?.tipo !== "vinheta" && prevCount >= everyN && validJingles.length) {
      const j = validJingles[Math.floor(Math.random() * validJingles.length)];
      rawPayload = {
        tipo: "vinheta",
        id: j.id,
        trackId: j.id,
        titulo: j.titulo,
        artista: "Radar FM 87.9",
        url: j.url,
        duracao: j.duracao,
        iniciadoEm: startedAt,
        startedAt,
        active: true,
        pedidoPor: null,
        musicasDesdeUltimaVinheta: 0
      };
    } else {
      const nextTrk = pickNextLibraryTrack();
      if (!nextTrk) return null;
      rawPayload = {
        tipo: "musica",
        id: nextTrk.id,
        trackId: nextTrk.id,
        titulo: nextTrk.titulo,
        artista: nextTrk.artista,
        url: nextTrk.url,
        duracao: nextTrk.duracao,
        iniciadoEm: startedAt,
        startedAt,
        active: true,
        pedidoPor: null,
        musicasDesdeUltimaVinheta: prevCount + 1
      };
    }

    const safePayload = sanitizeRtdbPayload({
      tipo: cleanStr(rawPayload.tipo, "musica"),
      id: cleanStr(rawPayload.id, "trk_" + Date.now()),
      trackId: cleanStr(rawPayload.trackId || rawPayload.id, "trk_" + Date.now()),
      titulo: cleanStr(rawPayload.titulo, "Sem título"),
      artista: cleanStr(rawPayload.artista, "Radar FM 87.9"),
      url: cleanStr(rawPayload.url, ""),
      duracao: Number.isFinite(Number(rawPayload.duracao)) && Number(rawPayload.duracao) >= 2 ? Number(rawPayload.duracao) : 180,
      iniciadoEm: Number(rawPayload.iniciadoEm || startedAt),
      startedAt: Number(rawPayload.startedAt || startedAt),
      active: rawPayload.active !== false,
      pedidoPor: rawPayload.pedidoPor ? cleanStr(rawPayload.pedidoPor) : null,
      musicasDesdeUltimaVinheta: Number(rawPayload.musicasDesdeUltimaVinheta || 0)
    });

    if (!safePayload.url) return null;
    return { payload: safePayload, consumedQueueId };
  }

  async function advanceLiveStream(force = false) {
    if (state.advancing) return;
    const prev = state.nowPlaying || {};
    const prevKey = `${cleanStr(prev.id)}_${Number(prev.iniciadoEm || prev.startedAt || 0)}`;

    if (!force && state.lastAdvancedKey === prevKey && prev.active !== false) {
      return;
    }

    const built = buildNextEstadoPayload(prev);
    if (!built || !built.payload || !built.payload.url) return;

    state.advancing = true;
    setStatusError("");

    try {
      const ref = state.db.ref("autodj/estado_atual");
      const tx = await ref.transaction(current => {
        const cur = current || {};
        const curKey = `${cleanStr(cur.id)}_${Number(cur.iniciadoEm || cur.startedAt || 0)}`;
        if (!force && cur.active !== false && curKey !== prevKey) {
          return;
        }
        return built.payload;
      }, undefined, false);

      if (tx.committed && tx.snapshot) {
        const saved = tx.snapshot.val();
        state.lastAdvancedKey = `${cleanStr(saved?.id)}_${Number(saved?.iniciadoEm || saved?.startedAt || 0)}`;
        if (saved?.tipo === "musica" && saved?.id) {
          markTrackPlayed(saved.id);
        }
        if (built.consumedQueueId) {
          await state.db.ref(`autodj/fila_pedidos/${built.consumedQueueId}`).remove().catch(() => {});
        }
      }
    } catch (err) {
      setStatusError("Erro ao avançar: " + (err && err.message ? err.message : String(err)));
    } finally {
      state.advancing = false;
    }
  }

  function computeOffsetSeconds(np) {
    if (!np || !np.url) return 0;
    const startMs = Number(np.iniciadoEm ?? np.startedAt ?? 0);
    if (!startMs) return 0;
    return Math.max(0, (nowServerMs() - startMs) / 1000);
  }

  function seekToLiveOffset(np) {
    const audio = state.audio;
    if (!audio || !np || !np.url) return;

    const dur = Number(np.duracao || np.duration || 0);
    const offset = computeOffsetSeconds(np);

    if (dur > 0 && offset >= dur - 0.8) {
      advanceLiveStream(false);
      return;
    }

    const applySeek = () => {
      try {
        const maxSeek = Number.isFinite(audio.duration) && audio.duration > 1 ? audio.duration - 0.5 : offset;
        const target = Math.max(0, Math.min(offset, maxSeek));
        if (Math.abs((audio.currentTime || 0) - target) > 2.2) {
          audio.currentTime = target;
        }
      } catch (_) {}
    };

    if (audio.readyState >= 1) {
      applySeek();
    } else {
      audio.addEventListener("loadedmetadata", applySeek, { once: true });
    }

    audio.muted = state.muted;
    audio.play().catch(() => {});
  }

  function escapeText(v) {
    return String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderUI() {
    const np = state.nowPlaying;
    if (state.els.badge) {
      const tipo = np?.tipo ? cleanStr(np.tipo).toUpperCase() : "OFFLINE";
      state.els.badge.textContent = np?.active === false ? "PAUSADO" : `AO VIVO • ${tipo}`;
    }
    if (state.els.title) {
      state.els.title.textContent = np?.titulo ? cleanStr(np.titulo) : "Sem título";
    }
    if (state.els.artist) {
      const ped = np?.pedidoPor ? ` · Pedido de ${np.pedidoPor}` : "";
      state.els.artist.textContent = (np?.artista || "Radar FM 87.9") + ped;
    }
    if (state.els.muteBtn) {
      state.els.muteBtn.textContent = state.muted ? "Ativar Som" : "Som";
    }
    renderQueueUI();
  }

  function renderQueueUI() {
    if (!state.els.queueList) return;
    if (!state.queue.length) {
      state.els.queueList.textContent = "Nenhum pedido na fila.";
      return;
    }
    state.els.queueList.innerHTML = state.queue
      .slice(0, 8)
      .map((q, i) => `<div>#${i + 1} <strong>${escapeText(q.titulo)}</strong> — ${escapeText(q.artista)} (${escapeText(q.ouvinte || "Ouvinte")})</div>`)
      .join("");
  }

  function syncAudioWithNowPlaying(np) {
    const audio = state.audio;
    if (!audio) return;

    if (!np || !np.url || np.active === false) {
      audio.pause();
      return;
    }

    const dur = Number(np.duracao || np.duration || 0);
    const offset = computeOffsetSeconds(np);
    if (dur > 0 && offset >= dur - 0.8) {
      advanceLiveStream(false);
      return;
    }

    if (audio.src !== np.url) {
      audio.src = np.url;
      audio.load();
    }
    seekToLiveOffset(np);
  }

  function scoreTrackMatch(track, terms) {
    const artistNorm = normalizeSearchText(track.artista);
    const titleNorm = normalizeSearchText(track.titulo);
    const hay = `${artistNorm} ${titleNorm}`;
    if (!terms.every(term => hay.includes(term))) return -1;

    let score = 0;
    if (artistNorm.startsWith(terms[0])) score += 30;
    if (artistNorm.includes(terms[0])) score += 20;
    if (titleNorm.startsWith(terms[0])) score += 15;
    return score;
  }

  function bindSearchAndRequest() {
    const input = state.els.searchInput;
    const nameInput = state.els.listenerName;
    const resultsBox = state.els.searchResults;
    if (!input || !resultsBox) return;

    resultsBox.style.maxHeight = "260px";
    resultsBox.style.overflowY = "auto";
    resultsBox.style.borderRadius = "10px";
    resultsBox.style.border = "1px solid rgba(255,255,255,.14)";
    resultsBox.style.background = "#111318";

    const renderMatches = () => {
      const terms = normalizeSearchText(input.value).split(" ").filter(Boolean);
      if (!terms.length) {
        resultsBox.innerHTML = "";
        resultsBox.style.display = "none";
        return;
      }

      const matches = state.library
        .filter(t => t.active && t.url)
        .map(t => ({ track: t, score: scoreTrackMatch(t, terms) }))
        .filter(x => x.score >= 0)
        .sort((a, b) => b.score - a.score || a.track.artista.localeCompare(b.track.artista, "pt-BR"))
        .slice(0, 30)
        .map(x => x.track);

      if (!matches.length) {
        resultsBox.innerHTML = `<div style="padding:10px 12px;opacity:.75;font-size:.9rem">Nenhuma música encontrada para esse artista ou título.</div>`;
        resultsBox.style.display = "block";
        return;
      }

      resultsBox.innerHTML = matches
        .map(t => `
          <button type="button" data-trk-id="${escapeText(t.id)}"
            style="display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 12px;border:0;border-bottom:1px solid rgba(255,255,255,.08);background:transparent;color:#fff;cursor:pointer">
            <span>
              <strong style="display:block;font-size:.94rem">${escapeText(t.titulo)}</strong>
              <small style="opacity:.75;font-size:.82rem">${escapeText(t.artista)}</small>
            </span>
            <span style="font-size:.78rem;padding:4px 8px;border-radius:999px;background:#1d4ed8;color:#fff;flex-shrink:0">Pedir</span>
          </button>
        `)
        .join("");
      resultsBox.style.display = "block";
    };

    input.addEventListener("input", renderMatches);
    input.addEventListener("focus", renderMatches);

    resultsBox.addEventListener("click", async e => {
      const btn = e.target.closest("[data-trk-id]");
      if (!btn) return;
      const trk = state.library.find(t => t.id === btn.dataset.trkId);
      if (!trk) return;
      const ouvinte = cleanStr(nameInput?.value, "Ouvinte");
      await state.db.ref("autodj/fila_pedidos").push(sanitizeRtdbPayload({
        trackId: trk.id,
        titulo: cleanStr(trk.titulo, "Sem título"),
        artista: cleanStr(trk.artista, "Radar FM 87.9"),
        url: cleanStr(trk.url, ""),
        duracao: Number.isFinite(Number(trk.duracao)) ? Number(trk.duracao) : 180,
        ouvinte,
        criadoEm: nowServerMs()
      }));
      input.value = "";
      resultsBox.innerHTML = "";
      resultsBox.style.display = "none";
      setStatusError("");
    });
  }

  function startPresence() {
    const ref = state.db.ref(`autodj/ouvintes/${state.listenerId}`);
    const ping = () => {
      ref.set({
        online: true,
        dispositivo: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
        lastSeen: nowServerMs()
      }).catch(() => {});
    };
    ping();
    ref.onDisconnect().remove().catch(() => {});
    state.heartbeatId = setInterval(ping, 25000);
  }

  function init() {
    if (!window.firebase || !window.RADAR_CONFIG) return;
    if (!firebase.apps.length) firebase.initializeApp(RADAR_CONFIG.firebase);

    try {
      state.db = firebase.database(firebase.app(), RTDB_URL);
    } catch (_) {
      state.db = firebase.database();
    }

    loadPlayedCycle();
    state.listenerId = getOrCreateListenerId();
    state.audio = document.getElementById("autodjAudio") || new Audio();
    state.audio.preload = "auto";

    state.els = {
      badge: document.getElementById("autodjBadge"),
      title: document.getElementById("autodjTitle"),
      artist: document.getElementById("autodjArtist"),
      muteBtn: document.getElementById("autodjMuteBtn"),
      errorBox: document.getElementById("autodjError"),
      listenerName: document.getElementById("autodjListenerName"),
      searchInput: document.getElementById("autodjSearchInput"),
      searchResults: document.getElementById("autodjSearchResults"),
      queueList: document.getElementById("autodjQueueList")
    };

    if (state.els.muteBtn) {
      state.els.muteBtn.addEventListener("click", () => {
        state.muted = !state.muted;
        state.audio.muted = state.muted;
        if (!state.muted && state.nowPlaying?.url) {
          seekToLiveOffset(state.nowPlaying);
        }
        renderUI();
      });
    }

    state.audio.addEventListener("ended", () => advanceLiveStream(true));
    bindSearchAndRequest();

    state.db.ref(".info/serverTimeOffset").on("value", snap => {
      state.serverOffsetMs = Number(snap.val() || 0);
      if (state.nowPlaying) seekToLiveOffset(state.nowPlaying);
    });

    state.db.ref("autodj/config").on("value", snap => {
      state.config = { ...state.config, ...(snap.val() || {}) };
    });

    state.db.ref("autodj/grade_blocos").on("value", snap => {
      const val = snap.val() || {};
      state.blocks = Object.entries(val).map(([id, v]) => ({ id, ...(v || {}) }));
    });

    state.db.ref("autodj/biblioteca").on("value", snap => {
      const val = snap.val() || {};
      state.library = Object.entries(val).map(([id, v]) => normalizeTrack(id, v));
      if (!state.nowPlaying && state.library.some(t => t.url)) {
        advanceLiveStream(true);
      }
    });

    state.db.ref("autodj/vinhetas").on("value", snap => {
      const val = snap.val() || {};
      state.jingles = Object.entries(val).map(([id, v]) => normalizeJingle(id, v));
    });

    state.db.ref("autodj/fila_pedidos").on("value", snap => {
      const val = snap.val() || {};
      state.queue = Object.entries(val).map(([id, v]) => normalizeTrack(id, v));
      renderQueueUI();
    });

    state.db.ref("autodj/estado_atual").on("value", snap => {
      const val = snap.val();
      state.nowPlaying = val ? normalizeTrack(val.id || val.trackId || "live", {
        ...val,
        titulo: val.titulo ?? val.title ?? val.nome ?? "Sem título",
        artista: val.artista ?? val.artist ?? "Radar FM 87.9"
      }) : null;
      if (state.nowPlaying) {
        state.nowPlaying.tipo = cleanStr(val.tipo, "musica");
        state.nowPlaying.iniciadoEm = Number(val.iniciadoEm ?? val.startedAt ?? nowServerMs());
        state.nowPlaying.active = val.active !== false;
        state.nowPlaying.pedidoPor = val.pedidoPor || null;
        state.nowPlaying.musicasDesdeUltimaVinheta = Number(val.musicasDesdeUltimaVinheta || 0);
        if (state.nowPlaying.tipo === "musica" && (state.nowPlaying.id || state.nowPlaying.trackId)) {
          markTrackPlayed(state.nowPlaying.trackId || state.nowPlaying.id);
        }
      }
      renderUI();
      syncAudioWithNowPlaying(state.nowPlaying);
    });

    state.advanceWatchId = setInterval(() => {
      const np = state.nowPlaying;
      if (!np || !np.url || np.active === false) return;
      const dur = Number(np.duracao || 180);
      const elapsed = computeOffsetSeconds(np);
      if (elapsed >= dur + 1.5) {
        advanceLiveStream(false);
      } else if (state.audio && !state.audio.paused && Math.abs((state.audio.currentTime || 0) - elapsed) > 3.5) {
        seekToLiveOffset(np);
      }
    }, 2000);

    startPresence();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
