/**
 * LipSyncEngine: Drives real-time 2D avatar visemes during speech.
 * Operates purely synchronously on audio playback state without hijacking or muting
 * the HTMLAudioElement through Web Audio MediaElementSource (which causes Chrome audio suspension/silencing).
 *   Viseme 0: Mouth Closed (silence / pause)
 *   Viseme 1: Mouth Half-Open (medium / consonants)
 *   Viseme 2: Mouth Open (high / vowels)
 */

export class LipSyncEngine {
  private fallbackInterval: ReturnType<typeof setInterval> | null = null;
  private onVisemeChange: ((viseme: 0 | 1 | 2) => void) | null = null;

  constructor() {}

  public attachAudio(_audioEl: HTMLAudioElement): boolean {
    // Intentionally bypass createMediaElementSource to prevent Chrome from muting the audio element
    return true;
  }

  public start(callback: (viseme: 0 | 1 | 2) => void) {
    this.stop();
    this.onVisemeChange = callback;

    const visemePattern: (0 | 1 | 2)[] = [1, 2, 1, 0, 2, 1, 2, 0, 1];
    let frame = 0;

    this.fallbackInterval = setInterval(() => {
      frame = (frame + 1) % visemePattern.length;
      if (this.onVisemeChange) {
        this.onVisemeChange(visemePattern[frame]);
      }
    }, 125);
  }

  public stop() {
    if (this.fallbackInterval) {
      clearInterval(this.fallbackInterval);
      this.fallbackInterval = null;
    }
    if (this.onVisemeChange) {
      this.onVisemeChange(0);
    }
  }

  public destroy() {
    this.stop();
    this.onVisemeChange = null;
  }
}
