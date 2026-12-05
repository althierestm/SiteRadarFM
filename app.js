news: [...DEFAULT_CONTENT.news],
  rssNews: [],
  launch: { ...DEFAULT_CONTENT.launch },
firebase.initializeApp(RADAR_CONFIG.firebase);
const db = firebase.firestore();

const state = {
  settings: { ...RADAR_CONFIG.defaultSettings },
  banners: [...DEFAULT_CONTENT.banners],
  promos: [...DEFAULT_CONTENT.promos],
  artists: [...DEFAULT_CONTENT.artists],
  news: [...DEFAULT_CONTENT.news],
  launch: { ...DEFAULT_CONTENT.launch },
  topHits: [...DEFAULT_CONTENT.topHits],
  schedule: [...DEFAULT_CONTENT.schedule],
  feed: [...DEFAULT_CONTENT.feed],
  currentBanner: 0,
  isPlaying: false,
  currentTrack: { artist: "RADAR FM 87.9", title: "A RÁDIO DE MURIAÉ", cover: RADAR_CONFIG.defaultSettings.logoUrl },
  fontScale: 1
};

const audioEl = document.getElementById("radioAudio");
let rdsEventSource = null;
let lastRdsString = "";

function showToast(msg) {
  const el = document.getElementById("toastMsg");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3200);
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
  document.getElementById("aboutModalText").textContent = state.settings.aboutText;
  openModal("aboutModal");
}

function closeVideoModal() {
  document.getElementById("youtubeIframe").src = "";
  closeModal("videoModal");
}

function openYoutubeClip(url) {
  let embedUrl = url;
  const match = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (match && match[1]) {
    embedUrl = `[https://www.youtube.com/embed/$](https://www.youtube.com/embed/$){match[1]}?autoplay=1`;
  }
  document.getElementById("youtubeIframe").src = embedUrl;
  openModal("videoModal");
}

function updatePlayIcons() {
  const playSvg = `<polygon points="6 4 20 12 6 20 6 4"/>`;
  const pauseSvg = `<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>`;
  const icon = state.isPlaying ? pauseSvg : playSvg;
  ["mainPlayIcon", "miniPlayIcon", "modalPlayIcon"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = icon;
  });
}

function toggleRadioStream() {
  if (state.isPlaying) {
    audioEl.pause();
    audioEl.src = "";
    state.isPlaying = false;
    updatePlayIcons();
    return;
  }
  audioEl.src = state.settings.streamUrl;
  audioEl.play().then(() => {
    state.isPlaying = true;
    updatePlayIcons();
  }).catch(() => {
    showToast("Clique novamente para iniciar a transmissão ao vivo.");
  });
}

async function fetchTrackArtwork(query) {
  try {
    const res = await fetch(`[https://itunes.apple.com/search?term=$](https://itunes.apple.com/search?term=$){encodeURIComponent(query)}&media=music&limit=1`);
    const data = await res.json();
    if (data.results && data.results.length > 0 && data.results[0].artworkUrl100) {
      return data.results[0].artworkUrl100.replace("100x100", "600x600");
    }
  } catch (e) {}
  return state.settings.logoUrl;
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

  const cover = await fetchTrackArtwork(streamTitle);
  state.currentTrack = { artist, title, cover };

  document.getElementById("rdsArtist").textContent = artist;
  document.getElementById("rdsTitle").textContent = title;
  document.getElementById("rdsCover").src = cover;

  document.getElementById("miniArtist").textContent = artist;
  document.getElementById("miniTitle").textContent = title;
  document.getElementById("miniCover").src = cover;

  document.getElementById("modalArtist").textContent = artist;
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalCover").src = cover;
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

async function fetchMuriaeWeather() {
  try {
    const url = `[https://api.open-meteo.com/v1/forecast?latitude=$](https://api.open-meteo.com/v1/forecast?latitude=$){state.settings.latitude}&longitude=${state.settings.longitude}&current_weather=true`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.current_weather && typeof data.current_weather.temperature === "number") {
      document.getElementById("muriaeTemp").textContent = `${Math.round(data.current_weather.temperature)}°`;
    }
  } catch (e) {}
}

