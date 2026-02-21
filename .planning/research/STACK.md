# Technology Stack

**Project:** ShadowrunMatrixClient (Cyberpunk Matrix Chat Client)
**Researched:** 2026-02-21
**Overall Confidence:** LOW (all external research tools unavailable - recommendations based on training data only, require verification)

## Recommended Stack

### Core Framework
| Technology | Version | Purpose | Why | Confidence |
|------------|---------|---------|-----|------------|
| **React** | ^18.3.0 | UI framework | Industry standard for interactive UIs, excellent TypeScript support, hooks pattern fits real-time state needs | HIGH |
| **TypeScript** | ^5.6.0 | Type safety | Critical for matrix-js-sdk integration (complex event types), prevents runtime errors in WebRTC signaling | HIGH |
| **Vite** | ^5.4.0 | Build tool | Fast HMR for development, superior to CRA, modern ESM-first approach | HIGH |

**Rationale:** React 18 concurrent features (useTransition, useDeferredValue) are valuable for real-time chat where rendering large message lists shouldn't block typing indicators. TypeScript 5.x provides better type inference for Zustand stores. Vite 5 offers the fastest dev experience.

---

### Matrix SDK
| Technology | Version | Purpose | Why | Confidence |
|------------|---------|---------|-----|------------|
| **matrix-js-sdk** | ^34.0.0 | Matrix protocol client | Official Matrix client library, handles sync loop, event handling, room state | MEDIUM |

**Critical Configuration for Vite:**

```typescript
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: [
      'matrix-js-sdk',
      'matrix-js-sdk/lib/crypto/crypto',
    ]
  },
  build: {
    commonjsOptions: {
      include: [/matrix-js-sdk/, /node_modules/]
    }
  },
  resolve: {
    alias: {
      // Prevent multiple React instances
      'react': require.resolve('react'),
    }
  }
})
```

**Why this configuration:**
- matrix-js-sdk uses CommonJS internally, Vite needs explicit inclusion
- Crypto submodules need pre-bundling or build fails
- Without alias, SDK might load different React instance

**Version Note:** Version ^34.0.0 is based on training data (Jan 2025). **VERIFY current version on npm before using.** Matrix SDK releases frequently.

**Confidence:** MEDIUM - configuration pattern is standard, but version needs verification.

---

### State Management
| Technology | Version | Purpose | Why | Confidence |
|------------|---------|---------|-----|------------|
| **Zustand** | ^4.5.0 | Client state | Lightweight (1KB), no Provider hell, excellent for derived state (unread counts), immer middleware for immutable updates | HIGH |

**Recommended Pattern for Real-Time Chat:**

```typescript
// stores/chatStore.ts
import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { devtools } from 'zustand/middleware'
import type { Room, MatrixEvent } from 'matrix-js-sdk'

interface ChatState {
  rooms: Map<string, Room>
  currentRoomId: string | null
  unreadCounts: Map<string, number>
  typingUsers: Map<string, Set<string>>

  // Actions
  setCurrentRoom: (roomId: string) => void
  addMessage: (roomId: string, event: MatrixEvent) => void
  markAsRead: (roomId: string) => void
  setTyping: (roomId: string, userId: string, isTyping: boolean) => void
}

export const useChatStore = create<ChatState>()(
  devtools(
    immer((set) => ({
      rooms: new Map(),
      currentRoomId: null,
      unreadCounts: new Map(),
      typingUsers: new Map(),

      setCurrentRoom: (roomId) => set((state) => {
        state.currentRoomId = roomId
        state.unreadCounts.delete(roomId) // Clear unread on room switch
      }),

      addMessage: (roomId, event) => set((state) => {
        if (state.currentRoomId !== roomId) {
          const current = state.unreadCounts.get(roomId) || 0
          state.unreadCounts.set(roomId, current + 1)
        }
      }),

      markAsRead: (roomId) => set((state) => {
        state.unreadCounts.delete(roomId)
      }),

      setTyping: (roomId, userId, isTyping) => set((state) => {
        if (!state.typingUsers.has(roomId)) {
          state.typingUsers.set(roomId, new Set())
        }
        const users = state.typingUsers.get(roomId)!
        if (isTyping) {
          users.add(userId)
        } else {
          users.delete(userId)
        }
      })
    }))
  )
)
```

