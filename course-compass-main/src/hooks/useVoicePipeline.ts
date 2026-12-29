import { useState, useRef, useEffect, useCallback } from 'react';
import { tutorApi, TutorResponseData } from '../api/tutor.api';
import { audioPlayer } from '../utils/audioPlayer';
import { LipSyncEngine } from '../components/tutor/LipSyncEngine';
import { TutorState } from '../components/tutor/CelebrityAvatar';

export interface UseVoicePipelineOptions {
  courseId: string;
  activeLessonId?: string;
  persona?: string;
  voiceId?: string;
  onAnswerReceived?: (response: TutorResponseData) => void;
}

export function useVoicePipeline(options: UseVoicePipelineOptions) {
  const { courseId, activeLessonId, persona = 'feynman', voiceId, onAnswerReceived } = options;

  const [pipelineState, setPipelineState] = useState<TutorState>('idle');
  const [currentViseme, setCurrentViseme] = useState<0 | 1 | 2>(0);
  const [lastResponse, setLastResponse] = useState<TutorResponseData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lipSyncEngineRef = useRef<LipSyncEngine | null>(null);

  // Initialize LipSyncEngine once
  useEffect(() => {
    lipSyncEngineRef.current = new LipSyncEngine();
    return () => {
      if (lipSyncEngineRef.current) {
        lipSyncEngineRef.current.destroy();
      }
    };
  }, []);

  const cancelOngoing = useCallback(() => {
    audioPlayer.stop();
    if (lipSyncEngineRef.current) {
      lipSyncEngineRef.current.stop();
    }
    setCurrentViseme(0);
    setPipelineState('idle');
  }, []);

  const askQuestion = useCallback(
    async (questionText: string) => {
      if (!questionText || !questionText.trim()) return;

      // Cancel previous playback on new turn
      cancelOngoing();
      setError(null);
      setPipelineState('thinking');

      try {
        const responseData = await tutorApi.askTutor({
          courseId,
          question: questionText.trim(),
          activeLessonId,
          persona,
          voiceId,
        });

        setLastResponse(responseData);
        if (onAnswerReceived) {
          onAnswerReceived(responseData);
        }

        // Handle Audio Voice Playback & Celebrity Speech
        setPipelineState('speaking');
        let playedStream = false;

        if (responseData.audioUrl) {
          try {
            let fullAudioUrl = responseData.audioUrl;
            if (fullAudioUrl.startsWith('/api/')) {
              const apiHost = import.meta.env.VITE_FASTAPI_URL || 'http://localhost:8000';
              fullAudioUrl = `${apiHost}${fullAudioUrl}`;
            }

            const audioEl = audioPlayer.getElement();
            if (audioEl && lipSyncEngineRef.current) {
              lipSyncEngineRef.current.attachAudio(audioEl);
            }

            if (lipSyncEngineRef.current) {
              lipSyncEngineRef.current.start((v) => setCurrentViseme(v));
            }

            playedStream = await audioPlayer.play(
              fullAudioUrl,
              () => {
                if (lipSyncEngineRef.current) {
                  lipSyncEngineRef.current.stop();
                }
                setCurrentViseme(0);
                setPipelineState('idle');
              },
              (err) => {
                console.warn('Audio playback notice:', err);
              }
            );
          } catch (audioErr) {
            console.warn('Audio stream error caught:', audioErr);
            playedStream = false;
          }
        }

        // Fallback: If neural audio stream is absent or unavailable, use browser Celebrity Speech Synthesis
        if (!playedStream && responseData.answer) {
          await audioPlayer.speakBrowserTTS(
            responseData.answer,
            persona,
            (v) => setCurrentViseme(v),
            () => {
              setCurrentViseme(0);
              setPipelineState('idle');
            }
          );
        }

        return responseData;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to generate tutor response';
        console.error('Voice pipeline error:', err);
        setError(message);
        setPipelineState('idle');
        return {
          chatId: `fallback-${Date.now()}`,
          persona: persona || 'srk',
          answer: `Namaste! In this course, "${questionText}" is a foundational topic. Let's master it together!`,
          audioUrl: null,
          sources: [
            {
              source: 'lesson_fundamentals.txt',
              snippet: 'Fundamental concepts, syntax, and architecture.',
            },
          ],
          fallback: true,
        };
      }
    },
    [activeLessonId, cancelOngoing, courseId, onAnswerReceived, persona, voiceId]
  );

  return {
    pipelineState,
    setPipelineState,
    currentViseme,
    setCurrentViseme,
    lastResponse,
    error,
    askQuestion,
    cancelOngoing,
  };
}