function voteCurrentTrack(type) {
  const likeBtn = document.getElementById("likeTrackBtn");
  const dislikeBtn = document.getElementById("dislikeTrackBtn");
  likeBtn.classList.toggle("active", type === "like");
  dislikeBtn.classList.toggle("active", type === "dislike");

  db.collection("track_votes").add({
    type,
    artist: state.currentTrack.artist,
    title: state.currentTrack.title,
    createdAt: Date.now()
  }).catch(() => {});

  showToast(type === "like" ? "Voto positivo registrado para esta música." : "Avaliação registrada na programação.");
}

function renderBanners() {
  const container = document.getElementById("heroSlides");
  if (!container) return;
  const list = [...state.banners].sort((a, b) => (a.order || 0) - (b.order || 0));
  if (!list.length) return;
  if (state.currentBanner >= list.length) state.currentBanner = 0;

  container.innerHTML = list.map((b, idx) => `
    <div class="hero-slide ${idx === state.currentBanner ? "active" : ""}">
      <img class="hero-bg" src="${b.image}" alt="${b.title}">
      <div class="hero-overlay"></div>
      <div class="container">
        <div class="hero-content">
          <span class="hero-tag">${b.tag || "DESTAQUE"}</span>
          <h1 class="hero-title">${b.title}</h1>
          <div class="hero-actions">
            <a href="${b.buttonLink || "#promocoes"}" class="btn-royal-pill">${b.buttonText || "SAIBA MAIS"}</a>
            <button class="hero-arrow" onclick="stepBanner(-1)" aria-label="Slide anterior">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <button class="hero-arrow" onclick="stepBanner(1)" aria-label="Próximo slide">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  `).join("");
}

function stepBanner(dir) {
  const total = state.banners.length;
  if (!total) return;
  state.currentBanner = (state.currentBanner + dir + total) % total;
  renderBanners();
}

function renderPromos() {
  const el = document.getElementById("promosGrid");
  if (!el) return;
  const list = [...state.promos].sort((a, b) => (a.order || 0) - (b.order || 0));
  el.innerHTML = list.map(p => `
    <a href="${p.link || "#radar-maniacos"}" class="promo-card">
      <img src="${p.image}" alt="${p.title}">
      <div class="promo-card-caption">
        <h3>${p.title}</h3>
      </div>
    </a>
  `).join("");
}

function renderArtists() {
  const el = document.getElementById("artistsTrack");
  if (!el) return;
  const list = [...state.artists].sort((a, b) => (a.order || 0) - (b.order || 0));
  el.innerHTML = list.map(a => `
    <div class="artist-item" onclick="searchByTerm('${a.name.replace(/'/g, "")}')">
      <div class="artist-ring">
        <img src="${a.image}" alt="${a.name}">
      </div>
      <div class="artist-name">${a.name}</div>
    </div>
  `).join("");
}

function parseRssItems(xmlText) {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "application/xml");
  const items = Array.from(xmlDoc.querySelectorAll("item, entry"));

  return items.map((node, index) => {
    const title = (node.querySelector("title")?.textContent || "").trim();
    const rawLink = (
      node.querySelector("link")?.textContent ||
      node.querySelector("link")?.getAttribute("href") ||
      ""
    ).trim();
    const pubDateRaw = (
      node.querySelector("pubDate, published, updated")?.textContent || ""
    ).trim();
    const parsedTime = pubDateRaw ? Date.parse(pubDateRaw) : Date.now() - index * 60000;
    const createdAt = Number.isNaN(parsedTime) ? Date.now() - index * 60000 : parsedTime;

    const rawDesc =
      node.querySelector("description, summary, content\\:encoded")?.textContent || "";
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = rawDesc;
    const plainText = (tempDiv.textContent || "").trim();

    const mediaNode =
      node.querySelector("enclosure[url], media\\:content[url], media\\:thumbnail[url]");
    const imgMatch = rawDesc.match(/<img[^>]+src=["']([^"']+)["']/i);
    const image =
      mediaNode?.getAttribute("url") ||
      (imgMatch && imgMatch[1]) ||
      state.settings.logoUrl;

    const dateLabel = pubDateRaw
      ? new Date(createdAt).toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric"
        })
      : "RSS";

    return {
      id: `rss-${index}-${createdAt}`,
      section: "ultimas",
      featured: false,
      badge: state.settings.rssSourceLabel || "LIMEIRA NEWS",
      title: title || "Matéria Limeira News",
      subtitle: plainText.slice(0, 160),
      content: plainText,
      image,
      dateLabel,
      createdAt,
      externalUrl: rawLink,
      isRss: true
    };
  }).filter(item => Boolean(item.title));
}