**Why Zustand over alternatives:**
- **vs Redux:** 90% less boilerplate, no actions/reducers, better DX for small team
- **vs Context:** No re-render cascades, easier to split stores, built-in devtools
- **vs Jotai/Recoil:** Simpler mental model for this use case (imperative updates from SDK events)

**Immer middleware:** Critical for chat apps where you're mutating nested structures (typing indicators, unread counts). Write mutable code, get immutable updates.

**Confidence:** HIGH - Zustand is well-established for this pattern.

---

### WebRTC Voice
| Technology | Version | Purpose | Why | Confidence |
|------------|---------|---------|-----|------------|
| **Native WebRTC API** | Browser built-in | Peer-to-peer voice | No dependencies, mesh works well at 8 peers, Matrix signaling eliminates external STUN/TURN | HIGH |

**Mesh Topology Implementation Pattern:**

```typescript
// services/voiceService.ts
import type { MatrixClient, Room } from 'matrix-js-sdk'

interface PeerConnection {
  userId: string
  pc: RTCPeerConnection
  stream: MediaStream | null
}

export class VoiceService {
  private client: MatrixClient
  private room: Room
  private localStream: MediaStream | null = null
  private peers = new Map<string, PeerConnection>()

  private readonly iceServers = [
    { urls: 'stun:stun.l.google.com:19302' } // Public STUN only
  ]

  async join(roomId: string) {
    this.room = this.client.getRoom(roomId)!
    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    })

    // Send offer to all existing participants
    const members = this.room.getJoinedMembers()
    for (const member of members) {
      if (member.userId !== this.client.getUserId()) {
        await this.createPeerConnection(member.userId, true)
      }
    }

    // Listen for offers/answers/ICE from others
    this.client.on('Room.timeline', this.handleSignaling)
  }

  private async createPeerConnection(userId: string, shouldOffer: boolean) {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers })

    // Add local stream
    this.localStream?.getTracks().forEach(track => {
      pc.addTrack(track, this.localStream!)
    })

    // Handle remote stream
    pc.ontrack = (event) => {
      const peer = this.peers.get(userId)!
      peer.stream = event.streams[0]
      this.emit('peerStreamAdded', { userId, stream: event.streams[0] })
    }

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendSignaling(userId, {
          type: 'ice',
          candidate: event.candidate
        })
      }
    }

    this.peers.set(userId, { userId, pc, stream: null })

    if (shouldOffer) {
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      this.sendSignaling(userId, { type: 'offer', sdp: offer.sdp })
    }
  }

  private sendSignaling(targetUser: string, data: any) {
    this.client.sendEvent(this.room.roomId, 'net.shadownet.webrtc', {
      target: targetUser,
      ...data
    })
  }

  private handleSignaling = async (event: MatrixEvent) => {
    if (event.getType() !== 'net.shadownet.webrtc') return
    if (event.getContent().target !== this.client.getUserId()) return

    const sender = event.getSender()
    const content = event.getContent()

    if (content.type === 'offer') {
      const pc = await this.createPeerConnection(sender, false)
      await pc.setRemoteDescription({ type: 'offer', sdp: content.sdp })
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      this.sendSignaling(sender, { type: 'answer', sdp: answer.sdp })
    } else if (content.type === 'answer') {
      const peer = this.peers.get(sender)
      await peer?.pc.setRemoteDescription({ type: 'answer', sdp: content.sdp })
    } else if (content.type === 'ice') {
      const peer = this.peers.get(sender)
      await peer?.pc.addIceCandidate(new RTCIceCandidate(content.candidate))
    }
  }

  leave() {
    this.localStream?.getTracks().forEach(track => track.stop())
    this.peers.forEach(peer => peer.pc.close())
    this.peers.clear()
    this.client.off('Room.timeline', this.handleSignaling)
  }
}
```

**Why mesh over SFU/MCU:**
- 8 peers = 7 connections per peer (manageable for desktop)
- No server infrastructure needed
- Lower latency (direct peer-to-peer)
- Matrix signaling eliminates need for separate WebSocket

**Scaling limit:** Mesh degrades beyond ~10-12 peers (bandwidth = N×(N-1) streams). At 8 peers this is fine. If group grows, switch to SFU (e.g., mediasoup).

**Confidence:** HIGH - mesh topology is well-documented for small groups.

---

