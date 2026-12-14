
const RADAR_CONFIG = {
 
  streamUrl: 'https://stream.zeno.fm/seu-mount-radar879',
  )
  nowPlayingApi: '',
  defaultCover: 'https://placehold.co/120x120/0524a2/ffffff?text=87.9'
};


const HOSTS = [
  {
    id: 'samuel',
    name: 'Samuel',
    role: 'Manhã Radar',
    photo: 'https://placehold.co/300x300/0524a2/ffffff?text=Samuel'
  },
  {
    id: 'lucas',
    name: 'Lucas Andrade',
    role: 'Manhã Total',
    photo: 'https://placehold.co/300x300/1e37d9/ffffff?text=Lucas'
  },
  {
    id: 'camila',
    name: 'Camila Rocha',
    role: 'Radar Musical',
    photo: 'https://placehold.co/300x300/ef3b3b/ffffff?text=Camila'
  },
  {
    id: 'rafael',
    name: 'Rafael Costa',
    role: 'Tarde Hits 87.9',
    photo: 'https://placehold.co/300x300/031358/ffffff?text=Rafael'
  },
  {
    id: 'mariana',
    name: 'Mariana Alves',
    role: 'Conexão Noturna',
    photo: 'https://placehold.co/300x300/102ec2/ffffff?text=Mariana'
  },
  {
    id: 'thiago',
    name: 'Thiago Mendes',
    role: 'Fim de Semana 87.9',
    photo: 'https://placehold.co/300x300/2563eb/ffffff?text=Thiago'
  }
];

const HOST_MAP = Object.fromEntries(HOSTS.map((h) => [h.id, h]));


const WEEKDAY_SHOWS = [
  {
    start: '00:00',
    end: '06:00',
    title: 'Madrugada 87.9',
    hostId: null,
    hostLabel: 'Sequência Musical',
    desc: 'Seleção contínua com os maiores sucessos nacionais e internacionais para acompanhar a madrugada em Muriaé.'
  },
  {
    start: '06:00',
    end: '09:00',
    title: 'Acorda Muriaé',
    hostId: 'samuel',
    hostLabel: 'Samuel',
    desc: 'As primeiras notícias do dia, trânsito, previsão do tempo, participação dos ouvintes e os hits que embalam a manhã.'
  },
  {
    start: '09:00',
    end: '12:00',
    title: 'Manhã Total Radar',
    hostId: 'lucas',
    hostLabel: 'Lucas Andrade',
    desc: 'Informação local, utilidade pública, entrevistas e muita música boa para movimentar a sua manhã.'
  },
  {
    start: '12:00',
    end: '14:00',
    title: 'Radar Musical',
    hostId: 'camila',
    hostLabel: 'Camila Rocha',
    desc: 'Os pedidos da audiência, lançamentos e sequências sem intervalo na hora do almoço.'
  },
  {
    start: '14:00',
    end: '18:00',
    title: 'Tarde Hits 87.9',
    hostId: 'rafael',
    hostLabel: 'Rafael Costa',
    desc: 'Energia lá em cima com sertanejo, pop, pagode, prêmios e recados ao vivo pelo WhatsApp da Radar.'
  },
  {
    start: '18:00',
    end: '22:00',
    title: 'Conexão Radar Noturna',
    hostId: 'mariana',
    hostLabel: 'Mariana Alves',
    desc: 'Resumo do que foi destaque no dia, clássicos marcantes e a trilha sonora perfeita para a noite.'
  },
  {
    start: '22:00',
    end: '24:00',
    title: 'Clube da Romântica',
    hostId: null,
    hostLabel: 'Sequência Especial',
    desc: 'As baladas inesquecíveis e músicas apaixonadas encerrando o dia na 87.9 FM.'
  }
];