async function fetchRssNews() {
  if (!state.settings.enableRssNews || !state.settings.rssUrl) {
    state.rssNews = [];
    renderNewsSections();
    return;
  }

  const targetUrl = state.settings.rssUrl;
  const endpoints = [
    targetUrl,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint);
      if (!response.ok) continue;
      const xmlText = await response.text();
      if (xmlText && (xmlText.includes("<rss") || xmlText.includes("<feed") || xmlText.includes("<item"))) {
        state.rssNews = parseRssItems(xmlText);
        renderNewsSections();
        return;
      }
    } catch (e) {}
  }

  state.rssNews = [];
  renderNewsSections();
}
function parseRssItems(xmlText) {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "application/xml");
  const items = Array.from(xmlDoc.querySelectorAll("item, entry"));

  return items.map((node, index) => {
    const title = (node.querySelector("title")?.textContent || "").trim();
    const rawLink = (
      node.querySelector("link")?.textContent ||
      node.querySelector("link")?.getAttribute("href") ||
      ""
    ).trim();
    const pubDateRaw = (
      node.querySelector("pubDate, published, updated")?.textContent || ""
    ).trim();
    const parsedTime = pubDateRaw ? Date.parse(pubDateRaw) : Date.now() - index * 60000;
    const createdAt = Number.isNaN(parsedTime) ? Date.now() - index * 60000 : parsedTime;

    const rawDesc =
      node.querySelector("description, summary")?.textContent || "";
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = rawDesc;
    const plainText = (tempDiv.textContent || "").trim();

    const mediaNode =
      node.querySelector("enclosure[url]") ||
      node.getElementsByTagName("media:content")[0] ||
      node.getElementsByTagName("media:thumbnail")[0];
    const imgMatch = rawDesc.match(/<img[^>]+src=["']([^"']+)["']/i);
    const image =
      mediaNode?.getAttribute("url") ||
      (imgMatch && imgMatch[1]) ||
      state.settings.logoUrl;

    const dateLabel = pubDateRaw
      ? new Date(createdAt).toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric"
        })
      : "Limeira News";

    return {
      id: `rss-${index}-${createdAt}`,
      section: "ultimas",
      featured: false,
      badge: state.settings.rssSourceLabel || "LIMEIRA NEWS",
      title: title || "Matéria Limeira News",
      subtitle: plainText.slice(0, 160),
      content: plainText,
      image,
      dateLabel,
      createdAt,
      externalUrl: rawLink,
      isRss: true
    };
  }).filter(item => Boolean(item.title));
}

async function fetchRssNews() {
  if (!state.settings.enableRssNews || !state.settings.rssUrl) {
    state.rssNews = [];
    renderNewsSections();
    return;
  }

  const targetUrl = state.settings.rssUrl;
  const endpoints = [
    targetUrl,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint);
      if (!response.ok) continue;
      const xmlText = await response.text();
      if (xmlText && (xmlText.includes("<rss") || xmlText.includes("<feed") || xmlText.includes("<item"))) {
        state.rssNews = parseRssItems(xmlText);
        renderNewsSections();
        return;
      }
    } catch (e) {}
  }

  state.rssNews = [];
  renderNewsSections();
}

function getArticleHref(item) {
  if (item.isRss && item.externalUrl) return item.externalUrl;
  return `noticia.html?id=${item.id}`;
}

function getArticleTargetAttr(item) {
  return item.isRss && item.externalUrl ? `target="_blank" rel="noopener"` : "";
}

