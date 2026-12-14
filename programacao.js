const DEFAULT_AVATAR = 'https://radarfm.vercel.app/Logo/logo%20RadarFM.png';

const HOSTS = [
  {
    id: 'samuel',
    name: 'Samuel',
    role: 'Acorda Muriaé',
    photo: DEFAULT_AVATAR
  },
  {
    id: 'lucas',
    name: 'Lucas Andrade',
    role: 'Manhã Total Radar',
    photo: DEFAULT_AVATAR
  },
  {
    id: 'camila',
    name: 'Camila Rocha',
    role: 'Radar Musical',
    photo: DEFAULT_AVATAR
  },
  {
    id: 'rafael',
    name: 'Rafael Costa',
    role: 'Tarde Hits 87.9',
    photo: DEFAULT_AVATAR
  },
  {
    id: 'mariana',
    name: 'Mariana Alves',
    role: 'Conexão Radar Noturna',
    photo: DEFAULT_AVATAR
  },
  {
    id: 'thiago',
    name: 'Thiago Mendes',
    role: 'Fim de Semana 87.9',
    photo: DEFAULT_AVATAR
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
    desc: 'Seleção contínua de músicas para acompanhar a madrugada em Muriaé e região.'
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
    desc: 'Informação local, utilidade pública, entrevistas e muita música boa para movimentar a manhã.'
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
    desc: 'Sertanejo, pop, pagode, recados ao vivo e os sucessos que comandam a tarde.'
  },
  {
    start: '18:00',
    end: '22:00',
    title: 'Conexão Radar Noturna',
    hostId: 'mariana',
    hostLabel: 'Mariana Alves',
    desc: 'Destaques do dia, grandes sucessos e a trilha sonora ideal para a noite.'
  },
  {
    start: '22:00',
    end: '24:00',
    title: 'Clube da Romântica',
    hostId: null,
    hostLabel: 'Sequência Especial',
    desc: 'Canções marcantes e baladas para encerrar a noite na 87.9 FM.'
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
    desc: 'Agenda do fim de semana, notícias da região e alto astral logo cedo.'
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
    desc: 'Sertanejo, pagode e hits animados para acompanhar o sábado à tarde.'
  },
  {
    start: '17:00',
    end: '20:00',
    title: 'Radar Esporte & Resenha',
    hostId: 'rafael',
    hostLabel: 'Rafael Costa',
    desc: 'Giro do esporte, futebol regional e os destaques da rodada.'
  },
  {
    start: '20:00',
    end: '24:00',
    title: 'Balada Mix 87.9',
    hostId: 'thiago',
    hostLabel: 'Thiago Mendes',
    desc: 'Remixes, dance hits e sucessos para agitar a noite de sábado.'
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
    desc: 'Modões e raízes sertanejas para começar o domingo.'
  },
  {
    start: '09:00',
    end: '12:00',
    title: 'Domingão 87.9',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Os maiores sucessos em sequência especial para o domingo de manhã.'
  },
  {
    start: '12:00',
    end: '15:00',
    title: 'Almoço com Sucessos',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Sertanejo, pagode e clássicos embalando o almoço de domingo.'
  },
  {
    start: '15:00',
    end: '18:00',
    title: 'Tarde Livre Radar',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Pop nacional, internacional e hits leves para a tarde de domingo.'
  },
  {
    start: '18:00',
    end: '21:00',
    title: 'As Melhores da Semana',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Seleção com as faixas mais tocadas e pedidas nos últimos sete dias.'
  },
  {
    start: '21:00',
    end: '24:00',
    title: 'Sintonia Tranquila',
    hostId: null,
    hostLabel: 'Programação Musical',
    desc: 'Baladas e canções suaves para encerrar o domingo.'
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

const DAY_KEYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatRange(start, end) {
  const s = start.replace(':', 'h');
  const e = end === '24:00' ? '00h00' : end.replace(':', 'h');
  return `${s} às ${e}`;
}

function getTodayKey() {
  return DAY_KEYS[new Date().getDay()];
}

function getNowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function getLiveShowInfo(dayKey = getTodayKey(), nowMins = getNowMinutes()) {
  const items = SCHEDULE_BY_DAY[dayKey]?.items || WEEKDAY_SHOWS;
  let index = items.findIndex((item) => nowMins >= toMinutes(item.start) && nowMins < toMinutes(item.end));
  if (index === -1) index = 0;
  const current = items[index];
  const next = items[(index + 1) % items.length];
  return { current, next };
}

const dom = {
  onAirAvatar: document.getElementById('onAirAvatar'),
  onAirPill: document.getElementById('onAirPill'),
  onAirStatusLabel: document.getElementById('onAirStatusLabel'),
  onAirTitle: document.getElementById('onAirTitle'),
  onAirHost: document.getElementById('onAirHost'),
  onAirDesc: document.getElementById('onAirDesc'),
  onAirTime: document.getElementById('onAirTime'),
  onAirNext: document.getElementById('onAirNext'),
  daySubtitle: document.getElementById('daySubtitle'),
  daysTabs: document.getElementById('daysTabs'),
  showsList: document.getElementById('showsList'),
  hostsGrid: document.getElementById('hostsGrid'),
  activeFilterBar: document.getElementById('activeFilterBar'),
  activeFilterText: document.getElementById('activeFilterText'),
  clearFilterBtn: document.getElementById('clearFilterBtn'),
  fontPlusBtn: document.getElementById('fontPlusBtn'),
  fontMinusBtn: document.getElementById('fontMinusBtn'),
  contrastBtn: document.getElementById('contrastBtn')
};

let selectedDay = getTodayKey();
let selectedHostId = null;
let fontScale = 1;

function renderOnAir() {
  const { current, next } = getLiveShowInfo();
  const host = current.hostId ? HOST_MAP[current.hostId] : null;
  const hasLiveHost = Boolean(host);

  dom.onAirAvatar.src = host ? host.photo : DEFAULT_AVATAR;
  dom.onAirAvatar.alt = host ? host.name : current.title;
  dom.onAirPill.textContent = hasLiveHost ? 'No ar' : 'Musical';
  dom.onAirStatusLabel.textContent = hasLiveHost
    ? 'Ao vivo em Muriaé e região'
    : 'Programação musical sem locutor ao vivo';
  dom.onAirTitle.textContent = current.title;
  dom.onAirHost.textContent = host ? `com ${host.name}` : current.hostLabel;
  dom.onAirDesc.textContent = current.desc;
  dom.onAirTime.textContent = formatRange(current.start, current.end);
  dom.onAirNext.innerHTML = next ? `A seguir: <strong>${next.title}</strong>` : '';
}

function renderFilterBar() {
  if (!selectedHostId) {
    dom.activeFilterBar.classList.remove('show');
    dom.activeFilterText.textContent = '';
    return;
  }
  const host = HOST_MAP[selectedHostId];
  dom.activeFilterText.textContent = `Filtrando programas de ${host ? host.name : ''}`;
  dom.activeFilterBar.classList.add('show');
}

function renderShows() {
  const dayData = SCHEDULE_BY_DAY[selectedDay] || SCHEDULE_BY_DAY.seg;
  const todayKey = getTodayKey();
  const nowMins = getNowMinutes();

  dom.daySubtitle.textContent = dayData.label;
  renderFilterBar();

  document.querySelectorAll('.day-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.day === selectedDay);
  });

  const list = selectedHostId
    ? dayData.items.filter((item) => item.hostId === selectedHostId)
    : dayData.items;

  dom.showsList.innerHTML = '';

  if (!list.length) {
    dom.showsList.innerHTML = `
      <div class="empty-state">
        Este locutor não apresenta programa neste dia. Selecione outro dia ou limpe o filtro.
      </div>
    `;
    return;
  }

  list.forEach((show) => {
    const startM = toMinutes(show.start);
    const endM = toMinutes(show.end);
    const isLive = selectedDay === todayKey && nowMins >= startM && nowMins < endM;
    const isDone = selectedDay === todayKey && nowMins >= endM;
    const host = show.hostId ? HOST_MAP[show.hostId] : null;
    const thumb = host ? host.photo : DEFAULT_AVATAR;

    let pillClass = 'pill-upcoming';
    let pillText = 'Programado';
    if (isLive) {
      pillClass = 'pill-live';
      pillText = 'No ar';
    } else if (isDone) {
      pillClass = 'pill-done';
      pillText = 'Encerrado';
    }

    const row = document.createElement('article');
    row.className = `show-item${isLive ? ' is-live' : ''}`;
    row.innerHTML = `
      <div class="show-time">${show.start.replace(':', 'h')}</div>
      <img class="show-thumb" src="${thumb}" alt="${host ? host.name : show.title}">
      <div class="show-main-info">
        <h3 class="show-name">${show.title}</h3>
        <p class="show-host">${host ? `com ${host.name}` : show.hostLabel}</p>
        <p class="show-desc">${show.desc}</p>
      </div>
      <span class="show-status-pill ${pillClass}">${pillText}</span>
    `;

    dom.showsList.appendChild(row);
  });
}

function renderHosts() {
  dom.hostsGrid.innerHTML = '';

  HOSTS.forEach((host) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `host-card${selectedHostId === host.id ? ' selected' : ''}`;
    card.innerHTML = `
      <img class="host-photo" src="${host.photo}" alt="${host.name}">
      <p class="host-name">${host.name}</p>
      <p class="host-role">${host.role}</p>
    `;

    card.addEventListener('click', () => {
      selectedHostId = selectedHostId === host.id ? null : host.id;
      if (selectedHostId && selectedDay === 'dom') {
        selectedDay = 'seg';
      }
      renderHosts();
      renderShows();
    });

    dom.hostsGrid.appendChild(card);
  });
}

