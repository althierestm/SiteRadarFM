firebase.initializeApp(RADAR_CONFIG.firebase);
const db = firebase.firestore();

const FALLBACK_CONTENT = typeof DEFAULT_CONTENT === "object" && DEFAULT_CONTENT ? DEFAULT_CONTENT : {
  banners: [],
  promos: [],
  artists: [],
  news: [],
  launch: {},
  topHits: [],
  schedule: [],
  feed: []
};

const MOBILE_BREAKPOINT_PX = 768;
const DEFAULT_BANNER_SECONDS = 7;
const AUTO_SPOTLIGHT_REFRESH_MS = 8 * 60 * 60 * 1000;
const RSS_ARCHIVE_STORAGE_KEY = "radar_rss_archive_v1";
const MAX_PERSISTED_RSS_ITEMS = 120;

function isMobileViewport() {
  return window.innerWidth <= MOBILE_BREAKPOINT_PX;
}

function loadPersistedRssArchive() {
  try {
    const raw = localStorage.getItem(RSS_ARCHIVE_STORAGE_KEY);
    if (!raw) {
      return { ultimas: [], musica: [], institucional: [] };
    }
    const parsed = JSON.parse(raw);
    return {
      ultimas: Array.isArray(parsed?.ultimas) ? parsed.ultimas : [],
      musica: Array.isArray(parsed?.musica) ? parsed.musica : [],
      institucional: Array.isArray(parsed?.institucional) ? parsed.institucional : []
    };
  } catch (e) {
    return { ultimas: [], musica: [], institucional: [] };
  }
}

function savePersistedRssArchive(bucketKey, items) {
  try {
    const current = loadPersistedRssArchive();
    const cleanItems = (Array.isArray(items) ? items : [])
      .filter(item => item && item.title)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, MAX_PERSISTED_RSS_ITEMS);

    current[bucketKey] = cleanItems;
    localStorage.setItem(RSS_ARCHIVE_STORAGE_KEY, JSON.stringify(current));
  } catch (e) {}
}

function getRssDedupeKey(item) {
  const link = String(item?.externalUrl || "").trim().toLowerCase();
  if (link) return `url:${link}`;
  const title = String(item?.title || "").trim().toLowerCase().replace(/\s+/g, " ");
  return `title:${title}`;
}

function mergeRssItemsWithArchive(bucketKey, freshItems) {
  const archive = loadPersistedRssArchive();
  const existing = Array.isArray(archive[bucketKey]) ? archive[bucketKey] : [];
  const mergedByKey = new Map();

  [...(Array.isArray(freshItems) ? freshItems : []), ...existing].forEach(item => {
    if (!item || !item.title) return;
    const key = getRssDedupeKey(item);
    if (!key) return;
    const prev = mergedByKey.get(key);
    if (!prev) {
      mergedByKey.set(key, item);
      return;
    }
    const prevLen = String(prev.content || "").length;
    const nextLen = String(item.content || "").length;
    const chosen = {
      ...prev,
      ...item,
      id: prev.id || item.id,
      content: nextLen >= prevLen ? item.content : prev.content,
      subtitle: item.subtitle || prev.subtitle,
      image: (item.image && item.image !== getFallbackImageSrc()) ? item.image : prev.image,
      createdAt: Math.max(Number(prev.createdAt || 0), Number(item.createdAt || 0)),
      publishedAt: Math.max(Number(prev.publishedAt || 0), Number(item.publishedAt || 0))
    };
    mergedByKey.set(key, chosen);
  });

  const mergedList = Array.from(mergedByKey.values())
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, MAX_PERSISTED_RSS_ITEMS);

  savePersistedRssArchive(bucketKey, mergedList);
  return mergedList;
}

const initialRssArchive = loadPersistedRssArchive();

const state = {
  settings: { ...RADAR_CONFIG.defaultSettings },
  banners: [...(FALLBACK_CONTENT.banners || [])],
  promos: [...(FALLBACK_CONTENT.promos || [])],
  artists: [...(FALLBACK_CONTENT.artists || [])],
  news: [...(FALLBACK_CONTENT.news || [])],
  rssNews: initialRssArchive.ultimas,
  rssMusicNews: initialRssArchive.musica,
  rssSportNews: initialRssArchive.institucional,
  musicPage: 0,
  musicSlideDir: 0,
  sportPage: 0,
  sportSlideDir: 0,
  launch: { ...(FALLBACK_CONTENT.launch || {}) },
  activeLaunchClip: null,
  topHits: [...(FALLBACK_CONTENT.topHits || [])],
  schedule: [...(FALLBACK_CONTENT.schedule || [])],
  feed: [...(FALLBACK_CONTENT.feed || [])],
  currentBanner: 0,
  bannerAnimSeq: 0,
  spotlightRotationBucket: Math.floor(Date.now() / AUTO_SPOTLIGHT_REFRESH_MS),
  isPlaying: false,
  miniExpanded: isMobileViewport(),
  currentProgramTitle: "Programação Radar FM",
  currentTrack: {
    artist: "RADAR FM 87.9",
    title: "Sempre no seu Radar!",
    cover: RADAR_CONFIG.defaultSettings.logoUrl
  },
  trackStats: {},
  articleViews: {},
  fontScale: 1,
  activeArticleId: null,
  userLocation: null
};

const GEO_CACHE_KEY = "radar_geo_cache_v1";
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const CATEGORY_COLORS = {
  esporte: {
    main: "#16a34a",
    softBg: "rgba(22, 163, 74, 0.12)",
    textOnPill: "#ffffff"
  },
  musica: {
    main: "#ea580c",
    softBg: "rgba(234, 88, 12, 0.12)",
    textOnPill: "#ffffff"
  },
  geral: {
    main: "#0524a2",
    softBg: "rgba(5, 36, 162, 0.12)",
    textOnPill: "#ffffff"
  }
};

const SCHEDULE_THEME = {
  onAirTime: "#ffffff",
  onAirTitle: "#ffffff",
  onAirHost: "rgba(255, 255, 255, 0.92)",
  nextTime: "#0524a2",
  nextTitle: "#0524a2",
  nextHost: "#3b5998"
};

const STATE_NAME_TO_UF = {
  "acre": "AC", "alagoas": "AL", "amapá": "AP", "amapa": "AP", "amazonas": "AM",
  "bahia": "BA", "ceará": "CE", "ceara": "CE", "distrito federal": "DF",
  "espírito santo": "ES", "espirito santo": "ES", "goiás": "GO", "goias": "GO",
  "maranhão": "MA", "maranhao": "MA", "mato grosso": "MT",
  "mato grosso do sul": "MS", "minas gerais": "MG", "pará": "PA", "para": "PA",
  "paraíba": "PB", "paraiba": "PB", "paraná": "PR", "parana": "PR",
  "pernambuco": "PE", "piauí": "PI", "piaui": "PI", "rio de janeiro": "RJ",
  "rio grande do norte": "RN", "rio grande do sul": "RS", "rondônia": "RO", "rondonia": "RO",
  "roraima": "RR", "santa catarina": "SC", "são paulo": "SP", "sao paulo": "SP",
  "sergipe": "SE", "tocantins": "TO"
};

function parseValidityTimestamp(rawVal, isEndDate = false) {
  if (rawVal === null || rawVal === undefined || rawVal === "") return null;

  if (typeof rawVal === "object") {
    if (typeof rawVal.toMillis === "function") return rawVal.toMillis();
    if (typeof rawVal.seconds === "number") return rawVal.seconds * 1000;
  }

  if (typeof rawVal === "number") {
    if (!Number.isFinite(rawVal) || rawVal <= 0) return null;
    return rawVal < 1e11 ? rawVal * 1000 : rawVal;
  }

  if (typeof rawVal === "string") {
    const trimmed = rawVal.trim();
    if (!trimmed) return null;

    if (/^\d{10,13}$/.test(trimmed)) {
      const num = Number(trimmed);
      return trimmed.length === 10 ? num * 1000 : num;
    }

    const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (brMatch) {
      const day = Number(brMatch[1]);
      const month = Number(brMatch[2]) - 1;
      const year = Number(brMatch[3]);
      const hasTime = brMatch[4] !== undefined;
      const hour = hasTime ? Number(brMatch[4]) : (isEndDate ? 23 : 0);
      const min = hasTime ? Number(brMatch[5]) : (isEndDate ? 59 : 0);
      const sec = hasTime && brMatch[6] !== undefined ? Number(brMatch[6]) : (isEndDate ? 59 : 0);
      const dt = new Date(year, month, day, hour, min, sec);
      return Number.isNaN(dt.getTime()) ? null : dt.getTime();
    }

    const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]) - 1;
      const day = Number(dateOnlyMatch[3]);
      const dt = isEndDate
        ? new Date(year, month, day, 23, 59, 59, 999)
        : new Date(year, month, day, 0, 0, 0, 0);
      return Number.isNaN(dt.getTime()) ? null : dt.getTime();
    }

    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }

  return null;
}

function isItemActiveForSite(item, nowMs = Date.now()) {
  if (!item) return false;
  if (item.hidden === true || item.visible === false || item.active === false) {
    return false;
  }

  const rawStart = item.startsAt ?? item.startAt ?? item.validFrom ?? item.vigenciaInicio ?? null;
  const startMs = parseValidityTimestamp(rawStart, false);
  if (startMs !== null && nowMs < startMs) {
    return false;
  }

  const rawEnd = item.expiresAt ?? item.validUntil ?? item.endAt ?? item.vigenciaFim ?? item.expiresIn ?? null;
  const endMs = parseValidityTimestamp(rawEnd, true);
  if (endMs !== null && nowMs > endMs) {
    return false;
  }

  return true;
}

function getActiveItems(list) {
  const nowMs = Date.now();
  return (Array.isArray(list) ? list : []).filter(item => isItemActiveForSite(item, nowMs));
}

function getBannerDurationSeconds(banner) {
  const raw =
    banner?.durationSeconds ??
    banner?.slideDurationSeconds ??
    banner?.durationSec ??
    banner?.duration ??
    banner?.seconds ??
    banner?.tempoSegundos ??
    banner?.tempo;
  const num = Number(String(raw ?? "").replace(",", "."));
  if (Number.isFinite(num) && num >= 2 && num <= 120) {
    return num;
  }
  return DEFAULT_BANNER_SECONDS;
}

function isBannerNewTab(banner) {
  if (!banner) return false;
  return Boolean(
    banner.openInNewTab === true ||
    banner.newTab === true ||
    banner.targetBlank === true ||
    String(banner.target || "").toLowerCase().trim() === "_blank"
  );
}

function isSportArticleItem(item) {
  if (!item) return false;
  const sec = String(item.section || "").toLowerCase().trim();
  const badge = String(item.badge || "").toLowerCase().trim();
  const tagsStr = Array.isArray(item.tags) ? item.tags.join(" ").toLowerCase() : "";
  const combined = `${badge} ${tagsStr}`;

  if (item.isRss && sec === "institucional") {
    return true;
  }

  return combined.includes("esporte") || combined.includes("futebol") || combined.includes("esportivo");
}

function buildSpotlightRssSlides() {
  const bucket = Math.floor(Date.now() / AUTO_SPOTLIGHT_REFRESH_MS);
  state.spotlightRotationBucket = bucket;

  const musicPool = [
    ...(state.rssMusicNews || []),
    ...(state.news || []).filter(n => n && n.section === "musica")
  ]
    .filter(item => item && item.title)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const sportPool = [
    ...(state.rssSportNews || []),
    ...(state.news || []).filter(n => n && n.section === "institucional" && isSportArticleItem(n))
  ]
    .filter(item => item && item.title)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const slides = [];

  if (musicPool.length) {
    const candidates = musicPool.slice(0, Math.min(6, musicPool.length));
    const chosenMusic = candidates[bucket % candidates.length];
    slides.push({
      id: `spotlight-music-${chosenMusic.id}`,
      tag: "MUNDO DA MÚSICA",
      title: chosenMusic.title,
      image: chosenMusic.image,
      buttonText: "VER NOTÍCIA",
      buttonLink: `?noticia=${encodeURIComponent(chosenMusic.id)}`,
      articleId: chosenMusic.id,
      durationSeconds: DEFAULT_BANNER_SECONDS,
      isAutoSpotlight: true,
      order: 998
    });
  }

  if (sportPool.length) {
    const candidates = sportPool.slice(0, Math.min(6, sportPool.length));
    const chosenSport = candidates[bucket % candidates.length];
    slides.push({
      id: `spotlight-sport-${chosenSport.id}`,
      tag: "ESPORTES",
      title: chosenSport.title,
      image: chosenSport.image,
      buttonText: "VER NOTÍCIA",
      buttonLink: `?noticia=${encodeURIComponent(chosenSport.id)}`,
      articleId: chosenSport.id,
      durationSeconds: DEFAULT_BANNER_SECONDS,
      isAutoSpotlight: true,
      order: 999
    });
  }

  return slides;
}

function getBannerList() {
  const rawList = Array.isArray(state.banners) && state.banners.length
    ? getActiveItems(state.banners)
    : getActiveItems(FALLBACK_CONTENT.banners || []);
  const manualBanners = [...rawList]
    .filter(b => b && (b.image || b.title))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const autoSlides = buildSpotlightRssSlides();
  return [...manualBanners, ...autoSlides];
}

function normalizeUf(rawState = "", isoCode = "") {
  const cleanIso = String(isoCode || "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cleanIso)) return cleanIso;
  const key = String(rawState || "").trim().toLowerCase();
  if (STATE_NAME_TO_UF[key]) return STATE_NAME_TO_UF[key];
  return String(rawState || "").trim().toUpperCase().slice(0, 2) || "MG";
}

function loadCachedLocation() {
  try {
    const raw = localStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.savedAt || (Date.now() - Number(parsed.savedAt)) > GEO_CACHE_TTL_MS) {
      localStorage.removeItem(GEO_CACHE_KEY);
      return null;
    }
    if (!parsed.city && !parsed.uf) return null;
    return {
      city: parsed.city || "Muriaé",
      uf: parsed.uf || "MG",
      country: parsed.country || "Brasil",
      countryCode: parsed.countryCode || "BR",
      lat: parsed.lat,
      lon: parsed.lon
    };
  } catch (e) {
    return null;
  }
}

function saveCachedLocation(loc) {
  if (!loc) return;
  try {
    localStorage.setItem(GEO_CACHE_KEY, JSON.stringify({
      city: loc.city || "Muriaé",
      uf: loc.uf || "MG",
      country: loc.country || "Brasil",
      countryCode: loc.countryCode || "BR",
      lat: loc.lat,
      lon: loc.lon,
      savedAt: Date.now()
    }));
  } catch (e) {}
}

function applyLocationToDom(loc) {
  if (!loc) return;
  const stateEl = document.getElementById("barState");
  const cityEl = document.getElementById("barCityFreq");
  const miniBarCityEl = document.getElementById("miniBarCity");
  if (stateEl && loc.uf) stateEl.textContent = loc.uf;
  if (cityEl && loc.city) cityEl.textContent = loc.city.toUpperCase();
  if (miniBarCityEl && loc.city) miniBarCityEl.textContent = loc.city.toUpperCase();
}

