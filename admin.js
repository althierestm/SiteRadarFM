firebase.initializeApp(RADAR_CONFIG.firebase);
const db = firebase.firestore();

const adminState = {
  tab: "overview",
  settings: { ...RADAR_CONFIG.defaultSettings },
  banners: [],
  promos: [],
  news: [],
  artists: [],
  launch: { ...DEFAULT_CONTENT.launch },
  topHits: [],
  schedule: [],
  feed: [],
  listeners: [],
  trackVotes: [],
  dailyVisits: {},
  onlineCount: 0,
  uploadTargetInputId: null
};

function getBrasiliaDateKey(dateObj = new Date()) {
  const brDate = new Date(dateObj.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const y = brDate.getFullYear();
  const m = String(brDate.getMonth() + 1).padStart(2, "0");
  const d = String(brDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getLast7DaysKeys() {
  const keys = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    keys.push(getBrasiliaDateKey(dt));
  }
  return keys;
}

function notify(msg) {
  const el = document.getElementById("adminToast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 3200);
}

function closeEditorModal() {
  document.getElementById("editorModalBg").classList.remove("open");
}

function triggerImageUpload(targetInputId) {
  if (!adminState.settings.imgbbApiKey) {
    notify("Configure sua chave API do ImgBB na aba Configurações ou cole o link da imagem.");
    return;
  }
  adminState.uploadTargetInputId = targetInputId;
  document.getElementById("hiddenImagePicker").click();
}

document.getElementById("hiddenImagePicker").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file || !adminState.uploadTargetInputId) return;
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
      document.getElementById(adminState.uploadTargetInputId).value = data.data.url;
      notify("Imagem enviada com sucesso.");
    } else {
      notify("Falha ao enviar imagem. Verifique sua chave ImgBB.");
    }
  } catch (err) {
    notify("Erro de conexão ao enviar imagem.");
  }
  e.target.value = "";
});

function imageInputBlock(id, label, value = "") {
  return `
    <div class="field-group">
      <label>${label}</label>
      <div class="upload-row">
        <input type="text" class="field-input" id="${id}" value="${value}" placeholder="https://..." required>
        <button type="button" class="btn-secondary" onclick="triggerImageUpload('${id}')">Enviar Foto</button>
      </div>
    </div>
  `;
}