### Markdown Rendering
| Technology | Version | Purpose | Why | Confidence |
|------------|---------|---------|-----|------------|
| **react-markdown** | ^9.0.0 | Markdown to React | Reliable, extensible, handles edge cases better than marked + dangerouslySetInnerHTML | HIGH |
| **rehype-sanitize** | ^6.0.0 | XSS prevention | Critical security - users can't inject scripts via markdown | HIGH |
| **remark-gfm** | ^4.0.0 | GitHub Flavored Markdown | Tables, strikethrough, task lists - expected chat features | MEDIUM |

**Setup:**

```typescript
// components/MessageContent.tsx
import ReactMarkdown from 'react-markdown'
import rehypeSanitize from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'

interface MessageContentProps {
  content: string
}

export function MessageContent({ content }: MessageContentProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeSanitize]}
      components={{
        // Custom renderers for cyberpunk theme
        code: ({ node, inline, className, children, ...props }) => {
          return inline ? (
            <code className="inline-code" {...props}>{children}</code>
          ) : (
            <pre className="code-block">
              <code {...props}>{children}</code>
            </pre>
          )
        },
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer" className="link">
            {children}
          </a>
        )
      }}
    >
      {content}
    </ReactMarkdown>
  )
}
```

**Why NOT alternatives:**
- **marked + dangerouslySetInnerHTML:** Security nightmare, easy to miss XSS vectors
- **markdown-it:** Good, but react-markdown integrates better with React component model
- **Custom parser:** Reinventing wheel, markdown has edge cases

**Confidence:** HIGH - this is the standard React markdown stack.

---

### CSS/Styling
| Technology | Version | Purpose | Why | Confidence |
|------------|---------|---------|-----|------------|
| **CSS Modules** | Built into Vite | Scoped styles | No Tailwind (per constraints), modules prevent class name collisions, full control for CRT effects | HIGH |
| **PostCSS** | ^8.4.0 | CSS processing | Autoprefixer for browser compat, nested rules plugin for better DX | MEDIUM |

**CRT Effect Implementation:**

```css
/* styles/terminal.module.css */

.terminal {
  background: #0a0a0a;
  color: #00ff41; /* Phosphor green */
  font-family: 'JetBrains Mono', 'Share Tech Mono', 'Courier New', monospace;
  position: relative;
  overflow: hidden;
}

/* Scanline overlay */
.terminal::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: repeating-linear-gradient(
    0deg,
    rgba(0, 0, 0, 0.15),
    rgba(0, 0, 0, 0.15) 1px,
    transparent 1px,
    transparent 2px
  );
  pointer-events: none;
  z-index: 2;
}

/* Text glow */
.terminal::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: radial-gradient(
    ellipse at center,
    rgba(0, 255, 65, 0.1) 0%,
    transparent 70%
  );
  pointer-events: none;
  z-index: 1;
}

.glowText {
  text-shadow:
    0 0 5px rgba(0, 255, 65, 0.8),
    0 0 10px rgba(0, 255, 65, 0.6),
    0 0 15px rgba(0, 255, 65, 0.4);
}

/* Optional flicker effect (toggle via user preference) */
@keyframes flicker {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.97; }
}

.terminal.flicker {
  animation: flicker 0.15s infinite;
}

/* Glitch hover effect */
.glitchButton {
  position: relative;
  transition: all 0.1s;
}

.glitchButton:hover::before {
  content: attr(data-text);
  position: absolute;
  left: 2px;
  text-shadow: -2px 0 red;
  top: 0;
  color: #00ff41;
  overflow: hidden;
  clip: rect(0, 900px, 0, 0);
  animation: glitch-anim 0.5s infinite linear alternate-reverse;
}

@keyframes glitch-anim {
  0% { clip: rect(42px, 9999px, 44px, 0); }
  5% { clip: rect(12px, 9999px, 59px, 0); }
  10% { clip: rect(48px, 9999px, 29px, 0); }
  /* ... more keyframes for randomness */
  100% { clip: rect(65px, 9999px, 71px, 0); }
}

/* Typing animation for boot sequence */
@keyframes typing {
  from { width: 0; }
  to { width: 100%; }
}

.bootText {
  overflow: hidden;
  border-right: 2px solid #00ff41;
  white-space: nowrap;
  animation: typing 2s steps(40, end), blink-caret 0.75s step-end infinite;
}

@keyframes blink-caret {
  from, to { border-color: transparent; }
  50% { border-color: #00ff41; }
}
```

**Typography Stack:**
1. **JetBrains Mono** - primary (best readability, ligatures optional)
2. **Share Tech Mono** - fallback (free, good terminal aesthetic)
3. **VT323** - decorative only (authentic VT100 look but poor readability)