function getCategoryTheme(item, labelOverride = "") {
  if (!item && !labelOverride) return CATEGORY_COLORS.geral;
  const sec = String(item?.section || "").toLowerCase();
  const badge = String(labelOverride || item?.badge || "").toLowerCase();
  const tagsStr = Array.isArray(item?.tags) ? item.tags.join(" ").toLowerCase() : "";
  const combined = `${sec} ${badge} ${tagsStr}`;

  if (
    sec === "institucional" ||
    combined.includes("esporte") ||
    combined.includes("futebol")
  ) {
    return CATEGORY_COLORS.esporte;
  }

  if (
    sec === "musica" ||
    combined.includes("música") ||
    combined.includes("musica") ||
    combined.includes("evento") ||
    combined.includes("show") ||
    combined.includes("lançamento") ||
    combined.includes("lancamento")
  ) {
    return CATEGORY_COLORS.musica;
  }

  return CATEGORY_COLORS.geral;
}

function getFallbackImageSrc() {
  return state.settings.logoUrl || RADAR_CONFIG.defaultSettings.logoUrl || "";
}

function getSafeImageUrl(rawUrl) {
  const fallback = getFallbackImageSrc();
  const clean = String(rawUrl || "").trim();
  if (!clean) return fallback;
  if (clean.startsWith("http://") && window.location.protocol === "https:") {
    return clean.replace(/^http:\/\//i, "https://");
  }
  return clean;
}

function getFallbackLogoAttr() {
  const fallback = getFallbackImageSrc().replace(/"/g, "&quot;");
  if (!fallback) return "";
  return `onerror="if(this.dataset.fbApplied)return;this.dataset.fbApplied='1';this.src='${fallback}'"`;
}

function adaptMediaFrameToAspect(imgEl, ratio) {
  if (!imgEl || !ratio || Number.isNaN(ratio) || ratio <= 0) return;
  const clampedRatio = Math.max(0.65, Math.min(2.2, ratio));
  imgEl.style.aspectRatio = String(clampedRatio.toFixed(4));
  imgEl.style.height = "auto";
  imgEl.style.maxHeight = clampedRatio < 1 ? "640px" : "560px";
  imgEl.style.objectFit = "contain";
  imgEl.style.backgroundColor = "#0b1224";
}

function bindNaturalAspectRatio(imgEl) {
  if (!imgEl) return;
  const applyNow = () => {
    if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      adaptMediaFrameToAspect(imgEl, imgEl.naturalWidth / imgEl.naturalHeight);
    }
  };
  if (imgEl.complete && imgEl.naturalWidth > 0) {
    applyNow();
  } else {
    imgEl.addEventListener("load", applyNow, { once: true });
  }
}

const audioEl = document.getElementById("radioAudio");
let rdsEventSource = null;
let lastRdsString = "";
let presenceIntervalId = null;
let activeTimeSeconds = 0;
let lastActiveTick = Date.now();
let bannerTimerId = null;
let bannerRafId = null;
let bannerSlideStartMs = 0;
let bannerSlideDurationMs = DEFAULT_BANNER_SECONDS * 1000;
let bannerElapsedBeforePauseMs = 0;
let isBannerHovered = false;

function guessArtworkMimeType(url) {
  const clean = String(url || "").toLowerCase().split("?")[0];
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function syncLockScreenMediaSession() {
  if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;

  const programLine = (state.currentProgramTitle || state.settings.stationName || "Radar FM 87.9").trim();
  const trackTitle = (state.currentTrack?.title || "").trim();
  const trackArtist = (state.currentTrack?.artist || "").trim();

  let songAndArtistLine = "";
  if (trackTitle && trackArtist) {
    songAndArtistLine = `${trackTitle} — ${trackArtist}`;
  } else if (trackTitle || trackArtist) {
    songAndArtistLine = trackTitle || trackArtist;
  } else {
    songAndArtistLine = state.settings.stationName || "Radar FM 87.9";
  }

  const coverUrl = getSafeImageUrl(state.currentTrack?.cover || getFallbackImageSrc());
  const mimeType = guessArtworkMimeType(coverUrl);
  const artworkList = coverUrl
    ? [
        { src: coverUrl, sizes: "96x96", type: mimeType },
        { src: coverUrl, sizes: "192x192", type: mimeType },
        { src: coverUrl, sizes: "512x512", type: mimeType }
      ]
    : [];

  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: programLine,
      artist: songAndArtistLine,
      album: state.settings.stationName || "Radar FM 87.9",
      artwork: artworkList
    });
    navigator.mediaSession.playbackState = state.isPlaying ? "playing" : "paused";
  } catch (e) {}
}

function initLockScreenMediaSessionHandlers() {
  if (!("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.setActionHandler("play", () => {
      if (!state.isPlaying) {
        toggleRadioStream();
      } else {
        syncLockScreenMediaSession();
      }
    });
    navigator.mediaSession.setActionHandler("pause", () => {
      if (state.isPlaying) {
        toggleRadioStream();
      } else {
        syncLockScreenMediaSession();
      }
    });
    navigator.mediaSession.setActionHandler("stop", () => {
      if (state.isPlaying) {
        toggleRadioStream();
      }
    });
  } catch (e) {}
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

function resolveFixedArticleDateLabel(item) {
  if (item && typeof item.dateLabel === "string" && item.dateLabel.trim() && item.dateLabel.trim().toLowerCase() !== "hoje") {
    return item.dateLabel.trim();
  }
  const fixedTs = item?.publishedAt || item?.createdAt;
  if (fixedTs) {
    return formatFixedBrasiliaDate(fixedTs);
  }
  return item?.dateLabel || "Redação Radar";
}

function getVisitorSessionId() {
  let sid = sessionStorage.getItem("radar_visitor_sid");
  if (!sid) {
    sid = `vis_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem("radar_visitor_sid", sid);
  }
  return sid;
}

function detectDeviceInfo() {
  const ua = navigator.userAgent || "";
  const isMobile = /Android|iPhone|iPad|iPod|Mobile|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  let os = "Outro";
  if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Macintosh|Mac OS X/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return {
    os,
    deviceType: isMobile ? "mobile" : "desktop",
    language: navigator.language || "pt-BR"
  };
}

function buildTrackDocId(artist, title) {
  const raw = `${(artist || "").trim()}___${(title || "").trim()}`.toLowerCase();
  const safe = raw.replace(/[^a-z0-9_\- àáâãéêíóôõúüç]/gi, "").trim().replace(/\s+/g, "_").slice(0, 120);
  return safe || "faixa_sem_titulo";
}

function buildArticleViewDocId(articleId) {
  const raw = String(articleId || "materia").trim();
  return raw.replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 140) || "materia";
}

function getArticleShareUrl(item) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("noticia", String(item.id));
    url.searchParams.delete("id");
    return url.toString();
  } catch (e) {
    return `${window.location.origin}${window.location.pathname}?noticia=${encodeURIComponent(String(item.id))}`;
  }
}

async function registerArticleView(item) {
  if (!item || !item.id) return;
  const docId = buildArticleViewDocId(item.id);
  const sessionKey = `radar_viewed_article_${docId}`;

  if (sessionStorage.getItem(sessionKey)) {
    return;
  }

  sessionStorage.setItem(sessionKey, "1");
  const currentLocal = Number(state.articleViews[docId]?.views || 0);
  state.articleViews[docId] = {
    ...(state.articleViews[docId] || {}),
    articleId: String(item.id),
    title: item.title || "",
    section: item.section || "",
    source: item.isRss ? "rss" : "portal",
    views: currentLocal + 1
  };

  const docRef = db.collection("article_views").doc(docId);
  try {
    const updatedViews = await db.runTransaction(async tx => {
      const snap = await tx.get(docRef);
      const prev = snap.exists ? Number(snap.data().views || 0) : 0;
      const next = prev + 1;
      tx.set(docRef, {
        articleId: String(item.id),
        title: item.title || "",
        section: item.section || "",
        source: item.isRss ? "rss" : "portal",
        views: next,
        updatedAt: Date.now()
      }, { merge: true });
      return next;
    });

    state.articleViews[docId] = {
      ...(state.articleViews[docId] || {}),
      views: updatedViews
    };
  } catch (e) {}
}

function stripShareButtonTexts() {
  const shareBar = document.querySelector(".article-share-bar");
  if (shareBar) {
    shareBar.querySelectorAll(".article-share-label, #copyArticleLinkLabel, .article-views-count, #readerViewsCount").forEach(el => {
      if (el.id === "readerViewsCount" || el.classList.contains("article-views-count")) {
        el.remove();
      } else {
        el.textContent = "";
      }
    });
  }

  document.querySelectorAll("[data-share-channel], [data-copy-article-link='true']").forEach(btn => {
    btn.querySelectorAll("span:not([data-icon]), small").forEach(el => {
      if (!el.querySelector("svg, i")) {
        el.remove();
      }
    });
    Array.from(btn.childNodes).forEach(node => {
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
        node.textContent = "";
      }
    });
  });
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {}
  }

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch (e) {
    return false;
  }
}

async function handleShareCurrentArticle(channel) {
  const item = findArticleById(state.activeArticleId);
  if (!item) return;

  const shareUrl = getArticleShareUrl(item);
  const shareTitle = item.title || "Radar FM 87.9";
  const shareText = `${shareTitle} — Radar FM 87.9`;

  if (channel === "copy") {
    const copied = await copyTextToClipboard(shareUrl);
    if (copied) {
      showToast("Link direto copiado para a área de transferência.");
    } else {
      showToast("Não foi possível copiar o link automaticamente.");
    }
    return;
  }

  if (channel === "whatsapp") {
    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    return;
  }

  if (channel === "facebook") {
    const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
    window.open(fbUrl, "_blank", "noopener,noreferrer,width=640,height=520");
    return;
  }

  if (channel === "x") {
    const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
    window.open(xUrl, "_blank", "noopener,noreferrer,width=640,height=480");
    return;
  }

  if (channel === "native") {
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl
        });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    await handleShareCurrentArticle("copy");
  }
}

function showToast(msg) {
  const el = document.getElementById("toastMsg");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3600);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("open");
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("open");
}

function openStudioModal() {
  openModal("studioModal");
}

function openAboutModal() {
  const el = document.getElementById("aboutModalText");
  if (el) el.textContent = state.settings.aboutText;
  openModal("aboutModal");
}

function closeVideoModal() {
  const iframe = document.getElementById("youtubeIframe");
  if (iframe) iframe.src = "";
  closeModal("videoModal");
}

function extractYoutubeId(url) {
  const match = (url || "").match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
  return match && match[1] ? match[1] : null;
}

function buildYoutubeEmbedUrl(url, autoplay = true) {
  const vidId = extractYoutubeId(url);
  if (!vidId) return url || "";
  return `https://www.youtube.com/embed/${vidId}?autoplay=${autoplay ? 1 : 0}&rel=0`;
}

function openYoutubeClip(url) {
  const embedUrl = buildYoutubeEmbedUrl(url, true);
  const iframe = document.getElementById("youtubeIframe");
  if (iframe) iframe.src = embedUrl;
  openModal("videoModal");
}

function getHeaderOffset() {
  const header = document.getElementById("siteHeader");
  return (header ? header.offsetHeight : 84) + 14;
}

function scrollToSectionWithOffset(selector) {
  const target = document.querySelector(selector);
  if (!target) return;
  const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - getHeaderOffset());
  window.scrollTo({ top, behavior: "smooth" });
}

function applySmartMarqueeToBox(boxId) {
  const box = document.getElementById(boxId);
  if (!box) return;
  const track = box.querySelector(".rds-marquee-text");
  if (!track) return;

  box.classList.remove("is-scrolling");
  track.style.removeProperty("--marquee-offset");
  track.style.removeProperty("--marquee-duration");

  const overflow = track.scrollWidth - box.clientWidth;
  if (overflow > 4) {
    const duration = Math.max(6, Math.round(overflow / 18) + 4);
    track.style.setProperty("--marquee-offset", `-${overflow + 10}px`);
    track.style.setProperty("--marquee-duration", `${duration}s`);
    box.classList.add("is-scrolling");
  }
}

function updateAllRdsMarquees() {
  [
    "rdsArtistBox",
    "rdsTitleBox",
    "miniArtistBox",
    "miniTitleBox",
    "miniBarArtistBox",
    "miniBarTitleBox",
    "studioRdsBox"
  ].forEach(applySmartMarqueeToBox);
}

function isTopPlayerPastViewport() {
  const topPlayer =
    document.getElementById("playerBarAnchor") ||
    document.querySelector(".player-bar-wrapper") ||
    document.querySelector(".player-bar");

  if (!topPlayer) {
    return window.scrollY > 360;
  }

  const rect = topPlayer.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return window.scrollY > 360;
  }

  return rect.bottom <= getHeaderOffset();
}

function ensureTopPlayerVisibleOnMobile() {
  const selectors = [
    "#playerBarAnchor",
    ".player-bar-wrapper",
    ".player-bar",
    ".main-player-bar",
    ".hero-player-bar"
  ];
  selectors.forEach(sel => {
    document.querySelectorAll(sel).forEach(el => {
      if (window.getComputedStyle(el).display === "none") {
        el.style.display = "block";
      }
    });
  });
}

function syncMiniPlayerLayout() {
  const miniEl = document.getElementById("stickyMiniPlayer");
  const btnEl = document.getElementById("miniToggleExpandBtn");
  if (!miniEl) return;

  ensureTopPlayerVisibleOnMobile();

  const mobile = isMobileViewport();
  const pastTopPlayer = isTopPlayerPastViewport();

  if (mobile) {
    state.miniExpanded = true;
    miniEl.classList.add("expanded", "mobile-fixed-bar");
    miniEl.classList.toggle("visible", pastTopPlayer);
  } else {
    miniEl.classList.remove("mobile-fixed-bar");
    miniEl.classList.toggle("visible", pastTopPlayer || window.scrollY > 520);
    miniEl.classList.toggle("expanded", Boolean(state.miniExpanded));
  }

  if (btnEl) {
    btnEl.setAttribute("aria-expanded", String(Boolean(state.miniExpanded || mobile)));
    btnEl.title = state.miniExpanded ? "Recolher player" : "Expandir player em barra";
  }
  setTimeout(updateAllRdsMarquees, 80);
}

function toggleMiniPlayerExpand(forceState = null) {
  if (isMobileViewport() && forceState === false) {
    state.miniExpanded = true;
    syncMiniPlayerLayout();
    return;
  }
  state.miniExpanded = typeof forceState === "boolean" ? forceState : !state.miniExpanded;
  syncMiniPlayerLayout();
}

function syncVolumeControls(val) {
  const clamped = Math.max(0, Math.min(1, parseFloat(val)));
  if (audioEl) audioEl.volume = clamped;
  ["volumeSlider", "miniBarVolumeSlider"].forEach(id => {
    const slider = document.getElementById(id);
    if (slider && parseFloat(slider.value) !== clamped) {
      slider.value = String(clamped);
    }
  });
}

