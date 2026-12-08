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
    promoClubTitle: "Radar Maníacos",
    promoClubSubtitle: "Cadastre-se e concorra diariamente aos prêmios exclusivos, ingressos e kits oficiais da Radar FM 87.9.",
    rssUrl: "https://www.limeiranews.com/blog-feed.xml",
    rssSourceLabel: "LIMEIRA NEWS",
    enableRssNews: true
  }
};

const DEFAULT_CONTENT = {
  banners: [
    {
      id: "banner-1",
      order: 1,
      tag: "PROMOÇÃO",
      title: "Radar Maníacos em Muriaé: Prêmios Todo Dia",
      buttonText: "VER PROMOÇÃO",
      buttonLink: "#radar-maniacos",
      image: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1600&q=85"
    },
    {
      id: "banner-2",
      order: 2,
      tag: "AO VIVO 87.9 FM",
      title: "A Programação Mais Ouvida de Muriaé e Região",
      buttonText: "CONHECER GRADE",
      buttonLink: "#programacao",
      image: "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1600&q=85"
    }
  ],
  promos: [
    {
      id: "promo-1",
      order: 1,
      title: "PIX Premiado da Radar FM 87.9",
      subtitle: "Fique ligado na programação e concorra.",
      link: "#radar-maniacos",
      image: "https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?auto=format&fit=crop&w=800&q=80"
    },
    {
      id: "promo-2",
      order: 2,
      title: "A Radar Te Leva aos Maiores Shows",
      subtitle: "Camarote e ingressos exclusivos para ouvintes.",
      link: "#radar-maniacos",
      image: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=800&q=80"
    },
    {
      id: "promo-3",
      order: 3,
      title: "Kit Oficial Radar FM 87.9",
      subtitle: "Cadastre-se no Radar Maníacos.",
      link: "#radar-maniacos",
      image: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80"
    },
    {
      id: "promo-4",
      order: 4,
      title: "Encontro Marcado Ao Vivo no Estúdio",
      subtitle: "Os grandes artistas passam por Muriaé.",
      link: "#programacao",
      image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=800&q=80"
    }
  ],
  artists: [
    { id: "art-1", order: 1, name: "Gusttavo Lima", image: "https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=400&q=80" },
    { id: "art-2", order: 2, name: "Ana Castela", image: "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=400&q=80" },
    { id: "art-3", order: 3, name: "Jorge & Mateus", image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=400&q=80" },
    { id: "art-4", order: 4, name: "Simone Mendes", image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80" },
    { id: "art-5", order: 5, name: "Diego & Victor Hugo", image: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80" },
    { id: "art-6", order: 6, name: "Lauana Prado", image: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80" },
    { id: "art-7", order: 7, name: "Luan Santana", image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80" },
    { id: "art-8", order: 8, name: "Zé Neto & Cristiano", image: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80" }
  ],
  news: [
    {
      id: "news-1",
      section: "ultimas",
      featured: true,
      badge: "DEU O QUE FALAR",
      tags: ["DEU O QUE FALAR"],
      title: "Grandes turnês sertanejas confirmam agenda histórica em Minas Gerais",
      subtitle: "Apresentações reúnem os maiores nomes da música nacional com cobertura da Radar FM 87.9.",
      image: "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=85",
      midPhotos: [],
      dateLabel: "Hoje",
      createdAt: 1764900000000,
      content: "O calendário de grandes eventos musicais em Minas Gerais ganha reforço com novas datas confirmadas para os próximos meses.\n\nA equipe da Radar FM 87.9 acompanha de perto os bastidores, vendas de ingressos e promoções exclusivas para os ouvintes de Muriaé e toda a região."
    },
    {
      id: "news-2",
      section: "ultimas",
      featured: false,
      badge: "MURIAÉ E REGIÃO",
      tags: ["MURIAÉ E REGIÃO"],
      title: "Radar FM 87.9 amplia cobertura digital e interatividade ao vivo com ouvintes",
      subtitle: "Portal e aplicativo permitem acompanhar a programação em tempo real.",
      image: "https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Há 2 horas",
      createdAt: 1764896000000,
      content: "Com transmissão em alta definição e integração multiplataforma, a Radar FM 87.9 reforça sua presença em Muriaé e cidades vizinhas."
    },
    {
      id: "news-3",
      section: "ultimas",
      featured: false,
      badge: "ESPORTES",
      tags: ["ESPORTES"],
      title: "Campeonatos regionais movimentam o fim de semana esportivo na Zona da Mata",
      subtitle: "Equipes locais entram em campo em busca de classificação.",
      image: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Há 4 horas",
      createdAt: 1764892000000,
      content: "O esporte amador e profissional segue em destaque na programação informativa da Radar FM."
    },
    {
      id: "news-4",
      section: "ultimas",
      featured: false,
      badge: "FIQUE LIGADO",
      tags: ["FIQUE LIGADO"],
      title: "Festival de música reúne público recorde e revela novos talentos",
      subtitle: "Evento contou com estrutura completa e transmissão especial.",
      image: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Há 6 horas",
      createdAt: 1764888000000,
      content: "A música brasileira segue batendo recordes de audiência nas plataformas digitais e nas ondas do rádio."
    },
    {
      id: "news-5",
      section: "ultimas",
      featured: false,
      badge: "SERVIÇO",
      tags: ["SERVIÇO"],
      title: "Confira a previsão do tempo para Muriaé e região nos próximos dias",
      subtitle: "Temperaturas agradáveis marcam a semana na cidade.",
      image: "https://images.unsplash.com/photo-1504608524841-42fe6f032b4b?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Há 8 horas",
      createdAt: 1764884000000,
      content: "Acompanhe diariamente os boletins meteorológicos e de utilidade pública na Radar FM 87.9."
    },
    {
      id: "news-m1",
      section: "musica",
      badge: "MÚSICA",
      tags: ["MÚSICA"],
      title: "Novos lançamentos sertanejos dominam o ranking das mais pedidas na Radar FM",
      subtitle: "Ouvintes escolhem os destaques da semana pelo WhatsApp.",
      image: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Hoje",
      createdAt: 1764880000000,
      content: "A participação dos ouvintes define diariamente as faixas que mais tocam na 87.9 FM."
    },
    {
      id: "news-m2",
      section: "musica",
      badge: "MÚSICA",
      tags: ["MÚSICA"],
      title: "Turnê nacional anuncia gravação de DVD ao vivo com participações especiais",
      subtitle: "Projeto promete repertório inédito e regravações marcantes.",
      image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Hoje",
      createdAt: 1764876000000,
      content: "O novo projeto audiovisual chega às plataformas e à programação da Radar FM."
    },
    {
      id: "news-m3",
      section: "musica",
      badge: "MÚSICA",
      tags: ["MÚSICA"],
      title: "Clássicos dos anos 90 e 2000 ganham espaço especial nos fins de semana da 87.9",
      subtitle: "Seleção musical resgata grandes sucessos das pistas e do rádio.",
      image: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Ontem",
      createdAt: 1764872000000,
      content: "Os maiores sucessos que marcaram época têm horário garantido na programação da Radar FM."
    },
    {
      id: "news-m4",
      section: "musica",
      badge: "MÚSICA",
      tags: ["MÚSICA"],
      title: "Parcerias inéditas movimentam o cenário pop e sertanejo brasileiro",
      subtitle: "Faixas colaborativas lideram as paradas de sucesso.",
      image: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Ontem",
      createdAt: 1764868000000,
      content: "Confira os principais lançamentos da semana na programação da Radar FM."
    },
    {
      id: "news-i1",
      section: "institucional",
      badge: "RADAR FM",
      tags: ["RADAR FM"],
      title: "Radar FM 87.9 leva estúdio móvel aos principais eventos de Muriaé",
      subtitle: "Transmissão ao vivo e interação direta com o público.",
      image: "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Muriaé - MG",
      createdAt: 1764864000000,
      content: "A equipe da Radar FM marca presença nos grandes eventos culturais e esportivos da cidade."
    },
    {
      id: "news-i2",
      section: "institucional",
      badge: "RADAR FM",
      tags: ["RADAR FM"],
      title: "Anuncie sua marca na Radar FM 87.9 e alcance toda a região",
      subtitle: "Planos comerciais sob medida para empresas de Muriaé.",
      image: "https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Comercial",
      createdAt: 1764860000000,
      content: "Entre em contato com nosso departamento comercial pelo WhatsApp (32) 98510-9726."
    },
    {
      id: "news-i3",
      section: "institucional",
      badge: "RADAR RÁDIOS",
      tags: ["RADAR RÁDIOS"],
      title: "Ouça a Radar FM 87.9 no carro, no celular ou pela Alexa",
      subtitle: "Conectividade total onde você estiver.",
      image: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Tecnologia",
      createdAt: 1764856000000,
      content: "Acesse radar-radios-app.vercel.app ou peça para sua Alexa tocar a Radar FM."
    },
    {
      id: "news-i4",
      section: "institucional",
      badge: "PROMOÇÕES",
      tags: ["PROMOÇÕES"],
      title: "Radar Maníacos entrega prêmios semanais aos ouvintes cadastrados",
      subtitle: "Participe gratuitamente pelo site oficial.",
      image: "https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=600&q=80",
      midPhotos: [],
      dateLabel: "Promoção",
      createdAt: 1764852000000,
      content: "Faça seu cadastro na seção Radar Maníacos e concorra nos sorteios ao vivo."
    }
  ],
  launch: {
    kicker: "LANÇAMENTO",
    title: "Destaque Musical da Semana — Radar FM 87.9",
    image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1600&q=85",
    youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    channelUrl: "https://youtube.com/@radartvmg"
  },
  topHits: [
    { id: "hit-1", position: 1, title: "Retrovisor", artist: "Gusttavo Lima", image: "https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=600&q=80" },
    { id: "hit-2", position: 2, title: "Can You Feel It", artist: "Radar Dance Hits", image: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=600&q=80" },
    { id: "hit-3", position: 3, title: "Tubarões", artist: "Diego & Victor Hugo", image: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=600&q=80" },
    { id: "hit-4", position: 4, title: "Saudade Proibida", artist: "Simone Mendes", image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80" }
  ],
  schedule: [
    {
      id: "sch-1",
      order: 1,
      startTime: "06:00",
      endTime: "09:00",
      title: "Acorda Muriaé",
      description: "As primeiras notícias do dia, trânsito, previsão do tempo e muita música boa para começar a manhã.",
      host: "Equipe Radar",
      hostImage: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80"
    },
    {
      id: "sch-2",
      order: 2,
      startTime: "09:00",
      endTime: "12:00",
      title: "Manhã Total Radar",
      description: "Os maiores sucessos do momento, participação dos ouvintes no WhatsApp e prêmios ao vivo.",
      host: "Althieres Dias",
      hostImage: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80"
    },
    {
      id: "sch-3",
      order: 3,
      startTime: "12:00",
      endTime: "15:00",
      title: "Radar Sertanejo",
      description: "A seleção número um do sertanejo universitário e modão apaixonado.",
      host: "Althieres Dias",
      hostImage: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80"
    },
    {
      id: "sch-4",
      order: 4,
      startTime: "15:00",
      endTime: "18:00",
      title: "Tarde Hits 87.9",
      description: "Pop, dance, lançamentos e as músicas mais pedidas pela audiência de Muriaé.",
      host: "Equipe Radar",
      hostImage: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=600&q=80"
    },
    {
      id: "sch-5",
      order: 5,
      startTime: "18:00",
      endTime: "23:59",
      title: "Conexão Radar Noturna",
      description: "As melhores sequências musicais para acompanhar sua noite sem intervalos.",
      host: "Programação Musical",
      hostImage: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=80"
    }
  ],
  feed: [
    { id: "feed-1", order: 1, caption: "Bastidores do estúdio da Radar FM 87.9 em Muriaé", image: "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=500&q=80", link: "https://instagram.com/radartvmg" },
    { id: "feed-2", order: 2, caption: "Cobertura completa dos grandes eventos da região", image: "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=500&q=80", link: "https://instagram.com/radartvmg" },
    { id: "feed-3", order: 3, caption: "Aumenta o som! As mais tocadas da semana", image: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=500&q=80", link: "https://instagram.com/radartvmg" },
    { id: "feed-4", order: 4, caption: "Participe das promoções no WhatsApp (32) 98510-9726", image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=500&q=80", link: "https://instagram.com/radartvmg" },
    { id: "feed-5", order: 5, caption: "RadarTV e Radar FM conectadas 24 horas", image: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=500&q=80", link: "https://instagram.com/radartvmg" },
    { id: "feed-6", order: 6, caption: "O melhor da música você ouve na 87.9 FM", image: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=500&q=80", link: "https://instagram.com/radartvmg" }
  ]
};

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function decodeSeed(b64) {
  return atob(b64);
}
