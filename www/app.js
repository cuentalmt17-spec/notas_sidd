// ⚙️ CONFIGURACIÓN
const GITHUB_USER = 'cuentalmt17-spec';
const GITHUB_REPO = 'notas_sidd';
const CURRENT_VERSION_CODE = 1; // GitHub Actions actualiza esto automáticamente en cada build

const VERSION_URL = `https://raw.githubusercontent.com/${GITHUB_USER}/${GITHUB_REPO}/main/version.json`;
const BIOMETRIC_KEY = 'notasidd_biometric_enabled';

let latestDownloadUrl = '';
let latestVersionName = '';
let toastTimer = null;
let editingNoteIndex = null;
let editingLinkIndex = null;
let isAuthInProgress = false;

// --- Toast ---
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  toast.style.animation = 'none';
  void toast.offsetWidth;
  toast.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
}

// --- Seguridad / Bloqueo Biométrico ---
function isBiometricEnabled() {
  return localStorage.getItem(BIOMETRIC_KEY) === 'true';
}

function getBiometricPlugin() {
  const cap = window.Capacitor;
  if (!cap) return null;
  if (cap.Plugins) {
    // @aparajita/capacitor-biometric-auth se registra como BiometricAuthNative en Android
    if (cap.Plugins.BiometricAuthNative) return cap.Plugins.BiometricAuthNative;
    if (cap.Plugins.BiometricAuth) return cap.Plugins.BiometricAuth;
  }
  if (typeof cap.registerPlugin === 'function') {
    try {
      return cap.registerPlugin('BiometricAuthNative');
    } catch {
      return null;
    }
  }
  return null;
}

function updateSecurityUi() {
  const enabled = isBiometricEnabled();
  const btn = document.getElementById('security-btn');
  const toggle = document.getElementById('biometric-toggle');
  if (btn) btn.classList.toggle('locked', enabled);
  if (toggle) toggle.checked = enabled;
}

async function promptBiometricAuth(reason = 'Desbloqueá Notasidd') {
  const BiometricAuth = getBiometricPlugin();
  if (!BiometricAuth || typeof BiometricAuth.authenticate !== 'function') {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    await BiometricAuth.authenticate({
      reason,
      cancelTitle: 'Cancelar',
      allowDeviceCredential: true,
      iosFallbackTitle: 'Usar código',
      androidTitle: 'Notasidd',
      androidSubtitle: reason
    });
    return { ok: true };
  } catch (err) {
    console.log('Biometría cancelada o fallida:', err);
    return { ok: false, reason: 'failed' };
  }
}

async function enforceLock() {
  if (!isBiometricEnabled()) {
    document.getElementById('lock-screen').classList.add('hidden');
    return;
  }
  const lockScreen = document.getElementById('lock-screen');
  lockScreen.classList.remove('hidden');

  if (isAuthInProgress) return;
  isAuthInProgress = true;
  const result = await promptBiometricAuth('Verificá tu identidad para entrar');
  isAuthInProgress = false;

  if (result.ok) {
    lockScreen.classList.add('hidden');
  }
}

document.getElementById('unlock-btn').addEventListener('click', () => {
  enforceLock();
});

document.getElementById('security-btn').addEventListener('click', () => {
  updateSecurityUi();
  document.getElementById('security-modal').classList.remove('hidden');
});

document.getElementById('security-modal-close').addEventListener('click', () => {
  document.getElementById('security-modal').classList.add('hidden');
});

document.getElementById('biometric-toggle').addEventListener('change', async (e) => {
  const toggle = e.target;
  const wantEnable = toggle.checked;

  if (wantEnable) {
    const BiometricAuth = getBiometricPlugin();
    if (!BiometricAuth) {
      toggle.checked = false;
      showToast('Plugin de huella no detectado');
      return;
    }
    const result = await promptBiometricAuth('Confirmá tu huella para activar el bloqueo');
    if (result.ok) {
      localStorage.setItem(BIOMETRIC_KEY, 'true');
      showToast('Bloqueo con huella activado');
    } else {
      toggle.checked = false;
      showToast(result.reason === 'unavailable' ? 'Huella no disponible en esta versión' : 'No se pudo activar el bloqueo');
    }
  } else {
    localStorage.setItem(BIOMETRIC_KEY, 'false');
    showToast('Bloqueo desactivado');
  }
  updateSecurityUi();
});

