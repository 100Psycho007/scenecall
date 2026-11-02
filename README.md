# SceneCall: Cross-Platform Film-Production Messenger, Video Calling, and Recording Platform

**SceneCall** is a production-quality, cross-platform communication and live-calling platform specifically tailored for short-film production. It delivers an authentic, WhatsApp-inspired messaging and calling interface while adding professional filming capabilities: synchronized multi-participant recording, active-speaker spotlighting, a dedicated Director Production Console, private observer monitoring with informed consent, and calibrated network degradation simulation for rehearsed film scenes.

---

## 1. Architecture Overview

```
                      +---------------------------------------+
                      |       SceneCall Backend (Node.js)     |
                      |  - JWT Role Authorization             |
                      |  - WebSocket Signaling & Room Manager |
                      |  - Synchronized Take Recorder Engine  |
                      |  - Production Network Effect Manager  |
                      +-------------------+-------------------+
                                          |
                        +-----------------+-----------------+
                        | WSS Signaling & REST API          |
                        v                                   v
+-----------------------------------+     +-----------------------------------+
|  Client 1 (Director / Host)       |     |  Client 2 (Actor Emma Vance)      |
|  - Authenticated Director Console |     |  - WhatsApp 1-to-1 & Group Calls  |
|  - Slate & Take Synchronization   |     |  - High-res Local MediaRecorder   |
|  - Private Monitoring (Observer)  |<--->|  - Active Speaker Audio Analyser  |
|  - Network Lag Simulation Cues    | WebRTC- Controlled Lag & Jitter Stream  |
+-----------------------------------+     +-----------------------------------+
```

---

## 2. Key Features

### 2.1 WhatsApp-Inspired Visual Fidelity
- **Authentic Theme & Tokens**: Reverse-engineered design tokens (`#111b21` dark background, `#00a884` teal accent, `#005c4b` outgoing message bubbles, `#202c33` incoming bubbles, `#53bdeb` blue read receipts).
- **Conversation List**: Circular contact avatars, unread message badges, last-message previews with delivery ticks, search, and category filter chips (*All*, *Unread*, *Favorites*, *Groups*).
- **Individual & Group Chat**: Authentic WhatsApp doodle wallpaper (`wa-chat-bg`), end-to-end encryption notices, date dividers, and composer bar.
- **One-to-One Calling**: Full-screen remote video, draggable/repositionable rounded picture-in-picture (`rounded-2xl`) self-view, contact duration timer, and floating WhatsApp pill control bar.
- **Group Calling**: Multi-participant responsive grid with dominant active-speaker spotlighting, pulsing border glow, and manual pinning.

### 2.2 Synchronized Multi-Participant Recording System
- **Consensual Recording**: Every actor has explicit recording consent control (`isRecordingConsented`). No recording takes place without participant consent.
- **Synchronized Take Slates**: Director sets Scene #, Take #, Production name, and Notes. When the Director triggers **ACTION • START TAKE**, a synchronized server timestamp is broadcast over WebSocket.
- **Isolated Local Capture**: Consenting actors capture their local camera and microphone via `MediaRecorder` at native resolution (2.5 Mbps VP9/Opus), preserving high-quality isolated source tracks for post-production editing.
- **Take Alignment Manifest**: Upon take completion, tracks are uploaded and registered with start offsets, durations, and a downloadable `manifest.json`.

### 2.3 Director Production Console & Private Monitoring
- **Role-Based Access Control**:
  - `director`: Full access to slate, take recording triggers, network effects, and monitoring.
  - `actor`: Live calling, chat, consent controls, and on-camera participation.
  - `observer`: Authorized production observer mode.
- **Private Director Monitoring**: Allows the Director/Script Supervisor to view and hear live video without appearing as an on-camera participant tile, avoiding distractions during rehearsals while maintaining transparency and consent.
- **Live Actor Meters**: Real-time audio VU meters (0–100%) and network connection indicators.

### 2.4 Controlled Network Effects for Rehearsed Film Scenes
Allows the director to simulate connection degradation for a specific actor during scripted scenes:
- **Calibrated Profiles**:
  - `Off / Normal`: 0 ms latency, 0% packet loss.
  - `Mild`: 150 ms latency, 40 ms jitter, 3% packet loss.
  - `Moderate`: 380 ms latency, 95 ms jitter, 10% packet loss.
  - `Severe`: 850 ms latency, 250 ms jitter, 25% packet loss.
- **Safety**: Dedicated **RESET ALL TO NORMAL** button immediately restores clean media flow.

---

## 3. Technology Stack & Trade-Offs

| Component | Choice | Reason & Trade-Off |
| :--- | :--- | :--- |
| **Frontend UI** | React 18 + Vite + TailwindCSS | Fast development, modular WhatsApp components, instant HMR, responsive across mobile and desktop. |
| **Real-Time Media** | WebRTC + Web Audio API | Low-latency bidirectional audio/video, dominant speaker detection with volume threshold and 1.2s hold time to prevent flickering. |
| **Backend** | Node.js + Express + `ws` | Lightweight, scalable WebSockets for sub-millisecond signaling, take slate synchronization, and file upload API. |
| **Testing** | Vitest | High-speed unit and end-to-end integration tests. |

---

## 4. Local Development & Quickstart

### Prerequisites
- Node.js 18+ (tested on v25.2.1)
- npm 9+

### Installation
```bash
git clone <repo-url>
cd "Whatsapp clone"
npm install
```

### Run Development Servers
```bash
# Starts both the backend API (port 3001) and Vite client (port 3000)
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

To access from a mobile device on the same local network, open:
`http://<YOUR_LAN_IP>:3000` (e.g. `http://192.168.1.4:3000`)

### Run Tests
```bash
npm test
```

### Production Build
```bash
npm run build
```

---

## 5. Security & Privacy Model
1. **Short-Lived JWT Tokens**: Role-scoped session tokens expire in 4 hours.
2. **Explicit Consent**: Recording only captures participants who have active consent toggled.
3. **Transparent Monitoring**: Observer presence is disclosed to all participants.
4. **Isolated Storage**: Recordings are stored in private local directories with checksum validation.
