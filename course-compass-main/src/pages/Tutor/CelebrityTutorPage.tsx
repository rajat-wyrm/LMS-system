import React, { useState, useRef, useEffect } from "react";
import { Sparkles, Send, BookOpen, Volume2, VolumeX, RefreshCw, MessageSquare, ChevronDown, ChevronUp, ArrowRight, Lightbulb } from "lucide-react";
import { CelebrityAvatar } from "@/components/tutor/CelebrityAvatar";
import { MicButton } from "@/components/tutor/MicButton";
import { useSTT } from "@/hooks/useSTT";
import { useVoicePipeline } from "@/hooks/useVoicePipeline";
import { TutorSource } from "@/api/tutor.api";
import { DEMO_COURSES } from "@/data/demoCourses";
import { audioPlayer } from "@/utils/audioPlayer";

interface Message {
  id: string;
  role: "student" | "tutor";
  text: string;
  audioUrl?: string | null;
  sources?: TutorSource[];
  timestamp: string;
}

const getWelcomeMessage = (p: string, course: (typeof DEMO_COURSES)[number]): Message => {
  const isSalman = p === "salman";
  return {
    id: `welcome-${p}-${course.id}`,
    role: "tutor",
    text: isSalman
      ? "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Bhaijaan yahan hai aapko HTML5, CSS3 aur Node.js sikhane ke liye. Koi bhi sawaal pucho, ek baar jo maine commitment kar di, toh web development master ho ke rahegi!"
      : "Namaste mere dost! Main hoon aapka Celebrity AI Tutor Shah Rukh Khan. JavaScript aur React.js ke masterclass me aapka dil se swagat hai. Pucho apna koi bhi sawaal, mil kar seekhenge. Picture abhi baaki hai mere dost!",
    audioUrl: isSalman ? "/audio/celebrity/salman_welcome.mp3" : "/audio/celebrity/srk_welcome.mp3",
    timestamp: "Just now",
  };
};