// Volver a pedir huella al regresar a la app después de minimizarla
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && isBiometricEnabled()) {
    enforceLock();
  }
});

// --- Tabs con transición fluida ---
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.classList.contains('active')) return;
    document.querySelectorAll('.tab-btn, .tab-content').forEach(el => el.classList.remove('active'));
    btn.classList.add('active');
    const target = document.getElementById(`tab-${btn.dataset.tab}`);
    target.classList.add('active');
  });
});

// --- Notas ---
let notes = JSON.parse(localStorage.getItem('notasidd_notes') || '[]');
const notesList = document.getElementById('notes-list');

function renderNotes(animate = false) {
  notesList.innerHTML = notes.length === 0
    ? '<p style="color:#93a4b8;text-align:center;font-size:0.86rem;">Todavía no hay notas.</p>'
    : notes.map((n, i) => `
      <div class="card note-item ${animate ? 'card-enter' : ''}" style="${animate ? `animation-delay:${Math.min(i * 35, 180)}ms` : ''}">
        <h3>${escapeHtml(n.title || 'Sin título')}</h3>
        <p>${escapeHtml(n.body)}</p>
        <div class="item-actions">
          <button class="btn-edit" onclick="openNoteModal(${i})">Editar</button>
          <button class="btn-copy" onclick="copyNote(${i})">Copiar</button>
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
  renderNotes(true);
  showToast('Nota guardada');
});

window.openNoteModal = (index) => {
  editingNoteIndex = index;
  const note = notes[index];
  if (!note) return;
  document.getElementById('note-modal-title').value = note.title || '';
  document.getElementById('note-modal-body').value = note.body || '';
  document.getElementById('note-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('note-modal-body').focus(), 80);
};

document.getElementById('note-modal-cancel').addEventListener('click', () => {
  document.getElementById('note-modal').classList.add('hidden');
  editingNoteIndex = null;
});

document.getElementById('note-modal-save').addEventListener('click', () => {
  if (editingNoteIndex === null || !notes[editingNoteIndex]) return;
  const title = document.getElementById('note-modal-title').value.trim();
  const body = document.getElementById('note-modal-body').value.trim();
  if (!title && !body) return;
  notes[editingNoteIndex].title = title;
  notes[editingNoteIndex].body = body;
  localStorage.setItem('notasidd_notes', JSON.stringify(notes));
  document.getElementById('note-modal').classList.add('hidden');
  editingNoteIndex = null;
  renderNotes(false);
  showToast('Nota actualizada');
});

window.copyNote = async (index) => {
  const text = notes[index]?.body || notes[index]?.title || '';
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copiado al portapapeles');
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    showToast('Copiado al portapapeles');
  }
};

window.deleteNote = (index) => {
  notes.splice(index, 1);
  localStorage.setItem('notasidd_notes', JSON.stringify(notes));
  renderNotes(false);
};

// --- Enlaces agrupados con Favicon automático ---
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

function getUniqueGroups() {
  const groups = links.map(l => (l.group || 'General').trim() || 'General');
  return [...new Set(groups)];
}

function renderGroupChips(containerId, inputId) {
  const container = document.getElementById(containerId);
  const input = document.getElementById(inputId);
  if (!container || !input) return;

  const groups = getUniqueGroups();
  const current = input.value.trim().toLowerCase();

  container.innerHTML = groups.map(g => `
    <button type="button" class="group-chip ${g.toLowerCase() === current ? 'active' : ''}" data-group="${escapeHtml(g)}">
      ${escapeHtml(g)}
    </button>
  `).join('');

  container.querySelectorAll('.group-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      input.value = chip.dataset.group;
      renderGroupChips(containerId, inputId);
    });
  });
}

document.getElementById('link-group').addEventListener('input', () => {
  renderGroupChips('form-group-chips', 'link-group');
});

document.getElementById('link-modal-group').addEventListener('input', () => {
  renderGroupChips('modal-group-chips', 'link-modal-group');
});

function renderLinks(animate = false) {
  renderGroupChips('form-group-chips', 'link-group');

  if (links.length === 0) {
    linksList.innerHTML = '<p style="color:#93a4b8;text-align:center;font-size:0.86rem;">Todavía no guardaste enlaces.</p>';
    return;
  }

  const grouped = {};
  links.forEach((l, index) => {
    const groupName = (l.group || 'General').trim() || 'General';
    if (!grouped[groupName]) grouped[groupName] = [];
    grouped[groupName].push({ ...l, index });
  });

  let cardIdx = 0;
  linksList.innerHTML = Object.entries(grouped).map(([groupName, items]) => `
    <section class="group-section">
      <div class="group-header">
        <span class="group-title">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
          </svg>
          ${escapeHtml(groupName)}
        </span>
        <span class="group-count">${items.length}</span>
      </div>
      ${items.map(l => {
        const delay = animate ? Math.min((cardIdx++) * 30, 180) : 0;
        return `
        <div class="card link-item ${animate ? 'card-enter' : ''}" style="${animate ? `animation-delay:${delay}ms` : ''}">
          <div class="link-info">
            <img class="link-icon" src="${getFaviconUrl(l.url)}" alt="icon" loading="lazy" onerror="this.style.visibility='hidden'" />
            <div class="link-text">
              <h3>${escapeHtml(l.title || 'Enlace')}</h3>
              <span>${escapeHtml(l.url)}</span>
            </div>
          </div>
          <div class="link-buttons">
            <button class="btn-icon" title="Editar enlace" onclick="openLinkModal(${l.index})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
            </button>
            <a class="btn-primary" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">Entrar</a>
            <button class="btn-danger" onclick="deleteLink(${l.index})">✕</button>
          </div>
        </div>
      `;
      }).join('')}
    </section>
  `).join('');
}

document.getElementById('save-link-btn').addEventListener('click', () => {
  const title = document.getElementById('link-title').value.trim();
  let url = document.getElementById('link-url').value.trim();
  const group = document.getElementById('link-group').value.trim() || 'General';
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  links.unshift({ title: title || url, url, group });
  localStorage.setItem('notasidd_links', JSON.stringify(links));
  document.getElementById('link-title').value = '';
  document.getElementById('link-url').value = '';
  renderLinks(true);
  showToast(`Guardado en "${group}"`);
});

window.deleteLink = (index) => {
  links.splice(index, 1);
  localStorage.setItem('notasidd_links', JSON.stringify(links));
  renderLinks(false);
};

// --- Modal para editar enlace y mover de grupo ---
window.openLinkModal = (index) => {
  editingLinkIndex = index;
  const link = links[index];
  if (!link) return;
  document.getElementById('link-modal-title').value = link.title || '';
  document.getElementById('link-modal-url').value = link.url || '';
  document.getElementById('link-modal-group').value = link.group || 'General';
  renderGroupChips('modal-group-chips', 'link-modal-group');
  document.getElementById('link-modal').classList.remove('hidden');
};

document.getElementById('link-modal-cancel').addEventListener('click', () => {
  document.getElementById('link-modal').classList.add('hidden');
  editingLinkIndex = null;
});

document.getElementById('link-modal-save').addEventListener('click', () => {
  if (editingLinkIndex === null || !links[editingLinkIndex]) return;
  const title = document.getElementById('link-modal-title').value.trim();
  let url = document.getElementById('link-modal-url').value.trim();
  const group = document.getElementById('link-modal-group').value.trim() || 'General';
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

  links[editingLinkIndex] = { title: title || url, url, group };
  localStorage.setItem('notasidd_links', JSON.stringify(links));
  document.getElementById('link-modal').classList.add('hidden');
  editingLinkIndex = null;
  renderLinks(false);
  showToast(`Actualizado en "${group}"`);
});

// --- Cerrar modales tocando el fondo oscuro ---
document.querySelectorAll('.modal').forEach(modal => {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });
});

// --- Auto-actualizador 100% dentro de la app ---
async function checkUpdate(manual = false) {
  const chip = document.getElementById('check-update-btn');
  if (manual && chip) chip.classList.add('spinning');

  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error('Error de red');
    const data = await res.json();

    if (data.versionCode > CURRENT_VERSION_CODE) {
      latestDownloadUrl = data.downloadUrl;
      latestVersionName = data.versionName || String(data.versionCode);
      document.getElementById('update-text').textContent =
        `Versión ${data.versionName} (build ${data.versionCode}) lista para descargar.`;
      document.getElementById('download-progress-wrap').classList.add('hidden');
      const dlBtn = document.getElementById('update-download-btn');
      dlBtn.disabled = false;
      dlBtn.textContent = 'Descargar';
      document.getElementById('update-modal').classList.remove('hidden');
    } else if (manual) {
      showToast('Ya tenés la última versión');
    }
  } catch (e) {
    if (manual) showToast('Sin conexión para comprobar');
  } finally {
    if (chip) chip.classList.remove('spinning');
  }
}

document.getElementById('check-update-btn').addEventListener('click', () => {
  checkUpdate(true);
});

document.getElementById('update-download-btn').addEventListener('click', async () => {
  if (!latestDownloadUrl) return;
  const btn = document.getElementById('update-download-btn');
  const wrap = document.getElementById('download-progress-wrap');
  const fill = document.getElementById('download-progress-fill');
  const status = document.getElementById('download-status');

  btn.disabled = true;
  btn.textContent = 'Descargando...';
  wrap.classList.remove('hidden');
  status.textContent = 'Iniciando descarga en la app...';
  fill.style.width = '5%';

  const fileName = `Notasidd-${latestVersionName}.apk`;
  const cap = window.Capacitor;
  const Filesystem = cap && cap.Plugins ? cap.Plugins.Filesystem : null;
  const FileOpener = cap && cap.Plugins ? cap.Plugins.FileOpener : null;

  if (Filesystem && typeof Filesystem.downloadFile === 'function') {
    let progressHandle = null;
    try {
      if (typeof Filesystem.addListener === 'function') {
        progressHandle = await Filesystem.addListener('progress', (prog) => {
          if (prog.contentLength > 0) {
            const pct = Math.min(100, Math.round((prog.bytes / prog.contentLength) * 100));
            fill.style.width = `${pct}%`;
            status.textContent = `Descargando... ${pct}%`;
          } else {
            const mb = (prog.bytes / (1024 * 1024)).toFixed(1);
            fill.style.width = '65%';
            status.textContent = `Descargando... ${mb} MB`;
          }
        });
      }

      const result = await Filesystem.downloadFile({
        path: fileName,
        url: latestDownloadUrl,
        directory: 'CACHE',
        progress: true
      });

      if (progressHandle && typeof progressHandle.remove === 'function') {
        await progressHandle.remove();
      }

      fill.style.width = '100%';
      status.textContent = 'Descarga completa. Abriendo instalador...';
      btn.textContent = 'Instalando...';

      if (FileOpener && typeof FileOpener.open === 'function') {
        await FileOpener.open({
          filePath: result.path,
          contentType: 'application/vnd.android.package-archive',
          openWithDefault: true
        });
        btn.disabled = false;
        btn.textContent = 'Instalar de nuevo';
      } else {
        status.textContent = 'APK guardado en caché de la app.';
        btn.textContent = 'Listo';
      }
      return;
    } catch (err) {
      if (progressHandle && typeof progressHandle.remove === 'function') {
        await progressHandle.remove();
      }
      status.textContent = 'No se pudo descargar dentro de la app.';
      fill.style.width = '0%';
      btn.disabled = false;
      btn.textContent = 'Reintentar';
      return;
    }
  }

  status.textContent = 'Instalador nativo solo disponible en el APK.';
  fill.style.width = '0%';
  btn.disabled = false;
  btn.textContent = 'Descargar';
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

updateSecurityUi();
renderNotes(true);
renderLinks(true);
enforceLock();
checkUpdate(false);