function applyFontScale(nextScale) {
  fontScale = Math.min(1.2, Math.max(0.9, Number(nextScale.toFixed(2))));
  document.documentElement.style.setProperty('--font-scale', String(fontScale));
  localStorage.setItem('radar_prog_font_scale', String(fontScale));
}

function initTools() {
  const savedScale = Number(localStorage.getItem('radar_prog_font_scale'));
  if (savedScale) applyFontScale(savedScale);

  if (localStorage.getItem('radar_prog_contrast') === '1') {
    document.body.classList.add('high-contrast');
  }

  dom.fontPlusBtn?.addEventListener('click', () => applyFontScale(fontScale + 0.05));
  dom.fontMinusBtn?.addEventListener('click', () => applyFontScale(fontScale - 0.05));
  dom.contrastBtn?.addEventListener('click', () => {
    const enabled = document.body.classList.toggle('high-contrast');
    localStorage.setItem('radar_prog_contrast', enabled ? '1' : '0');
  });

  dom.clearFilterBtn?.addEventListener('click', () => {
    selectedHostId = null;
    renderHosts();
    renderShows();
  });

  dom.daysTabs?.addEventListener('click', (event) => {
    const tab = event.target.closest('.day-tab');
    if (!tab) return;
    selectedDay = tab.dataset.day;
    renderShows();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initTools();
  renderOnAir();
  renderHosts();
  renderShows();
  setInterval(() => {
    renderOnAir();
    renderShows();
  }, 60000);
});
