import { useState, useRef, useEffect, type FormEvent } from "react";
import { MessageCircle, X, Send, Loader2, Volume2, VolumeX, Sparkles, BookOpen } from "lucide-react";
import CelebrityAvatar, { TutorState } from "./CelebrityAvatar";
import { MicButton } from "./MicButton";
import { LipSyncEngine } from "./LipSyncEngine";
import { useSTT } from "@/hooks/useSTT";
import { tutorApi, TutorSource } from "@/api/tutor.api";
import { audioPlayer } from "@/utils/audioPlayer";

interface Message {
  role: "user" | "assistant";
  text: string;
  citations?: string[];
  sources?: TutorSource[];
  audioUrl?: string | null;
}

interface AITutorDockProps {
  courseId?: string;
  courseTitle?: string;
  celebrityTeacher?: string;
  activeLessonTitle?: string;
  teachRequest?: { id: number; prompt: string } | null;
}

function resolvePersona(teacher?: string, courseId?: string): string {
  const t = (teacher || "").toLowerCase();
  if (t.includes("salman")) return "salman";
  if (t.includes("shah") || t.includes("srk")) return "srk";
  if (t.includes("feynman")) return "feynman";
  if (t.includes("lovelace") || t.includes("ada")) return "lovelace";
  if (courseId?.includes("node")) return "salman";
  if (courseId?.includes("react")) return "srk";
  return "default";
}

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
      <code
        key={idx}
        className="mx-0.5 rounded bg-background/80 border border-border/60 px-1.5 py-0.5 font-mono text-[11.5px] text-secondary"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