function syncStudioLiveInfo() {
  const progEl = document.getElementById("studioCurrentProgram");
  const rdsEl = document.getElementById("studioCurrentRds");
  if (progEl) {
    progEl.textContent = state.currentProgramTitle || "Programação Radar FM";
  }
  if (rdsEl) {
    const combined = `${state.currentTrack.artist} — ${state.currentTrack.title}`.trim();
    rdsEl.textContent = combined;
  }
  applySmartMarqueeToBox("studioRdsBox");
  syncLockScreenMediaSession();
}

function openStudioLiveTab() {
  const section = document.getElementById("estudioAoVivoSection");
  const videoEl = document.getElementById("radarStudioVideo");
  const watermarkEl = document.getElementById("radarStudioWatermark");

  if (watermarkEl && typeof RADAR_STUDIO_CONFIG !== "undefined" && RADAR_STUDIO_CONFIG.watermarkLogoUrl) {
    watermarkEl.src = RADAR_STUDIO_CONFIG.watermarkLogoUrl;
    watermarkEl.alt = RADAR_STUDIO_CONFIG.watermarkAlt || "Radar FM 87.9";
  }

  if (videoEl && typeof RADAR_STUDIO_CONFIG !== "undefined" && RADAR_STUDIO_CONFIG.studioVideoUrl) {
    videoEl.setAttribute("playsinline", "");
    videoEl.setAttribute("webkit-playsinline", "");
    videoEl.preload = "metadata";

    if (videoEl.src !== RADAR_STUDIO_CONFIG.studioVideoUrl) {
      videoEl.src = RADAR_STUDIO_CONFIG.studioVideoUrl;
      videoEl.load();
    }

    videoEl.play().catch(() => {
      videoEl.muted = true;
      videoEl.play().catch(() => {});
    });
  }

  if (!state.isPlaying) {
    toggleRadioStream();
  }

  syncStudioLiveInfo();

  if (section) {
    section.classList.add("active");
    section.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function closeStudioLiveTab() {
  const section = document.getElementById("estudioAoVivoSection");
  const videoEl = document.getElementById("radarStudioVideo");
  if (section) section.classList.remove("active");
  if (videoEl) videoEl.pause();
}

function syncPlayerRingPlayingState() {
  const playing = Boolean(state.isPlaying);
  const btnIds = ["mainPlayBtn", "miniPlayBtn", "miniBarPlayBtn", "modalPlayBtn"];

  btnIds.forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.classList.toggle("is-playing", playing);
    btn.setAttribute("data-radio-playing", playing ? "true" : "false");
    const wrapper = btn.closest(".play-ring-wrap, .player-play-wrap, .mini-play-wrap, .player-bar-play");
    if (wrapper) {
      wrapper.classList.toggle("is-playing", playing);
      wrapper.setAttribute("data-radio-playing", playing ? "true" : "false");
    }
  });

  document.body.classList.toggle("radar-radio-playing", playing);
}

function updatePlayIcons() {
  const playSvg = `<polygon points="6 4 20 12 6 20 6 4"/>`;
  const pauseSvg = `<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>`;
  const icon = state.isPlaying ? pauseSvg : playSvg;
  ["mainPlayIcon", "miniPlayIcon", "miniBarPlayIcon", "modalPlayIcon"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = icon;
  });
  syncPlayerRingPlayingState();
}

function toggleRadioStream() {
  if (!audioEl) return;
  if (state.isPlaying) {
    audioEl.pause();
    audioEl.removeAttribute("src");
    audioEl.load();
    state.isPlaying = false;
    updatePlayIcons();
    syncLockScreenMediaSession();
    return;
  }

  const streamUrl = (state.settings.streamUrl || "https://stream.zeno.fm/qrothx4gudetv").trim();
  audioEl.src = streamUrl;
  audioEl.load();
  syncLockScreenMediaSession();
  audioEl.play().then(() => {
    state.isPlaying = true;
    updatePlayIcons();
    syncLockScreenMediaSession();
  }).catch(() => {
    state.isPlaying = false;
    updatePlayIcons();
    syncLockScreenMediaSession();
    showToast("Não foi possível iniciar o áudio. Verifique o link do streaming no painel.");
  });
}

async function fetchTrackArtwork(query) {
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=1`);
    const data = await res.json();
    if (data.results && data.results.length > 0 && data.results[0].artworkUrl100) {
      return data.results[0].artworkUrl100.replace("100x100", "600x600");
    }
  } catch (e) {}
  return getFallbackImageSrc();
}

function syncVoteButtonsForCurrentTrack() {
  const docId = buildTrackDocId(state.currentTrack.artist, state.currentTrack.title);
  const stats = state.trackStats[docId] || { likes: 0, dislikes: 0 };
  const voteStorageKey = `radar_voted_track_${docId}`;
  const lastVote = localStorage.getItem(voteStorageKey) || sessionStorage.getItem(voteStorageKey);

  const likeBtn = document.getElementById("likeTrackBtn");
  const dislikeBtn = document.getElementById("dislikeTrackBtn");
  const studioLikeBtn = document.getElementById("studioLikeBtn");
  const studioDislikeBtn = document.getElementById("studioDislikeBtn");
  const miniBarLikeBtn = document.getElementById("miniBarLikeBtn");
  const miniBarDislikeBtn = document.getElementById("miniBarDislikeBtn");

  if (likeBtn) {
    likeBtn.classList.toggle("active", lastVote === "like");
    likeBtn.disabled = Boolean(lastVote);
  }
  if (dislikeBtn) {
    dislikeBtn.classList.toggle("active", lastVote === "dislike");
    dislikeBtn.disabled = Boolean(lastVote);
  }
  if (studioLikeBtn) {
    studioLikeBtn.classList.toggle("active", lastVote === "like");
    studioLikeBtn.disabled = Boolean(lastVote);
  }
  if (studioDislikeBtn) {
    studioDislikeBtn.classList.toggle("active", lastVote === "dislike");
    studioDislikeBtn.disabled = Boolean(lastVote);
  }
  if (miniBarLikeBtn) {
    miniBarLikeBtn.classList.toggle("active", lastVote === "like");
    miniBarLikeBtn.disabled = Boolean(lastVote);
  }
  if (miniBarDislikeBtn) {
    miniBarDislikeBtn.classList.toggle("active", lastVote === "dislike");
    miniBarDislikeBtn.disabled = Boolean(lastVote);
  }

  if (studioLikeBtn) {
    const span = studioLikeBtn.querySelector("span");
    if (span) span.textContent = `Curtir (${stats.likes || 0})`;
  }
  if (studioDislikeBtn) {
    const span = studioDislikeBtn.querySelector("span");
    if (span) span.textContent = `Não curti (${stats.dislikes || 0})`;
  }
}

async function applyRdsMetadata(streamTitle) {
  if (!streamTitle || streamTitle === lastRdsString) return;
  lastRdsString = streamTitle;

  let artist = state.settings.stationName;
  let title = streamTitle;

  if (streamTitle.includes(" - ")) {
    const parts = streamTitle.split(" - ");
    artist = parts[0].trim();
    title = parts.slice(1).join(" - ").trim();
  }

  const cover = await fetchTrackArtwork(`${artist} ${title}`);
  state.currentTrack = { artist, title, cover };

  ["rdsArtist", "miniArtist", "miniBarArtist", "modalArtist"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = artist;
  });
  ["rdsTitle", "miniTitle", "miniBarTitle", "modalTitle"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = title;
  });
  ["rdsCover", "miniCover", "miniBarCover", "modalCover"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.src = cover;
  });

  syncStudioLiveInfo();
  syncVoteButtonsForCurrentTrack();
  updateAllRdsMarquees();
}

function initRdsStream() {
  if (rdsEventSource) rdsEventSource.close();
  if (!state.settings.rdsUrl) return;
  try {
    rdsEventSource = new EventSource(state.settings.rdsUrl);
    rdsEventSource.onmessage = event => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed && parsed.streamTitle) {
          applyRdsMetadata(parsed.streamTitle);
        }
      } catch (err) {}
    };
  } catch (e) {}
}

function getWeatherIconMarkup(weatherCode) {
  const code = Number(weatherCode);
  if (code >= 95) {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 16.9A5 5 0 0 0 18 7h-1.26a8 8 0 1 0-11.62 9"/><polyline points="13 11 9 17 15 17 11 23"/></svg>`;
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 13v8"/><path d="M8 13v8"/><path d="M12 15v8"/><path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/></svg>`;
  }
  if (code === 0 || code === 1) {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;
  }
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`;
}

function applyWeatherIcon(weatherCode) {
  const iconEl = document.getElementById("muriaeWeatherIcon") || document.querySelector("[data-weather-icon]");
  if (!iconEl) return;
  const code = Number(weatherCode);
  let stateName = "cloud";
  if (code >= 95) stateName = "storm";
  else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) stateName = "rain";
  else if (code === 0 || code === 1) stateName = "sun";

  iconEl.setAttribute("data-weather-state", stateName);
  iconEl.innerHTML = getWeatherIconMarkup(code);
}

async function fetchWeatherByCoords(lat, lon) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current_weather=true`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.current_weather && typeof data.current_weather.temperature === "number") {
      const tempEl = document.getElementById("muriaeTemp");
      if (tempEl) tempEl.textContent = `${Math.round(data.current_weather.temperature)}°`;
      applyWeatherIcon(data.current_weather.weathercode);
    }
  } catch (e) {}
}