const SATURDAY_SHOWS = [
  {
    start: '00:00',
    end: '07:00',
    title: 'Madrugada 87.9',
    hostId: null,
    hostLabel: 'Sequência Musical',
    desc: 'Sequência musical ininterrupta durante toda a madrugada.'
  },
  {
    start: '07:00',
    end: '10:00',
    title: 'Sabadão Acorda Muriaé',
    hostId: 'samuel',
    hostLabel: 'Samuel',
    desc: 'Agenda cultural do fim de semana, notícias da região e alto astral logo cedo.'
  },
  {
    start: '10:00',
    end: '13:00',
    title: 'Top 10 Radar FM',
    hostId: 'camila',
    hostLabel: 'Camila Rocha',
    desc: 'As dez músicas mais pedidas da semana na programação da Radar FM 87.9.'
  },
  {
    start: '13:00',
    end: '17:00',
    title: 'Esquenta de Sábado',
    hostId: 'thiago',
    hostLabel: 'Thiago Mendes',
    desc: 'Sertanejo universitário, pagode e hits animados para acompanhar o churrasco e o lazer.'
  },
  {
    start: '17:00',
    end: '20:00',
    title: 'Radar Esporte & Resenha',
    hostId: 'rafael',
    hostLabel: 'Rafael Costa',
    desc: 'Giro da rodada, futebol regional, brasileirão e os destaques do esporte em Muriaé e região.'
  },
  {
    start: '20:00',
    end: '24:00',
    title: 'Balada Mix 87.9',
    hostId: 'thiago',
    hostLabel: 'Thiago Mendes',
    desc: 'Os remixes, dance hits e sucessos que agitam a noite de sábado.'
  }
];

const SUNDAY_SHOWS = [
  {
    start: '00:00',
    end: '06:00',
    title: 'Madrugada Sem Limites',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Sequência contínua de músicas selecionadas para a madrugada de domingo.'
  },
  {
    start: '06:00',
    end: '09:00',
    title: 'Amanhecer Sertanejo',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Modões de viola, raízes sertanejas e clássicos do campo para começar o domingo.'
  },
  {
    start: '09:00',
    end: '12:00',
    title: 'Domingão 87.9',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Os maiores sucessos do momento em sequência especial para toda a família.'
  },
  {
    start: '12:00',
    end: '15:00',
    title: 'Almoço com Sucessos',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Sertanejo, pagode e MPB embalando o almoço de domingo sem interrupções.'
  },
  {
    start: '15:00',
    end: '18:00',
    title: 'Tarde Livre Radar',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Pop nacional, internacional e hits leves para curtir a tarde de domingo.'
  },
  {
    start: '18:00',
    end: '21:00',
    title: 'As Melhores da Semana',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Reprise especial das faixas mais tocadas e pedidas nos últimos sete dias na 87.9 FM.'
  },
  {
    start: '21:00',
    end: '24:00',
    title: 'Sintonia Tranquila',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Clássicos lentos, flashbacks e canções suaves preparando você para a nova semana.'
  }
];

const SCHEDULE_BY_DAY = {
  seg: { label: 'Segunda-feira • Grade ao vivo', items: WEEKDAY_SHOWS },
  ter: { label: 'Terça-feira • Grade ao vivo', items: WEEKDAY_SHOWS },
  qua: { label: 'Quarta-feira • Grade ao vivo', items: WEEKDAY_SHOWS },
  qui: { label: 'Quinta-feira • Grade ao vivo', items: WEEKDAY_SHOWS },
  sex: { label: 'Sexta-feira • Grade ao vivo', items: WEEKDAY_SHOWS },
  sab: { label: 'Sábado • Grade especial ao vivo', items: SATURDAY_SHOWS },
  dom: { label: 'Domingo • Programação musical sem locutor ao vivo', items: SUNDAY_SHOWS }
};

const DAY_KEYS_BY_JS_DAY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];


function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatSlot(start, end) {
  const s = start.replace(':', 'h');
  const e = end === '24:00' ? '00h00' : end.replace(':', 'h');
  return `${s} às ${e}`;
}

function getCurrentDayKey() {
  return DAY_KEYS_BY_JS_DAY[new Date().getDay()];
}

function getCurrentMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function findLiveShow(dayKey = getCurrentDayKey(), nowMinutes = getCurrentMinutes()) {
  const list = SCHEDULE_BY_DAY[dayKey]?.items || WEEKDAY_SHOWS;
  return (
    list.find((item) => {
      const startMin = timeToMinutes(item.start);
      const endMin = timeToMinutes(item.end);
      return nowMinutes >= startMin && nowMinutes < endMin;
    }) || list[0]
  );
}


