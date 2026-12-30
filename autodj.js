(function () {
  const RTDB_URL = "https://site-radar-fm-default-rtdb.firebaseio.com";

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
    recentTrackIds: [],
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

  function nowServerMs() {
    return Date.now() + (Number(state.serverOffsetMs) || 0);
  }

  function cleanStr(v, fallback = "") {
    if (v === undefined || v === null) return fallback;
    const s = String(v).trim();
    return s || fallback;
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

    const block = getActiveBlock();
    const cat = block?.category ? cleanStr(block.category).toLowerCase() : "";
    let pool = cat ? valid.filter(t => t.categoria === cat) : valid;
    if (!pool.length) pool = valid;

    const currentId = state.nowPlaying?.id || state.nowPlaying?.trackId || "";
    const recent = new Set(state.recentTrackIds.slice(-6));
    if (currentId) recent.add(currentId);

    let candidates = pool.filter(t => !recent.has(t.id));
    if (!candidates.length) candidates = pool.filter(t => t.id !== currentId);
    if (!candidates.length) candidates = pool;

    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function buildNextEstadoPayload(prev) {
    const prevCount = Number(prev?.musicasDesdeUltimaVinheta || 0);
    const everyN = Math.max(1, Number(state.config?.vinheta_a_cada_n_musicas || 2));
    const useJingleBeforeReq = state.config?.usar_vinheta_antes_do_pedido !== false;
    const startedAt = nowServerMs();

    const validJingles = state.jingles.filter(j => j.url);
    const validQueue = state.queue.filter(q => q.url);

    if (validQueue.length && useJingleBeforeReq && prev?.tipo !== "vinheta" && validJingles.length) {
      const j = validJingles[Math.floor(Math.random() * validJingles.length)];
      return {
        payload: {
          tipo: "vinheta",
          id: j.id,
          trackId: j.id,
          titulo: j.titulo,
          artista: "Radar FM 87.9",
          url: j.url,
          duracao: j.duracao,
          iniciadoEm: startedAt,
          startedAt: startedAt,
          active: true,
          pedidoPor: null,
          musicasDesdeUltimaVinheta: 0
        },
        consumedQueueId: null
      };
    }

    if (validQueue.length) {
      const req = validQueue[0];
      return {
        payload: {
          tipo: "pedido",
          id: req.trackId || req.id,
          trackId: req.trackId || req.id,
          titulo: req.titulo,
          artista: req.artista,
          url: req.url,
          duracao: req.duracao,
          iniciadoEm: startedAt,
          startedAt: startedAt,
          active: true,
          pedidoPor: cleanStr(req.ouvinte || req.nome, "Ouvinte"),
          musicasDesdeUltimaVinheta: prevCount + 1
        },
        consumedQueueId: req.id
      };
    }

    if (prev?.tipo !== "vinheta" && prevCount >= everyN && validJingles.length) {
      const j = validJingles[Math.floor(Math.random() * validJingles.length)];
      return {
        payload: {
          tipo: "vinheta",
          id: j.id,
          trackId: j.id,
          titulo: j.titulo,
          artista: "Radar FM 87.9",
          url: j.url,
          duracao: j.duracao,
          iniciadoEm: startedAt,
          startedAt: startedAt,
          active: true,
          pedidoPor: null,
          musicasDesdeUltimaVinheta: 0
        },
        consumedQueueId: null
      };
    }

    const nextTrk = pickNextLibraryTrack();
    if (!nextTrk) return null;

    return {
      payload: {
        tipo: "musica",
        id: nextTrk.id,
        trackId: nextTrk.id,
        titulo: nextTrk.titulo,
        artista: nextTrk.artista,
        url: nextTrk.url,
        duracao: nextTrk.duracao,
        iniciadoEm: startedAt,
        startedAt: startedAt,
        active: true,
        pedidoPor: null,
        musicasDesdeUltimaVinheta: prevCount + 1
      },
      consumedQueueId: null
    };
  }

  async function advanceLiveStream(force = false) {
    if (state.advancing) return;
    const prev = state.nowPlaying || {};
    const prevKey = `${cleanStr(prev.id)}_${Number(prev.iniciadoEm || prev.startedAt || 0)}`;

    if (!force && state.lastAdvancedKey === prevKey && prev.active !== false) {
      return;
    }

    const built = buildNextEstadoPayload(prev);
    if (!built || !built.payload.url) return;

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
          state.recentTrackIds.push(saved.id);
          state.recentTrackIds = state.recentTrackIds.slice(-12);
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
    const elapsed = (nowServerMs() - startMs) / 1000;
    return Math.max(0, elapsed);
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

  function escapeText(v) {
    return String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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

  function bindSearchAndRequest() {
    const input = state.els.searchInput;
    const nameInput = state.els.listenerName;
    const resultsBox = state.els.searchResults;
    if (!input || !resultsBox) return;

    const renderMatches = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) {
        resultsBox.innerHTML = "";
        resultsBox.style.display = "none";
        return;
      }
      const matches = state.library
        .filter(t => t.active && t.url && (`${t.artista} ${t.titulo}`.toLowerCase().includes(q)))
        .slice(0, 8);

      if (!matches.length) {
        resultsBox.innerHTML = `<div style="padding:8px;opacity:.7">Nenhuma música encontrada.</div>`;
        resultsBox.style.display = "block";
        return;
      }

      resultsBox.innerHTML = matches
        .map(t => `<button type="button" data-trk-id="${escapeText(t.id)}" style="display:block;width:100%;text-align:left;padding:8px 10px;border:0;border-bottom:1px solid rgba(255,255,255,.08);background:transparent;color:#fff;cursor:pointer"><strong>${escapeText(t.titulo)}</strong> — ${escapeText(t.artista)}</button>`)
        .join("");
      resultsBox.style.display = "block";
    };

    input.addEventListener("input", renderMatches);
    resultsBox.addEventListener("click", async e => {
      const btn = e.target.closest("[data-trk-id]");
      if (!btn) return;
      const trk = state.library.find(t => t.id === btn.dataset.trkId);
      if (!trk) return;
      const ouvinte = cleanStr(nameInput?.value, "Ouvinte");
      await state.db.ref("autodj/fila_pedidos").push({
        trackId: trk.id,
        titulo: trk.titulo,
        artista: trk.artista,
        url: trk.url,
        duracao: trk.duracao,
        ouvinte,
        criadoEm: nowServerMs()
      });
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

    // Offset real do servidor RTDB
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
