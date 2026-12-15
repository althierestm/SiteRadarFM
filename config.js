const RADAR_BRAND_ASSETS = {
  pwaIconUrl: "https://radar-radios-app.vercel.app/R%C3%A1dios/Logos%20R%C3%A1dio/logo%20RadarFM%20800x450%20(512%20x%20512%20px).png",
  adminLogoUrl: "https://radar-radios-app.vercel.app/R%C3%A1dios/Logos%20R%C3%A1dio/logo%20RadarFM%20800x450%20(512%20x%20512%20px).png"
};

const RADAR_STUDIO_CONFIG = {
  studioVideoUrl: "https://www.image2url.com/r2/default/videos/1796500871979-f06a2f27-fbde-492e-8dd4-b45462e06186.mp4",
  studioVideoType: "video/x-matroska",
  watermarkLogoUrl: "https://radarfm.vercel.app/Logo/logo%20RadarFM.png",
  watermarkAlt: "Radar FM 87.9"
};

const RADAR_CONFIG = {
  firebase: {
    apiKey: "AIzaSyBQG_U55fWJKP_rHTenzMsZojz9KtO5zgU",
    authDomain: "site-radar-fm.firebaseapp.com",
    projectId: "site-radar-fm",
    storageBucket: "site-radar-fm.firebasestorage.app",
    messagingSenderId: "267617756022",
    appId: "1:267617756022:web:4ce8702a7b0806037b5057"
  },
  authSeed: {
    u: "UmFkYXJGTQ==",
    p: "QGx0aGllcmVzMTI="
  },
  defaultSettings: {
    stationName: "Radar FM 87.9",
    stateUf: "MG",
    cityLabel: "87.9 FM - MURIAÉ",
    cnpj: "60.433.298/0001-55",
    latitude: -21.1306,
    longitude: -42.3663,
    logoUrl: "https://radarfm.vercel.app/Logo/logo%20RadarFM.png",
    footerLogoUrl: "https://radarfm.vercel.app/Logo/logo%20RadarFM.png",
    streamUrl: "https://stream.zeno.fm/qrothx4gudetv",
    rdsUrl: "https://api.zeno.fm/mounts/metadata/subscribe/d42wceognggtv",
    imgbbApiKey: "",
    appUrl: "https://radar-radios-app.vercel.app/",
    whatsapp: "(32) 98510-9726",
    phoneCommercial: "(32) 98510-9726",
    phoneAdmin: "(32) 98510-9726",
    instagramHandle: "@radartvmg",
    instagramUrl: "https://instagram.com/radartvmg",
    youtubeUrl: "https://youtube.com/@radartvmg",
    addressLine1: "Rua Francisca Madalena, 460",
    addressLine2: "João XXIII - Muriaé/MG",
    aboutText: "A Radar FM 87.9 é a rádio que conecta Muriaé e toda a Zona da Mata Mineira com os maiores sucessos da música sertaneja, pop, hits nacionais, promoções exclusivas e jornalismo local de credibilidade.",
    promoClubTitle: "Promoções da Radar",
    promoClubSubtitle: "",
    rssUrl: "https://www.limeiranews.com/blog-feed.xml",
    rssSourceLabel: "LIMEIRA NEWS",
    enableRssNews: true
  }
};

const DEFAULT_CONTENT = {
  banners: [],
  promos: [],
  artists: [],
  news: [],
  launch: {},
  topHits: [],
  schedule: [],
  feed: []
};

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function decodeSeed(b64) {
  return atob(b64);
}