const el = {
  btnContrast: document.getElementById('btnContrast'),
  spotlightPhoto: document.getElementById('spotlightPhoto'),
  spotlightLivePill: document.getElementById('spotlightLivePill'),
  spotlightSlot: document.getElementById('spotlightSlot'),
  spotlightShowTitle: document.getElementById('spotlightShowTitle'),
  spotlightHostName: document.getElementById('spotlightHostName'),
  spotlightDesc: document.getElementById('spotlightDesc'),
  btnSpotlightPlay: document.getElementById('btnSpotlightPlay'),
  btnSpotlightPlayLabel: document.getElementById('btnSpotlightPlayLabel'),
  playerStatusText: document.getElementById('playerStatusText'),
  playerCover: document.getElementById('playerCover'),
  playerArtist: document.getElementById('playerArtist'),
  playerTrack: document.getElementById('playerTrack'),
  playerVolume: document.getElementById('playerVolume'),
  btnLike: document.getElementById('btnLike'),
  btnDislike: document.getElementById('btnDislike'),
  radarAudio: document.getElementById('radarAudio'),
  selectedDayLabel: document.getElementById('selectedDayLabel'),
  dayTabs: document.getElementById('dayTabs'),
  scheduleList: document.getElementById('scheduleList'),
  hostsGrid: document.getElementById('hostsGrid')
};

let selectedDay = getCurrentDayKey();
let activeHostFilter = null;
let isPlaying = false;


function renderSpotlight(show, isCurrentlyOnAir = true) {
  const host = show.hostId ? HOST_MAP[show.hostId] : null;
  const photoUrl = host
    ? host.photo
    : 'https://placehold.co/360x360/0524a2/ffffff?text=RADAR+87.9';

  el.spotlightPhoto.src = photoUrl;
  el.spotlightPhoto.alt = host ? `Locutor ${host.name}` : show.title;
  el.spotlightSlot.textContent = formatSlot(show.start, show.end);
  el.spotlightShowTitle.textContent = show.title;
  el.spotlightHostName.textContent = host
    ? `com ${host.name}`
    : `${show.hostLabel} • Radar FM 87.9`;
  el.spotlightDesc.textContent = show.desc;

  if (isCurrentlyOnAir) {
    el.spotlightLivePill.textContent = host ? 'NO AR AGORA' : 'NO AR • PROGRAMAÇÃO MUSICAL';
    el.spotlightLivePill.classList.remove('recorded');
  } else {
    el.spotlightLivePill.textContent = 'PRÉVIA DA GRADE';
    el.spotlightLivePill.classList.add('recorded');
  }
}


function renderSchedule(dayKey) {
  selectedDay = dayKey;
  const dayData = SCHEDULE_BY_DAY[dayKey];
  const todayKey = getCurrentDayKey();
  const nowMinutes = getCurrentMinutes();

  el.selectedDayLabel.textContent = activeHostFilter
    ? `${dayData.label} • Filtrando por ${HOST_MAP[activeHostFilter]?.name}`
    : dayData.label;

  document.querySelectorAll('.day-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.day === dayKey);
  });

  const filteredItems = activeHostFilter
    ? dayData.items.filter((item) => item.hostId === activeHostFilter)
    : dayData.items;

  el.scheduleList.innerHTML = '';

  if (!filteredItems.length) {
    el.scheduleList.innerHTML = `
      <div class="show-row">
        <span class="show-time-badge">Aviso</span>
        <div class="show-main-info">
          <h3>Nenhum programa deste locutor neste dia</h3>
          <p>Clique novamente no locutor na lateral ou escolha outro dia da semana.</p>
        </div>
      </div>
    `;
    return;
  }

  filteredItems.forEach((show) => {
    const startMin = timeToMinutes(show.start);
    const endMin = timeToMinutes(show.end);
    const isOnAir = dayKey === todayKey && nowMinutes >= startMin && nowMinutes < endMin;
    const host = show.hostId ? HOST_MAP[show.hostId] : null;

    const row = document.createElement('article');
    row.className = `show-row${isOnAir ? ' is-on-air' : ''}`;
    row.setAttribute('tabindex', '0');

    const chipAvatar = host
      ? `<img src="${host.photo}" alt="${host.name}" />`
      : '';

    row.innerHTML = `
      <div class="show-time-badge">${isOnAir ? 'NO AR • ' : ''}${show.start.replace(':', 'h')}</div>
      <div class="show-main-info">
        <h3>${show.title}</h3>
        <p>${show.desc}</p>
      </div>
      <div class="show-host-chip">
        ${chipAvatar}
        <span>${host ? host.name : show.hostLabel}</span>
      </div>
    `;

    row.addEventListener('click', () => {
      renderSpotlight(show, isOnAir);
      document.getElementById('destaque-ao-vivo')?.scrollIntoView({ behavior: 'smooth' });
    });

    el.scheduleList.appendChild(row);
  });
}

