const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED = ['.mp3', '.mp4', '.m4a'];

const drop = document.getElementById('drop');
const fileInput = document.getElementById('file');
const dropTitle = document.getElementById('drop-title');
const dropHint = document.getElementById('drop-hint');
const transcribeBtn = document.getElementById('transcribe');
const clearBtn = document.getElementById('clear');
const statusEl = document.getElementById('status');
const intake = document.getElementById('intake');
const result = document.getElementById('result');
const transcriptEl = document.getElementById('transcript');
const downloadBtn = document.getElementById('download');
const copyBtn = document.getElementById('copy');
const againBtn = document.getElementById('again');
const wave = document.getElementById('wave');

const DEFAULT_TITLE = 'Drop a file here or choose one';
const DEFAULT_HINT = 'MP3, MP4 or M4A, up to 25 MB';

let selectedFile = null;
let transcriptText = '';

// Build the waveform bars
const heights = [14, 26, 40, 22, 34, 48, 30, 18, 38, 44, 24, 32, 16, 28, 42, 20];
heights.forEach((h, i) => {
  const bar = document.createElement('span');
  bar.style.setProperty('--h', h + 'px');
  bar.style.setProperty('--d', (i * 0.07).toFixed(2) + 's');
  wave.appendChild(bar);
});

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle('error', isError);
}

function formatSize(bytes) {
  return bytes < 1024 * 1024
    ? Math.max(1, Math.round(bytes / 1024)) + ' KB'
    : (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function resetSelection() {
  selectedFile = null;
  fileInput.value = '';
  drop.classList.remove('has-file', 'busy');
  dropTitle.textContent = DEFAULT_TITLE;
  dropHint.textContent = DEFAULT_HINT;
  transcribeBtn.disabled = true;
  clearBtn.hidden = true;
  setStatus('');
}

function chooseFile(file) {
  if (!file) return;
  const name = file.name.toLowerCase();
  if (!ALLOWED.some((ext) => name.endsWith(ext))) {
    resetSelection();
    setStatus('That file type is not supported. Choose an MP3, MP4 or M4A file.', true);
    return;
  }
  if (file.size > MAX_BYTES) {
    resetSelection();
    setStatus('That file is ' + formatSize(file.size) + '. The limit is 25 MB.', true);
    return;
  }
  selectedFile = file;
  drop.classList.add('has-file');
  dropTitle.textContent = file.name;
  dropHint.textContent = formatSize(file.size);
  transcribeBtn.disabled = false;
  clearBtn.hidden = false;
  setStatus('');
}

// ---- Drop zone interactions ----
drop.addEventListener('click', () => {
  if (!drop.classList.contains('busy')) fileInput.click();
});
drop.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && !drop.classList.contains('busy')) {
    e.preventDefault();
    fileInput.click();
  }
});
fileInput.addEventListener('change', () => chooseFile(fileInput.files[0]));

['dragenter', 'dragover'].forEach((type) =>
  drop.addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.add('dragging');
  })
);
['dragleave', 'drop'].forEach((type) =>
  drop.addEventListener(type, (e) => {
    e.preventDefault();
    drop.classList.remove('dragging');
  })
);
drop.addEventListener('drop', (e) => {
  if (drop.classList.contains('busy')) return;
  chooseFile(e.dataTransfer.files[0]);
});

clearBtn.addEventListener('click', resetSelection);

// ---- Transcribe ----
transcribeBtn.addEventListener('click', async () => {
  if (!selectedFile) return;

  const body = new FormData();
  body.append('audio', selectedFile);

  drop.classList.add('busy');
  transcribeBtn.disabled = true;
  clearBtn.hidden = true;
  setStatus('Transcribing. Longer files can take a minute or two.');

  try {
    const response = await fetch('/api/transcribe', { method: 'POST', body });
    let data = {};
    try {
      data = await response.json();
    } catch (_) {
      // non-JSON response (for example a proxy timeout page)
    }
    if (!response.ok) {
      throw new Error(data.error || 'Something went wrong. Try again.');
    }
    transcriptText = data.text;
    transcriptEl.textContent = transcriptText;
    intake.hidden = true;
    result.hidden = false;
    transcriptEl.focus();
  } catch (err) {
    drop.classList.remove('busy');
    transcribeBtn.disabled = false;
    clearBtn.hidden = false;
    setStatus(err.message, true);
    return;
  }
  drop.classList.remove('busy');
});

// ---- Result actions ----
downloadBtn.addEventListener('click', () => {
  const base = selectedFile ? selectedFile.name.replace(/\.[^.]+$/, '') : 'transcript';
  const blob = new Blob([transcriptText], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = base + '.txt';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(transcriptText);
    copyBtn.textContent = 'Copied';
  } catch (_) {
    copyBtn.textContent = 'Copy failed';
  }
  setTimeout(() => (copyBtn.textContent = 'Copy text'), 1800);
});

againBtn.addEventListener('click', () => {
  result.hidden = true;
  intake.hidden = false;
  transcriptText = '';
  transcriptEl.textContent = '';
  resetSelection();
  drop.focus();
});
