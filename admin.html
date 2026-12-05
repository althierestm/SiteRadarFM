<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Gestão Editorial — Radar FM 87.9</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --primary: #0524a2;
      --primary-hover: #031978;
      --bg: #f4f6fa;
      --surface: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --danger: #dc2626;
      --success: #16a34a;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Inter', sans-serif; background: var(--bg); color: var(--text); }
    button, input, select, textarea { font-family: inherit; }

    .login-screen {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: #0b1636;
    }
    .login-card {
      background: #ffffff;
      width: 100%;
      max-width: 400px;
      border-radius: 14px;
      padding: 36px 32px;
      box-shadow: 0 20px 45px rgba(0,0,0,0.35);
    }
    .login-logo { width: 84px; border-radius: 0; margin: 0 auto 16px; display: block; object-fit: contain; }
    .login-title { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 1.25rem; font-weight: 800; text-align: center; margin-bottom: 4px; }
    .login-sub { font-size: 0.82rem; color: var(--muted); text-align: center; margin-bottom: 24px; }
    .field-group { margin-bottom: 16px; }
    .field-group label { display: block; font-size: 0.78rem; font-weight: 600; color: #334155; margin-bottom: 6px; }
    .field-input {
      width: 100%;
      padding: 11px 14px;
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 0.9rem;
      outline: none;
      transition: border-color 0.2s;
    }
    .field-input:focus { border-color: var(--primary); }
    .btn-primary {
      background: var(--primary);
      color: #ffffff;
      border: none;
      padding: 11px 18px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.86rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: background 0.2s;
    }
    .btn-primary:hover { background: var(--primary-hover); }
    .btn-secondary {
      background: #ffffff;
      color: #334155;
      border: 1px solid var(--border);
      padding: 9px 14px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.82rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-secondary:hover { background: #f8fafc; }
    .btn-danger {
      background: #fef2f2;
      color: var(--danger);
      border: 1px solid #fecaca;
      padding: 6px 10px;
      border-radius: 6px;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
    }

    .cms-layout { display: none; min-height: 100vh; }
    .cms-layout.active { display: flex; }
    .cms-sidebar {
      width: 260px;
      background: #ffffff;
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }
    .sidebar-brand {
      padding: 20px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .sidebar-brand img { width: 48px; border-radius: 0; object-fit: contain; }
    .sidebar-brand strong { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 0.95rem; display: block; }
    .sidebar-brand span { font-size: 0.72rem; color: var(--muted); }
    .sidebar-nav { padding: 14px 10px; flex: 1; display: flex; flex-direction: column; gap: 4px; overflow-y: auto; }
    .nav-tab {
      text-align: left;
      padding: 10px 14px;
      border-radius: 8px;
      border: none;
      background: transparent;
      color: #475569;
      font-size: 0.84rem;
      font-weight: 500;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .nav-tab:hover { background: #f1f5f9; color: var(--text); }
    .nav-tab.active { background: #eef2ff; color: var(--primary); font-weight: 700; }
    .sidebar-footer { padding: 14px; border-top: 1px solid var(--border); display: flex; flex-direction: column; gap: 8px; }

    .cms-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .cms-topbar {
      background: #ffffff;
      border-bottom: 1px solid var(--border);
      padding: 16px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .cms-topbar h1 { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 1.25rem; font-weight: 800; }
    .cms-content { padding: 28px; max-width: 1180px; width: 100%; }

    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; margin-bottom: 24px; }
    .kpi-card { background: #ffffff; border: 1px solid var(--border); border-radius: 12px; padding: 20px; }
    .kpi-card span { font-size: 0.78rem; color: var(--muted); font-weight: 600; }
    .kpi-card strong { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 1.75rem; display: block; margin-top: 6px; color: var(--primary); }

    .panel-card { background: #ffffff; border: 1px solid var(--border); border-radius: 12px; padding: 22px; margin-bottom: 20px; }
    .panel-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; gap: 12px; flex-wrap: wrap; }
    .panel-header h2 { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 1.05rem; font-weight: 800; }

    .data-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    .data-table th { text-align: left; padding: 11px 12px; border-bottom: 1px solid var(--border); color: var(--muted); font-weight: 600; font-size: 0.76rem; text-transform: uppercase; }
    .data-table td { padding: 12px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    .thumb-mini { width: 64px; height: 42px; object-fit: cover; border-radius: 6px; border: 1px solid var(--border); }
    .badge-pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; background: #eef2ff; color: var(--primary); }

    .form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }

    .admin-modal-bg {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.6); z-index: 1000;
      display: none; align-items: center; justify-content: center; padding: 20px;
    }
    .admin-modal-bg.open { display: flex; }
    .admin-modal {
      background: #ffffff; width: 100%; max-width: 640px; border-radius: 14px;
      padding: 26px; max-height: 90vh; overflow-y: auto; box-shadow: 0 24px 50px rgba(0,0,0,0.25);
    }
    .upload-row { display: flex; gap: 8px; align-items: center; }
    .admin-toast {
      position: fixed; bottom: 20px; right: 20px; background: #0f172a; color: #ffffff;
      padding: 12px 20px; border-radius: 8px; font-size: 0.84rem; font-weight: 600;
      opacity: 0; visibility: hidden; transition: all 0.2s; z-index: 2000;
    }
    .admin-toast.show { opacity: 1; visibility: visible; }

    @media (max-width: 900px) {
      .cms-layout.active { flex-direction: column; }
      .cms-sidebar { width: 100%; }
      .kpi-grid, .form-grid-2 { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>

  <div class="login-screen" id="loginScreen">
    <form class="login-card" id="loginForm">
      <img class="login-logo" src="https://radarfm.vercel.app/Logo/logo%20RadarFM.png" alt="Radar FM 87.9">
      <h1 class="login-title">Painel Editorial</h1>
      <p class="login-sub">Radar FM 87.9 — Muriaé / MG</p>
      <div class="field-group">
        <label>Usuário</label>
        <input type="text" class="field-input" id="loginUser" required autocomplete="username">
      </div>
      <div class="field-group">
        <label>Senha</label>
        <input type="password" class="field-input" id="loginPass" required autocomplete="current-password">
      </div>
      <button type="submit" class="btn-primary" style="width:100%;margin-top:6px">Entrar no Sistema</button>
    </form>
  </div>

  <div class="cms-layout" id="cmsLayout">
    <aside class="cms-sidebar">
      <div class="sidebar-brand">
        <img src="https://radarfm.vercel.app/Logo/logo%20RadarFM.png" alt="Radar FM">
        <div>
          <strong>Radar FM 87.9</strong>
          <span>Gestão do Portal</span>
        </div>
      </div>

      <nav class="sidebar-nav" id="sidebarNav">
        <button class="nav-tab active" data-tab="overview">Visão Geral</button>
        <button class="nav-tab" data-tab="banners">Banners Principais (Hero)</button>
        <button class="nav-tab" data-tab="promos">Promoções e Parceiros</button>
        <button class="nav-tab" data-tab="news">Notícias e Editorias</button>
        <button class="nav-tab" data-tab="artists">Artistas em Alta</button>
        <button class="nav-tab" data-tab="launch">Lançamento (Clipe)</button>
        <button class="nav-tab" data-tab="topHits">As Mais Tocadas</button>
        <button class="nav-tab" data-tab="schedule">Programação e No Ar</button>
        <button class="nav-tab" data-tab="feed">Tá no Feed (Reels)</button>
        <button class="nav-tab" data-tab="listeners">Radar Maníacos (Ouvintes)</button>
        <button class="nav-tab" data-tab="settings">Configurações e Contatos</button>
      </nav>

      <div class="sidebar-footer">
        <a href="index.html" target="_blank" class="btn-secondary" style="justify-content:center">Visualizar Portal Público</a>
        <button class="btn-secondary" id="logoutBtn" style="justify-content:center;color:var(--danger)">Encerrar Sessão</button>
      </div>
    </aside>

    <main class="cms-main">
      <div class="cms-topbar">
        <h1 id="pageHeading">Visão Geral</h1>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn-secondary" id="seedFirebaseBtn">Inicializar Conteúdo Padrão no Banco</button>
        </div>
      </div>

      <div class="cms-content" id="cmsContent"></div>
    </main>
  </div>

  <div class="admin-modal-bg" id="editorModalBg">
    <div class="admin-modal">
      <div class="panel-header">
        <h2 id="editorModalTitle">Editar Item</h2>
        <button class="btn-secondary" onclick="closeEditorModal()">Fechar</button>
      </div>
      <form id="editorModalForm"></form>
    </div>
  </div>

  <input type="file" id="hiddenImagePicker" accept="image/*" style="display:none">
  <div class="admin-toast" id="adminToast"></div>

  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js"></script>
  <script src="config.js"></script>
  <script src="admin.js"></script>
</body>
</html>
