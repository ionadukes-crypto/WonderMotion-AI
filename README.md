# WonderMotion AI

WonderMotion AI is a creative-workspace foundation for organizing projects and developing ideas for AI-assisted media. Its intended visual direction is **Premium Dark Cinematic**, with a focused dashboard and a dedicated video-planning workspace.

The current application provides authentication, user-owned project management, and a Video Maker interface for saving prompts and storyboards. It is a foundation for future creative tools—not a connected media-generation service.

## Current capabilities

- Supabase email/password registration, sign-in, session restoration, and sign-out.
- Dashboard navigation and project creation, retrieval, editing, and deletion.
- Project queries and writes scoped to the authenticated user, alongside Supabase Row Level Security.
- Video Maker controls for prompts, scene descriptions and ordering, character references, and video/audio direction.
- Video project settings saved in the existing project's `settings.videoMaker` object.
- Clear generation-ready architecture; no provider is currently configured.

The standalone **AI Game Maker** and **Characters** navigation destinations are development placeholders. Character entries in the Video Maker are project-scoped visual references; they do not create character assets.

## Planned, not operational

The application does **not** currently generate or render video, synthesize voices, generate music, export media, or generate games. The Video Maker's voice, music, and sound-effect controls save creative direction only. The generation provider registry is empty, and the Generate action is unavailable until a secure backend integration is implemented.

Future work may connect a server-side video provider, add real media generation and export, and develop the game and character workspaces. These capabilities should not be considered available until implemented and verified.

## Technology

- React 19
- TypeScript 6
- Vite 8
- Supabase JavaScript client (`@supabase/supabase-js`)
- CSS, including the dashboard and studio's dark cinematic styling

## Local development

Use a Node.js and npm version compatible with the installed Vite release.

```powershell
npm.cmd install
npm.cmd run dev
```

The development server prints its local URL in the terminal. Available project scripts:

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd run preview
```

There is currently no automated test script in `package.json`.

## Supabase configuration

Create a `.env` file in the project root with the URL and **publishable** client key for your Supabase project:

```dotenv
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
```

Restart the Vite development server after changing environment configuration. Vite exposes `VITE_` variables to browser code, so use only a Supabase publishable/anon key here. **Never put a Supabase service-role key or other server secret in this application.**

Supabase Auth and a compatible `projects` table with ownership Row Level Security policies must already be configured. This repository currently contains no database migrations; database setup and policy changes are managed separately. The application expects project fields including `id`, `user_id`, `title`, `description`, `project_type`, `status`, `settings`, `created_at`, and `updated_at`.

The local `.env` file and `.env.*` variants are excluded by `.gitignore`. Do not commit credentials, private keys, or service-account files.

## Generation security boundary

The browser must not call a provider using a secret API key. Actual generation requires a selected provider and a trusted server-side integration (for example, a secured backend or Supabase Edge Function) that authenticates requests, enforces ownership, and keeps provider credentials server-side. No provider endpoint or credentials are included in this project.