function renderNewsSections() {
  const combinedUltimas = [
    ...state.news.filter(n => n.section === "ultimas" || !n.section),
    ...(state.rssNews || [])
  ].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const heroNews = combinedUltimas.find(n => n.featured) || combinedUltimas[0];
  const sideNews = combinedUltimas.filter(n => n.id !== (heroNews && heroNews.id)).slice(0, 4);

  const latestWrap = document.getElementById("latestNewsWrap");
  if (latestWrap && heroNews) {
    latestWrap.innerHTML = `
      <a href="${getArticleHref(heroNews)}" ${getArticleTargetAttr(heroNews)} class="news-hero-card">
        <img src="${heroNews.image}" alt="${heroNews.title}">
        <div class="news-hero-grad"></div>
        <div class="news-hero-body">
          <span class="news-pill-tag">${heroNews.badge || "DESTAQUE"}</span>
          <h2>${heroNews.title}</h2>
        </div>
      </a>
      <div class="news-side-list">
        ${sideNews.map(item => `
          <a href="${getArticleHref(item)}" ${getArticleTargetAttr(item)} class="news-side-item">
            <img class="news-side-thumb" src="${item.image}" alt="${item.title}">
            <div>
              <div class="news-side-kicker">${item.badge || "NOTÍCIAS"}</div>
              <div class="news-side-title">${item.title}</div>
              <div class="news-side-time">${item.dateLabel || "Hoje"}</div>
            </div>
          </a>
        `).join("")}
      </div>
    `;
  }

  const sortedAll = [...state.news].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const musicList = sortedAll.filter(n => n.section === "musica").slice(0, 8);
  const musicGrid = document.getElementById("musicNewsGrid");
  if (musicGrid) {
    musicGrid.innerHTML = musicList.map(item => `
      <a href="noticia.html?id=${item.id}" class="news-card-std">
        <img src="${item.image}" alt="${item.title}">
        <h3>${item.title}</h3>
      </a>
    `).join("");
  }

  const instList = sortedAll.filter(n => n.section === "institucional").slice(0, 4);
  const instGrid = document.getElementById("institutionalNewsGrid");
  if (instGrid) {
    instGrid.innerHTML = instList.map(item => `
      <a href="noticia.html?id=${item.id}" class="news-card-std">
        <img src="${item.image}" alt="${item.title}">
        <h3>${item.title}</h3>
      </a>
    `).join("");
  }
}

function renderLaunch() {
  const el = document.getElementById("launchContainer");
  if (!el) return;
  const l = state.launch;
  el.innerHTML = `
    <div class="launch-card">
      <img src="${l.image}" alt="${l.title}">
      <div class="launch-grad"></div>
      <div class="launch-footer">
        <div>
          <div class="launch-kicker">${l.kicker || "LANÇAMENTO"}</div>
          <div class="launch-title">${l.title}</div>
        </div>
        <div class="launch-btns">
          <button class="btn-royal-pill" onclick="openYoutubeClip('${l.youtubeUrl}')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
            <span>VER CLIPE</span>
          </button>
          <a href="${l.channelUrl || "[https://youtube.com/@radartvmg](https://youtube.com/@radartvmg)"}" target="_blank" rel="noopener" class="btn-outline-white">SEGUIR CANAL</a>
        </div>
      </div>
    </div>
  `;
}

function renderTopHits() {
  const el = document.getElementById("topHitsGrid");
  if (!el) return;
  const list = [...state.topHits].sort((a, b) => (a.position || 0) - (b.position || 0)).slice(0, 4);
  el.innerHTML = list.map(hit => `
    <div class="hit-card">
      <img src="${hit.image}" alt="${hit.title}">
      <div class="hit-overlay">
        <div class="hit-rank-num">${hit.position}</div>
        <div class="hit-info">
          <h4>${hit.title}</h4>
          <p>${hit.artist}</p>
        </div>
      </div>
    </div>
  `).join("");
}

function timeToMinutes(hhmm) {
  const [h, m] = (hhmm || "00:00").split(":").map(Number);
  return h * 60 + (m || 0);
}

function renderSchedule() {
  const list = [...state.schedule].sort((a, b) => (a.order || 0) - (b.order || 0));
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

  document.getElementById("currentHostBigImg").src = current.hostImage;

  document.getElementById("onAirBox").innerHTML = `
    <div class="on-air-card">
      <div class="on-air-time-col">
        <div class="on-air-badge">NO AR</div>
        <div class="on-air-hours">${current.startTime.replace(":", "h")} às ${current.endTime.replace(":", "h")}</div>
      </div>
      <div class="on-air-desc-col">
        <h3>${current.title}</h3>
        <p>${current.description}</p>
      </div>
      <div class="on-air-host-col">
        <img src="${current.hostImage}" alt="${current.host}">
        <span>${current.host}</span>
      </div>
    </div>
  `;

  document.getElementById("nextShowsList").innerHTML = [next1, next2].map(item => `
    <div class="next-show-row">
      <div class="next-show-left">
        <span class="next-show-time">${item.startTime.replace(":", "h")}</span>
        <span class="next-show-name">${item.title}</span>
      </div>
      <span class="next-show-host">${item.host}</span>
    </div>
  `).join("");

  document.getElementById("fullScheduleModalList").innerHTML = list.map(item => `
    <div class="next-show-row">
      <div class="next-show-left">
        <span class="next-show-time">${item.startTime} - ${item.endTime}</span>
        <div>
          <div class="next-show-name">${item.title}</div>
          <div style="font-size:0.78rem;color:var(--text-muted)">${item.description}</div>
        </div>
      </div>
      <span class="next-show-host">${item.host}</span>
    </div>
  `).join("");
}

