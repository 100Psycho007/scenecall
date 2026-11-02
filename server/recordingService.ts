import fs from 'fs';
import path from 'path';
import { RecordingSession, SlateMetadata, UserRole } from '../shared/types.js';

const RECORDINGS_DIR = path.resolve(process.cwd(), 'recordings');

// Ensure recordings folder exists
if (!fs.existsSync(RECORDINGS_DIR)) {
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
}

export class RecordingService {
  private activeSessions: Map<string, RecordingSession> = new Map();
  private completedSessions: Map<string, RecordingSession> = new Map();

  startTake(
    roomId: string,
    slate: SlateMetadata,
    participants: { id: string; name: string; role: UserRole; isConsented: boolean }[]
  ): RecordingSession {
    const takeId = `take-${Date.now()}-${slate.scene}-T${slate.take}`;
    const startTime = Date.now();

    // Create session only with consenting participants
    const tracks = participants
      .filter(p => p.isConsented)
      .map(p => ({
        participantId: p.id,
        participantName: p.name,
        role: p.role,
        startOffsetMs: 0
      }));

    const session: RecordingSession = {
      takeId,
      slate,
      startTime,
      isActive: true,
      tracks
    };

    this.activeSessions.set(takeId, session);

    // Write initial session manifest to disk
    const sessionDir = path.join(RECORDINGS_DIR, takeId);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }
    fs.writeFileSync(
      path.join(sessionDir, 'manifest.json'),
      JSON.stringify(session, null, 2)
    );

    return session;
  }

  stopTake(takeId: string): RecordingSession | undefined {
    const session = this.activeSessions.get(takeId);
    if (!session) return undefined;

    session.isActive = false;
    session.endTime = Date.now();
    const duration = session.endTime - session.startTime;

    for (const track of session.tracks) {
      if (track.durationMs === undefined) {
        track.durationMs = duration;
      }
    }

    this.activeSessions.delete(takeId);
    this.completedSessions.set(takeId, session);

    // Save final manifest
    const sessionDir = path.join(RECORDINGS_DIR, takeId);
    fs.writeFileSync(
      path.join(sessionDir, 'manifest.json'),
      JSON.stringify(session, null, 2)
    );

    return session;
  }

  getActiveSession(takeId: string): RecordingSession | undefined {
    return this.activeSessions.get(takeId);
  }

  getAllSessions(): RecordingSession[] {
    return [
      ...Array.from(this.activeSessions.values()),
      ...Array.from(this.completedSessions.values())
    ];
  }

  registerUploadedTrack(
    takeId: string,
    participantId: string,
    filePath: string,
    fileSize: number,
    mimeType: string,
    offsetMs: number
  ): boolean {
    const session = this.activeSessions.get(takeId) || this.completedSessions.get(takeId);
    if (!session) return false;

    const track = session.tracks.find(t => t.participantId === participantId);
    if (track) {
      track.url = `/api/recordings/${takeId}/${path.basename(filePath)}`;
      track.fileSize = fileSize;
      track.mimeType = mimeType;
      track.startOffsetMs = offsetMs;

      // Update disk manifest
      const sessionDir = path.join(RECORDINGS_DIR, takeId);
      fs.writeFileSync(
        path.join(sessionDir, 'manifest.json'),
        JSON.stringify(session, null, 2)
      );
      return true;
    }
    return false;
  }
}

export const recordingService = new RecordingService();
