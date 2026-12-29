/**
 * AudioPlayer utility: Manages single-track HTML5 Audio playback with instant cancel-on-interrupt.
 * Configured specifically to bypass CORS restrictions on local assets and unblock Chrome speech synthesis.
 */

class AudioPlayerManager {
  private audioElement: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private visemeTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.initAudioElement();
    }
  }

  private initAudioElement(): HTMLAudioElement {
    if (!this.audioElement) {
      this.audioElement = new Audio();
      this.audioElement.preload = 'auto';
      this.audioElement.volume = 1.0;
      this.audioElement.muted = false;
      // Note: Do NOT set crossOrigin = 'anonymous' as it triggers CORS blocks on local/Vite static assets
    }
    return this.audioElement;
  }

  public getElement(): HTMLAudioElement | null {
    return this.audioElement || this.initAudioElement();
  }

  /**
   * Stops and flushes currently playing audio track or speech utterance immediately.
   */
  public stop(): void {
    if (this.audioElement) {
      try {
        this.audioElement.pause();
        this.audioElement.removeAttribute('src');
        this.audioElement.load();
      } catch (e) {
        // Safe catch
      }
      this.audioElement = null;
    }
    this.currentUrl = null;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {
        // Safe catch
      }
    }
    this.activeUtterance = null;
    if (this.visemeTimer) {
      clearInterval(this.visemeTimer);
      this.visemeTimer = null;
    }
  }

  /**
   * Speaks text using browser SpeechSynthesis with celebrity voice profiling and viseme animation.
   */
  public async speakBrowserTTS(
    text: string,
    persona: string = 'srk',
    onViseme?: (v: 0 | 1 | 2) => void,
    onEnded?: () => void
  ): Promise<boolean> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onEnded) onEnded();
      return false;
    }

    // Cancel prior speech without clearing audio element
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Safe catch
    }

    // Resume speech synthesis in Chrome if suspended
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // Safe catch
    }

    // Clean text of markdown, asterisks, brackets for natural speech
    const cleanText = text
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#_*~•]/g, '')
      .replace(/<[^>]*>/g, '')
      .trim();

    if (!cleanText) {
      if (onEnded) onEnded();
      return false;
    }

    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      this.activeUtterance = utterance;

      const p = (persona || '').toLowerCase();
      const isSalman = p === 'salman' || p.includes('salman') || p.includes('bhai');

      utterance.volume = 1.0;
      utterance.lang = 'hi-IN';

      if (isSalman) {
        utterance.pitch = 0.78;
        utterance.rate = 0.92;
      } else {
        utterance.pitch = 1.04;
        utterance.rate = 0.95;
      }

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const preferredVoice =
          voices.find((v) => v.lang === 'hi-IN' || v.lang === 'hi_IN') ||
          voices.find((v) => v.lang.startsWith('hi')) ||
          voices.find((v) => v.lang === 'en-IN' || v.lang === 'en_IN') ||
          voices.find((v) => v.name.toLowerCase().includes('hindi') || v.name.toLowerCase().includes('madhur') || v.name.toLowerCase().includes('salman') || v.name.toLowerCase().includes('india') || v.name.toLowerCase().includes('swara') || v.name.toLowerCase().includes('kalpana')) ||
          voices.find((v) => v.lang.startsWith('en'));

        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }
      }

      // Drive lip sync visemes while speech is active
      const visemeSequence: (0 | 1 | 2)[] = [1, 2, 1, 0, 2, 1, 0, 1];
      let frame = 0;

      utterance.onstart = () => {
        if (onViseme) {
          this.visemeTimer = setInterval(() => {
            frame = (frame + 1) % visemeSequence.length;
            onViseme(visemeSequence[frame]);
          }, 140);
        }
      };

      utterance.onboundary = (event: SpeechSynthesisEvent) => {
        if (onViseme) {
          if (event.name === 'word') {
            const charIndex = event.charIndex || 0;
            const word = cleanText.slice(charIndex).split(/\s+/)[0] || '';
            const isWideVowel = /[aeiouAEIOU]/.test(word);
            const targetViseme: 0 | 1 | 2 = word.length > 5 || isWideVowel ? 2 : 1;
            onViseme(targetViseme);
            setTimeout(() => {
              if (this.activeUtterance) onViseme(0);
            }, 90);
          } else {
            onViseme(Math.random() > 0.5 ? 2 : 1);
          }
        }
      };

      const cleanup = () => {
        if (this.visemeTimer) {
          clearInterval(this.visemeTimer);
          this.visemeTimer = null;
        }
        if (onViseme) onViseme(0);
        this.activeUtterance = null;
      };

      utterance.onend = () => {
        cleanup();
        if (onEnded) onEnded();
        resolve(true);
      };

      utterance.onerror = (err) => {
        console.warn('SpeechSynthesis notice:', err);
        cleanup();
        if (onEnded) onEnded();
        resolve(false);
      };

      try {
        window.speechSynthesis.speak(utterance);
        // Workaround for Chrome speech synthesis getting paused after 15s
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch (e) {
        cleanup();
        if (onEnded) onEnded();
        resolve(false);
      }
    });
  }

  /**
   * Plays an audio stream from URL. Interrupts previous track if active.
   */
  public async play(url: string, onEnded?: () => void, onError?: (err: unknown) => void): Promise<boolean> {
    if (!url) {
      if (onEnded) onEnded();
      return false;
    }

    this.stop();
    this.currentUrl = url;

    return new Promise((resolve) => {
      const audio = new Audio();
      this.audioElement = audio;
      audio.preload = 'auto';
      audio.volume = 1.0;
      audio.muted = false;

      audio.onended = () => {
        this.currentUrl = null;
        this.audioElement = null;
        if (onEnded) onEnded();
      };

      audio.onerror = (e) => {
        console.warn('Audio playback error on URL:', url, e);
        this.currentUrl = null;
        this.audioElement = null;
        if (onError) onError(e);
        resolve(false);
      };

      audio.src = url;

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            resolve(true);
          })
          .catch((playErr) => {
            console.warn('Audio play notice (e.g. autoplay restriction):', playErr?.message);
            this.currentUrl = null;
            this.audioElement = null;
            if (onError) onError(playErr);
            resolve(false);
          });
      } else {
        resolve(true);
      }
    });
  }

  public isPlaying(): boolean {
    return !!(this.audioElement && !this.audioElement.paused && !this.audioElement.ended && this.audioElement.currentTime > 0);
  }
}

export const audioPlayer = new AudioPlayerManager();