function renderFeed() {
  const el = document.getElementById("feedGrid");
  if (!el) return;
  const list = [...state.feed].sort((a, b) => (a.order || 0) - (b.order || 0)).slice(0, 6);
  el.innerHTML = list.map(f => `
    <a href="${f.link || state.settings.instagramUrl}" target="_blank" rel="noopener" class="feed-reel-card">
      <img src="${f.image}" alt="Feed Radar FM">
      <div class="feed-reel-grad">
        <p>${f.caption}</p>
      </div>
    </a>
  `).join("");
}

function applySettingsToDom() {
  const s = state.settings;
  ["headerLogo", "footerLogo", "rdsCover", "miniCover", "modalCover"].forEach(id => {
    const el = document.getElementById(id);
    if (el && s.logoUrl) el.src = s.logoUrl;
  });
  document.getElementById("barState").textContent = s.stateUf || "MG";
  document.getElementById("barCityFreq").textContent = s.cityLabel || "87.9 FM - MURIAÉ";
  document.getElementById("maniacosHeading").textContent = s.promoClubTitle || "Radar Maníacos";
  document.getElementById("maniacosSub").textContent = s.promoClubSubtitle || "";
  document.getElementById("feedHandleLink").textContent = s.instagramHandle || "@radartvmg";
  document.getElementById("feedHandleLink").href = s.instagramUrl;
  document.getElementById("footerIgLink").href = s.instagramUrl;
  document.getElementById("footerYtLink").href = s.youtubeUrl;

  const waClean = (s.whatsapp || "32985109726").replace(/\D/g, "");
  const waHref = `[https://wa.me/55$](https://wa.me/55$){waClean}`;
  document.getElementById("footerWaLink").href = waHref;
  document.getElementById("footerWaLink").textContent = `(${waClean.slice(0, 2)}) ${waClean.slice(2, 7)}-${waClean.slice(7)}`;
  document.getElementById("footerCommPhone").textContent = s.phoneCommercial;
  document.getElementById("footerAdminPhone").textContent = s.phoneAdmin;
  document.getElementById("footerAddr1").textContent = s.addressLine1;
  document.getElementById("footerAddr2").textContent = s.addressLine2;

  if (s.appUrl) {
    document.getElementById("appQrImg").src = `[https://api.qrserver.com/v1/create-qr-code/?size=200x200&color=0524a2&data=$](https://api.qrserver.com/v1/create-qr-code/?size=200x200&color=0524a2&data=$){encodeURIComponent(s.appUrl)}`;
    document.getElementById("appWebLink1").href = s.appUrl;
    document.getElementById("appWebLink2").href = s.appUrl;
  }
}

function searchByTerm(term) {
  openModal("searchModal");
  const input = document.getElementById("searchInput");
  input.value = term;
  runSearch(term);
}

function runSearch(term) {
  const q = term.trim().toLowerCase();
  const box = document.getElementById("searchResults");
  if (!q) {
    box.innerHTML = "";
    return;
  }
  const matches = state.news.filter(n =>
    (n.title || "").toLowerCase().includes(q) ||
    (n.subtitle || "").toLowerCase().includes(q)
  );
  if (!matches.length) {
    box.innerHTML = `<p style="color:var(--text-muted);font-size:0.9rem">Nenhum resultado encontrado para "${term}".</p>`;
    return;
  }
  box.innerHTML = matches.map(m => `
    <a href="noticia.html?id=${m.id}" class="news-side-item">
      <img class="news-side-thumb" src="${m.image}" alt="${m.title}">
      <div>
        <div class="news-side-kicker">${m.badge || "NOTÍCIA"}</div>
        <div class="news-side-title">${m.title}</div>
      </div>
    </a>
  `).join("");
}

