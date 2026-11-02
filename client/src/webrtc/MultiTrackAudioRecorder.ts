export interface AudioMixOptions {
  sampleRate?: number;
  echoCancellation?: boolean;
  noiseSuppression?: boolean;
  autoGainControl?: boolean;
  audioBitsPerSecond?: number;
}

export class MultiTrackAudioRecorder {
  private audioContext: AudioContext | null = null;
  private destinationNode: MediaStreamAudioDestinationNode | null = null;
  private localSourceNode: MediaStreamAudioSourceNode | null = null;
  private remoteSourceNodes: Map<string, MediaStreamAudioSourceNode> = new Map();
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isRecording: boolean = false;
  private startTime: number = 0;

  constructor(private options: AudioMixOptions = {}) {}

  /**
   * Initializes the Web Audio mixing graph.
   * Feeds both local microphone and remote incoming participant streams
   * into a single clean audio bus without creating an echo loop.
   */
  public initializeMixer(localAudioStream: MediaStream, remoteAudioStreams: Map<string, MediaStream>): MediaStream {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    this.audioContext = new AudioCtx({
      sampleRate: this.options.sampleRate || 48000 // Studio standard 48 kHz
    });

    // Create a destination node that outputs the mixed stream to the recorder
    this.destinationNode = this.audioContext.createMediaStreamDestination();

    // 1. Route local microphone into the mix
    if (localAudioStream.getAudioTracks().length > 0) {
      this.localSourceNode = this.audioContext.createMediaStreamSource(localAudioStream);
      
      // Optional: Add studio dynamics / clean high-pass filter for vocal clarity
      const highPass = this.audioContext.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = 80; // Cut low rumble below 80 Hz

      this.localSourceNode.connect(highPass);
      highPass.connect(this.destinationNode);
    }

    // 2. Route all remote callers' audio into the mix
    for (const [id, stream] of remoteAudioStreams.entries()) {
      this.addRemoteStream(id, stream);
    }

    return this.destinationNode.stream;
  }

  public addRemoteStream(participantId: string, stream: MediaStream) {
    if (!this.audioContext || !this.destinationNode || stream.getAudioTracks().length === 0) return;

    // Disconnect old node if exists
    this.removeRemoteStream(participantId);

    const remoteSource = this.audioContext.createMediaStreamSource(stream);
    remoteSource.connect(this.destinationNode);
    this.remoteSourceNodes.set(participantId, remoteSource);
  }

  public removeRemoteStream(participantId: string) {
    const existing = this.remoteSourceNodes.get(participantId);
    if (existing) {
      try {
        existing.disconnect();
      } catch (e) {
        // Ignored
      }
      this.remoteSourceNodes.delete(participantId);
    }
  }

  /**
   * Starts high-fidelity Opus recording of the mixed audio conversation.
   * Opus at 128 kbps (or 192 kbps) provides pristine broadcast-grade dialogue capture.
   */
  public startRecording(): boolean {
    if (!this.destinationNode) {
      console.error('Audio mixer not initialized');
      return false;
    }

    this.recordedChunks = [];
    this.startTime = Date.now();

    const mixedAudioStream = this.destinationNode.stream;

    // Pick best available high-fidelity audio MIME type
    const mimeTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4'
    ];

    let selectedMime = '';
    for (const mime of mimeTypes) {
      if (MediaRecorder.isTypeSupported(mime)) {
        selectedMime = mime;
        break;
      }
    }

    try {
      this.mediaRecorder = new MediaRecorder(mixedAudioStream, {
        mimeType: selectedMime || undefined,
        audioBitsPerSecond: this.options.audioBitsPerSecond || 192000 // 192 kbps studio Opus
      });

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };

      this.mediaRecorder.start(1000); // 1-second chunks for low memory footprint
      this.isRecording = true;
      return true;
    } catch (err) {
      console.error('Failed to start audio recorder:', err);
      return false;
    }
  }

  /**
   * Stops recording and returns the audio Blob, duration, and download URL.
   */
  public async stopRecording(): Promise<{ blob: Blob; url: string; durationMs: number }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        return reject(new Error('Recorder is not active'));
      }

      this.mediaRecorder.onstop = () => {
        const mimeType = this.mediaRecorder?.mimeType || 'audio/webm';
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const durationMs = Date.now() - this.startTime;

        this.isRecording = false;
        resolve({ blob, url, durationMs });
      };

      this.mediaRecorder.stop();
    });
  }

  public getRecordingState(): boolean {
    return this.isRecording;
  }

  public cleanup() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    for (const node of this.remoteSourceNodes.values()) {
      node.disconnect();
    }
    this.remoteSourceNodes.clear();

    if (this.localSourceNode) {
      this.localSourceNode.disconnect();
    }
    if (this.audioContext) {
      this.audioContext.close();
    }
  }
}