function FormattedTutorMessage({ text }: { text: string }) {
  const lines = text.split("\n");
  if (lines.length === 1 && !text.includes("`")) {
    return <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{text}</p>;
  }

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith("• ") || trimmed.startsWith("- ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
              <span className="text-foreground/90">{renderInlineCode(trimmed.slice(2))}</span>
            </div>
          );
        }
        if (idx === 0 && lines.length > 1 && trimmed.endsWith(":")) {
          return (
            <p key={idx} className="text-xs font-semibold uppercase tracking-wide text-primary">
              {trimmed.slice(0, -1)}
            </p>
          );
        }
        return (
          <p key={idx} className="text-foreground">
            {renderInlineCode(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

export default function AITutorDock({
  courseId,
  courseTitle,
  celebrityTeacher,
  activeLessonTitle,
  teachRequest,
}: AITutorDockProps = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [chatId, setChatId] = useState<string | undefined>(undefined);
  const [tutorState, setTutorState] = useState<TutorState>("idle");
  const [viseme, setViseme] = useState<0 | 1 | 2>(0);

  const lipSyncRef = useRef<LipSyncEngine | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const persona = resolvePersona(celebrityTeacher, courseId);
  const displayName = celebrityTeacher || "AI Tutor";

  const submitQuestionRef = useRef<(rawQuestion: string) => Promise<void>>(async () => {});
  const lastTeachIdRef = useRef<number | null>(null);

  useEffect(() => {
    lipSyncRef.current = new LipSyncEngine();
    return () => {
      audioPlayer.stop();
      lipSyncRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    if (teachRequest && teachRequest.id !== lastTeachIdRef.current && teachRequest.prompt) {
      lastTeachIdRef.current = teachRequest.id;
      setIsOpen(true);
      void submitQuestionRef.current(teachRequest.prompt);
    }
  }, [teachRequest]);

  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      text: courseTitle
        ? `Hi! I am ${displayName}. Ask me anything about "${courseTitle}".`
        : "Hi! I am your AI Tutor. Ask me anything about this lesson.",
      citations: ["Lesson Content"],
    },
  ]);

  useEffect(() => {
    setChatId(undefined);
    setMessages([
      {
        role: "assistant",
        text: courseTitle
          ? `Hi! I am ${displayName}. Ask me anything about "${courseTitle}".`
          : "Hi! I am your AI Tutor. Ask me anything about this lesson.",
        citations: ["Lesson Content"],
      },
    ]);
  }, [courseId, courseTitle, displayName]);

  useEffect(() => {
    if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === "function") {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading]);

  const handleNewConversation = () => {
    stopVoice();
    setChatId(undefined);
    setMessage("");
    setMessages([{ role: "assistant", text: "Hi! I am your AI Tutor. What would you like to learn?" }]);
  };

  const stopVoice = () => {
    audioPlayer.stop();
    lipSyncRef.current?.stop();
    setViseme(0);
    setTutorState("idle");
  };

  const speakResponse = async (text: string, audioUrl?: string | null) => {
    if (!text) return;
    stopVoice();
    setTutorState("speaking");

    let played = false;
    if (audioUrl) {
      lipSyncRef.current?.start((v) => setViseme(v));
      played = await audioPlayer.play(
        audioUrl,
        () => {
          lipSyncRef.current?.stop();
          setViseme(0);
          setTutorState("idle");
        },
        () => {
          lipSyncRef.current?.stop();
          setViseme(0);
        }
      );
    }

    if (!played) {
      const ok = await audioPlayer.speakBrowserTTS(
        text,
        persona,
        (v) => setViseme(v),
        () => {
          setViseme(0);
          setTutorState("idle");
        }
      );
      if (!ok) {
        setViseme(0);
        setTutorState("idle");
      }
    }
  };

  const submitQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isLoading) return;

    stopVoice();
    setMessages((previous) => [...previous, { role: "user", text: question }]);
    setMessage("");
    setIsLoading(true);
    setTutorState("thinking");

    try {
      const response = courseId
        ? await tutorApi.askQuestion(question, { courseId, chatId, persona })
        : await tutorApi.askQuestion(question);

      if (response.chatId) {
        setChatId(response.chatId);
      }

      const citations =
        response.citations && response.citations.length > 0
          ? response.citations
          : response.sources?.map((s) => (s.page ? `${s.source} (p.${s.page})` : s.source));

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: response.answer,
          citations,
          sources: response.sources,
          audioUrl: response.audioUrl,
        },
      ]);

      setIsLoading(false);

      if (courseId && response.answer) {
        void speakResponse(response.answer, response.audioUrl);
      } else {
        setTutorState("idle");
      }
    } catch {
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text:
            "Sorry, I couldn't get an answer. Please try again. Your previous messages are safe.",
        },
      ]);
      setIsLoading(false);
      setTutorState("idle");
    }
  };

  submitQuestionRef.current = submitQuestion;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await submitQuestion(message);
  };

  const { isListening, isSupported, error: sttError, startListening, stopListening } = useSTT({
    onFinalTranscript: (transcript) => {
      if (transcript && transcript.trim()) {
        void submitQuestion(transcript);
      }
    },
  });

  useEffect(() => {
    if (isListening) {
      setTutorState("listening");
    } else if (tutorState === "listening") {
      setTutorState("idle");
    }
  }, [isListening, tutorState]);

  const handleMicToggle = () => {
    if (isListening) {
      stopListening();
    } else {
      stopVoice();
      startListening();
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {isOpen && (
        <div className="mb-3 flex h-[570px] w-[420px] sm:w-[440px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-primary/25 bg-card/95 backdrop-blur-xl shadow-[0_24px_70px_-15px_rgba(0,0,0,0.75)]">
          <div className="flex items-center justify-between border-b border-border/60 bg-gradient-to-r from-primary/15 via-secondary/10 to-transparent px-4 py-3">
            <CelebrityAvatar name={displayName} state={tutorState} viseme={viseme} persona={persona} />

            <div className="flex items-center gap-1.5">
              <button type="button" title="New conversation" aria-label="New conversation" disabled={isLoading} onClick={handleNewConversation} className="rounded-lg px-2 py-1 text-sm hover:bg-muted/60">New conversation</button>
              {tutorState === "speaking" && (
                <button
                  type="button"
                  onClick={stopVoice}
                  aria-label="Stop speaking"
                  className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/20"
                  title="Stop voice"
                >
                  <VolumeX size={14} />
                  <span>Mute</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopVoice();
                  setIsOpen(false);
                }}
                aria-label="Close AI Tutor"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {sttError && (
            <div className="border-b border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-400">
              {sttError}
            </div>
          )}

          <div
            className="flex-1 space-y-4 overflow-y-auto p-4 bg-background/40"
            aria-live="polite"
          >
            {messages.map((msg, index) => (
              <div
                key={index}
                className={`rounded-2xl px-4 py-3 shadow-sm ${
                  msg.role === "user"
                    ? "ml-auto max-w-[85%] bg-gradient-to-br from-primary to-primary/85 text-primary-foreground rounded-br-sm"
                    : "max-w-[94%] border border-border/70 bg-card/90 text-foreground rounded-bl-sm"
                }`}
              >
                <FormattedTutorMessage text={msg.text} />

                {msg.role === "assistant" && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-border/40">
                    <button
                      type="button"
                      onClick={() => void speakResponse(msg.text, msg.audioUrl)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/20 transition-colors"
                    >
                      <Volume2 size={12} />
                      <span>Listen</span>
                    </button>
                  </div>
                )}

                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-2.5 border-t border-border/40 pt-2">
                    <p className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <BookOpen size={11} />
                      <span>Sources</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.citations.map((citation, citationIndex) => (
                        <span
                          key={citationIndex}
                          className="inline-block rounded-md border border-border/60 bg-background/80 px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {citation}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-border/60 bg-card/80 px-3.5 py-2 text-xs text-muted-foreground">
                <Loader2 size={14} className="animate-spin text-primary" />
                Your tutor is thinking...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {courseId && (
            <div className="flex flex-wrap gap-1.5 border-t border-border/60 bg-muted/20 px-3.5 py-2">
              {[
                {
                  label: "Teach this lesson",
                  prompt: activeLessonTitle
                    ? `Teach and explain ${activeLessonTitle} clearly.`
                    : `Teach and summarize ${courseTitle || "this course"} clearly.`,
                },
                {
                  label: "Key takeaways",
                  prompt: activeLessonTitle
                    ? `Summarize the key takeaways of ${activeLessonTitle}.`
                    : "Summarize the key takeaways of this course.",
                },
                {
                  label: "Real example",
                  prompt: activeLessonTitle
                    ? `Give a practical example of ${activeLessonTitle}.`
                    : "Give a practical example from this course.",
                },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void submitQuestion(chip.prompt)}
                  className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/20 disabled:opacity-50 transition-colors"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-border/60 bg-card/90 p-3">
            <MicButton
              isListening={isListening}
              isSupported={isSupported}
              disabled={isLoading}
              onClick={handleMicToggle}
            />

            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={isListening ? "Listening..." : "Ask a question about this lesson..."}
              aria-label="Ask your tutor"
              className="min-w-0 flex-1 rounded-xl border border-border/80 bg-background/80 px-3.5 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
            />

            <button
              aria-label="Send message"
              type="submit"
              disabled={!message.trim() || isLoading}
              className="rounded-xl bg-primary p-2.5 text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50 transition-colors"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open AI Tutor"
          className="flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-secondary px-4 py-3 text-xs font-semibold text-white shadow-[0_12px_30px_-8px_rgba(139,92,246,0.65)] transition-transform hover:scale-105"
        >
          <Sparkles size={16} />
          <span>AI Tutor</span>
          <MessageCircle size={16} />
        </button>
      )}
    </div>
  );
}