function bindFirestoreRealtime() {
  db.collection("site_data").doc("settings").onSnapshot(doc => {
    if (doc.exists) {
      state.settings = { ...state.settings, ...doc.data() };
      applySettingsToDom();
      initRdsStream();
      fetchRssNews();
    }
  });
    }
  });

  db.collection("site_data").doc("launch").onSnapshot(doc => {
    if (doc.exists) {
      state.launch = { ...state.launch, ...doc.data() };
      renderLaunch();
    }
  });

  const collections = [
    ["banners", "banners", renderBanners],
    ["promos", "promos", renderPromos],
    ["artists", "artists", renderArtists],
    ["news", "news", renderNewsSections],
    ["topHits", "topHits", renderTopHits],
    ["schedule", "schedule", renderSchedule],
    ["feed", "feed", renderFeed]
  ];

  collections.forEach(([colName, stateKey, renderFn]) => {
    db.collection(colName).onSnapshot(snap => {
      if (!snap.empty) {
        state[stateKey] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderFn();
      }
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  applySettingsToDom();
  renderBanners();
  renderPromos();
  renderArtists();
  renderNewsSections();
  renderLaunch();
  renderTopHits();
  renderSchedule();
  renderFeed();
  fetchMuriaeWeather();
  fetchMuriaeWeather();
  fetchRssNews();
  initRdsStream();
  initRdsStream();
  bindFirestoreRealtime();

  setInterval(() => stepBanner(1), 7000);

  window.addEventListener("scroll", () => {
    const header = document.getElementById("siteHeader");
    const mini = document.getElementById("stickyMiniPlayer");
    if (window.scrollY > 60) {
      header.classList.add("scrolled");
    } else {
      header.classList.remove("scrolled");
    }
    if (window.scrollY > 520) {
      mini.classList.add("visible");
    } else {
      mini.classList.remove("visible");
    }
  });

  document.getElementById("mainPlayBtn").addEventListener("click", toggleRadioStream);
  document.getElementById("miniPlayBtn").addEventListener("click", toggleRadioStream);
  document.getElementById("modalPlayBtn").addEventListener("click", toggleRadioStream);
  document.getElementById("openStudioPlayerBtn").addEventListener("click", openStudioModal);
  document.getElementById("openFullScheduleBtn").addEventListener("click", () => openModal("scheduleModal"));
  document.getElementById("openSearchBtn").addEventListener("click", () => {
    openModal("searchModal");
    setTimeout(() => document.getElementById("searchInput").focus(), 100);
  });
  document.getElementById("mobileMenuBtn").addEventListener("click", () => openModal("mobileNavModal"));

  document.getElementById("searchInput").addEventListener("input", e => runSearch(e.target.value));

  document.getElementById("volumeSlider").addEventListener("input", e => {
    audioEl.volume = parseFloat(e.target.value);
  });

  document.getElementById("likeTrackBtn").addEventListener("click", () => voteCurrentTrack("like"));
  document.getElementById("dislikeTrackBtn").addEventListener("click", () => voteCurrentTrack("dislike"));

  document.getElementById("artistsPrevBtn").addEventListener("click", () => {
    document.getElementById("artistsTrack").scrollBy({ left: -360, behavior: "smooth" });
  });
  document.getElementById("artistsNextBtn").addEventListener("click", () => {
    document.getElementById("artistsTrack").scrollBy({ left: 360, behavior: "smooth" });
  });

  document.getElementById("fontPlusBtn").addEventListener("click", () => {
    state.fontScale = Math.min(1.2, state.fontScale + 0.05);
    document.documentElement.style.setProperty("--font-scale", state.fontScale);
  });
  document.getElementById("fontMinusBtn").addEventListener("click", () => {
    state.fontScale = Math.max(0.9, state.fontScale - 0.05);
    document.documentElement.style.setProperty("--font-scale", state.fontScale);
  });
  document.getElementById("contrastBtn").addEventListener("click", () => {
    document.documentElement.classList.toggle("high-contrast");
  });

  document.getElementById("maniacosForm").addEventListener("submit", async e => {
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
      showToast("Cadastro realizado com sucesso no Radar Maníacos.");
    } catch (err) {
      showToast("Não foi possível concluir o cadastro agora.");
    }
  });
});