async function seedDefaultData() {
  if (!confirm("Deseja gravar todos os conteúdos iniciais padrão no banco de dados Firebase?")) return;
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
  const ids = (docIdsCsv || "").split(",").filter(Boolean);
  for (const id of ids) {
    await db.collection("track_votes").doc(id).delete();
  }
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

function openCollectionModal(col, item = null) {
  const form = document.getElementById("editorModalForm");
  const titleEl = document.getElementById("editorModalTitle");
  const isEdit = Boolean(item);

  if (col === "banners") {
    titleEl.textContent = isEdit ? "Editar Banner Principal" : "Novo Banner Principal";
    form.innerHTML = `
      <div class="field-group"><label>Etiqueta Superior</label><input class="field-input" id="f_tag" value="${item?.tag || "PROMOÇÃO"}" required></div>
      <div class="field-group"><label>Título Principal</label><input class="field-input" id="f_title" value="${item?.title || ""}" required></div>
      <div class="form-grid-2">
        <div class="field-group"><label>Texto do Botão</label><input class="field-input" id="f_btn" value="${item?.buttonText || "VER PROMOÇÃO"}" required></div>
        <div class="field-group"><label>Link de Destino</label><input class="field-input" id="f_link" value="${item?.buttonLink || "#promocoes"}" required></div>
      </div>
      ${imageInputBlock("f_img", "Imagem de Fundo (16:9)", item?.image || "")}
      <div class="field-group"><label>Ordem de Exibição</label><input type="number" class="field-input" id="f_order" value="${item?.order || 1}"></div>
      <button type="submit" class="btn-primary">Salvar Banner</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const payload = {
        tag: document.getElementById("f_tag").value,
        title: document.getElementById("f_title").value,
        buttonText: document.getElementById("f_btn").value,
        buttonLink: document.getElementById("f_link").value,
        image: document.getElementById("f_img").value,
        order: Number(document.getElementById("f_order").value)
      };
      isEdit ? await db.collection("banners").doc(item.id).update(payload) : await db.collection("banners").add(payload);
      closeEditorModal();
      notify("Banner salvo.");
    };
  }

  if (col === "promos") {
    titleEl.textContent = isEdit ? "Editar Promoção" : "Nova Promoção";
    form.innerHTML = `
      <div class="field-group"><label>Título da Promoção</label><input class="field-input" id="f_title" value="${item?.title || ""}" required></div>
      <div class="field-group"><label>Descrição Breve</label><input class="field-input" id="f_sub" value="${item?.subtitle || ""}"></div>
      <div class="field-group"><label>Link de Ação</label><input class="field-input" id="f_link" value="${item?.link || "#radar-maniacos"}" required></div>
      ${imageInputBlock("f_img", "Banner da Promoção (16:9)", item?.image || "")}
      <div class="field-group"><label>Ordem</label><input type="number" class="field-input" id="f_order" value="${item?.order || 1}"></div>
      <button type="submit" class="btn-primary">Salvar Promoção</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const payload = {
        title: document.getElementById("f_title").value,
        subtitle: document.getElementById("f_sub").value,
        link: document.getElementById("f_link").value,
        image: document.getElementById("f_img").value,
        order: Number(document.getElementById("f_order").value)
      };
      isEdit ? await db.collection("promos").doc(item.id).update(payload) : await db.collection("promos").add(payload);
      closeEditorModal();
      notify("Promoção salva.");
    };
  }

  if (col === "news") {
    titleEl.textContent = isEdit ? "Editar Matéria" : "Publicar Nova Matéria";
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
        <div class="field-group"><label>Selo / Chapéu</label><input class="field-input" id="f_badge" value="${item?.badge || "NOTÍCIAS"}" required></div>
      </div>
      <div class="field-group"><label>Manchete (Título)</label><input class="field-input" id="f_title" value="${item?.title || ""}" required></div>
      <div class="field-group"><label>Subtítulo</label><input class="field-input" id="f_sub" value="${item?.subtitle || ""}"></div>
      ${imageInputBlock("f_img", "Foto de Capa", item?.image || "")}
      <div class="field-group"><label>Texto Completo da Matéria</label><textarea class="field-input" id="f_content" rows="7" required>${item?.content || ""}</textarea></div>
      <div class="form-grid-2">
        <div class="field-group"><label>Rótulo de Data</label><input class="field-input" id="f_date" value="${item?.dateLabel || "Hoje"}"></div>
        <div class="field-group" style="display:flex;align-items:center;gap:8px;padding-top:24px">
          <input type="checkbox" id="f_feat" ${item?.featured ? "checked" : ""}>
          <label for="f_feat" style="margin:0">Manchete Principal Grande (Últimas Notícias)</label>
        </div>
      </div>
      <button type="submit" class="btn-primary">Publicar Matéria</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const payload = {
        section: document.getElementById("f_sec").value,
        badge: document.getElementById("f_badge").value,
        title: document.getElementById("f_title").value,
        subtitle: document.getElementById("f_sub").value,
        image: document.getElementById("f_img").value,
        content: document.getElementById("f_content").value,
        dateLabel: document.getElementById("f_date").value,
        featured: document.getElementById("f_feat").checked,
        createdAt: item?.createdAt || Date.now()
      };
      isEdit ? await db.collection("news").doc(item.id).update(payload) : await db.collection("news").add(payload);
      closeEditorModal();
      notify("Matéria publicada.");
    };
  }

  if (col === "artists") {
    titleEl.textContent = isEdit ? "Editar Artista" : "Novo Artista em Alta";
    form.innerHTML = `
      <div class="field-group"><label>Nome do Artista / Dupla</label><input class="field-input" id="f_name" value="${item?.name || ""}" required></div>
      ${imageInputBlock("f_img", "Foto Circular do Artista", item?.image || "")}
      <div class="field-group"><label>Ordem</label><input type="number" class="field-input" id="f_order" value="${item?.order || 1}"></div>
      <button type="submit" class="btn-primary">Salvar Artista</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const payload = {
        name: document.getElementById("f_name").value,
        image: document.getElementById("f_img").value,
        order: Number(document.getElementById("f_order").value)
      };
      isEdit ? await db.collection("artists").doc(item.id).update(payload) : await db.collection("artists").add(payload);
      closeEditorModal();
      notify("Artista salvo.");
    };
  }

  if (col === "topHits") {
    titleEl.textContent = isEdit ? "Editar Música do Ranking" : "Nova Música no Ranking";
    form.innerHTML = `
      <div class="field-group"><label>Posição (1 a 10)</label><input type="number" class="field-input" id="f_pos" value="${item?.position || 1}" required></div>
      <div class="field-group"><label>Nome da Música</label><input class="field-input" id="f_title" value="${item?.title || ""}" required></div>
      <div class="field-group"><label>Artista</label><input class="field-input" id="f_art" value="${item?.artist || ""}" required></div>
      ${imageInputBlock("f_img", "Capa do Single / Álbum", item?.image || "")}
      <button type="submit" class="btn-primary">Salvar Posição</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const payload = {
        position: Number(document.getElementById("f_pos").value),
        title: document.getElementById("f_title").value,
        artist: document.getElementById("f_art").value,
        image: document.getElementById("f_img").value
      };
      isEdit ? await db.collection("topHits").doc(item.id).update(payload) : await db.collection("topHits").add(payload);
      closeEditorModal();
      notify("Ranking atualizado.");
    };
  }

  if (col === "schedule") {
    titleEl.textContent = isEdit ? "Editar Programa" : "Novo Programa na Grade";
    form.innerHTML = `
      <div class="form-grid-2">
        <div class="field-group"><label>Horário Início (HH:MM)</label><input class="field-input" id="f_start" value="${item?.startTime || "09:00"}" required></div>
        <div class="field-group"><label>Horário Término (HH:MM)</label><input class="field-input" id="f_end" value="${item?.endTime || "12:00"}" required></div>
      </div>
      <div class="field-group"><label>Nome do Programa</label><input class="field-input" id="f_title" value="${item?.title || ""}" required></div>
      <div class="field-group"><label>Descrição</label><textarea class="field-input" id="f_desc" rows="3" required>${item?.description || ""}</textarea></div>
      <div class="field-group"><label>Nome do Locutor</label><input class="field-input" id="f_host" value="${item?.host || "Althieres Dias"}" required></div>
      ${imageInputBlock("f_img", "Foto do Locutor", item?.hostImage || "")}
      <div class="field-group"><label>Ordem</label><input type="number" class="field-input" id="f_order" value="${item?.order || 1}"></div>
      <button type="submit" class="btn-primary">Salvar Programa</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const payload = {
        startTime: document.getElementById("f_start").value,
        endTime: document.getElementById("f_end").value,
        title: document.getElementById("f_title").value,
        description: document.getElementById("f_desc").value,
        host: document.getElementById("f_host").value,
        hostImage: document.getElementById("f_img").value,
        order: Number(document.getElementById("f_order").value)
      };
      isEdit ? await db.collection("schedule").doc(item.id).update(payload) : await db.collection("schedule").add(payload);
      closeEditorModal();
      notify("Programação atualizada.");
    };
  }

  if (col === "feed") {
    titleEl.textContent = isEdit ? "Editar Post do Feed" : "Novo Card no Tá no Feed";
    form.innerHTML = `
      <div class="field-group"><label>Legenda Curta</label><input class="field-input" id="f_cap" value="${item?.caption || ""}" required></div>
      ${imageInputBlock("f_img", "Imagem Vertical (9:16)", item?.image || "")}
      <div class="field-group"><label>Link do Post / Reel (@radartvmg)</label><input class="field-input" id="f_link" value="${item?.link || "https://instagram.com/radartvmg"}" required></div>
      <div class="field-group"><label>Ordem</label><input type="number" class="field-input" id="f_order" value="${item?.order || 1}"></div>
      <button type="submit" class="btn-primary">Salvar Card</button>
    `;
    form.onsubmit = async e => {
      e.preventDefault();
      const payload = {
        caption: document.getElementById("f_cap").value,
        image: document.getElementById("f_img").value,
        link: document.getElementById("f_link").value,
        order: Number(document.getElementById("f_order").value)
      };
      isEdit ? await db.collection("feed").doc(item.id).update(payload) : await db.collection("feed").add(payload);
      closeEditorModal();
      notify("Feed atualizado.");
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
        <div style="font-size:1.15rem;font-weight:800;margin:4px 0">${winner.email}</div>
        <div style="font-size:0.95rem;font-weight:600">WhatsApp: ${winner.phone}</div>
      </div>
    `;
  }
}

