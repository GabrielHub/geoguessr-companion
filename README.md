# GeoGuessr Companion

A party game tool where an AI teammate (Gigi) plays GeoGuessr alongside you against your friends. Gigi sees your screen, talks trash, and makes geography guesses via voice.

## Tech Stack

- **Framework:** Next.js 16 (App Router)
- **Runtime:** Bun
- **Styling:** Tailwind CSS
- **Icons:** Lucide React
- **AI SDK:** [`@google/genai`](https://www.npmjs.com/package/@google/genai)
- **Model:** `gemini-2.5-flash-native-audio-preview-12-2025` (Gemini Live API)

## Prerequisites

- [Bun](https://bun.sh/) installed
- [Gemini API Key](https://aistudio.google.com/apikey) with access to Live API

## Setup

```bash
bun install
```

## Running

```bash
# Development
bun run dev

# Production
bun run build && bun run start
```

Open [http://localhost:3000](http://localhost:3000)

## How It Works

1. **Add API Key** - Click settings icon, paste your Gemini API key
2. **Start Round** - Connects to Gemini Live API via SDK
3. **Share Screen** - Select your GeoGuessr browser tab/window
4. **Play** - Gigi sees your screen (1 frame/sec) and hears your mic, responds via audio

## Architecture

```
app/
├── components/
│   ├── GameSession.tsx     # Main orchestrator
│   ├── StatusIndicator.tsx # Connection state UI
│   ├── ScreenPreview.tsx   # Screen share preview
│   └── RoundControls.tsx   # Start/End round buttons
├── hooks/
│   ├── useGeminiLive.ts    # @google/genai SDK integration
│   ├── useScreenCapture.ts # getDisplayMedia + frame extraction
│   └── useAudioIO.ts       # AudioWorklet mic + playback queue
├── lib/
│   └── audio-utils.ts      # PCM encoding + jitter buffer
└── page.tsx                # Entry point + settings modal

public/
└── audio-processor.js      # AudioWorklet for mic capture
```

## Audio

- **Use headphones** to prevent echo feedback
- Mic input: 16-bit PCM, 16kHz mono
- AI output: 24kHz mono (handled by AudioPlaybackQueue with jitter buffering)

## Notes

- Localhost only — API key stored in localStorage
- For production, use [ephemeral tokens](https://ai.google.dev/gemini-api/docs/ephemeral-tokens)
- System prompt in `useGeminiLive.ts` defines Gigi's personality