**Why CSS Modules over alternatives:**
- **vs Tailwind:** Aesthetic requires precise pixel control, custom animations, Tailwind fights you
- **vs CSS-in-JS (emotion/styled):** Runtime overhead, complicates SSR if you add it later, harder to theme
- **vs Sass:** Vite's PostCSS handles nesting, don't need extra tooling

**Confidence:** HIGH - this is standard for custom visual effects.

---

### Development Tools
| Technology | Version | Purpose | Why | Confidence |
|------------|---------|---------|-----|------------|
| **ESLint** | ^9.0.0 | Code quality | Catch common bugs, enforce conventions | HIGH |
| **Prettier** | ^3.3.0 | Code formatting | Team consistency, avoid bikeshedding | HIGH |
| **@types/node** | ^20.0.0 | Node types | For vite.config.ts, env vars | HIGH |

**ESLint Config:**

```typescript
// eslint.config.js (ESLint 9 flat config)
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'

export default [
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    plugins: {
      react,
      'react-hooks': reactHooks
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
    },
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json'
      }
    }
  }
]
```

**Confidence:** HIGH - standard tooling.

---

## Supporting Libraries

| Library | Version | Purpose | When to Use | Confidence |
|---------|---------|---------|-------------|------------|
| **date-fns** | ^3.0.0 | Date formatting | Format timestamps in message list (lighter than moment, tree-shakeable) | HIGH |
| **clsx** | ^2.1.0 | Conditional classes | Combine CSS module classes cleanly | HIGH |
| **react-error-boundary** | ^4.0.0 | Error handling | Catch rendering errors in message list, show fallback UI | MEDIUM |
| **react-virtuoso** | ^4.7.0 | Virtual scrolling | Render large message lists efficiently (1000+ messages) | MEDIUM |

**Why these specific libraries:**

**date-fns over alternatives:**
- **vs moment.js:** Moment is deprecated, date-fns is 10KB vs 200KB
- **vs dayjs:** date-fns has better TypeScript support
- **vs Intl.DateTimeFormat:** Works, but date-fns has better relative time ("2 hours ago")

**clsx example:**
```typescript
import clsx from 'clsx'
import styles from './Message.module.css'

<div className={clsx(
  styles.message,
  isOwn && styles.ownMessage,
  isEdited && styles.edited
)}>
```

**react-virtuoso for message lists:**
Becomes necessary around 500+ messages in a room. Handles reverse scrolling (chat loads from bottom) better than react-window.

```typescript
import { Virtuoso } from 'react-virtuoso'

<Virtuoso
  data={messages}
  initialTopMostItemIndex={messages.length - 1}
  followOutput="smooth"
  itemContent={(index, message) => <Message key={message.id} message={message} />}
/>
```

**Confidence:** HIGH for date-fns/clsx, MEDIUM for react-virtuoso (version needs verification).

---

## Alternatives Considered

| Category | Recommended | Alternative | Why Not |
|----------|-------------|-------------|---------|
| Build Tool | Vite | Create React App | CRA is deprecated, Vite is faster, better DX |
| Build Tool | Vite | Next.js | Overkill for this project, no need for SSR/routing complexity |
| State | Zustand | Redux Toolkit | Too much boilerplate for small team, Zustand faster to iterate |
| State | Zustand | React Context | Re-render cascades, harder to debug, no devtools |
| Markdown | react-markdown | marked + dangerouslySetInnerHTML | Security risk, manual XSS prevention |
| Styling | CSS Modules | Tailwind | CRT effects require precise control, Tailwind fights custom aesthetics |
| Styling | CSS Modules | styled-components | Runtime overhead, complicates potential SSR, no perf benefit here |
| Voice | Native WebRTC | simple-peer | Extra dependency when native API is sufficient, mesh logic needed anyway |
| Voice | Native WebRTC | Jitsi Meet | Way overkill, 8-person mesh doesn't need SFU complexity |
| Matrix SDK | matrix-js-sdk | matrix-react-sdk | Full SDK includes UI components we don't want (custom theme), heavier |

---

## Installation

