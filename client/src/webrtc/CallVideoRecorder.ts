export type VideoQualityPreset = '1080p' | '720p' | '480p' | 'auto';

export interface VideoRecordingSettings {
  quality: VideoQualityPreset;
  width: number;
  height: number;
  fps: number;
  bitrate: number; // in bps
  mimeType: string;
}

export const VIDEO_QUALITY_PRESETS: Record<VideoQualityPreset, VideoRecordingSettings> = {
  '1080p': {
    quality: '1080p',
    width: 1920,
    height: 1080,
    fps: 30,
    bitrate: 5_000_000, // 5.0 Mbps Crisp Cinematic Full HD
    mimeType: 'video/webm;codecs=vp9,opus'
  },
  '720p': {
    quality: '720p',
    width: 1280,
    height: 720,
    fps: 30,
    bitrate: 2_500_000, // 2.5 Mbps Balanced Studio HD
    mimeType: 'video/webm;codecs=vp8,opus'
  },
  '480p': {
    quality: '480p',
    width: 854,
    height: 480,
    fps: 30,
    bitrate: 1_000_000, // 1.0 Mbps Low-Bandwidth / Storage Saver
    mimeType: 'video/webm;codecs=vp8,opus'
  },
  'auto': {
    quality: 'auto',
    width: 1280,
    height: 720,
    fps: 30,
    bitrate: 2_500_000,
    mimeType: 'video/webm;codecs=vp9,opus'
  }
};

export class CallVideoRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isRecording: boolean = false;
  private startTime: number = 0;
  private settings: VideoRecordingSettings;

  constructor(quality: VideoQualityPreset = '720p') {
    this.settings = VIDEO_QUALITY_PRESETS[quality] || VIDEO_QUALITY_PRESETS['720p'];
  }

  public setQuality(quality: VideoQualityPreset) {
    if (!this.isRecording) {
      this.settings = VIDEO_QUALITY_PRESETS[quality];
    }
  }

  public getSettings(): VideoRecordingSettings {
    return this.settings;
  }

  /**
   * Starts high-quality video and synchronized audio recording.
   * Can record local camera stream or composited canvas / remote stream.
   */
  public startRecording(stream: MediaStream): boolean {
    this.recordedChunks = [];
    this.startTime = Date.now();

    // Determine supported MIME type
    let chosenMime = this.settings.mimeType;
    if (!MediaRecorder.isTypeSupported(chosenMime)) {
      if (MediaRecorder.isTypeSupported('video/mp4')) {
        chosenMime = 'video/mp4';
      } else if (MediaRecorder.isTypeSupported('video/webm')) {
        chosenMime = 'video/webm';
      }
    }

    try {
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: chosenMime,
        videoBitsPerSecond: this.settings.bitrate
      });

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };

      this.mediaRecorder.start(1000); // 1-second chunks for stream reliability
      this.isRecording = true;
      return true;
    } catch (err) {
      console.error('Failed to start video recording:', err);
      return false;
    }
  }

  public stopRecording(): Promise<{ blob: Blob; url: string; durationMs: number; filename: string }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        return reject(new Error('Recorder is not active'));
      }

      this.mediaRecorder.onstop = () => {
        const mime = this.mediaRecorder?.mimeType || 'video/webm';
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(this.recordedChunks, { type: mime });
        const url = URL.createObjectURL(blob);
        const durationMs = Date.now() - this.startTime;
        const filename = `scenecall-${this.settings.quality}-${Date.now()}.${ext}`;

        this.isRecording = false;
        resolve({ blob, url, durationMs, filename });
      };

      this.mediaRecorder.stop();
    });
  }

  public getIsRecording(): boolean {
    return this.isRecording;
  }
}
