import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import multer from 'multer';
import { SignalingServer } from './signaling.js';
import { generateToken, verifyToken } from './auth.js';
import { recordingService } from './recordingService.js';
import { roomManager } from './roomManager.js';
import { networkEffectManager, NETWORK_PRESETS } from './networkEffects.js';
import { UserRole } from '../shared/types.js';

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const signalingServer = new SignalingServer();

wss.on('connection', (ws) => {
  signalingServer.handleConnection(ws);
});

app.use(cors());
app.use(express.json());

// Set up storage for uploaded take tracks
const uploadDir = path.resolve(process.cwd(), 'recordings');
const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const takeId = String(req.params.takeId);
    const dest = path.join(uploadDir, takeId);
    fs.mkdirSync(dest, { recursive: true });
    cb(null, dest);
  },
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});
const upload = multer({ storage });

// API Routes
// 1. Authentication / Session Token Issuance
app.post('/api/auth/token', (req, res) => {
  const { userId, name, role, roomId, isObserver } = req.body;
  if (!userId || !name || !role) {
    return res.status(400).json({ error: 'Missing userId, name, or role' });
  }

  const token = generateToken({
    userId,
    name,
    role: role as UserRole,
    roomId,
    isObserver: Boolean(isObserver)
  });

  res.json({ token, role, userId, name });
});

// 2. Room State
app.get('/api/rooms/:roomId', (req, res) => {
  const room = roomManager.getRoom(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  const participants = roomManager.getParticipants(req.params.roomId, true);
  res.json({ room, participants });
});

// 3. Recording Management
app.get('/api/recordings', (_req, res) => {
  const sessions = recordingService.getAllSessions();
  res.json({ sessions });
});

app.get('/api/recordings/:takeId', (req, res) => {
  const session = recordingService.getActiveSession(req.params.takeId) || 
    recordingService.getAllSessions().find(s => s.takeId === req.params.takeId);
  if (!session) {
    return res.status(404).json({ error: 'Take session not found' });
  }
  res.json({ session });
});

// Upload individual participant take track
app.post('/api/recordings/:takeId/upload', upload.single('media'), (req, res) => {
  const takeId = String(req.params.takeId);
  const { participantId, offsetMs } = req.body;
  const file = req.file;

  if (!file || !participantId) {
    return res.status(400).json({ error: 'Missing file or participantId' });
  }

  const success = recordingService.registerUploadedTrack(
    takeId,
    participantId,
    file.path,
    file.size,
    file.mimetype,
    Number(offsetMs) || 0
  );

  if (!success) {
    return res.status(404).json({ error: 'Could not attach track to session' });
  }

  res.json({ success: true, path: file.path, size: file.size });
});

// Quick recording save & attachment download (works reliably in Android WebView & iOS Safari)
const quickRecDir = path.join(uploadDir, 'quick');
const quickStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(quickRecDir, { recursive: true });
    cb(null, quickRecDir);
  },
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  }
});
const quickUpload = multer({ storage: quickStorage });

app.post('/api/recordings/quick', quickUpload.single('media'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No media file uploaded' });
  }
  const filename = req.file.filename;
  res.json({
    ok: true,
    filename,
    downloadPath: `/api/recordings/download/${encodeURIComponent(filename)}`
  });
});

app.get('/api/recordings/download/:filename', (req, res) => {
  const safeName = path.basename(String(req.params.filename));
  const fullPath = path.join(quickRecDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Recording not found' });
  }
  res.download(fullPath, safeName);
});

// Serve recorded media files
app.use('/api/recordings/media', express.static(uploadDir));

// 4. Network Effect Presets
app.get('/api/network-effects/presets', (_req, res) => {
  res.json({ presets: NETWORK_PRESETS });
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'scenecall', timestamp: Date.now() });
});

// Production Client Static Serving (serve dist/ whenever built)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) {
      return next();
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`[SceneCall Server] Running on http://0.0.0.0:${PORT}`);
});