```bash
# Core dependencies
npm install react@^18.3.0 react-dom@^18.3.0
npm install matrix-js-sdk@^34.0.0
npm install zustand@^4.5.0
npm install react-markdown@^9.0.0 rehype-sanitize@^6.0.0 remark-gfm@^4.0.0
npm install date-fns@^3.0.0
npm install clsx@^2.1.0

# Optional but recommended
npm install react-error-boundary@^4.0.0
npm install react-virtuoso@^4.7.0

# Dev dependencies
npm install -D typescript@^5.6.0
npm install -D vite@^5.4.0
npm install -D @vitejs/plugin-react@^4.3.0
npm install -D @types/react@^18.3.0
npm install -D @types/react-dom@^18.3.0
npm install -D @types/node@^20.0.0
npm install -D eslint@^9.0.0
npm install -D typescript-eslint@^8.0.0
npm install -D eslint-plugin-react@^7.35.0
npm install -D eslint-plugin-react-hooks@^4.6.0
npm install -D prettier@^3.3.0
```

**CRITICAL VERSION NOTE:** All versions listed are based on training data (Jan 2025 knowledge cutoff). **Before running npm install, verify current versions on npmjs.com.** Especially:
- matrix-js-sdk (frequent releases)
- react-markdown (breaking changes between major versions)
- Vite plugins (must match Vite version)

---

## Environment Configuration

```bash
# .env.example
VITE_MATRIX_HOMESERVER_URL=https://matrix.example.com
VITE_VOICE_ROOM_ID=!voiceroomid:example.com
```

**Vite env vars MUST be prefixed with `VITE_`** or they won't be exposed to client.

---

## TypeScript Configuration

```json
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,

    /* Bundler mode */
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",

    /* Linting */
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,

    /* Paths */
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src"]
}
```

**Key settings:**
- `moduleResolution: "bundler"` - required for Vite
- `strict: true` - catch bugs early, especially in matrix-js-sdk integration
- Path aliases (`@/*`) - cleaner imports, easier refactoring

---

## Font Setup

**Install via Google Fonts or self-host:**

```html
<!-- index.html -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&family=Share+Tech+Mono&family=VT323&display=swap" rel="stylesheet">
```

Or self-host for offline reliability (better for small group):

```bash
# Download fonts and add to public/fonts/
# Update CSS to use local fonts
@font-face {
  font-family: 'JetBrains Mono';
  src: url('/fonts/JetBrainsMono-Regular.woff2') format('woff2');
  font-weight: 400;
  font-display: swap;
}
```

**Confidence:** HIGH

---

## Known Issues & Mitigations

### Issue 1: matrix-js-sdk Vite Compatibility
**Problem:** SDK uses CommonJS, Vite is ESM-first, causes "require is not defined" errors.

**Solution:** Add to `vite.config.ts`:
```typescript
optimizeDeps: {
  include: ['matrix-js-sdk']
}
```

**Confidence:** HIGH - well-documented issue.

### Issue 2: WebRTC Connection Failures
**Problem:** Peers behind NAT may not connect without STUN/TURN.