async function reverseGeocodeListener(lat, lon) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=10&addressdetails=1`;
    const res = await fetch(url, {
      headers: { "Accept-Language": "pt-BR" }
    });
    const data = await res.json();
    const addr = data?.address || {};
    const city = addr.city || addr.town || addr.municipality || addr.village || addr.county || "";
    const stateName = addr.state || addr.region || "";
    const uf = normalizeUf(stateName, addr["ISO3166-2-lvl4"] ? addr["ISO3166-2-lvl4"].split("-")[1] : "");
    const country = addr.country || "Brasil";
    const countryCode = (addr.country_code || "BR").toUpperCase();

    if (city || uf) {
      const resolvedLoc = {
        city: city || "Muriaé",
        uf: uf || "MG",
        country,
        countryCode,
        lat,
        lon
      };
      state.userLocation = resolvedLoc;
      saveCachedLocation(resolvedLoc);
      applyLocationToDom(resolvedLoc);
    }
  } catch (e) {}
}

function requestFreshGeolocation(fallbackLat, fallbackLon) {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    async pos => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      await Promise.all([
        fetchWeatherByCoords(lat, lon),
        reverseGeocodeListener(lat, lon)
      ]);
    },
    () => {
      fetchWeatherByCoords(fallbackLat, fallbackLon);
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 3600000 }
  );
}

async function initListenerLocationAndWeather() {
  const cached = loadCachedLocation();
  if (cached) {
    state.userLocation = cached;
    applyLocationToDom(cached);
  }

  const fallbackLat = (cached && typeof cached.lat === "number") ? cached.lat : state.settings.latitude;
  const fallbackLon = (cached && typeof cached.lon === "number") ? cached.lon : state.settings.longitude;
  fetchWeatherByCoords(fallbackLat, fallbackLon);

  if (!navigator.geolocation) return;

  if (navigator.permissions && typeof navigator.permissions.query === "function") {
    try {
      const status = await navigator.permissions.query({ name: "geolocation" });
      if (status.state === "denied") return;
      if (status.state === "granted") {
        requestFreshGeolocation(fallbackLat, fallbackLon);
        return;
      }
      if (!cached) {
        requestFreshGeolocation(fallbackLat, fallbackLon);
      }
      return;
    } catch (e) {}
  }

  if (!cached) {
    requestFreshGeolocation(fallbackLat, fallbackLon);
  }
}

async function voteCurrentTrack(type) {
  const artist = (state.currentTrack.artist || "RADAR FM 87.9").trim();
  const title = (state.currentTrack.title || "A RÁDIO DE MURIAÉ").trim();
  const docId = buildTrackDocId(artist, title);
  const trackLabel = `${artist} - ${title}`;
  const voteStorageKey = `radar_voted_track_${docId}`;

  if (localStorage.getItem(voteStorageKey) || sessionStorage.getItem(voteStorageKey)) {
    showToast("Você já votou nesta música. Vote novamente na próxima faixa.");
    return;
  }

  const docRef = db.collection("track_votes").doc(docId);

  try {
    const result = await db.runTransaction(async tx => {
      const snap = await tx.get(docRef);
      const current = snap.exists
        ? snap.data()
        : {
            artist,
            title,
            trackLabel,
            likes: 0,
            dislikes: 0,
            createdAt: Date.now()
          };

      const nextLikes = (current.likes || 0) + (type === "like" ? 1 : 0);
      const nextDislikes = (current.dislikes || 0) + (type === "dislike" ? 1 : 0);

      tx.set(docRef, {
        artist,
        title,
        trackLabel,
        likes: nextLikes,
        dislikes: nextDislikes,
        updatedAt: Date.now(),
        createdAt: current.createdAt || Date.now()
      }, { merge: true });

      return { likes: nextLikes, dislikes: nextDislikes };
    });

    state.trackStats[docId] = {
      ...(state.trackStats[docId] || {}),
      artist,
      title,
      trackLabel,
      likes: result.likes,
      dislikes: result.dislikes
    };

    localStorage.setItem(voteStorageKey, type);
    sessionStorage.setItem(voteStorageKey, type);
    syncVoteButtonsForCurrentTrack();

    const actionText = type === "like" ? "like" : "deslike";
    showToast(`${actionText} ${title} - ${artist}`);
  } catch (err) {
    showToast("Não foi possível registrar o voto agora.");
  }
}

function flushActiveTime() {
  if (document.visibilityState === "visible") {
    const now = Date.now();
    const deltaSec = Math.max(0, Math.min(60, Math.round((now - lastActiveTick) / 1000)));
    activeTimeSeconds += deltaSec;
    lastActiveTick = now;
  } else {
    lastActiveTick = Date.now();
  }
}

async function recordSiteVisitAndPresence() {
  const sid = getVisitorSessionId();
  const dayKey = getBrasiliaDateKey();
  const visitSessionFlag = `radar_counted_visit_${dayKey}`;
  const devInfo = detectDeviceInfo();

  if (!sessionStorage.getItem(visitSessionFlag)) {
    sessionStorage.setItem(visitSessionFlag, "1");
    const dayDocRef = db.collection("site_visits_daily").doc(dayKey);
    try {
      await db.runTransaction(async tx => {
        const snap = await tx.get(dayDocRef);
        const prev = snap.exists ? (snap.data().count || 0) : 0;
        tx.set(dayDocRef, {
          date: dayKey,
          count: prev + 1,
          updatedAt: Date.now()
        }, { merge: true });
      });
    } catch (e) {}
  }

  document.addEventListener("visibilitychange", () => {
    flushActiveTime();
  });

  const sendPulse = () => {
    flushActiveTime();
    const loc = state.userLocation || {};
    db.collection("site_presence").doc(sid).set({
      sessionId: sid,
      lastSeen: Date.now(),
      page: window.location.pathname || "/index.html",
      activeSeconds: activeTimeSeconds,
      os: devInfo.os,
      deviceType: devInfo.deviceType,
      language: devInfo.language,
      city: loc.city || "",
      uf: loc.uf || "",
      country: loc.country || "Brasil",
      countryCode: loc.countryCode || "BR"
    }, { merge: true }).catch(() => {});
  };

  sendPulse();
  if (presenceIntervalId) clearInterval(presenceIntervalId);
  presenceIntervalId = setInterval(sendPulse, 25000);
}

function isCleanBanner(banner) {
  if (!banner) return false;
  const mode = String(banner.mode || banner.type || banner.layout || "").toLowerCase().trim();
  const hasTag = Boolean(String(banner.tag || "").trim());
  const hasTitle = Boolean(String(banner.title || "").trim());
  const hasButton = Boolean(String(banner.buttonText || "").trim());
  if (!hasTag && !hasTitle && !hasButton) return true;
  return Boolean(
    banner.clean === true ||
    banner.imageOnly === true ||
    banner.onlyImage === true ||
    banner.hideText === true ||
    banner.noText === true ||
    banner.semTexto === true ||
    mode === "clean" ||
    mode === "image" ||
    mode === "image-only" ||
    mode === "no-text"
  );
}

function clearBannerTimers() {
  if (bannerTimerId) {
    clearTimeout(bannerTimerId);
    bannerTimerId = null;
  }
  if (bannerRafId) {
    cancelAnimationFrame(bannerRafId);
    bannerRafId = null;
  }
}

function startBannerCountdown(totalSlides, activeIdx, remainingMs) {
  clearBannerTimers();
  if (totalSlides <= 1) return;

  const safeRemaining = Math.max(150, remainingMs);
  bannerSlideStartMs = performance.now();

  const tick = now => {
    const heroSection = document.querySelector(".hero-section");
    const segs = heroSection ? Array.from(heroSection.querySelectorAll(".hero-progress-seg")) : [];
    const activeSeg = segs[activeIdx];
    const activeFill = activeSeg ? activeSeg.querySelector(".hero-progress-fill") : null;
    if (!activeFill) return;

    const elapsedSinceResume = now - bannerSlideStartMs;
    const totalElapsed = bannerElapsedBeforePauseMs + elapsedSinceResume;
    const pct = Math.max(0, Math.min(100, (totalElapsed / bannerSlideDurationMs) * 100));
    activeFill.style.width = `${pct}%`;

    if (totalElapsed < bannerSlideDurationMs && !isBannerHovered) {
      bannerRafId = requestAnimationFrame(tick);
    }
  };

  bannerRafId = requestAnimationFrame(tick);
  bannerTimerId = setTimeout(() => {
    stepBanner(1);
  }, safeRemaining);
}

function pauseBannerTimer() {
  if (isBannerHovered) return;
  isBannerHovered = true;
  if (bannerTimerId || bannerRafId) {
    bannerElapsedBeforePauseMs = Math.min(
      bannerSlideDurationMs,
      bannerElapsedBeforePauseMs + Math.max(0, performance.now() - bannerSlideStartMs)
    );
  }
  clearBannerTimers();
}

function resumeBannerTimer() {
  if (!isBannerHovered) return;
  isBannerHovered = false;
  const list = getBannerList();
  if (list.length <= 1) return;
  const remaining = bannerSlideDurationMs - bannerElapsedBeforePauseMs;
  if (remaining <= 100) {
    stepBanner(1);
  } else {
    startBannerCountdown(list.length, state.currentBanner, remaining);
  }
}

function bindHeroHoverPause(heroSection) {
  if (!heroSection || heroSection.dataset.hoverPauseBound === "1") return;
  heroSection.dataset.hoverPauseBound = "1";
  heroSection.addEventListener("mouseenter", pauseBannerTimer);
  heroSection.addEventListener("mouseleave", resumeBannerTimer);
}

function syncBannerProgressBar(totalSlides, activeIdx, durationMs) {
  const heroSection = document.querySelector(".hero-section");
  if (!heroSection || totalSlides <= 0) return;

  let track = heroSection.querySelector(".hero-progress-track");
  if (totalSlides <= 1) {
    if (track) track.remove();
    return;
  }

  if (!track) {
    track = document.createElement("div");
    track.className = "hero-progress-track";
    track.setAttribute("role", "tablist");
    track.setAttribute("aria-label", "Progresso dos destaques");
    heroSection.appendChild(track);
  }

  if (track.children.length !== totalSlides) {
    track.innerHTML = Array.from({ length: totalSlides }, (_, idx) => `
      <button type="button" class="hero-progress-seg" data-banner-index="${idx}" aria-label="Ir para destaque ${idx + 1}">
        <span class="hero-progress-fill" style="background:linear-gradient(90deg, #0524a2 0%, #053d94 55%, #2563eb 100%);box-shadow:0 0 8px rgba(37,99,235,0.45)"></span>
      </button>
    `).join("");
  }

  const segs = Array.from(track.querySelectorAll(".hero-progress-seg"));
  segs.forEach((seg, idx) => {
    const fill = seg.querySelector(".hero-progress-fill");
    seg.classList.toggle("is-done", idx < activeIdx);
    seg.classList.toggle("is-active", idx === activeIdx);
    if (fill) {
      fill.style.background = "linear-gradient(90deg, #0524a2 0%, #053d94 55%, #2563eb 100%)";
      fill.style.boxShadow = "0 0 8px rgba(37, 99, 235, 0.45)";
      if (idx < activeIdx) {
        fill.style.width = "100%";
      } else {
        fill.style.width = "0%";
      }
    }
  });

  bannerSlideDurationMs = Math.max(2000, durationMs);
  bannerElapsedBeforePauseMs = 0;

  if (!isBannerHovered) {
    startBannerCountdown(totalSlides, activeIdx, bannerSlideDurationMs);
  }
}

function scheduleNextBannerSlide(list) {
  clearBannerTimers();
  if (!Array.isArray(list) || list.length <= 1) return;
  const current = list[state.currentBanner] || list[0];
  const durationMs = getBannerDurationSeconds(current) * 1000;
  syncBannerProgressBar(list.length, state.currentBanner, durationMs);
}

function renderBanners() {
  try {
    const heroSection = document.querySelector(".hero-section");
    const container = document.getElementById("heroSlides");
    if (!container) return;

    bindHeroHoverPause(heroSection);

    const staleFixed = document.getElementById("heroFixedControls");
    if (staleFixed) staleFixed.remove();

    const list = getBannerList();

    if (!list.length) {
      clearBannerTimers();
      container.innerHTML = "";
      if (heroSection) heroSection.style.display = "none";
      return;
    }

    if (heroSection) heroSection.style.display = "";
    if (state.currentBanner >= list.length) state.currentBanner = 0;

    state.bannerAnimSeq += 1;
    const animKey = state.bannerAnimSeq;
    const showArrows = list.length > 1;
    const arrowsHtml = showArrows ? `
      <button type="button" class="hero-arrow" data-banner-step="-1" aria-label="Slide anterior">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m15 18-6-6 6-6"/></svg>
      </button>
      <button type="button" class="hero-arrow" data-banner-step="1" aria-label="Próximo slide">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>
      </button>
    ` : "";

    container.innerHTML = list.map((b, idx) => {
      const cleanMode = isCleanBanner(b);
      const isActive = idx === state.currentBanner;
      const tagText = String(b.tag || "").trim();
      const titleText = String(b.title || "").trim();
      const buttonText = String(b.buttonText || "").trim();
      const buttonLink = String(b.buttonLink || "").trim();
      const newTab = isBannerNewTab(b);
      const targetAttr = newTab ? `target="_blank" rel="noopener noreferrer"` : "";
      const articleAttr = (!newTab && b.articleId) ? `data-article-id="${String(b.articleId).replace(/"/g, "&quot;")}"` : "";
      const hasActions = Boolean(buttonText || showArrows);

      const cleanClickableHref = cleanMode && buttonLink ? buttonLink : "";
      const imgHtml = `<img class="hero-bg" src="${getSafeImageUrl(b.image)}" ${getFallbackLogoAttr()} alt="${titleText || "Destaque"}">`;

      return `
        <div class="hero-slide ${isActive ? "active is-entering" : ""} ${cleanMode ? "hero-slide--clean" : ""}" data-anim-seq="${isActive ? animKey : 0}">
          ${cleanClickableHref
            ? `<a href="${cleanClickableHref}" ${targetAttr} ${articleAttr} style="display:block;width:100%;height:100%">${imgHtml}</a>`
            : imgHtml}
          ${cleanMode ? (showArrows ? `
            <div class="container" style="pointer-events:none">
              <div class="hero-content">
                <div class="hero-actions" style="pointer-events:auto">${arrowsHtml}</div>
              </div>
            </div>
          ` : "") : `
            <div class="hero-overlay"></div>
            <div class="container">
              <div class="hero-content">
                ${tagText ? `<span class="hero-tag">${tagText}</span>` : ""}
                ${titleText ? `<h1 class="hero-title">${titleText}</h1>` : ""}
                ${hasActions ? `
                  <div class="hero-actions">
                    ${buttonText ? `<a href="${buttonLink || "#promocoes"}" ${targetAttr} ${articleAttr} class="btn-royal-pill">${buttonText}</a>` : ""}
                    ${arrowsHtml}
                  </div>
                ` : ""}
              </div>
            </div>
          `}
        </div>
      `;
    }).join("");

    scheduleNextBannerSlide(list);
  } catch (e) {}
}

function goToBanner(targetIdx) {
  const list = getBannerList();
  const total = list.length;
  if (!total) return;
  state.currentBanner = ((targetIdx % total) + total) % total;
  renderBanners();
}

function stepBanner(dir) {
  const list = getBannerList();
  const total = list.length;
  if (!total) return;
  state.currentBanner = (state.currentBanner + dir + total) % total;
  renderBanners();
}

function renderPromos() {
  try {
    const el = document.getElementById("promosGrid");
    if (!el) return;
    const promosSection = el.closest("section");
    const rawList = Array.isArray(state.promos) && state.promos.length
      ? getActiveItems(state.promos)
      : getActiveItems(FALLBACK_CONTENT.promos || []);
    const list = [...rawList]
      .filter(p => p && (p.image || p.title))
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    if (!list.length) {
      el.innerHTML = "";
      if (promosSection) promosSection.style.display = "none";
      return;
    }

    if (promosSection) promosSection.style.display = "";
    el.innerHTML = list.map(p => `
      <a href="${p.link || "#radar-maniacos"}" class="promo-card">
        <img src="${getSafeImageUrl(p.image)}" ${getFallbackLogoAttr()} alt="${p.title || "Promoção"}">
        <div class="promo-card-caption">
          <h3>${p.title || ""}</h3>
        </div>
      </a>
    `).join("");
  } catch (e) {}
}

function renderArtists() {
  try {
    const el = document.getElementById("artistsTrack");
    if (!el) return;
    const rawList = Array.isArray(state.artists) && state.artists.length ? state.artists : (FALLBACK_CONTENT.artists || []);
    const list = [...rawList].filter(a => a && (a.image || a.name)).sort((a, b) => (a.order || 0) - (b.order || 0));
    el.innerHTML = list.map(a => `
      <div class="artist-item" onclick="searchByTerm('${(a.name || "").replace(/'/g, "")}')">
        <div class="artist-ring">
          <img src="${getSafeImageUrl(a.image)}" ${getFallbackLogoAttr()} alt="${a.name || "Artista"}">
        </div>
        <div class="artist-name">${a.name || ""}</div>
      </div>
    `).join("");
  } catch (e) {}
}

function extractFirstImageFromHtml(htmlString) {
  if (!htmlString) return "";
  const match = String(htmlString).match(/<img[^>]+src=["']([^"']+)["']/i);
  return match && match[1] ? match[1] : "";
}

function extractFullFeedHtml(entryOrNode, fallbackText = "") {
  if (!entryOrNode) return fallbackText || "";

  if (typeof entryOrNode === "object" && !Array.isArray(entryOrNode) && typeof entryOrNode.getElementsByTagName !== "function") {
    const candidates = [
      entryOrNode["content:encoded"],
      entryOrNode.content,
      entryOrNode.description,
      entryOrNode.summary,
      fallbackText
    ].map(v => String(v || "").trim());

    candidates.sort((a, b) => b.length - a.length);
    return candidates[0] || "";
  }

  const encodedEl = entryOrNode.getElementsByTagName("content:encoded")[0];
  const encodedText = encodedEl ? (encodedEl.textContent || "") : "";
  const contentText = entryOrNode.querySelector("content")?.textContent || "";
  const descText = entryOrNode.querySelector("description")?.textContent || "";
  const summaryText = entryOrNode.querySelector("summary")?.textContent || "";

  const candidates = [encodedText, contentText, descText, summaryText, fallbackText]
    .map(v => String(v || "").trim());
  candidates.sort((a, b) => b.length - a.length);
  return candidates[0] || "";
}

function convertHtmlToStructuredText(htmlString) {
  if (!htmlString) return "";
  const prepared = String(htmlString)
    .replace(/<blockquote[^>]*>/gi, "\n\n> ")
    .replace(/<\/blockquote>/gi, "\n\n")
    .replace(/<\/(?:p|div|h1|h2|h3|h4|h5|h6|li|section|article|tr)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ");

  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = prepared;
  const rawText = (tempDiv.textContent || "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .trim();

  const existingBlocks = rawText
    .split(/\n{2,}/)
    .map(b => b.replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim())
    .filter(Boolean);

  if (existingBlocks.length > 1) {
    return existingBlocks.join("\n\n");
  }

  const singleBlock = existingBlocks[0] || "";
  if (!singleBlock) return "";

  const sentences = singleBlock.match(/[^.!?…]+(?:[.!?…]+["”’)]*)?/g) || [singleBlock];
  const groupedParagraphs = [];
  let currentGroup = [];

  sentences.forEach(rawSent => {
    const sent = rawSent.trim();
    if (!sent) return;
    currentGroup.push(sent);
    const currentLen = currentGroup.join(" ").length;
    if (currentGroup.length >= 2 && currentLen >= 220) {
      groupedParagraphs.push(currentGroup.join(" "));
      currentGroup = [];
    }
  });

  if (currentGroup.length) {
    groupedParagraphs.push(currentGroup.join(" "));
  }

  return groupedParagraphs.join("\n\n");
}

function parseRssJsonItems(items, options = {}) {
  const defaultSection = options.section || "ultimas";
  const idPrefix = options.idPrefix || "rss";
  const defaultSourceLabel = options.sourceLabel || state.settings.rssSourceLabel || "LIMEIRA NEWS";

  return (Array.isArray(items) ? items : []).map((entry, index) => {
    const title = (entry.title || "").trim();
    const rawLink = (entry.link || entry.guid || "").trim();
    const pubDateRaw = (entry.pubDate || "").trim();
    const parsedTime = pubDateRaw ? Date.parse(pubDateRaw.replace(" ", "T")) : Date.now() - index * 60000;
    const createdAt = Number.isNaN(parsedTime) ? Date.now() - index * 60000 : parsedTime;

    const categories = Array.isArray(entry.categories)
      ? entry.categories.map(c => String(c || "").trim()).filter(Boolean)
      : [];

    const isSport = defaultSection === "institucional" || categories.some(c => c.toLowerCase().includes("esporte"));
    const isMusic = defaultSection === "musica" || categories.some(c => {
      const low = c.toLowerCase();
      return low.includes("música") || low.includes("musica") || low.includes("evento") || low.includes("show");
    });

    const badgeLabel = isSport
      ? (options.sourceLabel || "ESPORTE")
      : isMusic
        ? (options.sourceLabel || "MUNDO DA MÚSICA")
        : defaultSourceLabel;

    const rawHtml = extractFullFeedHtml(entry, entry.content || entry.description || "");
    const formattedText = convertHtmlToStructuredText(rawHtml);
    const plainLead = formattedText.replace(/^>\s*/gm, "").replace(/\n+/g, " ").trim();
    const image =
      entry.thumbnail ||
      entry.enclosure?.link ||
      extractFirstImageFromHtml(rawHtml) ||
      getFallbackImageSrc();

    const authorName = (entry.author || defaultSourceLabel || "Redação Radar").trim();
    const dateLabel = pubDateRaw ? formatFixedBrasiliaDate(createdAt) : defaultSourceLabel;

    return {
      id: `${idPrefix}-${index}-${createdAt}`,
      section: defaultSection,
      featured: false,
      author: authorName,
      badge: badgeLabel,
      tags: categories.length ? [badgeLabel, ...categories.slice(0, 3)] : [badgeLabel],
      title: title || "Matéria Radar FM",
      subtitle: plainLead.slice(0, 180),
      content: formattedText,
      image,
      dateLabel,
      publishedAt: createdAt,
      createdAt,
      externalUrl: rawLink,
      isRss: true
    };
  }).filter(item => Boolean(item.title));
}

function parseRssItems(xmlText, options = {}) {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "application/xml");
  const items = Array.from(xmlDoc.querySelectorAll("item, entry"));
  const defaultSection = options.section || "ultimas";
  const idPrefix = options.idPrefix || "rss";
  const defaultSourceLabel = options.sourceLabel || state.settings.rssSourceLabel || "LIMEIRA NEWS";

  return items.map((node, index) => {
    const title = (node.querySelector("title")?.textContent || "").trim();
    const linkNode = node.querySelector("link[rel='alternate']") || node.querySelector("link");
    const rawLink = (
      linkNode?.getAttribute("href") ||
      linkNode?.textContent ||
      ""
    ).trim();
    const pubDateRaw = (
      node.querySelector("pubDate, published, updated")?.textContent || ""
    ).trim();
    const parsedTime = pubDateRaw ? Date.parse(pubDateRaw) : Date.now() - index * 60000;
    const createdAt = Number.isNaN(parsedTime) ? Date.now() - index * 60000 : parsedTime;

    const categories = Array.from(node.querySelectorAll("category"))
      .map(c => (c.getAttribute("term") || c.textContent || "").trim())
      .filter(Boolean);

    const isSport = defaultSection === "institucional" || categories.some(c => c.toLowerCase().includes("esporte"));
    const isMusic = defaultSection === "musica" || categories.some(c => {
      const low = c.toLowerCase();
      return low.includes("música") || low.includes("musica") || low.includes("evento") || low.includes("show");
    });

    const badgeLabel = isSport
      ? (options.sourceLabel || "ESPORTE")
      : isMusic
        ? (options.sourceLabel || "MUNDO DA MÚSICA")
        : defaultSourceLabel;

    const rawDesc = extractFullFeedHtml(node, "");
    const formattedText = convertHtmlToStructuredText(rawDesc);
    const plainLead = formattedText.replace(/^>\s*/gm, "").replace(/\n+/g, " ").trim();

    const mediaNode =
      node.querySelector("enclosure[url]") ||
      node.getElementsByTagName("media:content")[0] ||
      node.getElementsByTagName("media:thumbnail")[0];
    const image =
      mediaNode?.getAttribute("url") ||
      extractFirstImageFromHtml(rawDesc) ||
      getFallbackImageSrc();

    const authorName = (
      node.querySelector("author > name, author, creator")?.textContent ||
      defaultSourceLabel ||
      "Redação Radar"
    ).trim();

    const dateLabel = pubDateRaw
      ? formatFixedBrasiliaDate(createdAt)
      : defaultSourceLabel;

    return {
      id: `${idPrefix}-${index}-${createdAt}`,
      section: defaultSection,
      featured: false,
      author: authorName,
      badge: badgeLabel,
      tags: categories.length ? [badgeLabel, ...categories.slice(0, 3)] : [badgeLabel],
      title: title || "Matéria Radar FM",
      subtitle: plainLead.slice(0, 180),
      content: formattedText,
      image,
      dateLabel,
      publishedAt: createdAt,
      createdAt,
      externalUrl: rawLink,
      isRss: true
    };
  }).filter(item => Boolean(item.title));
}

async function fetchFeedArticles(targetUrl, options = {}) {
  const endpoints = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`,
    targetUrl
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint);
      if (!response.ok) continue;
      const xmlText = await response.text();
      if (xmlText && (xmlText.includes("<rss") || xmlText.includes("<feed") || xmlText.includes("<item") || xmlText.includes("<entry"))) {
        const parsed = parseRssItems(xmlText, options);
        if (parsed.length) return parsed;
      }
    } catch (e) {}
  }

  try {
    const apiRes = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(targetUrl)}`);
    if (apiRes.ok) {
      const jsonData = await apiRes.json();
      if (jsonData && jsonData.status === "ok" && Array.isArray(jsonData.items) && jsonData.items.length) {
        return parseRssJsonItems(jsonData.items, options);
      }
    }
  } catch (e) {}

  return [];
}

async function fetchRssNews() {
  const targetUrl = state.settings.rssUrl || "https://www.limeiranews.com/blog-feed.xml";
  if (state.settings.enableRssNews === false || !targetUrl) {
    state.rssNews = loadPersistedRssArchive().ultimas;
    renderNewsSections();
    return;
  }

  const fetched = await fetchFeedArticles(targetUrl, {
    section: "ultimas",
    idPrefix: "rss-news",
    sourceLabel: state.settings.rssSourceLabel || "LIMEIRA NEWS"
  });

  state.rssNews = mergeRssItemsWithArchive("ultimas", fetched);

  renderNewsSections();
  if (state.activeArticleId) renderArticleReader(state.activeArticleId, false);
}

async function fetchMusicRssNews() {
  if (state.settings.enableMusicRssNews === false) {
    state.rssMusicNews = loadPersistedRssArchive().musica;
    renderNewsSections();
    renderBanners();
    return;
  }

  const candidateFeeds = [
    "https://portalpopline.com.br/feed/",
    "https://rollingstone.com.br/feed/"
  ].filter(Boolean);

  let loadedItems = [];
  for (const feedUrl of candidateFeeds) {
    loadedItems = await fetchFeedArticles(feedUrl, {
      section: "musica",
      idPrefix: "rss-music",
      sourceLabel: state.settings.musicRssSourceLabel || "MUNDO DA MÚSICA"
    });
    if (loadedItems.length) break;
  }

  state.rssMusicNews = mergeRssItemsWithArchive("musica", loadedItems).slice(0, 40);
  state.musicPage = 0;
  state.musicSlideDir = 0;
  renderNewsSections();
  renderBanners();
  if (state.activeArticleId) renderArticleReader(state.activeArticleId, false);
}

async function fetchSportRssNews() {
  if (state.settings.enableSportRssNews === false) {
    state.rssSportNews = loadPersistedRssArchive().institucional;
    renderNewsSections();
    renderBanners();
    return;
  }

  const candidateFeeds = [
    "https://www.gazetaesportiva.com/feed/",
    "https://www.espn.com.br/espn/rss/news"
  ].filter(Boolean);

  let loadedItems = [];
  for (const feedUrl of candidateFeeds) {
    loadedItems = await fetchFeedArticles(feedUrl, {
      section: "institucional",
      idPrefix: "rss-sport",
      sourceLabel: "ESPORTE"
    });
    if (loadedItems.length) break;
  }

  state.rssSportNews = mergeRssItemsWithArchive("institucional", loadedItems).slice(0, 40);
  state.sportPage = 0;
  state.sportSlideDir = 0;
  renderNewsSections();
  renderBanners();
  if (state.activeArticleId) renderArticleReader(state.activeArticleId, false);
}

function getArticleHref(item) {
  return `?noticia=${encodeURIComponent(item.id)}`;
}

function getArticleTargetAttr(item) {
  return "";
}

function getAllArticlesPool() {
  return [...state.news, ...(state.rssNews || []), ...(state.rssMusicNews || []), ...(state.rssSportNews || [])];
}

function findArticleById(articleId) {
  if (!articleId) return null;
  return getAllArticlesPool().find(n => String(n.id) === String(articleId)) || null;
}

function getRelatedArticles(currentItem, limit = 4) {
  if (!currentItem) return [];
  const pool = getAllArticlesPool().filter(n => n && String(n.id) !== String(currentItem.id));
  const currentTags = new Set(
    (Array.isArray(currentItem.tags) ? currentItem.tags : [])
      .map(t => String(t || "").toLowerCase().trim())
      .filter(Boolean)
  );
  const currentSec = String(currentItem.section || "").toLowerCase();
  const currentBadge = String(currentItem.badge || "").toLowerCase();

  const scored = pool.map(item => {
    let score = 0;
    const itemTags = (Array.isArray(item.tags) ? item.tags : []).map(t => String(t || "").toLowerCase().trim());
    itemTags.forEach(tag => {
      if (currentTags.has(tag)) score += 4;
    });
    if (currentSec && String(item.section || "").toLowerCase() === currentSec) score += 3;
    if (currentBadge && String(item.badge || "").toLowerCase() === currentBadge) score += 2;
    return { item, score, createdAt: item.createdAt || 0 };
  });

  scored.sort((a, b) => (b.score - a.score) || (b.createdAt - a.createdAt));
  return scored.slice(0, limit).map(entry => entry.item);
}

function applySeoForArticle(item) {
  const baseTitle = "Radar FM 87.9";
  if (!item) {
    document.title = baseTitle;
    const oldSchema = document.getElementById("radarArticleJsonLd");
    if (oldSchema) oldSchema.remove();
    return;
  }

  document.title = `${item.title} | ${baseTitle}`;
  const descText = (item.seoDescription || item.subtitle || item.title || "").slice(0, 160);
  let metaDesc = document.querySelector('meta[name="description"]');
  if (!metaDesc) {
    metaDesc = document.createElement("meta");
    metaDesc.setAttribute("name", "description");
    document.head.appendChild(metaDesc);
  }
  metaDesc.setAttribute("content", descText);

  const authorName = (item.author || "Redação Radar").trim() || "Redação Radar";
  const pubIso = item.publishedAt || item.createdAt
    ? new Date(item.publishedAt || item.createdAt).toISOString()
    : undefined;

  const schemaData = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": item.title || "",
    "description": descText,
    "image": item.image ? [getSafeImageUrl(item.image)] : [],
    "author": {
      "@type": "Person",
      "name": authorName
    },
    "publisher": {
      "@type": "Organization",
      "name": state.settings.stationName || "Radar FM 87.9"
    }
  };
  if (pubIso) {
    schemaData.datePublished = pubIso;
    schemaData.dateModified = pubIso;
  }

  let scriptEl = document.getElementById("radarArticleJsonLd");
  if (!scriptEl) {
    scriptEl = document.createElement("script");
    scriptEl.id = "radarArticleJsonLd";
    scriptEl.type = "application/ld+json";
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify(schemaData);
}

function renderFormattedParagraphBlock(paraText, accentColor) {
  const trimmed = String(paraText || "").trim();
  if (!trimmed) return "";

  const isBlockquote = /^>\s*/.test(trimmed);
  const cleanQuoteText = trimmed.replace(/^>\s*/, "").trim();

  if (isBlockquote) {
    return `
      <blockquote style="margin:20px 0;padding:14px 18px;border-left:4px solid ${accentColor};background:rgba(15,23,42,0.04);border-radius:0 10px 10px 0;font-style:italic;line-height:1.65">
        ${cleanQuoteText}
      </blockquote>
    `;
  }

  const inlineQuoteMatch = trimmed.match(/^(["“][^"”]{12,260}["”])\s*(?:—|-|–)?\s*(.{0,90})$/);
  if (inlineQuoteMatch && trimmed.length < 340) {
    const quoteBody = inlineQuoteMatch[1];
    const quoteAttr = (inlineQuoteMatch[2] || "").trim();
    return `
      <blockquote style="margin:20px 0;padding:14px 18px;border-left:4px solid ${accentColor};background:rgba(15,23,42,0.04);border-radius:0 10px 10px 0;line-height:1.65">
        <p style="margin:0;font-style:italic">${quoteBody}</p>
        ${quoteAttr ? `<footer style="margin-top:6px;font-size:0.84rem;font-weight:700;color:var(--text-muted)">${quoteAttr}</footer>` : ""}
      </blockquote>
    `;
  }

  return `<p style="margin:0 0 16px;line-height:1.72">${trimmed}</p>`;
}

function renderArticleBodyWithPhotos(item) {
  const rawContent = item.content || item.subtitle || "";
  const theme = getCategoryTheme(item);
  const paragraphs = rawContent
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean);

  const midPhotos = Array.isArray(item.midPhotos) ? item.midPhotos.filter(p => p && p.url) : [];
  let html = "";

  paragraphs.forEach((para, idx) => {
    const pNum = idx + 1;
    html += renderFormattedParagraphBlock(para, theme.main);

    const photosHere = midPhotos.filter(ph => Number(ph.afterParagraph || 2) === pNum);
    photosHere.forEach(ph => {
      html += `
        <figure style="margin:22px 0">
          <img class="article-adaptive-img" src="${getSafeImageUrl(ph.url)}" ${getFallbackLogoAttr()} alt="${ph.caption || item.title}" style="width:100%;height:auto;border-radius:12px;display:block">
          ${ph.caption ? `<figcaption style="font-size:0.82rem;color:var(--text-muted);margin-top:6px">${ph.caption}</figcaption>` : ""}
        </figure>
      `;
    });
  });

  const usedPositions = new Set(paragraphs.map((_, idx) => idx + 1));
  midPhotos
    .filter(ph => !usedPositions.has(Number(ph.afterParagraph || 2)))
    .forEach(ph => {
      html += `
        <figure style="margin:22px 0">
          <img class="article-adaptive-img" src="${getSafeImageUrl(ph.url)}" ${getFallbackLogoAttr()} alt="${ph.caption || item.title}" style="width:100%;height:auto;border-radius:12px;display:block">
          ${ph.caption ? `<figcaption style="font-size:0.82rem;color:var(--text-muted);margin-top:6px">${ph.caption}</figcaption>` : ""}
        </figure>
      `;
    });

  if (item.embedHtml && String(item.embedHtml).trim()) {
    html += `<div class="article-embed-box" style="margin:20px 0;border-radius:12px;overflow:hidden">${item.embedHtml}</div>`;
  }

  if (item.externalUrl) {
    html += `<p style="margin-top:18px"><a href="${item.externalUrl}" target="_blank" rel="noopener noreferrer" class="btn-outline-royal">Ler matéria completa</a></p>`;
  }

  const related = getRelatedArticles(item, 4);
  if (related.length) {
    html += `
      <div id="relatedArticlesBox" style="margin-top:32px;padding-top:22px;border-top:1px solid rgba(15,23,42,0.12)">
        <div style="font-size:0.75rem;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${theme.main};margin-bottom:12px">
          VEJA TAMBÉM • SUGESTÕES RELACIONADAS
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px">
          ${related.map(rel => {
            const relTheme = getCategoryTheme(rel);
            const tagLabel = (Array.isArray(rel.tags) && rel.tags[0]) || rel.badge || "NOTÍCIAS";
            return `
              <a href="${getArticleHref(rel)}" class="news-card-std" style="display:flex;flex-direction:column;gap:6px;text-decoration:none">
                <img src="${getSafeImageUrl(rel.image)}" ${getFallbackLogoAttr()} alt="${rel.title || ""}" style="width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:10px;display:block">
                <span style="font-size:0.68rem;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:${relTheme.main}">${tagLabel}</span>
                <h4 style="margin:0;font-size:0.95rem;line-height:1.35;color:${relTheme.main}">${rel.title || ""}</h4>
              </a>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  return html || `<p>${item.title}</p>`;
}

function scrollToArticleBodyStart(readerSec) {
  if (!readerSec) return;
  const anchorEl =
    readerSec.querySelector("#readerSubtitle") ||
    readerSec.querySelector("#readerBody") ||
    readerSec.querySelector("#readerTitle") ||
    readerSec;

  requestAnimationFrame(() => {
    const top = Math.max(0, anchorEl.getBoundingClientRect().top + window.scrollY - getHeaderOffset());
    window.scrollTo({ top, behavior: "smooth" });
  });
}

let readerSwapTimer = null;

function renderArticleReader(articleId, shouldScroll = true) {
  const homeSec = document.getElementById("portalHomeSections");
  const readerSec = document.getElementById("articleReaderSection");
  const privacySec = document.getElementById("privacyPolicySection");
  const radarOverlay = document.getElementById("radar-modal-overlay");
  if (!homeSec || !readerSec) return;

  const item = findArticleById(articleId);
  state.activeArticleId = articleId || null;

  if (readerSwapTimer) {
    clearTimeout(readerSwapTimer);
    readerSwapTimer = null;
  }

  if (!item) {
    applySeoForArticle(null);
    const titleResetEl = document.getElementById("readerTitle");
    if (titleResetEl) titleResetEl.style.color = "";
    if (privacySec) {
      privacySec.style.opacity = "0";
      privacySec.style.display = "none";
    }
    homeSec.style.display = "";
    requestAnimationFrame(() => {
      homeSec.style.opacity = "1";
    });
    readerSec.style.opacity = "0";
    readerSec.style.display = "none";
    return;
  }

  if (radarOverlay && !radarOverlay.hidden) {
    radarOverlay.hidden = true;
    document.body.style.overflow = "";
  }

  if (privacySec && privacySec.style.display !== "none") {
    privacySec.style.opacity = "0";
    privacySec.style.display = "none";
  }

  applySeoForArticle(item);
  stripShareButtonTexts();
  registerArticleView(item);

  const mainTheme = getCategoryTheme(item, item.badge || "");
  const tags = Array.isArray(item.tags) && item.tags.length ? item.tags : [item.badge || "NOTÍCIAS"];

  const tagsRow = document.getElementById("readerTagsRow");
  if (tagsRow) {
    tagsRow.innerHTML = tags.map(t => {
      const theme = getCategoryTheme(item, t);
      return `<span class="news-pill-tag" style="background:${theme.main};color:${theme.textOnPill}">${t}</span>`;
    }).join("");
  }

  const titleEl = document.getElementById("readerTitle");
  if (titleEl) {
    titleEl.textContent = item.title || "";
    titleEl.style.color = mainTheme.main;
  }

  const subEl = document.getElementById("readerSubtitle");
  if (subEl) {
    subEl.textContent = item.subtitle || "";
    subEl.style.display = item.subtitle ? "" : "none";
  }

  const authorName = (item.author || "Redação Radar").trim() || "Redação Radar";
  const fixedDate = resolveFixedArticleDateLabel(item);
  const dateEl = document.getElementById("readerDate");
  if (dateEl) {
    dateEl.textContent = `${fixedDate} • Por ${authorName}`;
  }

  const coverEl = document.getElementById("readerCover");
  if (coverEl) {
    coverEl.style.removeProperty("aspect-ratio");
    coverEl.style.removeProperty("max-height");
    coverEl.style.height = "auto";
    coverEl.src = getSafeImageUrl(item.image);
    coverEl.onerror = () => {
      coverEl.onerror = null;
      coverEl.src = getFallbackImageSrc();
    };
    coverEl.alt = item.title || "";
    bindNaturalAspectRatio(coverEl);
  }

  const bodyEl = document.getElementById("readerBody");
  if (bodyEl) {
    bodyEl.innerHTML = renderArticleBodyWithPhotos(item);
    bodyEl.querySelectorAll(".article-adaptive-img").forEach(bindNaturalAspectRatio);
  }

  readerSec.style.transition = "opacity 0.32s cubic-bezier(0.22, 1, 0.36, 1)";
  homeSec.style.transition = "opacity 0.24s ease";
  homeSec.style.opacity = "0";

  readerSwapTimer = setTimeout(() => {
    homeSec.style.display = "none";
    readerSec.style.opacity = "0";
    readerSec.style.display = "";
    requestAnimationFrame(() => {
      readerSec.style.opacity = "1";
    });
    if (shouldScroll) {
      scrollToArticleBodyStart(readerSec);
    }
  }, 160);
}

function openArticleInline(articleId, updateUrl = true) {
  if (!articleId) return;
  if (updateUrl) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("noticia", articleId);
      url.searchParams.delete("id");
      window.history.pushState({ noticiaId: articleId }, "", url.toString());
    } catch (e) {}
  }
  renderArticleReader(articleId, true);
}

function closeArticleInline(updateUrl = true, anchorSelector = null) {
  state.activeArticleId = null;
  applySeoForArticle(null);
  const titleEl = document.getElementById("readerTitle");
  if (titleEl) titleEl.style.color = "";
  if (updateUrl) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("noticia");
      url.searchParams.delete("id");
      window.history.pushState({}, "", url.toString());
    } catch (e) {}
  }
  if (readerSwapTimer) {
    clearTimeout(readerSwapTimer);
    readerSwapTimer = null;
  }
  const homeSec = document.getElementById("portalHomeSections");
  const readerSec = document.getElementById("articleReaderSection");
  if (readerSec) {
    readerSec.style.transition = "opacity 0.24s ease";
    readerSec.style.opacity = "0";
  }
  readerSwapTimer = setTimeout(() => {
    if (readerSec) readerSec.style.display = "none";
    if (homeSec) {
      homeSec.style.display = "";
      homeSec.style.transition = "opacity 0.32s cubic-bezier(0.22, 1, 0.36, 1)";
      requestAnimationFrame(() => {
        homeSec.style.opacity = "1";
        if (anchorSelector) {
          scrollToSectionWithOffset(anchorSelector);
        }
      });
    }
  }, 160);
}

function extractArticleIdFromHref(href) {
  if (!href) return null;
  try {
    const parsed = new URL(href, window.location.origin);
    const byNoticia = parsed.searchParams.get("noticia");
    if (byNoticia) return byNoticia;
    if (parsed.pathname.endsWith("noticia.html")) {
      return parsed.searchParams.get("id");
    }
  } catch (e) {}
  return null;
}

function styleSectionHeadingAbove(gridId, colorHex, textOverride = null) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  const parent = grid.parentElement;
  if (!parent) return;
  const heading = parent.querySelector(".section-kicker, .section-eyebrow, .sec-kicker, h2, h3, .section-title");
  if (heading) {
    heading.style.color = colorHex;
    if (textOverride) heading.textContent = textOverride;
  }
}

function slideGridSmoothly(grid, delta) {
  if (!grid) return;
  const travelPx = delta > 0 ? 28 : -28;
  grid.style.transition = "opacity 0.18s ease, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)";
  grid.style.opacity = "0.35";
  grid.style.transform = `translateX(${travelPx}px)`;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      grid.style.opacity = "1";
      grid.style.transform = "translateX(0px)";
    });
  });
}

function stepMusicPage(delta, totalPages = 1) {
  if (totalPages <= 1) return;
  const musicGrid = document.getElementById("musicNewsGrid");
  state.musicPage = (state.musicPage + delta + totalPages) % totalPages;
  renderNewsSections();
  slideGridSmoothly(musicGrid, delta);
}

function stepSportPage(delta, totalPages = 1) {
  if (totalPages <= 1) return;
  const sportGrid = document.getElementById("institutionalNewsGrid");
  state.sportPage = (state.sportPage + delta + totalPages) % totalPages;
  renderNewsSections();
  slideGridSmoothly(sportGrid, delta);
}

function ensureMusicCarouselControls(musicGrid, totalPages = 1) {
  if (!musicGrid || !musicGrid.parentElement) return;
  const parent = musicGrid.parentElement;

  musicGrid.style.removeProperty("grid-auto-flow");
  musicGrid.style.removeProperty("grid-auto-columns");
  musicGrid.style.removeProperty("grid-template-rows");
  musicGrid.style.overflowX = "";
  musicGrid.style.overflowY = "";
  parent.style.overflowX = "hidden";

  let navWrap = document.getElementById("musicCarouselNav");
  if (!navWrap) {
    navWrap = document.createElement("div");
    navWrap.id = "musicCarouselNav";
    navWrap.className = "section-pager-controls";
    navWrap.style.cssText = "display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:10px";
    navWrap.innerHTML = `
      <button type="button" id="musicNewsPrevBtn" class="section-pager-arrow" aria-label="Matérias anteriores de Mundo da Música" style="width:36px;height:36px;border-radius:999px;border:1px solid rgba(234,88,12,0.35);background:#ffffff;color:#ea580c;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-weight:800;transition:transform 0.2s ease,background 0.2s ease">‹</button>
      <button type="button" id="musicNewsNextBtn" class="section-pager-arrow" aria-label="Próximas matérias de Mundo da Música" style="width:36px;height:36px;border-radius:999px;border:1px solid rgba(234,88,12,0.35);background:#ffffff;color:#ea580c;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-weight:800;transition:transform 0.2s ease,background 0.2s ease">›</button>
    `;
    parent.insertBefore(navWrap, musicGrid);
  }

  const indicator = document.getElementById("musicPageIndicator");
  if (indicator) indicator.remove();

  const prevBtn = document.getElementById("musicNewsPrevBtn");
  const nextBtn = document.getElementById("musicNewsNextBtn");
  if (prevBtn) prevBtn.onclick = () => stepMusicPage(-1, totalPages);
  if (nextBtn) nextBtn.onclick = () => stepMusicPage(1, totalPages);
}

function ensureSportCarouselControls(sportGrid, totalPages = 1) {
  if (!sportGrid || !sportGrid.parentElement) return;
  const parent = sportGrid.parentElement;

  sportGrid.style.removeProperty("grid-auto-flow");
  sportGrid.style.removeProperty("grid-auto-columns");
  sportGrid.style.removeProperty("grid-template-rows");
  sportGrid.style.overflowX = "";
  sportGrid.style.overflowY = "";
  parent.style.overflowX = "hidden";

  let navWrap = document.getElementById("sportCarouselNav");
  if (!navWrap) {
    navWrap = document.createElement("div");
    navWrap.id = "sportCarouselNav";
    navWrap.className = "section-pager-controls";
    navWrap.style.cssText = "display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:10px";
    navWrap.innerHTML = `
      <button type="button" id="sportNewsPrevBtn" class="section-pager-arrow" aria-label="Matérias anteriores de Esportes no Radar" style="width:36px;height:36px;border-radius:999px;border:1px solid rgba(22,163,74,0.35);background:#ffffff;color:#16a34a;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-weight:800;transition:transform 0.2s ease,background 0.2s ease">‹</button>
      <button type="button" id="sportNewsNextBtn" class="section-pager-arrow" aria-label="Próximas matérias de Esportes no Radar" style="width:36px;height:36px;border-radius:999px;border:1px solid rgba(22,163,74,0.35);background:#ffffff;color:#16a34a;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-weight:800;transition:transform 0.2s ease,background 0.2s ease">›</button>
    `;
    parent.insertBefore(navWrap, sportGrid);
  }

  const prevBtn = document.getElementById("sportNewsPrevBtn");
  const nextBtn = document.getElementById("sportNewsNextBtn");
  if (prevBtn) prevBtn.onclick = () => stepSportPage(-1, totalPages);
  if (nextBtn) nextBtn.onclick = () => stepSportPage(1, totalPages);
}

function renderNewsSections() {
  try {
    const newsSource = Array.isArray(state.news) && state.news.length ? state.news : (FALLBACK_CONTENT.news || []);
    const combinedUltimas = [
      ...newsSource.filter(n => n && (n.section === "ultimas" || !n.section) && (n.title || n.image)),
      ...(state.rssNews || [])
    ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const heroNews = combinedUltimas.find(n => n.featured) || combinedUltimas[0];
    const sideNews = combinedUltimas.filter(n => n.id !== (heroNews && heroNews.id)).slice(0, 4);

    styleSectionHeadingAbove("latestNewsWrap", CATEGORY_COLORS.geral.main);

    const latestWrap = document.getElementById("latestNewsWrap");
    if (latestWrap && heroNews) {
      const heroTheme = getCategoryTheme(heroNews);
      latestWrap.innerHTML = `
        <a href="${getArticleHref(heroNews)}" ${getArticleTargetAttr(heroNews)} class="news-hero-card">
          <img src="${getSafeImageUrl(heroNews.image)}" ${getFallbackLogoAttr()} alt="${heroNews.title || ""}">
          <div class="news-hero-grad"></div>
          <div class="news-hero-body">
            <span class="news-pill-tag" style="background:${heroTheme.main};color:${heroTheme.textOnPill}">${heroNews.badge || "DESTAQUE"}</span>
            <h2>${heroNews.title || ""}</h2>
          </div>
        </a>
        <div class="news-side-list">
          ${sideNews.map(item => {
            const itemTheme = getCategoryTheme(item);
            const itemDate = resolveFixedArticleDateLabel(item);
            return `
              <a href="${getArticleHref(item)}" ${getArticleTargetAttr(item)} class="news-side-item">
                <img class="news-side-thumb" src="${getSafeImageUrl(item.image)}" ${getFallbackLogoAttr()} alt="${item.title || ""}">
                <div>
                  <div class="news-side-kicker" style="color:${itemTheme.main};font-weight:800">${item.badge || "NOTÍCIAS"}</div>
                  <div class="news-side-title" style="color:${itemTheme.main}">${item.title || ""}</div>
                  <div class="news-side-time">${itemDate}</div>
                </div>
              </a>
            `;
          }).join("")}
        </div>
      `;
    }

    const sortedAll = [...newsSource].filter(n => n && (n.title || n.image)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    styleSectionHeadingAbove("musicNewsGrid", CATEGORY_COLORS.musica.main);
    const combinedMusic = [
      ...sortedAll.filter(n => n.section === "musica"),
      ...(state.rssMusicNews || [])
    ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 40);

    const pageSize = 8;
    const totalPages = Math.max(1, Math.ceil(combinedMusic.length / pageSize));
    if (state.musicPage >= totalPages) state.musicPage = 0;
    const startIdx = state.musicPage * pageSize;
    const pageItems = combinedMusic.slice(startIdx, startIdx + pageSize);

    const musicGrid = document.getElementById("musicNewsGrid");
    if (musicGrid) {
      ensureMusicCarouselControls(musicGrid, totalPages);
      musicGrid.innerHTML = pageItems.map(item => {
        const mTheme = getCategoryTheme(item, item.badge || "MÚSICA");
        return `
          <a href="${getArticleHref(item)}" class="news-card-std">
            <img src="${getSafeImageUrl(item.image)}" ${getFallbackLogoAttr()} alt="${item.title || ""}">
            <div style="font-size:0.72rem;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:${mTheme.main};margin-top:8px">${item.badge || "MÚSICA"}</div>
            <h3 style="margin-top:4px;color:${mTheme.main}">${item.title || ""}</h3>
          </a>
        `;
      }).join("");
    }

    styleSectionHeadingAbove("institutionalNewsGrid", CATEGORY_COLORS.esporte.main, "Esportes no Radar");
    const filteredSportItems = [
      ...sortedAll.filter(n => n.section === "institucional" && isSportArticleItem(n)),
      ...(state.rssSportNews || []).filter(n => isSportArticleItem(n))
    ].slice(0, 40);

    const sportTotalPages = Math.max(1, Math.ceil(filteredSportItems.length / pageSize));
    if (state.sportPage >= sportTotalPages) state.sportPage = 0;
    const sportStartIdx = state.sportPage * pageSize;
    const sportPageItems = filteredSportItems.slice(sportStartIdx, sportStartIdx + pageSize);

    const instGrid = document.getElementById("institutionalNewsGrid");
    if (instGrid) {
      ensureSportCarouselControls(instGrid, sportTotalPages);
      instGrid.innerHTML = sportPageItems.map(item => {
        const eTheme = getCategoryTheme(item, item.badge || "ESPORTE");
        return `
          <a href="${getArticleHref(item)}" class="news-card-std">
            <img src="${getSafeImageUrl(item.image)}" ${getFallbackLogoAttr()} alt="${item.title || ""}">
            <div style="font-size:0.72rem;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:${eTheme.main};margin-top:8px">${item.badge || "ESPORTE"}</div>
            <h3 style="margin-top:4px;color:${eTheme.main}">${item.title || ""}</h3>
          </a>
        `;
      }).join("");
    }
  } catch (e) {}
}

function renderLaunch() {
  try {
    const el = document.getElementById("launchContainer");
    if (!el) return;
    const base = state.launch && (state.launch.title || state.launch.image || state.launch.youtubeUrl)
      ? state.launch
      : (FALLBACK_CONTENT.launch || {});
    const clip = state.activeLaunchClip;
    const activeUrl = (clip && clip.youtubeUrl) ? clip.youtubeUrl : (base.youtubeUrl || "");
    const kicker = clip ? `CLIPE EM DESTAQUE — ${clip.artist || "LANÇAMENTO"}` : (base.kicker || "LANÇAMENTO");
    const title = (clip ? clip.title : base.title) || "Lançamento Radar FM";
    const image = getSafeImageUrl((clip && clip.image) ? clip.image : base.image);
    const embedSrc = clip && activeUrl ? buildYoutubeEmbedUrl(activeUrl, true) : "";

    el.innerHTML = `
      <div class="launch-card ${clip ? "has-active-clip" : ""}">
        ${embedSrc ? `
          <div class="launch-player-wrap" style="position:relative;width:100%;aspect-ratio:16/9;background:#050a1c;overflow:hidden;border-radius:16px">
            <iframe
              src="${embedSrc}"
              title="${title}"
              style="width:100%;height:100%;border:0;display:block"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          </div>
        ` : `
          <img src="${image}" ${getFallbackLogoAttr()} alt="${title}">
          <div class="launch-grad"></div>
        `}
        <div class="launch-footer">
          <div>
            <div class="launch-kicker" style="color:${CATEGORY_COLORS.musica.main}">${kicker}</div>
            <div class="launch-title">${title}</div>
          </div>
          <div class="launch-btns">
            ${clip ? `
              <button type="button" class="btn-outline-white" onclick="clearLaunchClip()">LANÇAMENTO DA SEMANA</button>
            ` : `
              <button type="button" class="btn-royal-pill" onclick="openYoutubeClip('${(activeUrl || "").replace(/'/g, "\\'")}')">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                <span>VER CLIPE</span>
              </button>
              <a href="${base.channelUrl || "https://youtube.com/@radartvmg"}" target="_blank" rel="noopener" class="btn-outline-white">SEGUIR CANAL</a>
            `}
          </div>
        </div>
      </div>
    `;
  } catch (e) {}
}

function playTopHitInLaunch(hitIndex) {
  const rawList = Array.isArray(state.topHits) && state.topHits.length ? state.topHits : (FALLBACK_CONTENT.topHits || []);
  const list = [...rawList].sort((a, b) => (a.position || 0) - (b.position || 0));
  const hit = list[hitIndex];
  if (!hit) return;

  if (!hit.youtubeUrl) {
    showToast(`Nenhum clipe cadastrado para "${hit.title}" no painel.`);
    return;
  }

  state.activeLaunchClip = {
    title: hit.title,
    artist: hit.artist,
    image: hit.image,
    youtubeUrl: hit.youtubeUrl
  };
  renderLaunch();
  scrollToSectionWithOffset("#launchContainer");
}

function clearLaunchClip() {
  state.activeLaunchClip = null;
  renderLaunch();
}

function renderTopHits() {
  try {
    const el = document.getElementById("topHitsGrid");
    if (!el) return;
    const rawList = Array.isArray(state.topHits) && state.topHits.length ? state.topHits : (FALLBACK_CONTENT.topHits || []);
    const list = [...rawList].filter(h => h && (h.title || h.image)).sort((a, b) => (a.position || 0) - (b.position || 0));
    el.innerHTML = list.map((hit, idx) => `
      <div class="hit-card">
        <img src="${getSafeImageUrl(hit.image)}" ${getFallbackLogoAttr()} alt="${hit.title || ""}">
        <button
          type="button"
          class="hit-play-btn"
          aria-label="Tocar clipe de ${hit.title || ""} no Lançamento"
          onclick="playTopHitInLaunch(${idx})"
          style="position:absolute;top:12px;right:12px;z-index:3;width:42px;height:42px;border-radius:999px;border:2px solid #ffffff;background:rgba(5,36,162,0.22);color:#ffffff;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background 0.22s ease,transform 0.22s ease"
          onmouseenter="this.style.background='#0524a2';this.style.transform='scale(1.06)'"
          onmouseleave="this.style.background='rgba(5,36,162,0.22)';this.style.transform='scale(1)'"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <polygon points="6 4 20 12 6 20 6 4"/>
          </svg>
        </button>
        <div class="hit-overlay">
          <div class="hit-rank-num">${hit.position || idx + 1}</div>
          <div class="hit-info">
            <h4>${hit.title || ""}</h4>
            <p>${hit.artist || ""}</p>
          </div>
        </div>
      </div>
    `).join("");
  } catch (e) {}
}

function timeToMinutes(hhmm) {
  const [h, m] = (hhmm || "00:00").split(":").map(Number);
  return h * 60 + (m || 0);
}

function getProgramProgressPercent(startTime, endTime, nowMins) {
  const start = timeToMinutes(startTime);
  let end = timeToMinutes(endTime);
  let current = nowMins;

  if (end <= start) {
    end += 1440;
    if (current < start) {
      current += 1440;
    }
  }

  const totalDuration = end - start;
  if (totalDuration <= 0) return 0;

  const elapsed = current - start;
  const pct = (elapsed / totalDuration) * 100;
  return Math.max(0, Math.min(100, Number(pct.toFixed(2))));
}

function renderSchedule(fromFirestore = false) {
  try {
    const rawList = Array.isArray(state.schedule) && state.schedule.length ? state.schedule : (FALLBACK_CONTENT.schedule || []);
    const list = [...rawList].filter(s => s && s.title).sort((a, b) => (a.order || 0) - (b.order || 0));
    if (!list.length) return;

    const nowBrasilia = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const nowMins = nowBrasilia.getHours() * 60 + nowBrasilia.getMinutes();

    let currentIndex = list.findIndex(item => {
      const start = timeToMinutes(item.startTime);
      const end = timeToMinutes(item.endTime);
      if (end > start) return nowMins >= start && nowMins < end;
      return nowMins >= start || nowMins < end;
    });

    if (currentIndex === -1) currentIndex = 0;

    const current = list[currentIndex];
    const next1 = list[(currentIndex + 1) % list.length];
    const next2 = list[(currentIndex + 2) % list.length];

    state.currentProgramTitle = current.title || "Programação Radar FM";
    syncStudioLiveInfo();

    const progressPct = getProgramProgressPercent(current.startTime || "00:00", current.endTime || "23:59", nowMins);
    const ringEl = document.getElementById("hostProgressRing");
    if (ringEl) {
      ringEl.style.setProperty("--host-progress", `${progressPct}%`);
      ringEl.title = `${current.title}: ${Math.round(progressPct)}% concluído`;
    }

    const hostImg = document.getElementById("currentHostBigImg");
    if (hostImg && fromFirestore && current.hostImage && hostImg.src !== current.hostImage) {
      hostImg.src = current.hostImage;
    }

    const onAirBox = document.getElementById("onAirBox");
    if (onAirBox) {
      onAirBox.innerHTML = `
        <div class="on-air-card">
          <div class="on-air-time-col">
            <div class="on-air-badge">NO AR</div>
            <div class="on-air-hours" style="color:${SCHEDULE_THEME.onAirTime}">${(current.startTime || "00:00").replace(":", "h")} às ${(current.endTime || "23:59").replace(":", "h")}</div>
          </div>
          <div class="on-air-desc-col">
            <h3 style="color:${SCHEDULE_THEME.onAirTitle}">${current.title || ""}</h3>
            <p>${current.description || ""}</p>
          </div>
          <div class="on-air-host-col">
            ${fromFirestore && current.hostImage ? `<img src="${getSafeImageUrl(current.hostImage)}" ${getFallbackLogoAttr()} alt="${current.host || ""}">` : ""}
            <span style="color:${SCHEDULE_THEME.onAirHost}">${current.host || ""}</span>
          </div>
        </div>
      `;
    }

    const nextList = document.getElementById("nextShowsList");
    if (nextList) {
      nextList.innerHTML = [next1, next2].filter(Boolean).map(item => `
        <div class="next-show-row">
          <div class="next-show-left">
            <span class="next-show-time" style="color:${SCHEDULE_THEME.nextTime}">${(item.startTime || "").replace(":", "h")}</span>
            <span class="next-show-name" style="color:${SCHEDULE_THEME.nextTitle}">${item.title || ""}</span>
          </div>
          <span class="next-show-host" style="color:${SCHEDULE_THEME.nextHost}">${item.host || ""}</span>
        </div>
      `).join("");
    }

    const modalList = document.getElementById("fullScheduleModalList");
    if (modalList) {
      const fallbackHostImg = getFallbackImageSrc();
      modalList.innerHTML = list.map(item => {
        const hostAvatar = getSafeImageUrl(item.hostImage || fallbackHostImg);
        const hostLabel = item.host || "Programação Radar FM";
        return `
          <div class="next-show-row">
            <div class="next-show-left">
              <span class="next-show-time" style="color:${SCHEDULE_THEME.nextTime}">${item.startTime || ""} - ${item.endTime || ""}</span>
              <div>
                <div class="next-show-name" style="color:${SCHEDULE_THEME.nextTitle}">${item.title || ""}</div>
                <div style="font-size:0.78rem;color:var(--text-muted)">${item.description || ""}</div>
              </div>
            </div>
            <div class="schedule-modal-host">
              <img src="${hostAvatar}" ${getFallbackLogoAttr()} alt="${hostLabel}">
              <span style="color:${SCHEDULE_THEME.nextHost}">${hostLabel}</span>
            </div>
          </div>
        `;
      }).join("");
    }
  } catch (e) {}
}

function renderFeed() {
  try {
    const el = document.getElementById("feedGrid");
    if (!el) return;
    const rawList = Array.isArray(state.feed) && state.feed.length ? state.feed : (FALLBACK_CONTENT.feed || []);
    const list = [...rawList].filter(f => f && (f.image || f.caption)).sort((a, b) => (a.order || 0) - (b.order || 0)).slice(0, 6);
    el.innerHTML = list.map(f => `
      <a href="${f.link || state.settings.instagramUrl}" target="_blank" rel="noopener" class="feed-reel-card">
        <img src="${getSafeImageUrl(f.image)}" ${getFallbackLogoAttr()} alt="Feed Radar FM">
        <div class="feed-reel-grad">
          <p>${f.caption || ""}</p>
        </div>
      </a>
    `).join("");
  } catch (e) {}
}

function applySettingsToDom() {
  const s = state.settings;
  const fallbackLogo = getFallbackImageSrc();
  ["headerLogo", "rdsCover", "miniCover", "miniBarCover", "modalCover"].forEach(id => {
    const el = document.getElementById(id);
    if (el && (s.logoUrl || fallbackLogo)) el.src = s.logoUrl || fallbackLogo;
  });

  if (!lastRdsString && (s.logoUrl || fallbackLogo)) {
    state.currentTrack.cover = s.logoUrl || fallbackLogo;
  }

  const footerLogoEl = document.getElementById("footerLogo");
  if (footerLogoEl) {
    footerLogoEl.src = s.footerLogoUrl || RADAR_CONFIG.defaultSettings.footerLogoUrl;
    footerLogoEl.classList.add("footer-brand-logo--aligned");
  }

  const watermarkEl = document.getElementById("radarStudioWatermark");
  if (watermarkEl && typeof RADAR_STUDIO_CONFIG !== "undefined") {
    watermarkEl.src = RADAR_STUDIO_CONFIG.watermarkLogoUrl || s.logoUrl || fallbackLogo;
  }

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el && val !== undefined) el.textContent = val;
  };
  const fallbackCity = String(s.cityLabel || "MURIAÉ")
    .replace(/^.*?-\s*/i, "")
    .trim() || "MURIAÉ";
  const activeUf = state.userLocation?.uf || s.stateUf || "MG";
  const activeCity = state.userLocation?.city
    ? state.userLocation.city.toUpperCase()
    : fallbackCity.toUpperCase();
  setText("barState", activeUf);
  setText("barCityFreq", activeCity);
  setText("miniBarCity", activeCity);

  const rawClubTitle = String(s.promoClubTitle || "").trim();
  const normalizedClubTitle = !rawClubTitle || rawClubTitle.toLowerCase() === "radar maníacos"
    ? "Promoções da Radar"
    : rawClubTitle;
  setText("maniacosHeading", normalizedClubTitle);
  if (s.promoClubSubtitle && String(s.promoClubSubtitle).trim()) {
    setText("maniacosSub", String(s.promoClubSubtitle).trim());
  }

  setText("feedHandleLink", s.instagramHandle || "@radartvmg");

  const feedLink = document.getElementById("feedHandleLink");
  if (feedLink) feedLink.href = s.instagramUrl;
  const igLink = document.getElementById("footerIgLink");
  if (igLink) igLink.href = s.instagramUrl;
  const ytLink = document.getElementById("footerYtLink");
  if (ytLink) ytLink.href = s.youtubeUrl;

  const waClean = (s.whatsapp || "32985109726").replace(/\D/g, "");
  const waHref = `https://wa.me/55${waClean}`;
  const formattedPhone = `(${waClean.slice(0, 2)}) ${waClean.slice(2, 7)}-${waClean.slice(7)}`;
  const waLink = document.getElementById("footerWaLink");
  if (waLink) {
    waLink.href = waHref;
    const waTextSpan = waLink.querySelector("span:last-child");
    if (waTextSpan) waTextSpan.textContent = formattedPhone;
  }
  const commPhoneEl = document.getElementById("footerCommPhone");
  if (commPhoneEl) {
    commPhoneEl.href = waHref;
    const commSpan = commPhoneEl.querySelector("span:last-child");
    if (commSpan) commSpan.textContent = formattedPhone;
  }
  const adminPhoneEl = document.getElementById("footerAdminPhone");
  if (adminPhoneEl) {
    adminPhoneEl.href = waHref;
    const adminSpan = adminPhoneEl.querySelector("span:last-child");
    if (adminSpan) adminSpan.textContent = formattedPhone;
  }
  setText("footerAddr1", s.addressLine1);
  setText("footerAddr2", s.addressLine2);

  if (s.appUrl) {
    const qrImg = document.getElementById("appQrImg");
    if (qrImg) qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&color=0524a2&data=${encodeURIComponent(s.appUrl)}`;
    const link1 = document.getElementById("appWebLink1");
    if (link1) link1.href = s.appUrl;
    const link2 = document.getElementById("appWebLink2");
    if (link2) link2.href = s.appUrl;
  }

  syncLockScreenMediaSession();
  updateAllRdsMarquees();
}

function searchByTerm(term) {
  openModal("searchModal");
  const input = document.getElementById("searchInput");
  if (input) {
    input.value = term;
    runSearch(term);
  }
}

function runSearch(term) {
  const q = term.trim().toLowerCase();
  const box = document.getElementById("searchResults");
  if (!box) return;
  if (!q) {
    box.innerHTML = "";
    return;
  }
  const pool = getAllArticlesPool();
  const matches = pool.filter(n =>
    (n.title || "").toLowerCase().includes(q) ||
    (n.subtitle || "").toLowerCase().includes(q)
  );
  if (!matches.length) {
    box.innerHTML = `<p style="color:var(--text-muted);font-size:0.9rem">Nenhum resultado encontrado para "${term}".</p>`;
    return;
  }
  box.innerHTML = matches.map(m => {
    const mTheme = getCategoryTheme(m);
    return `
      <a href="${getArticleHref(m)}" ${getArticleTargetAttr(m)} class="news-side-item">
        <img class="news-side-thumb" src="${getSafeImageUrl(m.image)}" ${getFallbackLogoAttr()} alt="${m.title}">
        <div>
          <div class="news-side-kicker" style="color:${mTheme.main};font-weight:800">${m.badge || "NOTÍCIA"}</div>
          <div class="news-side-title" style="color:${mTheme.main}">${m.title}</div>
        </div>
      </a>
    `;
  }).join("");
}

function bindFirestoreRealtime() {
  db.collection("site_data").doc("settings").onSnapshot(
    doc => {
      if (doc.exists) {
        state.settings = { ...state.settings, ...doc.data() };
        applySettingsToDom();
        initRdsStream();
        fetchRssNews();
        fetchMusicRssNews();
        fetchSportRssNews();
      }
    },
    () => {}
  );

  db.collection("site_data").doc("launch").onSnapshot(
    doc => {
      if (doc.exists) {
        const data = doc.data();
        if (data && (data.title || data.image || data.youtubeUrl)) {
          state.launch = { ...state.launch, ...data };
          renderLaunch();
        }
      }
    },
    () => {}
  );

  db.collection("track_votes").onSnapshot(
    snap => {
      const map = {};
      snap.docs.forEach(d => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      state.trackStats = map;
      syncVoteButtonsForCurrentTrack();
    },
    () => {}
  );

  db.collection("article_views").onSnapshot(
    snap => {
      const map = { ...state.articleViews };
      snap.docs.forEach(d => {
        map[d.id] = { id: d.id, ...d.data() };
      });
      state.articleViews = map;
    },
    () => {}
  );

  const collections = [
    ["banners", "banners", () => renderBanners()],
    ["promos", "promos", () => renderPromos()],
    ["artists", "artists", () => renderArtists()],
    ["news", "news", () => {
      renderNewsSections();
      renderBanners();
      if (state.activeArticleId) renderArticleReader(state.activeArticleId, false);
    }],
    ["topHits", "topHits", () => renderTopHits()],
    ["schedule", "schedule", () => renderSchedule(true)],
    ["feed", "feed", () => renderFeed()]
  ];

  collections.forEach(([colName, stateKey, renderFn]) => {
    db.collection(colName).onSnapshot(
      snap => {
        if (!snap.empty) {
          const docsData = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter(d => d && (d.title || d.image || d.name));
          if (docsData.length) {
            state[stateKey] = docsData;
            renderFn();
          }
        }
      },
      () => {}
    );
  });
}

function handleViewportScrollAndResize() {
  const header = document.getElementById("siteHeader");
  const mini = document.getElementById("stickyMiniPlayer");
  const mobile = isMobileViewport();
  const pastTopPlayer = isTopPlayerPastViewport();

  ensureTopPlayerVisibleOnMobile();

  if (header) header.classList.toggle("scrolled", window.scrollY > 60);

  if (mobile) {
    state.miniExpanded = true;
    if (mini) {
      mini.classList.add("expanded", "mobile-fixed-bar");
      mini.classList.toggle("visible", pastTopPlayer);
    }
  } else if (mini) {
    mini.classList.remove("mobile-fixed-bar");
    mini.classList.toggle("visible", pastTopPlayer || window.scrollY > 520);
    mini.classList.toggle("expanded", Boolean(state.miniExpanded));
  }

  updateAllRdsMarquees();
}

document.addEventListener("DOMContentLoaded", () => {
  const cachedLoc = loadCachedLocation();
  if (cachedLoc) {
    state.userLocation = cachedLoc;
  }

  stripShareButtonTexts();
  initLockScreenMediaSessionHandlers();
  applySettingsToDom();
  updatePlayIcons();
  renderBanners();
  renderPromos();
  renderArtists();
  renderNewsSections();
  renderLaunch();
  renderTopHits();
  renderSchedule(false);
  renderFeed();
  syncMiniPlayerLayout();
  handleViewportScrollAndResize();
  syncLockScreenMediaSession();
  initListenerLocationAndWeather();
  fetchRssNews();
  fetchMusicRssNews();
  fetchSportRssNews();
  initRdsStream();
  bindFirestoreRealtime();
  recordSiteVisitAndPresence();
  updateAllRdsMarquees();

  const initialArticleId = extractArticleIdFromHref(window.location.href);
  if (initialArticleId) {
    renderArticleReader(initialArticleId, true);
  }

  window.addEventListener("popstate", () => {
    const artId = extractArticleIdFromHref(window.location.href);
    if (artId) {
      renderArticleReader(artId, true);
    } else {
      closeArticleInline(false);
    }
  });

  document.addEventListener("click", event => {
    const shareBtn = event.target.closest("[data-share-channel]");
    if (shareBtn) {
      event.preventDefault();
      handleShareCurrentArticle(shareBtn.getAttribute("data-share-channel"));
      return;
    }

    const copyBtn = event.target.closest('[data-copy-article-link="true"]');
    if (copyBtn) {
      event.preventDefault();
      handleShareCurrentArticle("copy");
      return;
    }

    const progressSeg = event.target.closest(".hero-progress-seg[data-banner-index]");
    if (progressSeg) {
      event.preventDefault();
      event.stopPropagation();
      const idx = Number(progressSeg.getAttribute("data-banner-index") || 0);
      goToBanner(idx);
      return;
    }

    const bannerBtn = event.target.closest("[data-banner-step]");
    if (bannerBtn) {
      event.preventDefault();
      event.stopPropagation();
      const delta = Number(bannerBtn.getAttribute("data-banner-step") || 1);
      stepBanner(delta);
      return;
    }

    const link = event.target.closest("a[href]");
    if (!link) return;
    if (link.getAttribute("target") === "_blank") return;
    const rawHref = link.getAttribute("href") || "";

    const explicitArticleId = link.getAttribute("data-article-id");
    const artId = explicitArticleId || extractArticleIdFromHref(rawHref);
    if (artId) {
      event.preventDefault();
      closeModal("searchModal");
      openArticleInline(artId, true);
      return;
    }

    const anchorMatch = rawHref.match(/^(?:#|index\.html#)(noticias|musica)$/i);
    if (anchorMatch) {
      const targetSelector = `#${anchorMatch[1].toLowerCase()}`;
      if (document.querySelector(targetSelector)) {
        event.preventDefault();
        closeModal("mobileNavModal");
        closeModal("searchModal");
        if (state.activeArticleId) {
          closeArticleInline(true, targetSelector);
        } else {
          scrollToSectionWithOffset(targetSelector);
        }
      }
    }
  });

  const headerLogoLink = document.querySelector("#siteHeader a:has(#headerLogo), #siteHeader .brand-logo, #siteHeader .logo");
  if (headerLogoLink) {
    headerLogoLink.setAttribute("href", "#home");
    headerLogoLink.addEventListener("click", event => {
      event.preventDefault();
      closeModal("mobileNavModal");
      closeModal("searchModal");
      if (state.activeArticleId) {
        closeArticleInline(true);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  document.getElementById("closeArticleReaderBtn")?.addEventListener("click", () => {
    closeArticleInline(true);
  });

  setInterval(() => renderSchedule(true), 60000);
  setInterval(() => {
    const nextBucket = Math.floor(Date.now() / AUTO_SPOTLIGHT_REFRESH_MS);
    const bucketChanged = nextBucket !== state.spotlightRotationBucket;
    renderBanners();
    renderPromos();
    if (bucketChanged) {
      fetchRssNews();
      fetchMusicRssNews();
      fetchSportRssNews();
    }
  }, 60000);
  setInterval(() => {
    fetchRssNews();
    fetchMusicRssNews();
    fetchSportRssNews();
  }, 600000);

  window.addEventListener("resize", handleViewportScrollAndResize);
  window.addEventListener("scroll", handleViewportScrollAndResize, { passive: true });

  document.getElementById("mainPlayBtn")?.addEventListener("click", toggleRadioStream);
  document.getElementById("miniPlayBtn")?.addEventListener("click", toggleRadioStream);
  document.getElementById("miniBarPlayBtn")?.addEventListener("click", toggleRadioStream);
  document.getElementById("miniToggleExpandBtn")?.addEventListener("click", () => toggleMiniPlayerExpand());
  document.getElementById("miniCollapseBtn")?.addEventListener("click", () => toggleMiniPlayerExpand(false));
  document.getElementById("modalPlayBtn")?.addEventListener("click", toggleRadioStream);
  document.getElementById("openStudioPlayerBtn")?.addEventListener("click", openStudioLiveTab);
  document.getElementById("openFullScheduleBtn")?.addEventListener("click", () => openModal("scheduleModal"));
  document.getElementById("openSearchBtn")?.addEventListener("click", () => {
    openModal("searchModal");
    setTimeout(() => document.getElementById("searchInput")?.focus(), 100);
  });
  document.getElementById("mobileMenuBtn")?.addEventListener("click", () => openModal("mobileNavModal"));
  document.getElementById("searchInput")?.addEventListener("input", e => runSearch(e.target.value));

  document.getElementById("volumeSlider")?.addEventListener("input", e => syncVolumeControls(e.target.value));
  document.getElementById("miniBarVolumeSlider")?.addEventListener("input", e => syncVolumeControls(e.target.value));

  document.getElementById("likeTrackBtn")?.addEventListener("click", () => voteCurrentTrack("like"));
  document.getElementById("dislikeTrackBtn")?.addEventListener("click", () => voteCurrentTrack("dislike"));
  document.getElementById("studioLikeBtn")?.addEventListener("click", () => voteCurrentTrack("like"));
  document.getElementById("studioDislikeBtn")?.addEventListener("click", () => voteCurrentTrack("dislike"));

  document.getElementById("artistsPrevBtn")?.addEventListener("click", () => {
    document.getElementById("artistsTrack")?.scrollBy({ left: -360, behavior: "smooth" });
  });
  document.getElementById("artistsNextBtn")?.addEventListener("click", () => {
    document.getElementById("artistsTrack")?.scrollBy({ left: 360, behavior: "smooth" });
  });

  document.getElementById("topHitsPrevBtn")?.addEventListener("click", () => {
    const track = document.getElementById("topHitsGrid");
    if (track) track.scrollBy({ left: -track.clientWidth * 0.75, behavior: "smooth" });
  });
  document.getElementById("topHitsNextBtn")?.addEventListener("click", () => {
    const track = document.getElementById("topHitsGrid");
    if (track) track.scrollBy({ left: track.clientWidth * 0.75, behavior: "smooth" });
  });

  document.getElementById("fontPlusBtn")?.addEventListener("click", () => {
    state.fontScale = Math.min(1.2, state.fontScale + 0.05);
    document.documentElement.style.setProperty("--font-scale", state.fontScale);
    setTimeout(updateAllRdsMarquees, 60);
  });
  document.getElementById("fontMinusBtn")?.addEventListener("click", () => {
    state.fontScale = Math.max(0.9, state.fontScale - 0.05);
    document.documentElement.style.setProperty("--font-scale", state.fontScale);
    setTimeout(updateAllRdsMarquees, 60);
  });
  document.getElementById("contrastBtn")?.addEventListener("click", () => {
    document.documentElement.classList.toggle("high-contrast");
  });

  document.getElementById("maniacosForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const email = document.getElementById("leadEmail").value.trim();
    const phone = document.getElementById("leadPhone").value.trim();
    if (!email || !phone) return;
    try {
      await db.collection("listeners").add({
        email,
        phone,
        createdAt: Date.now()
      });
      e.target.reset();
      showToast("Cadastro realizado com sucesso nas Promoções da Radar.");
    } catch (err) {
      showToast("Não foi possível concluir o cadastro agora.");
    }
  });
});
