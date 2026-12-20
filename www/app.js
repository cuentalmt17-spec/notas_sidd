// ⚙️ CONFIGURACIÓN
const GITHUB_USER = 'cuentalmt17-spec';
const GITHUB_REPO = 'notas_sidd';
const CURRENT_VERSION_CODE = 1; // GitHub Actions actualiza esto automáticamente en cada build

const VERSION_URL = `https://raw.githubusercontent.com/${GITHUB_USER}/${GITHUB_REPO}/main/version.json`;
let latestDownloadUrl = '';
let latestVersionName = '';

// --- Tabs ---
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn, .tab-content').forEach(el => el.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// --- Notas ---
let notes = JSON.parse(localStorage.getItem('notasidd_notes') || '[]');
const notesList = document.getElementById('notes-list');

function renderNotes() {
  notesList.innerHTML = notes.length === 0
    ? '<p style="color:#8a99ab;text-align:center;font-size:0.86rem;">Todavía no hay notas.</p>'
    : notes.map((n, i) => `
      <div class="card note-item">
        <h3>${escapeHtml(n.title || 'Sin título')}</h3>
        <p>${escapeHtml(n.body)}</p>
        <div class="item-actions">
          <button class="btn-danger" onclick="deleteNote(${i})">Borrar</button>
        </div>
      </div>
    `).join('');
}

document.getElementById('save-note-btn').addEventListener('click', () => {
  const title = document.getElementById('note-title').value.trim();
  const body = document.getElementById('note-body').value.trim();
  if (!title && !body) return;
  notes.unshift({ title, body, date: Date.now() });
  localStorage.setItem('notasidd_notes', JSON.stringify(notes));
  document.getElementById('note-title').value = '';
  document.getElementById('note-body').value = '';
  renderNotes();
});

window.deleteNote = (index) => {
  notes.splice(index, 1);
  localStorage.setItem('notasidd_notes', JSON.stringify(notes));
  renderNotes();
};

// --- Enlaces de Google con Favicon automático ---
let links = JSON.parse(localStorage.getItem('notasidd_links') || '[]');
const linksList = document.getElementById('links-list');

function getFaviconUrl(url) {
  try {
    const domain = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(domain)}`;
  } catch {
    return '';
  }
}

function renderLinks() {
  linksList.innerHTML = links.length === 0
    ? '<p style="color:#8a99ab;text-align:center;font-size:0.86rem;">Todavía no guardaste enlaces.</p>'
    : links.map((l, i) => `
      <div class="card link-item">
        <div class="link-info">
          <img class="link-icon" src="${getFaviconUrl(l.url)}" alt="icon" onerror="this.style.visibility='hidden'" />
          <div class="link-text">
            <h3>${escapeHtml(l.title || 'Enlace')}</h3>
            <span>${escapeHtml(l.url)}</span>
          </div>
        </div>
        <div class="link-buttons">
          <a class="btn-primary" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">Entrar</a>
          <button class="btn-danger" onclick="deleteLink(${i})">✕</button>
        </div>
      </div>
    `).join('');
}

document.getElementById('save-link-btn').addEventListener('click', () => {
  const title = document.getElementById('link-title').value.trim();
  let url = document.getElementById('link-url').value.trim();
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  links.unshift({ title: title || url, url });
  localStorage.setItem('notasidd_links', JSON.stringify(links));
  document.getElementById('link-title').value = '';
  document.getElementById('link-url').value = '';
  renderLinks();
});

window.deleteLink = (index) => {
  links.splice(index, 1);
  localStorage.setItem('notasidd_links', JSON.stringify(links));
  renderLinks();
};

// --- Auto-actualizador con descarga y progreso en la app ---
async function checkUpdate() {
  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`);
    if (!res.ok) return;
    const data = await res.json();
    if (data.versionCode > CURRENT_VERSION_CODE) {
      latestDownloadUrl = data.downloadUrl;
      latestVersionName = data.versionName || String(data.versionCode);
      document.getElementById('update-text').textContent =
        `Versión ${data.versionName} (build ${data.versionCode}) lista para descargar.`;
      document.getElementById('update-modal').classList.remove('hidden');
    }
  } catch (e) {
    console.log('Sin conexión para comprobar actualizaciones');
  }
}

document.getElementById('update-download-btn').addEventListener('click', async () => {
  if (!latestDownloadUrl) return;
  const btn = document.getElementById('update-download-btn');
  const wrap = document.getElementById('download-progress-wrap');
  const fill = document.getElementById('download-progress-fill');
  const status = document.getElementById('download-status');

  btn.disabled = true;
  btn.textContent = 'Descargando...';
  wrap.classList.remove('hidden');
  status.textContent = 'Conectando...';
  fill.style.width = '5%';

  try {
    const response = await fetch(latestDownloadUrl);
    if (!response.ok) throw new Error('Error de red');

    const total = parseInt(response.headers.get('content-length') || '0', 10);
    const reader = response.body ? response.body.getReader() : null;

    if (!reader) {
      throw new Error('Sin stream');
    }

    const chunks = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;

      if (total > 0) {
        const pct = Math.min(100, Math.round((received / total) * 100));
        fill.style.width = `${pct}%`;
        status.textContent = `Descargando... ${pct}%`;
      } else {
        const mb = (received / (1024 * 1024)).toFixed(1);
        fill.style.width = '65%';
        status.textContent = `Descargando... ${mb} MB`;
      }
    }

    fill.style.width = '100%';
    status.textContent = 'Descarga completa. Abriendo archivo...';

    const blob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `Notasidd-${latestVersionName}.apk`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);

    btn.textContent = 'Listo';
  } catch (e) {
    // Fallback si WebView/CORS bloquea el fetch directo al APK de GitHub
    status.textContent = 'Iniciando descarga en el dispositivo...';
    fill.style.width = '100%';
    window.location.href = latestDownloadUrl;
    btn.disabled = false;
    btn.textContent = 'Reintentar';
  }
});

document.getElementById('update-later').addEventListener('click', () => {
  document.getElementById('update-modal').classList.add('hidden');
});

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

renderNotes();
renderLinks();
checkUpdate();