function renderActiveTab() {
  const container = document.getElementById("cmsContent");
  const tab = adminState.tab;

  if (tab === "overview") {
    const todayKey = getBrasiliaDateKey();
    const todayVisits = Number(adminState.dailyVisits[todayKey] || 0);
    const total7Days = getLast7DaysKeys().reduce((acc, k) => acc + Number(adminState.dailyVisits[k] || 0), 0);
    const aggregatedVotes = getAggregatedTrackVotes();
    const totalVotes = aggregatedVotes.reduce((acc, v) => acc + v.likes + v.dislikes, 0);

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><span>Online no Momento</span><strong>${adminState.onlineCount}</strong></div>
        <div class="kpi-card"><span>Acessos Hoje</span><strong>${todayVisits}</strong></div>
        <div class="kpi-card"><span>Acessos (7 Dias)</span><strong>${total7Days}</strong></div>
        <div class="kpi-card"><span>Total de Votos</span><strong>${totalVotes}</strong></div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2>Gráfico de Acessos Diários (Últimos 7 Dias)</h2>
          <span class="badge-pill">Tempo Real</span>
        </div>
        ${renderVisitsChartHtml()}
      </div>

      <div class="panel-card">
        <div class="panel-header"><h2>Status da Transmissão e Integrações</h2></div>
        <p style="font-size:0.9rem;color:#334155;line-height:1.7">
          <strong>Streaming Ativo:</strong> ${adminState.settings.streamUrl}<br>
          <strong>Metadados RDS:</strong> ${adminState.settings.rdsUrl}<br>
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
                <td><strong>${r.title}</strong></td>
                <td>${r.artist}</td>
                <td><span class="badge-pill badge-like">Like: ${r.likes}</span></td>
                <td><span class="badge-pill badge-dislike">Deslike: ${r.dislikes}</span></td>
                <td>
                  <button class="btn-danger" onclick="deleteAggregatedTrackVote('${r.docIds.join(",")}')">Excluir</button>
                </td>
              </tr>
            `).join("") : `<tr><td colspan="5" style="color:var(--muted)">Nenhum voto registrado ainda.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "banners") {
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Banners Principais do Topo (Hero)</h2>
          <button class="btn-primary" onclick="openCollectionModal('banners')">Novo Banner</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Ordem</th><th>Imagem</th><th>Etiqueta</th><th>Título</th><th>Ações</th></tr></thead>
          <tbody>
            ${adminState.banners.map(b => `
              <tr>
                <td>${b.order || 1}</td>
                <td><img class="thumb-mini" src="${b.image}" alt=""></td>
                <td><span class="badge-pill">${b.tag}</span></td>
                <td><strong>${b.title}</strong></td>
                <td style="display:flex;gap:6px">
                  <button class="btn-secondary" onclick='openCollectionModal("banners", ${JSON.stringify(b).replace(/'/g, "&#39;")})'>Editar</button>
                  <button class="btn-danger" onclick="deleteDoc('banners','${b.id}')">Excluir</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "promos") {
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Cards de Promoções e Parceiros</h2>
          <button class="btn-primary" onclick="openCollectionModal('promos')">Nova Promoção</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Ordem</th><th>Banner</th><th>Título</th><th>Link</th><th>Ações</th></tr></thead>
          <tbody>
            ${adminState.promos.map(p => `
              <tr>
                <td>${p.order || 1}</td>
                <td><img class="thumb-mini" src="${p.image}" alt=""></td>
                <td><strong>${p.title}</strong></td>
                <td>${p.link}</td>
                <td style="display:flex;gap:6px">
                  <button class="btn-secondary" onclick='openCollectionModal("promos", ${JSON.stringify(p).replace(/'/g, "&#39;")})'>Editar</button>
                  <button class="btn-danger" onclick="deleteDoc('promos','${p.id}')">Excluir</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "news") {
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Matérias e Editorias do Site</h2>
          <button class="btn-primary" onclick="openCollectionModal('news')">Publicar Matéria</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Capa</th><th>Editoria</th><th>Manchete</th><th>Data</th><th>Ações</th></tr></thead>
          <tbody>
            ${adminState.news.map(n => `
              <tr>
                <td><img class="thumb-mini" src="${n.image}" alt=""></td>
                <td><span class="badge-pill">${n.section || "ultimas"}</span></td>
                <td><strong>${n.title}</strong></td>
                <td>${n.dateLabel || "Hoje"}</td>
                <td style="display:flex;gap:6px">
                  <button class="btn-secondary" onclick='openCollectionModal("news", ${JSON.stringify(n).replace(/'/g, "&#39;")})'>Editar</button>
                  <button class="btn-danger" onclick="deleteDoc('news','${n.id}')">Excluir</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "artists") {
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Artistas em Alta</h2>
          <button class="btn-primary" onclick="openCollectionModal('artists')">Adicionar Artista</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Ordem</th><th>Foto</th><th>Nome</th><th>Ações</th></tr></thead>
          <tbody>
            ${adminState.artists.map(a => `
              <tr>
                <td>${a.order || 1}</td>
                <td><img class="thumb-mini" style="border-radius:50%;width:44px;height:44px" src="${a.image}" alt=""></td>
                <td><strong>${a.name}</strong></td>
                <td style="display:flex;gap:6px">
                  <button class="btn-secondary" onclick='openCollectionModal("artists", ${JSON.stringify(a).replace(/'/g, "&#39;")})'>Editar</button>
                  <button class="btn-danger" onclick="deleteDoc('artists','${a.id}')">Excluir</button>
                </td>
              </tr>
            `).join("")}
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
          <div class="field-group"><label>Etiqueta</label><input class="field-input" id="l_kicker" value="${l.kicker || ""}" required></div>
          <div class="field-group"><label>Título do Lançamento</label><input class="field-input" id="l_title" value="${l.title || ""}" required></div>
          ${imageInputBlock("l_img", "Imagem Panorâmica de Fundo", l.image || "")}
          <div class="form-grid-2">
            <div class="field-group"><label>Link do Clipe no YouTube</label><input class="field-input" id="l_yt" value="${l.youtubeUrl || ""}" required></div>
            <div class="field-group"><label>Link do Canal (@radartvmg)</label><input class="field-input" id="l_ch" value="${l.channelUrl || ""}" required></div>
          </div>
          <button type="submit" class="btn-primary">Salvar Lançamento</button>
        </form>
      </div>
    `;
    document.getElementById("launchForm").onsubmit = async e => {
      e.preventDefault();
      await db.collection("site_data").doc("launch").set({
        kicker: document.getElementById("l_kicker").value,
        title: document.getElementById("l_title").value,
        image: document.getElementById("l_img").value,
        youtubeUrl: document.getElementById("l_yt").value,
        channelUrl: document.getElementById("l_ch").value
      });
      notify("Seção Lançamento atualizada.");
    };
  }

  if (tab === "topHits") {
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>As Mais Tocadas da Semana</h2>
          <button class="btn-primary" onclick="openCollectionModal('topHits')">Adicionar Música</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Posição</th><th>Capa</th><th>Música</th><th>Artista</th><th>Ações</th></tr></thead>
          <tbody>
            ${adminState.topHits.sort((a, b) => a.position - b.position).map(t => `
              <tr>
                <td><strong>#${t.position}</strong></td>
                <td><img class="thumb-mini" src="${t.image}" alt=""></td>
                <td><strong>${t.title}</strong></td>
                <td>${t.artist}</td>
                <td style="display:flex;gap:6px">
                  <button class="btn-secondary" onclick='openCollectionModal("topHits", ${JSON.stringify(t).replace(/'/g, "&#39;")})'>Editar</button>
                  <button class="btn-danger" onclick="deleteDoc('topHits','${t.id}')">Excluir</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "schedule") {
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Grade de Programação Diária</h2>
          <button class="btn-primary" onclick="openCollectionModal('schedule')">Novo Programa</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Horário</th><th>Foto</th><th>Programa</th><th>Locutor</th><th>Ações</th></tr></thead>
          <tbody>
            ${adminState.schedule.sort((a, b) => (a.order || 0) - (b.order || 0)).map(s => `
              <tr>
                <td><strong>${s.startTime} - ${s.endTime}</strong></td>
                <td><img class="thumb-mini" style="border-radius:50%;width:44px;height:44px" src="${s.hostImage}" alt=""></td>
                <td><strong>${s.title}</strong></td>
                <td>${s.host}</td>
                <td style="display:flex;gap:6px">
                  <button class="btn-secondary" onclick='openCollectionModal("schedule", ${JSON.stringify(s).replace(/'/g, "&#39;")})'>Editar</button>
                  <button class="btn-danger" onclick="deleteDoc('schedule','${s.id}')">Excluir</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  if (tab === "feed") {
    container.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2>Tá no Feed! (@radartvmg)</h2>
          <button class="btn-primary" onclick="openCollectionModal('feed')">Novo Card</button>
        </div>
        <table class="data-table">
          <thead><tr><th>Ordem</th><th>Imagem</th><th>Legenda</th><th>Ações</th></tr></thead>
          <tbody>
            ${adminState.feed.map(f => `
              <tr>
                <td>${f.order || 1}</td>
                <td><img class="thumb-mini" src="${f.image}" alt=""></td>
                <td>${f.caption}</td>
                <td style="display:flex;gap:6px">
                  <button class="btn-secondary" onclick='openCollectionModal("feed", ${JSON.stringify(f).replace(/'/g, "&#39;")})'>Editar</button>
                  <button class="btn-danger" onclick="deleteDoc('feed','${f.id}')">Excluir</button>
                </td>
              </tr>
            `).join("")}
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
                <td><strong>${l.email}</strong></td>
                <td>${l.phone}</td>
                <td>${new Date(l.createdAt || Date.now()).toLocaleString("pt-BR")}</td>
                <td><button class="btn-danger" onclick="deleteDoc('listeners','${l.id}')">Remover</button></td>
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
            <div class="field-group"><label>Nome da Emissora</label><input class="field-input" id="s_name" value="${s.stationName}"></div>
            <div class="field-group"><label>Identificação Praça / Frequência</label><input class="field-input" id="s_city" value="${s.cityLabel}"></div>
          </div>
          ${imageInputBlock("s_logo", "URL da Logo Oficial", s.logoUrl)}
          <div class="form-grid-2">
            <div class="field-group"><label>URL do Streaming Ao Vivo (Zeno.fm)</label><input class="field-input" id="s_stream" value="${s.streamUrl}"></div>
            <div class="field-group"><label>URL API RDS (Metadados Zeno.fm)</label><input class="field-input" id="s_rds" value="${s.rdsUrl}"></div>
          </div>
          <div class="form-grid-2">
            <div class="field-group"><label>Chave API ImgBB (Para upload direto de fotos)</label><input class="field-input" id="s_imgbb" value="${s.imgbbApiKey || ""}" placeholder="Cole sua API Key gratuita do imgbb.com aqui"></div>
            <div class="field-group"><label>Link do Aplicativo (QR Code)</label><input class="field-input" id="s_app" value="${s.appUrl}"></div>
          </div>
          <div class="form-grid-2">
            <div class="field-group"><label>WhatsApp / Comercial / Administrativo</label><input class="field-input" id="s_wa" value="${s.whatsapp}"></div>
            <div class="field-group"><label>Arroba Instagram</label><input class="field-input" id="s_ig" value="${s.instagramHandle}"></div>
          </div>
          <div class="form-grid-2">
            <div class="field-group"><label>Endereço Linha 1</label><input class="field-input" id="s_addr1" value="${s.addressLine1}"></div>
            <div class="field-group"><label>Endereço Linha 2</label><input class="field-input" id="s_addr2" value="${s.addressLine2}"></div>
          </div>
          <div class="field-group"><label>Texto Institucional (A Radar)</label><textarea class="field-input" id="s_about" rows="4">${s.aboutText}</textarea></div>
          <div class="form-grid-2">
            <div class="field-group"><label>Título Seção Cadastro</label><input class="field-input" id="s_mtitle" value="${s.promoClubTitle}"></div>
            <div class="field-group"><label>Subtítulo Seção Cadastro</label><input class="field-input" id="s_msub" value="${s.promoClubSubtitle}"></div>
          </div>
          <button type="submit" class="btn-primary">Salvar Todas as Configurações</button>
        </form>
      </div>
    `;
    document.getElementById("settingsForm").onsubmit = async e => {
      e.preventDefault();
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
    };
  }
}

function initAdminListeners() {
  db.collection("site_data").doc("settings").onSnapshot(d => {
    if (d.exists) adminState.settings = { ...adminState.settings, ...d.data() };
    renderActiveTab();
  });
  db.collection("site_data").doc("launch").onSnapshot(d => {
    if (d.exists) adminState.launch = { ...adminState.launch, ...d.data() };
    if (adminState.tab === "launch") renderActiveTab();
  });

  ["banners", "promos", "news", "artists", "topHits", "schedule", "feed", "listeners"].forEach(col => {
    db.collection(col).onSnapshot(snap => {
      adminState[col] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      renderActiveTab();
    });
  });

  db.collection("track_votes").onSnapshot(snap => {
    adminState.trackVotes = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (adminState.tab === "votes" || adminState.tab === "overview") renderActiveTab();
  });

  db.collection("site_visits_daily").onSnapshot(snap => {
    const map = {};
    snap.docs.forEach(d => {
      const data = d.data() || {};
      map[data.date || d.id] = Number(data.count || 0);
    });
    adminState.dailyVisits = map;
    if (adminState.tab === "overview") renderActiveTab();
  });

  db.collection("site_presence").onSnapshot(snap => {
    const cutoff = Date.now() - 75000;
    let activeUsers = 0;
    snap.docs.forEach(d => {
      const lastSeen = Number((d.data() || {}).lastSeen || 0);
      if (lastSeen >= cutoff) activeUsers += 1;
    });
    adminState.onlineCount = activeUsers;
    if (adminState.tab === "overview") renderActiveTab();
  });

  setInterval(() => {
    if (adminState.tab === "overview") renderActiveTab();
  }, 15000);
}

function enterDashboard() {
  document.getElementById("loginScreen").style.display = "none";
  document.getElementById("cmsLayout").classList.add("active");
  initAdminListeners();
}

document.addEventListener("DOMContentLoaded", () => {
  if (sessionStorage.getItem("radar_admin_auth") === "1") {
    enterDashboard();
  }

  document.getElementById("loginForm").addEventListener("submit", async e => {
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

  document.getElementById("logoutBtn").addEventListener("click", () => {
    sessionStorage.removeItem("radar_admin_auth");
    window.location.reload();
  });

  document.getElementById("seedFirebaseBtn").addEventListener("click", seedDefaultData);

  document.querySelectorAll(".nav-tab").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-tab").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      adminState.tab = btn.dataset.tab;
      document.getElementById("pageHeading").textContent = btn.textContent;
      renderActiveTab();
    });
  });
});
