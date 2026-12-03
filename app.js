const express = require('express');
const multer = require('multer');
const OpenAI = require('openai');
const fs = require('fs');
const os = require('os');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const MAX_MB = 25; // OpenAI's per-file limit for transcription
const ALLOWED_EXTENSIONS = new Set(['.mp3', '.mp4', '.m4a']);
const MODEL = process.env.TRANSCRIBE_MODEL || 'whisper-1';
const RATE_LIMIT_PER_HOUR = Number(process.env.RATE_LIMIT_PER_HOUR || 10);

app.set('trust proxy', 1);

// ---- OpenAI client (created on first use so the app can still start without a key) ----
let client = null;
function getClient() {
  if (!process.env.OPENAI_API_KEY) return null;
  if (!client) {
    const Client = OpenAI.default || OpenAI;
    client = new Client({ apiKey: process.env.OPENAI_API_KEY });
  }
  return client;
}

// ---- Simple in-memory rate limit (per IP, per hour) to protect your API credit ----
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const recent = (hits.get(req.ip) || []).filter((t) => now - t < windowMs);
  if (recent.length >= RATE_LIMIT_PER_HOUR) {
    return res.status(429).json({
      error: `Limit reached: ${RATE_LIMIT_PER_HOUR} transcriptions per hour. Try again later.`,
    });
  }
  recent.push(now);
  hits.set(req.ip, recent);
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, times] of hits) {
    const recent = times.filter((t) => now - t < 60 * 60 * 1000);
    if (recent.length) hits.set(ip, recent);
    else hits.delete(ip);
  }
}, 10 * 60 * 1000).unref();

// ---- Upload handling: temp file on disk, deleted after transcription ----
const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `upload-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    },
  }),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error('Unsupported file type. Use MP3, MP4 or M4A.');
      err.code = 'BAD_TYPE';
      return cb(err);
    }
    cb(null, true);
  },
});

app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/transcribe', rateLimit, (req, res) => {
  upload.single('audio')(req, res, async (uploadError) => {
    if (uploadError) {
      if (uploadError.code === 'LIMIT_FILE_SIZE') {
        return res
          .status(413)
          .json({ error: `File is too large. The limit is ${MAX_MB} MB.` });
      }
      if (uploadError.code === 'BAD_TYPE') {
        return res.status(400).json({ error: uploadError.message });
      }
      console.error('Upload error:', uploadError);
      return res.status(400).json({ error: 'The upload failed. Try again.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file received. Choose an audio file first.' });
    }

    const openai = getClient();
    if (!openai) {
      fs.unlink(req.file.path, () => {});
      return res.status(500).json({
        error: 'The server has no OpenAI API key. Set OPENAI_API_KEY and redeploy.',
      });
    }

    try {
      const result = await openai.audio.transcriptions.create({
        file: fs.createReadStream(req.file.path),
        model: MODEL,
        response_format: 'text',
      });
      const text = (typeof result === 'string' ? result : result.text || '').trim();
      res.json({ text: text || '(No speech detected in this file.)' });
    } catch (err) {
      console.error('Transcription error:', err.status, err.message);
      const status = err.status === 429 ? 429 : 502;
      const message =
        err.status === 401
          ? 'The OpenAI API key was rejected. Check OPENAI_API_KEY.'
          : err.status === 429
          ? 'The transcription service is busy or out of credit. Try again later.'
          : 'Transcription failed. Check that the file contains audio and try again.';
      res.status(status).json({ error: message });
    } finally {
      fs.unlink(req.file.path, () => {});
    }
  });
});

app.listen(PORT, () => console.log(`Running on port ${PORT}`));