**Solution:** Include public STUN server (Google's). For production, add TURN server if needed:
```typescript
iceServers: [
  { urls: 'stun:stun.l.google.com:19302' },
  // Add TURN if needed later:
  // { urls: 'turn:your-turn-server.com', username: 'user', credential: 'pass' }
]
```

**Confidence:** HIGH - standard WebRTC practice.

### Issue 3: Matrix Sync Loop Memory Growth
**Problem:** Long-running sync can accumulate events in memory.

**Solution:** Set timeline limit in MatrixClient creation:
```typescript
const client = createClient({
  baseUrl: HOMESERVER_URL,
  timelineSupport: true,
  initialSyncLimit: 20, // Only fetch last 20 events per room initially
})

client.setRoomTimelineWindowSize(50) // Limit timeline window
```

**Confidence:** MEDIUM - may need tuning based on room activity.

### Issue 4: CSS Module Type Errors
**Problem:** TypeScript doesn't recognize `.module.css` imports.

**Solution:** Add declaration file:
```typescript
// src/vite-env.d.ts
/// <reference types="vite/client" />

declare module '*.module.css' {
  const classes: { [key: string]: string }
  export default classes
}
```

**Confidence:** HIGH - standard Vite setup.

---

## Security Considerations

### Markdown XSS Prevention
**CRITICAL:** Always use `rehype-sanitize` with react-markdown. Never render user content with `dangerouslySetInnerHTML`.

**Bad:**
```typescript
<div dangerouslySetInnerHTML={{ __html: marked(userContent) }} />
```

**Good:**
```typescript
<ReactMarkdown rehypePlugins={[rehypeSanitize]}>{userContent}</ReactMarkdown>
```

### WebRTC Privacy
**Consider:** WebRTC exposes local IP addresses via ICE candidates. For privacy-conscious users, this is unavoidable for P2P. Document this behavior.

### Matrix Access Tokens
**CRITICAL:** Store tokens securely, never commit to git:
```typescript
// Store in localStorage (acceptable for desktop app target)
localStorage.setItem('mx_access_token', token)

// Better: Use sessionStorage for higher security
sessionStorage.setItem('mx_access_token', token)
```

Add to `.gitignore`:
```
.env
.env.local
```

**Confidence:** HIGH

---

## Performance Targets

For 8-user group with expected usage:

| Metric | Target | Why |
|--------|--------|-----|
| Initial load | < 3s | Vite + lazy loading + small bundle |
| Message render | < 16ms | 60fps, react-virtuoso for large lists |
| Typing indicator latency | < 200ms | Direct SDK event, minimal processing |
| Voice connection time | < 5s | Mesh handshake, depends on network |
| Memory footprint | < 200MB | Reasonable for desktop browser |

**Optimization strategies:**
- Lazy load rooms not currently viewed
- Use react-virtuoso for 500+ messages
- Debounce typing indicators (send max every 3s)
- Clean up old timeline events (keep last 200 per room)

**Confidence:** MEDIUM - targets reasonable but not verified.

---

## Development Workflow

```bash
# Development
npm run dev          # Start Vite dev server (default: http://localhost:5173)

# Type checking (runs in parallel with dev)
npm run typecheck    # tsc --noEmit

# Linting
npm run lint         # ESLint
npm run format       # Prettier

# Production build
npm run build        # Vite build -> dist/
npm run preview      # Preview production build locally
```

**Recommended `package.json` scripts:**
```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "lint": "eslint . --ext ts,tsx --report-unused-disable-directives --max-warnings 0",
    "format": "prettier --write \"src/**/*.{ts,tsx,css}\""
  }
}
```

**Confidence:** HIGH

---

## Deployment Considerations

**Build output:** Static files in `dist/` after `npm run build`

**Hosting options:**
1. **Nginx/Apache** - Simple static file serving
2. **Caddy** - Automatic HTTPS, simpler config
3. **Cloudflare Pages** - Free tier, global CDN (if okay with third-party)

**CRITICAL:** Homeserver must have CORS configured to allow client origin.

**Nginx config example:**
```nginx
server {
  listen 80;
  server_name shadownet.example.com;

  root /var/www/shadownet/dist;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }

  # Cache static assets
  location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
  }
}
```

**Confidence:** HIGH

---

## Migration Path (Future Considerations)

### If group grows beyond 8 people:
1. **Voice:** Switch from mesh to SFU (e.g., mediasoup, Janus)
2. **State:** Might need Redux if state complexity explodes (unlikely)

### If adding E2E encryption:
1. Install `@matrix-org/olm` (libolm WebAssembly)
2. Enable crypto in MatrixClient
3. Handle device verification UX
4. **Significant complexity** - defer to v2

### If adding mobile support:
1. Responsive CSS (media queries)
2. Touch-friendly UI (larger tap targets)
3. Consider React Native rewrite for native app (optional)

**Confidence:** MEDIUM - speculative future work.

---

## Sources

**CRITICAL DISCLAIMER:** All external research tools (WebSearch, WebFetch, Context7 MCP) were unavailable during this research. All recommendations are based solely on training data (knowledge cutoff: January 2025) and **MUST be verified** against current official documentation before implementation.

**Required verification steps:**
1. Check npm for current versions of all packages (especially matrix-js-sdk)
2. Review matrix-js-sdk documentation for API changes
3. Verify Vite configuration recommendations in official Vite docs
4. Test WebRTC implementation in target browsers

**Confidence in stack overall:** LOW (due to inability to verify against current sources)

**Confidence in patterns/architecture:** MEDIUM-HIGH (these patterns are well-established as of Jan 2025, but specific versions need checking)

---

**Next steps for researcher or implementer:**
1. Verify all package versions on npmjs.com
2. Check matrix-js-sdk GitHub for breaking changes since Jan 2025
3. Review Vite + matrix-js-sdk integration issues on GitHub
4. Test Zustand patterns with latest matrix-js-sdk
5. Validate WebRTC mesh code in Chrome/Firefox

**This research provides architectural patterns and technology choices, but treat specific versions as PROVISIONAL until verified.**
