# SceneCall: Cross-Platform Film-Production Messenger, Video Calling, and Recording Platform

**SceneCall** is a production-quality, cross-platform communication and live-calling platform built natively for **Windows Desktop**, **Android (phones & tablets)**, and **iOS (iPhones & iPads)**.

It delivers an authentic, WhatsApp-inspired messaging and calling interface while adding professional filmmaking capabilities: synchronized multi-participant recording, active-speaker spotlighting, an authenticated Director Production Console, private observer monitoring with informed consent, and calibrated network degradation simulation for rehearsed film scenes.

---

## 1. Native Platform Implementations

### 1.1 Windows Desktop App (Electron)
- **Engine**: Electron 34 with Chromium runtime and Node integration.
- **Packaging**: Portable and NSIS standalone Windows executable (`.exe`).
- **Features**: Native window frame, custom min/max/close, window resizing, audio/video device selection, system microphone and camera hardware permissions (`setPermissionRequestHandler`).
- **Run command**: `npm run desktop`
- **Build command**: `npm run desktop:build` (emits to `dist-electron/`)

### 1.2 Android Native App (Android Studio / APK)
- **Engine**: Capacitor 7 Android runtime with native WebRTC support.
- **Project Location**: `android/`
- **Manifest Permissions (`AndroidManifest.xml`)**:
  - `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`
  - `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`
  - `BLUETOOTH`, `BLUETOOTH_CONNECT`
  - `WAKE_LOCK`
  - Front and rear hardware camera features
- **Run in Android Studio**: `npm run mobile:open:android`
- **Build APK via CLI**: `npm run mobile:build:android`

### 1.3 iOS Native App (Xcode / iPhones & iPads)
- **Engine**: Capacitor 7 iOS runtime with native WebRTC and Safari engine.
- **Project Location**: `ios/App`
- **Permissions (`Info.plist`)**:
  - `NSCameraUsageDescription`: *"SceneCall requires camera access for one-to-one and group video calls, and rehearsal recordings."*
  - `NSMicrophoneUsageDescription`: *"SceneCall requires microphone access for audio and video calls, audio analysis, and take recording."*
  - `NSBluetoothAlwaysUsageDescription`: *"SceneCall uses Bluetooth to connect to external wireless film headsets and production lavaliers."*
  - `UIBackgroundModes`: `audio`, `voip`
- **Open in Xcode**: `npm run mobile:open:ios`

---

## 2. Architecture Overview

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
|  - Windows / Android / iOS        |     |  - Windows / Android / iOS        |
|  - Authenticated Director Console |     |  - WhatsApp 1-to-1 & Group Calls  |
|  - Slate & Take Synchronization   |     |  - High-res Local MediaRecorder   |
|  - Private Monitoring (Observer)  |<--->|  - Active Speaker Audio Analyser  |
|  - Network Lag Simulation Cues    | WebRTC- Controlled Lag & Jitter Stream  |
+-----------------------------------+     +-----------------------------------+
```

---

## 3. Key Features

### 3.1 WhatsApp-Inspired Visual Fidelity
- **Authentic Theme & Tokens**: Reverse-engineered design tokens (`#111b21` dark background, `#00a884` teal accent, `#005c4b` outgoing message bubbles, `#202c33` incoming bubbles, `#53bdeb` blue read receipts).
- **Conversation List**: Circular contact avatars, unread message badges, last-message previews with delivery ticks, search, and category filter chips (*All*, *Unread*, *Favorites*, *Groups*).
- **Individual & Group Chat**: Authentic WhatsApp doodle wallpaper (`wa-chat-bg`), end-to-end encryption notices, date dividers, and composer bar.
- **One-to-One Calling**: Full-screen remote video, draggable/repositionable picture-in-picture (`rounded-2xl` with shadow) self-view, contact duration timer, and floating WhatsApp pill control bar.
- **Group Calling**: Multi-participant responsive grid with dominant active-speaker spotlighting, pulsing border glow, and manual pinning.

### 3.2 Synchronized Multi-Participant Recording System
- **Consensual Recording**: Every actor has explicit recording consent control (`isRecordingConsented`). No recording takes place without participant consent.
- **Synchronized Take Slates**: Director sets Scene #, Take #, Production name, and Notes. When the Director triggers **ACTION • START TAKE**, a synchronized server timestamp is broadcast over WebSocket.
- **Isolated Local Capture**: Consenting actors capture their local camera and microphone via `MediaRecorder` at native resolution (2.5 Mbps VP9/Opus), preserving high-quality isolated source tracks for post-production editing.
- **Take Alignment Manifest**: Upon take completion, tracks are uploaded and registered with start offsets, durations, and a downloadable `manifest.json`.

### 3.3 Director Production Console & Private Monitoring
- **Role-Based Access Control**:
  - `director`: Full access to slate, take recording triggers, network effects, and monitoring.
  - `actor`: Live calling, chat, consent controls, and on-camera participation.
  - `observer`: Authorized production observer mode.
- **Private Director Monitoring**: Allows the Director/Script Supervisor to view and hear live video without appearing as an on-camera participant tile, avoiding distractions during rehearsals while maintaining transparency and consent.
- **Live Actor Meters**: Real-time audio VU meters (0–100%) and network connection indicators.

### 3.4 Controlled Network Effects for Rehearsed Film Scenes
Allows the director to simulate connection degradation for a specific actor during scripted scenes:
- **Calibrated Profiles**:
  - `Off / Normal`: 0 ms latency, 0% packet loss.
  - `Mild`: 150 ms latency, 40 ms jitter, 3% packet loss.
  - `Moderate`: 380 ms latency, 95 ms jitter, 10% packet loss.
  - `Severe`: 850 ms latency, 250 ms jitter, 25% packet loss.
- **Safety**: Dedicated **RESET ALL TO NORMAL** button immediately restores clean media flow.

---

## 4. Local Development & Quickstart

### Prerequisites
- Node.js 18+ (tested on v25.2.1)
- npm 9+
- For Android: Android Studio or Android SDK with JDK 21
- For iOS: macOS with Xcode

### Installation
```bash
git clone <repo-url>
cd "Whatsapp clone"
npm install
```

### Run Commands
```bash
# 1. Start full-stack local server (Web + Backend API)
npm run dev

# 2. Launch Windows Desktop Application (Electron)
npm run desktop

# 3. Build Windows Desktop Portable / Executable
npm run desktop:build

# 4. Sync web bundle to Android and iOS projects
npm run mobile:sync

# 5. Open Android project in Android Studio
npm run mobile:open:android

# 6. Open iOS project in Xcode
npm run mobile:open:ios

# 7. Run Unit and Integration Tests
npm test
```