export default function CelebrityTutorPage() {
  const [selectedCourseIndex, setSelectedCourseIndex] = useState(0);
  const [persona, setPersona] = useState<string>("srk");
  const [inputText, setInputText] = useState("");
  const [expandedSourceId, setExpandedSourceId] = useState<string | null>(null);

  const currentCourse = DEMO_COURSES[selectedCourseIndex] || DEMO_COURSES[0];

  const [messages, setMessages] = useState<Message[]>([
    getWelcomeMessage(persona, currentCourse)
  ]);

  // Synchronize initial welcome message when persona or course changes
  useEffect(() => {
    const course = DEMO_COURSES[selectedCourseIndex] || DEMO_COURSES[0];
    setMessages([getWelcomeMessage(persona, course)]);
  }, [persona, selectedCourseIndex]);

  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Align course isolation with teacher persona
  const effectiveCourseId =
    persona === 'salman' ? 'course_webdev_fullstack_node' : currentCourse.id;

  // Voice Pipeline Manager
  const { pipelineState, setPipelineState, currentViseme, setCurrentViseme, askQuestion, cancelOngoing } = useVoicePipeline({
    courseId: effectiveCourseId,
    activeLessonId: currentCourse.lessons[0]?.id,
    persona,
  });

  const handlePlayVoice = async (msg: Message) => {
    cancelOngoing();
    setPipelineState("speaking");

    let played = false;
    if (msg.audioUrl) {
      let url = msg.audioUrl;
      if (url.startsWith("/api/")) {
        const apiHost = import.meta.env.VITE_FASTAPI_URL || "http://localhost:8000";
        url = `${apiHost}${url}`;
      }

      const lipTimer = setInterval(() => {
        setCurrentViseme((prev) => (prev === 0 ? 1 : prev === 1 ? 2 : 0));
      }, 130);

      played = await audioPlayer.play(
        url,
        () => {
          clearInterval(lipTimer);
          setCurrentViseme(0);
          setPipelineState("idle");
        },
        (err) => {
          clearInterval(lipTimer);
          setCurrentViseme(0);
          console.warn("Audio play err:", err);
        }
      );

      if (!played) {
        clearInterval(lipTimer);
        setCurrentViseme(0);
      }
    }

    if (!played && msg.text) {
      setPipelineState("speaking");
      await audioPlayer.speakBrowserTTS(
        msg.text,
        persona,
        (v) => setCurrentViseme(v),
        () => {
          setCurrentViseme(0);
          setPipelineState("idle");
        }
      );
    }
  };

  // Speech-To-Text hook
  const { isListening, transcript, isSupported, error: sttError, startListening, stopListening } = useSTT({
    onFinalTranscript: (text) => {
      handleSend(text);
    },
  });

  // Keep input text synced with live transcript
  useEffect(() => {
    if (transcript) {
      setInputText(transcript);
    }
  }, [transcript]);

  // Sync pipeline state with STT listening state
  useEffect(() => {
    if (isListening && pipelineState === "idle") {
      setPipelineState("listening");
    } else if (!isListening && pipelineState === "listening") {
      setPipelineState("idle");
    }
  }, [isListening, pipelineState, setPipelineState]);

  const handleSend = async (questionText?: string) => {
    const q = (questionText || inputText).trim();
    if (!q) return;

    // Add student message to chat stream
    const studentMsg: Message = {
      id: `student-${Date.now()}`,
      role: "student",
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, studentMsg]);
    setInputText("");

    try {
      const tutorResponse = await askQuestion(q);
      if (tutorResponse && tutorResponse.answer) {
        const tutorMsg: Message = {
          id: tutorResponse.chatId || `tutor-${Date.now()}`,
          role: "tutor",
          text: tutorResponse.answer,
          audioUrl: tutorResponse.audioUrl,
          sources: tutorResponse.sources,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
        setMessages((prev) => [...prev, tutorMsg]);
      }
    } catch (err: unknown) {
      console.warn("Celebrity tutor ask notice:", err);
      const isSalman = persona === "salman";
      const errorMsg: Message = {
        id: `err-${Date.now()}`,
        role: "tutor",
        text: isSalman
          ? "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Yeh web dev ka blockbuster topic hai. Sawaal dobara pucho ya code run karke dekho!"
          : "Namaste! Dil se samjho mere dost: web development consistency se aati hai. Keep asking and keep coding, picture abhi baaki hai!",
        audioUrl: isSalman ? "/audio/celebrity/salman_welcome.mp3" : "/audio/celebrity/srk_welcome.mp3",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    }
  };

  const handleSuggestedPrompt = (prompt: string) => {
    setInputText(prompt);
    handleSend(prompt);
  };

  const samplePrompts = persona === "srk" ? [
    "What is the difference between let, const, and var in JavaScript?",
    "How does the React Virtual DOM optimize rendering?",
    "What are React Hooks and why do we use useState?",
    "How do Single Page Applications handle client-side routing?",
  ] : [
    "What are semantic HTML5 tags and why are they good for SEO?",
    "How do Flexbox and CSS Grid differ in modern web layouts?",
    "How does the Node.js event-driven architecture handle concurrent I/O?",
    "What is Express.js middleware and how does routing work?",
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-gradient-to-b from-background via-card/40 to-background flex flex-col py-6 px-4 md:px-8">
      {/* Top Banner */}
      <div className="max-w-6xl w-full mx-auto mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5 animate-pulse text-amber-400" />
            Bollywood Celebrity AI Web Dev Tutor
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground">
            Celebrity <span className="text-gradient">AI Tutor</span>
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            Learn HTML5, CSS3, JavaScript, React.js & Node.js with Shah Rukh Khan & Salman Khan.
          </p>
        </div>

        {/* Course & Persona Selectors */}
        {/* Celebrity Persona & Course Selector */}
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-muted/60 border border-border text-xs shadow-inner">
          <button
            onClick={() => {
              setPersona("srk");
              setSelectedCourseIndex(0);
            }}
            className={`px-4 py-2 rounded-xl font-semibold transition-all flex items-center gap-2 ${
              persona === "srk"
                ? "bg-rose-600 text-white shadow-md scale-102"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-rose-300 animate-pulse"></span>
            <span>Shah Rukh Khan</span>
            <span className="text-[10px] bg-rose-900/40 px-1.5 py-0.5 rounded-md font-mono">React & JS</span>
          </button>
          <button
            onClick={() => {
              setPersona("salman");
              setSelectedCourseIndex(1);
            }}
            className={`px-4 py-2 rounded-xl font-semibold transition-all flex items-center gap-2 ${
              persona === "salman"
                ? "bg-sky-600 text-white shadow-md scale-102"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-sky-300 animate-pulse"></span>
            <span>Salman Khan</span>
            <span className="text-[10px] bg-sky-900/40 px-1.5 py-0.5 rounded-md font-mono">HTML, CSS & Node</span>
          </button>
        </div>
      </div>

      {/* Main Stage Grid */}
      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
        {/* Left: Avatar Presentation Stage */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="glass-card rounded-2xl p-6 flex flex-col items-center justify-center text-center border border-border/80 shadow-xl relative overflow-hidden bg-gradient-to-b from-card/80 to-muted/20">
            {/* Persona Tag */}
            <div className="absolute top-4 left-4 flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-background/80 border border-border text-foreground/80">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-ping"></span>
              <span>{persona === "srk" ? "Shah Rukh Khan (SRK)" : "Salman Khan (Bhaijaan)"}</span>
            </div>

            {/* Speaking Status Pill */}
            <div className="absolute top-4 right-4">
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                pipelineState === "speaking" ? "bg-amber-500/20 text-amber-400 border-amber-500/40 animate-pulse" :
                pipelineState === "listening" ? "bg-red-500/20 text-red-400 border-red-500/40 animate-pulse" :
                pipelineState === "thinking" ? "bg-blue-500/20 text-blue-400 border-blue-500/40" :
                "bg-muted/40 text-muted-foreground border-border"
              }`}>
                {pipelineState}
              </span>
            </div>

            {/* Large Avatar Render */}
            <div className="my-6 transform hover:scale-105 transition-transform duration-300">
              <CelebrityAvatar
                state={pipelineState}
                viseme={currentViseme}
                persona={persona}
                size="lg"
              />
            </div>

            {/* Interruption bar when speaking */}
            {pipelineState === "speaking" && (
              <button
                onClick={cancelOngoing}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-destructive/10 text-destructive border border-destructive/30 hover:bg-destructive/20 text-xs font-semibold transition-all mb-2 animate-bounce"
              >
                <VolumeX className="w-4 h-4" />
                Stop Speaking
              </button>
            )}

            <p className="text-xs text-muted-foreground max-w-xs mt-2">
              {persona === "srk"
                ? "King Khan teaching Modern JavaScript & React with cinematic passion, wit, and intuitive storytelling."
                : "Bhaijaan teaching HTML5, CSS3 & Node.js with direct, punchy, high-impact guidance."}
            </p>
          </div>

          {/* Quick Prompts Box */}
          <div className="glass-card rounded-2xl p-4 border border-border">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-3">
              <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
              Suggested Web Dev Questions (Click to Ask)
            </div>
            <div className="flex flex-col gap-2">
              {samplePrompts.map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => handleSuggestedPrompt(prompt)}
                  className="text-left text-xs p-2.5 rounded-xl bg-muted/40 hover:bg-primary/10 hover:border-primary/30 border border-border/50 text-foreground transition-all flex items-center justify-between group"
                >
                  <span className="truncate pr-2">{prompt}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 group-hover:text-primary transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Interactive Conversation Dock */}
        <div className="lg:col-span-7 glass-card rounded-2xl border border-border/80 flex flex-col h-[650px] shadow-xl overflow-hidden bg-card/60">
          {/* Chat Header */}
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between bg-muted/20">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" />
              <span className="text-xs font-semibold text-foreground truncate max-w-[320px]">
                {currentCourse.title}
              </span>
            </div>
            <button
              onClick={() => {
                setMessages([
                  {
                    id: `reset-${Date.now()}`,
                    role: "tutor",
                    text: `Conversation cleared. Ready for your next question about ${currentCourse.title}!`,
                    timestamp: "Just now",
                  },
                ]);
              }}
              className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
              title="Reset conversation"
            >
              <RefreshCw className="w-3 h-3" /> Clear Chat
            </button>
          </div>

          {/* Chat Messages Stream */}
          <div ref={chatScrollRef} className="flex-1 p-5 overflow-y-auto space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "student" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                    msg.role === "student"
                      ? "bg-primary text-primary-foreground rounded-br-xs"
                      : "bg-muted/70 text-foreground border border-border/70 rounded-bl-xs"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {/* Celebrity Voice Listen / Replay Action Button */}
                  {msg.role === "tutor" && (
                    <div className="mt-3 pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handlePlayVoice(msg)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-primary/10 hover:bg-primary/25 text-primary border border-primary/30 transition-all shadow-sm active:scale-95 group"
                        title="Listen to Celebrity Voice"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-primary group-hover:scale-110 transition-transform" />
                        <span>Listen to {persona === "srk" ? "Shah Rukh Khan" : "Salman Khan"}</span>
                      </button>
                      <span className="text-[10px] text-muted-foreground/80 italic hidden sm:inline">Neural voice</span>
                    </div>
                  )}

                  {/* Grounded Source Citations */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-border/50 space-y-1.5">
                      <span className="text-[10px] font-bold text-primary uppercase tracking-wider flex items-center gap-1">
                        <BookOpen className="w-3 h-3" /> Course Citations ({msg.sources.length})
                      </span>
                      {msg.sources.map((src, sIdx) => {
                        const isExpanded = expandedSourceId === `${msg.id}-${sIdx}`;
                        return (
                          <div
                            key={sIdx}
                            className="bg-background/80 rounded-lg p-2 border border-border/60 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => setExpandedSourceId(isExpanded ? null : `${msg.id}-${sIdx}`)}
                              className="w-full flex items-center justify-between text-left font-medium text-foreground/90 hover:text-primary transition-colors"
                            >
                              <span className="truncate pr-2 font-mono text-[11px]">
                                📄 {src.source} (Lesson p.{src.page})
                              </span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                            {isExpanded && (
                              <p className="mt-2 text-[11px] text-muted-foreground italic bg-muted/30 p-2 rounded border-l-2 border-primary">
                                "{src.snippet}"
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <span className="text-[10px] text-muted-foreground mt-1 px-1">
                  {msg.timestamp}
                </span>
              </div>
            ))}

            {pipelineState === "thinking" && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/30 p-3 rounded-xl border border-border/40 w-fit animate-pulse">
                <Sparkles className="w-4 h-4 text-primary animate-spin" />
                <span>{persona === "srk" ? "Shah Rukh Khan is explaining with passion..." : "Salman Khan is formulating answer..."}</span>
              </div>
            )}

            <div />
          </div>

          {/* Chat Input Bar */}
          <div className="p-4 border-t border-border bg-background/80">
            {sttError && (
              <div className="text-[11px] text-destructive bg-destructive/10 px-3 py-1.5 rounded-lg mb-2">
                Microphone Notice: {sttError}. Please type your question below.
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-center gap-2"
            >
              <MicButton
                isListening={isListening}
                isSupported={isSupported}
                onClick={isListening ? stopListening : startListening}
              />

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={isListening ? "Listening... Speak your question..." : `Ask ${persona === "srk" ? "Shah Rukh Khan" : "Salman Khan"} a web dev question...`}
                disabled={pipelineState === "thinking"}
                className="flex-1 bg-muted/40 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-muted-foreground/60"
              />

              <button
                type="submit"
                disabled={!inputText.trim() || pipelineState === "thinking"}
                className="p-2.5 rounded-xl bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                title="Send Question"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