=
function renderHosts() {
  el.hostsGrid.innerHTML = '';

  HOSTS.forEach((host) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'host-mini-item';
    item.title = `Ver programas de ${host.name}`;

    item.innerHTML = `
      <div class="host-mini-avatar">
        <img src="${host.photo}" alt="${host.name}" />
      </div>
      <span>${host.name}</span>
    `;

    item.addEventListener('click', () => {
      activeHostFilter = activeHostFilter === host.id ? null : host.id;
      if (selectedDay === 'dom' && activeHostFilter) {
        selectedDay = 'seg';
      }
      renderSchedule(selectedDay);

      const firstShow = SCHEDULE_BY_DAY[selectedDay].items.find((s) => s.hostId === host.id);
      if (firstShow) {
        renderSpotlight(firstShow, false);
      }
    });

    el.hostsGrid.appendChild(item);
  });
}


function updatePlayUI(playing, statusText) {
  isPlaying = playing;
  el.btnSpotlightPlay.classList.toggle('playing', playing);
  el.btnSpotlightPlayLabel.textContent = playing ? 'Pausar Rádio ao Vivo' : 'Ouvir Rádio ao Vivo';
  if (statusText) {
    el.playerStatusText.textContent = statusText;
  }
}

async function toggleRadioPlay() {
  if (!isPlaying) {
    try {
      el.playerStatusText.textContent = 'Conectando ao estúdio...';
      if (!el.radarAudio.src) {
        el.radarAudio.src = RADAR_CONFIG.streamUrl;
      }
      await el.radarAudio.play();
      updatePlayUI(true, 'Transmitindo ao vivo');
    } catch (err) {
      updatePlayUI(false, 'Toque novamente para iniciar o áudio');
    }
  } else {
    el.radarAudio.pause();
    el.radarAudio.removeAttribute('src');
    el.radarAudio.load();
    updatePlayUI(false, 'Pausado');
  }
}

function initPlayerControls() {
  el.radarAudio.volume = Number(el.playerVolume.value || 0.85);

  el.btnSpotlightPlay.addEventListener('click', toggleRadioPlay);

  el.playerVolume.addEventListener('input', (e) => {
    el.radarAudio.volume = Number(e.target.value);
  });

  el.btnLike.addEventListener('click', () => {
    el.btnLike.classList.toggle('active');
    el.btnDislike.classList.remove('active');
  });

  el.btnDislike.addEventListener('click', () => {
    el.btnDislike.classList.toggle('active');
    el.btnLike.classList.remove('active');
  });
}


function initPage() {
  if (localStorage.getItem('radar_contrast') === '1') {
    document.documentElement.classList.add('high-contrast');
  }

  el.btnContrast?.addEventListener('click', () => {
    const active = document.documentElement.classList.toggle('high-contrast');
    localStorage.setItem('radar_contrast', active ? '1' : '0');
  });

  el.dayTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.day-tab');
    if (!tab) return;
    renderSchedule(tab.dataset.day);
  });

  const liveShow = findLiveShow();
  renderSpotlight(liveShow, true);
  renderHosts();
  renderSchedule(selectedDay);
  initPlayerControls();

  // Atualiza automaticamente a cada 60s caso mude o programa no ar
  setInterval(() => {
    const current = findLiveShow();
    renderSpotlight(current, true);
    renderSchedule(selectedDay);
  }, 60000);
}

document.addEventListener('DOMContentLoaded', initPage);
