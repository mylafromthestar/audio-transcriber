# Audio to text

Upload an MP3, MP4 or M4A file (up to 25 MB) and download the transcript as a .txt file.
Transcription is done by OpenAI's speech-to-text API.

## Run locally
1. Install Node.js 20.6 or newer.
2. `npm install`
3. Copy `.env.example` to `.env` and add your OpenAI API key.
4. `npm run dev`, then open http://localhost:3000

## Deploy on Hostinger
1. Push this folder to a GitHub repository (`.env` and `node_modules` are ignored).
2. hPanel > Websites > Add Website > Node.js Web App, then import the repository.
3. Entry file: `app.js`. Start command: `npm start`.
4. Add an environment variable `OPENAI_API_KEY` with your key in the app's settings, then redeploy.
5. Connect your domain.

## Settings (environment variables)
- `OPENAI_API_KEY` (required)
- `TRANSCRIBE_MODEL` (optional, default `whisper-1`)
- `RATE_LIMIT_PER_HOUR` (optional, default 10 per visitor IP)
