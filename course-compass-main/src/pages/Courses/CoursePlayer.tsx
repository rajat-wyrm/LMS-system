import { useState, useEffect, useRef } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import {
  ArrowLeft,
  PlayCircle,
  FileText,
  CheckCircle,
  Loader2,
  Lock,
  Award,
  Check,
  Clock,
  RefreshCw,
  Wifi,
  WifiOff,
  Sparkles,
  BookOpen,
  BrainCircuit,
  PenTool,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { courseApi } from "@/api/course.api";
import { tutorApi } from "@/api/tutor.api";
import { useAuth } from "@/store/AuthContext";
import { toast } from "sonner";

import AITutorDock from "@/components/tutor/AITutorDock";

import {
  getSyncQueue,
  saveSyncQueue,
  clearSyncQueue,
  mergeLocalAndServerEnrollment,
} from "@/utils/progressSync";

interface PlayerLesson {
  id: string;
  title: string;
  content?: string;
  videoUrl?: string;
  order: number;
}

interface PlayerCourse {
  id: string;
  title: string;
  description?: string;
  category?: string;
  celebrityTeacher?: string;
  lessons: PlayerLesson[];
}

interface PlayerEnrollment {
  progress?: number;
  status?: string;
  completedLessons?: Array<{ id: string }>;
  lastWatchedLessonId?: string;
  playbackPositions?: Record<string, number>;
  certificateApproved?: boolean;
}

interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

interface PracticeEvalResult {
  score?: number;
  feedback?: string;
  strengths?: string[];
  improvements?: string[];
  [key: string]: unknown;
}

export default function CoursePlayer() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [course, setCourse] = useState<PlayerCourse | null>(null);
  const [enrollment, setEnrollment] = useState<PlayerEnrollment | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isMarkingComplete, setIsMarkingComplete] = useState(false);

  const [activeLessonIndex, setActiveLessonIndex] = useState(0);

  // To check if they are actually enrolled
  const [isEnrolled, setIsEnrolled] = useState(false);

  const [syncStatus, setSyncStatus] = useState<
    "synced" | "syncing" | "offline"
  >(navigator.onLine ? "synced" : "offline");

  const [hasResumed, setHasResumed] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);

  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);

  const [practiceAnswer, setPracticeAnswer] = useState("");
  const [practiceResult, setPracticeResult] = useState<PracticeEvalResult | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [teachRequest, setTeachRequest] = useState<{ id: number; prompt: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"notes" | "quiz" | "practice">("notes");

  useEffect(() => {
    setQuizQuestions([]);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setPracticeAnswer("");
    setPracticeResult(null);
  }, [activeLessonIndex, id]);

  const handleGenerateQuiz = async () => {
    if (!id || isGeneratingQuiz) return;
    setIsGeneratingQuiz(true);
    setQuizSubmitted(false);
    setQuizAnswers({});
    try {
      const topic = activeLesson?.title || course?.title || "Course Fundamentals";
      const quiz = await tutorApi.generateCourseQuiz(id, topic, 3);
      setQuizQuestions(Array.isArray(quiz?.questions) ? quiz.questions : []);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      toast.error(apiErr?.response?.data?.message || "Unable to generate quiz right now.");
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleEvaluatePractice = async () => {
    if (!id || !practiceAnswer.trim() || isEvaluating) return;
    setIsEvaluating(true);
    setPracticeResult(null);
    try {
      const promptQuestion = `Explain the key concepts covered in: ${activeLesson?.title || course?.title || "this lesson"}`;
      const result = await tutorApi.evaluateAssignment(id, promptQuestion, practiceAnswer.trim());
      setPracticeResult(result);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      toast.error(apiErr?.response?.data?.message || "Unable to evaluate your answer right now.");
    } finally {
      setIsEvaluating(false);
    }
  };
  // Sync queue to backend


  // Sync progress with backend

  const syncProgress = async (retryCount = 0) => {
    if (!navigator.onLine || !id) {
      setSyncStatus("offline");
      return;
    }
    const queue = getSyncQueue(id);

    if (
      queue.completedLessonIds.length === 0 &&
      !queue.lastWatchedLessonId &&
      Object.keys(queue.playbackPositions || {}).length === 0
    ) {
      setSyncStatus("synced");
      return;
    }

    setSyncStatus("syncing");


    try {
      const res = await courseApi.syncProgress(id, queue);

      if (res.data.success) {
        const updated = res.data.data;

        setEnrollment((prev: PlayerEnrollment | null) =>
          prev
            ? {
                ...prev,
                progress: updated.progress,
                status: updated.status,
                completedLessons: updated.completedLessons,
                lastWatchedLessonId: updated.lastWatchedLessonId,
                playbackPositions: updated.playbackPositions,
              }
            : null
        );

        clearSyncQueue(id);
        setSyncStatus("synced");
      } else {
        throw new Error("Sync failed");
      }
    } catch (err) {
      console.error("Sync progress failed", err);

      setSyncStatus("offline");

      if (retryCount < 3) {
        const delay = Math.pow(2, retryCount) * 1000;

        setTimeout(() => syncProgress(retryCount + 1), delay);
      }
    }
  };


  // Fetch enrollment

  const fetchEnrollment = async (lessonsCount?: number) => {
    try {
      const res = await courseApi.getEnrollmentByCourse(id!);

      const fetched = res.data.data;

      // Conflict Resolution: merge local unsynced pending changes
      const queue = getSyncQueue(id);

      const count =
        lessonsCount || course?.lessons?.length || 0;

      const merged = mergeLocalAndServerEnrollment(
        fetched,
        queue,
        count
      );


      setEnrollment(merged);

      return merged;
    } catch (e) {
      return null;
    }
  };


  useEffect(() => {
    const fetchData = async () => {
      try {
        const courseRes = await courseApi.getCourseById(id!);

        const c = courseRes.data.data;

        c.lessons = [...(c.lessons || [])].sort(
          (a: PlayerLesson, b: PlayerLesson) => a.order - b.order
        );

        setCourse(c);

        if (user?.role === "admin") {
          setIsEnrolled(true);
        } else {
          const enr = await fetchEnrollment(c.lessons.length);

          setIsEnrolled(!!enr);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };
    if (id) fetchData();
  }, [id, user]);

  // Online/offline listeners

  useEffect(() => {
    const handleOnlineStatus = () => {
      if (navigator.onLine) {
        syncProgress();
      } else {
        setSyncStatus("offline");
      }
    };

    window.addEventListener("online", handleOnlineStatus);
    window.addEventListener("offline", handleOnlineStatus);

    handleOnlineStatus();
    return () => {
      window.removeEventListener("online", handleOnlineStatus);
      window.removeEventListener("offline", handleOnlineStatus);
    };
  }, []);
  // Resume playback on load
  useEffect(() => {
    if (course && enrollment && !hasResumed) {
      const lastId = enrollment.lastWatchedLessonId;

      if (lastId) {
        const idx = course.lessons.findIndex(
          (l: PlayerLesson) => l.id === lastId
        );

        if (idx !== -1) {
          setActiveLessonIndex(idx);
        }
      }

      setHasResumed(true);
    }
  }, [course, enrollment, hasResumed]);

  // Current active lesson
  const activeLesson = course?.lessons?.[activeLessonIndex];

  // Track active lesson change
  useEffect(() => {
    if (activeLesson && enrollment) {
      const queue = getSyncQueue(id);

      queue.lastWatchedLessonId = activeLesson.id;
      queue.lastWatchedAt = new Date().toISOString();

      saveSyncQueue(id, queue);

      setEnrollment((prev: PlayerEnrollment | null) =>
        prev
          ? {
              ...prev,
              lastWatchedLessonId: activeLesson.id,
            }
          : null
      );

      syncProgress();
    }
  }, [activeLessonIndex]);

  // Mark lesson complete
  const handleMarkComplete = async () => {
    if (!enrollment || !activeLesson) return;

    const updatedCompletedLessons = [
      ...(enrollment.completedLessons || []),
    ];

    if (
      !updatedCompletedLessons.some(
        (l: { id: string }) => l.id === activeLesson.id
      )
    ) {
      updatedCompletedLessons.push({
        id: activeLesson.id,
      });
    }

    const totalLessons = course.lessons.length;

    const localProgress =
      totalLessons > 0
        ? Math.round(
            (updatedCompletedLessons.length / totalLessons) * 100
          )
        : 0;

    setEnrollment((prev: PlayerEnrollment | null) =>
      prev
        ? {
            ...prev,
            completedLessons: updatedCompletedLessons,
            progress: Math.min(localProgress, 100),
          }
        : null
    );

    const queue = getSyncQueue(id);

    if (!queue.completedLessonIds.includes(activeLesson.id)) {
      queue.completedLessonIds.push(activeLesson.id);
    }

    saveSyncQueue(id, queue);
    toast.success("Progress saved locally.");

    syncProgress();

    if (activeLessonIndex < course.lessons.length - 1) {
      setActiveLessonIndex((prev) => prev + 1);
    }
  };

  // Track video playback position
  const handleTimeUpdate = () => {
    if (!videoRef.current || !activeLesson) return;

    const currentTime = Math.floor(
      videoRef.current.currentTime
    );

    const queue = getSyncQueue(id);

    const prevPos =
      queue.playbackPositions[activeLesson.id] || 0;

    if (Math.abs(currentTime - prevPos) >= 3) {
      queue.playbackPositions[activeLesson.id] = currentTime;

      saveSyncQueue(id, queue);
      setEnrollment((prev: PlayerEnrollment | null) => {
        if (!prev) return null;

        const positions =
          prev.playbackPositions &&
          typeof prev.playbackPositions === "object"
            ? { ...prev.playbackPositions }
            : {};

        positions[activeLesson.id] = currentTime;

        return {
          ...prev,
          playbackPositions: positions,
        };
      });
      syncProgress();
    }
  };

  // Resume video from saved position
  const handleLoadedMetadata = () => {
    if (!videoRef.current || !activeLesson || !enrollment) {
      return;
    }

    const queue = getSyncQueue(id);

    const localPos =
      queue.playbackPositions[activeLesson.id];

    const dbPositions = enrollment.playbackPositions || {};

    const resumeTime =
      localPos !== undefined
        ? localPos
        : dbPositions[activeLesson.id] || 0;

    if (resumeTime > 0) {
      videoRef.current.currentTime = resumeTime;

      toast.info(
        `Resumed video at ${Math.floor(
          resumeTime / 60
        )}m ${Math.floor(resumeTime % 60)}s`
      );
    }
  };
  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!course) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!isEnrolled) {
    return (
      <div className="container py-20 text-center">
        <Lock className="w-16 h-16 text-muted-foreground mx-auto mb-4 opacity-50" />

        <h2 className="font-display font-bold text-2xl mb-2">
          Access Denied
        </h2>

        <p className="text-muted-foreground mb-6">
          You must be enrolled to view this course's content.
        </p>

        <Link
          to={`/courses/${id}`}
          className="btn-primary inline-flex items-center gap-2"
        >
          View Course Details
        </Link>
      </div>
    );
  }

  const completedLessonIds = new Set(
    enrollment?.completedLessons?.map((l: { id: string }) => l.id) || []
  );

  const isCurrentCompleted = completedLessonIds.has(
    activeLesson?.id
  );

  const isFullyCompleted = enrollment?.progress === 100;

  // Render video according to URL
  const renderVideo = (url?: string) => {
    if (!url) return null;

    if (
      url.toLowerCase().endsWith(".mp4") ||
      url.toLowerCase().endsWith(".webm") ||
      url.toLowerCase().endsWith(".ogg")
    ) {
      return (
        <video
          ref={videoRef}
          controls
          className="w-full h-full bg-black"
          src={url}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
        >
          Your browser does not support the video tag.
        </video>
      );
    }

    let embedUrl = url;

    if (url.includes("youtube.com/watch?v=")) {
      embedUrl = url.replace("watch?v=", "embed/");
    } else if (url.includes("youtu.be/")) {
      embedUrl = url.replace(
        "youtu.be/",
        "youtube.com/embed/"
      );
    }

    return (
      <iframe
        className="w-full h-full bg-black"
        src={embedUrl}
        title="Video Player"
        frameBorder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    );
  };
  return (
    <div className="flex flex-col min-h-screen bg-background border-t border-border">
      {/* Top Bar */}
      <div className="h-16 border-b border-border flex items-center px-6 shrink-0 bg-muted/10">
        <Link
          to="/dashboard"
          className="text-muted-foreground hover:text-foreground transition-colors mr-4"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>

        <div className="h-6 w-px bg-border mx-2 mr-4" />

        <h1 className="font-display font-semibold truncate flex-1">
          {course.title}
        </h1>

        {enrollment && (
          <div className="flex items-center gap-4">
            <div className="text-sm font-medium flex items-center gap-3">
              <span>
                Progress:{" "}
                <span className="text-primary">
                  {enrollment.progress}%
                </span>
              </span>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                  syncStatus === "synced"
                    ? "bg-green-500/10 text-green-500 border-green-500/20"
                    : syncStatus === "syncing"
                    ? "bg-blue-500/10 text-blue-500 border-blue-500/20"
                    : "bg-yellow-500/10 text-yellow-500 border-yellow-500/20"
                }`}
              >
                {syncStatus === "synced" && (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-green-500" />
                    Synced
                  </>
                )}

                {syncStatus === "syncing" && (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-blue-500 animate-spin" />
                    Syncing...
                  </>
                )}

                {syncStatus === "offline" && (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-yellow-500" />
                    Offline (Saved Local)
                  </>
                )}
              </span>
            </div>

            {isFullyCompleted && enrollment.certificateApproved && (
              <Link
                to={`/certificate/${id}`}
                className="btn-primary !py-1.5 !px-3 text-sm flex items-center gap-2"
              >
                <Award className="w-4 h-4" />
                View Certificate
              </Link>
            )}

            {isFullyCompleted && !enrollment.certificateApproved && (
              <div className="bg-muted/50 border border-border text-muted-foreground px-3 py-1.5 rounded-lg text-sm flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Pending Approval
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden lg:h-[calc(100vh-65px)]">
        {/* Left: Main Learning Workspace */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-background">
          <div className="flex-1 overflow-y-auto">
            {/* Cinema Video Stage */}
            <div className="bg-zinc-950/90 border-b border-border/60 px-4 lg:px-8 py-5">
              <div className="w-full max-w-4xl mx-auto aspect-video rounded-xl overflow-hidden border border-white/10 bg-black shadow-2xl flex items-center justify-center">
                {activeLesson?.videoUrl ? (
                  renderVideo(activeLesson.videoUrl)
                ) : (
                  <div className="text-center text-muted-foreground p-8">
                    <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p className="text-sm font-medium">No video available for this lesson.</p>
                    <p className="text-xs mt-1 opacity-70">
                      Read the lesson notes below or ask your AI Tutor.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Lesson Header + Workspace Tabs */}
            <div className="max-w-4xl mx-auto w-full px-5 lg:px-8 py-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
                    <span>Lesson {activeLessonIndex + 1} of {course.lessons.length}</span>
                    {isCurrentCompleted && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-green-500/15 text-green-500 px-2 py-0.5 text-[11px] font-semibold">
                        <Check className="w-3 h-3" /> Completed
                      </span>
                    )}
                  </div>
                  <h2 className="font-display font-bold text-2xl md:text-3xl text-foreground leading-tight">
                    {activeLesson?.order}. {activeLesson?.title || "Welcome"}
                  </h2>
                </div>

                {activeLesson && (
                  <button
                    type="button"
                    onClick={() =>
                      setTeachRequest({
                        id: Date.now(),
                        prompt: `Teach and explain ${activeLesson.title} clearly.`,
                      })
                    }
                    className="btn-primary shrink-0 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl shadow-sm"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Teach This Lesson
                  </button>
                )}
              </div>

              {/* Tab Switcher */}
              <div className="flex flex-wrap gap-2 border-b border-border pb-3">
                {[
                  { id: "notes", label: "Lesson Notes", icon: BookOpen },
                  { id: "quiz", label: "AI Quiz", icon: BrainCircuit },
                  { id: "practice", label: "Practice Lab", icon: PenTool },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id as "notes" | "quiz" | "practice")}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all border ${
                        active
                          ? "bg-primary/15 text-primary border-primary/40 shadow-sm"
                          : "bg-card/40 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {activeTab === "notes" && (
                <div className="rounded-xl border border-border/70 bg-card/40 p-6 space-y-5">
                  {activeLesson?.content ? (
                    <div className="prose prose-invert max-w-none text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
                      {activeLesson.content}
                    </div>
                  ) : (
                    <p className="text-sm italic text-muted-foreground">
                      No additional notes provided for this lesson.
                    </p>
                  )}

                  {Array.isArray(course.outcomes) && course.outcomes.length > 0 && (
                    <div className="pt-4 border-t border-border/50">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                        Course Learning Outcomes
                      </p>
                      <ul className="grid sm:grid-cols-2 gap-2">
                        {course.outcomes.map((outcome: string, oIdx: number) => (
                          <li
                            key={oIdx}
                            className="flex items-start gap-2 text-xs text-muted-foreground bg-background/50 border border-border/50 rounded-lg p-2.5"
                          >
                            <Check className="w-3.5 h-3.5 text-secondary shrink-0 mt-0.5" />
                            <span>{outcome}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "quiz" && (
                <div className="rounded-xl border border-border/70 bg-card/40 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold">Lesson Knowledge Check</h3>
                      <p className="text-xs text-muted-foreground">
                        Course-grounded MCQs for {activeLesson?.title || "this lesson"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateQuiz}
                      disabled={isGeneratingQuiz}
                      className="btn-primary px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
                    >
                      {isGeneratingQuiz ? "Generating..." : quizQuestions.length > 0 ? "Regenerate Quiz" : "Generate Quiz"}
                    </button>
                  </div>

                  {quizQuestions.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4">
                      Click <strong>Generate Quiz</strong> above to test your understanding of this lesson.
                    </p>
                  ) : (
                    <div className="space-y-4 pt-2">
                      {quizQuestions.map((q, qIdx) => {
                        const opts = typeof q.options === "string" ? q.options.split("|") : Array.isArray(q.options) ? q.options : [];
                        return (
                          <div key={q.id || qIdx} className="rounded-lg border border-border/70 bg-background/70 p-4 space-y-2.5">
                            <p className="text-sm font-medium">
                              {qIdx + 1}. {q.question_text}
                            </p>
                            <div className="space-y-1.5">
                              {opts.map((opt: string, oIdx: number) => {
                                const selected = quizAnswers[qIdx] === oIdx;
                                const isCorrect = Number(q.correct_option) === oIdx;
                                let highlight = "border-border hover:border-primary/40";
                                if (quizSubmitted) {
                                  if (isCorrect) highlight = "border-green-500 bg-green-500/10";
                                  else if (selected) highlight = "border-red-500 bg-red-500/10";
                                } else if (selected) {
                                  highlight = "border-primary bg-primary/10";
                                }

                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    disabled={quizSubmitted}
                                    onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                                    className={`w-full text-left text-xs px-3 py-2.5 rounded-md border transition-colors ${highlight}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {quizSubmitted && q.explanation && (
                              <p className="text-xs text-muted-foreground pt-2 border-t border-border/40">
                                {q.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}

                      {!quizSubmitted ? (
                        <button
                          type="button"
                          onClick={() => setQuizSubmitted(true)}
                          className="btn-primary px-5 py-2 rounded-lg text-xs font-semibold"
                        >
                          Check Answers
                        </button>
                      ) : (
                        <p className="text-sm font-semibold text-primary">
                          Score: {quizQuestions.filter((q, idx) => Number(q.correct_option) === quizAnswers[idx]).length} / {quizQuestions.length}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "practice" && (
                <div className="rounded-xl border border-border/70 bg-card/40 p-6 space-y-4">
                  <div>
                    <h3 className="text-base font-bold">Practice Concept Evaluation</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Write a short explanation of &ldquo;{activeLesson?.title || course.title}&rdquo; and receive course-grounded feedback.
                    </p>
                  </div>
                  <textarea
                    value={practiceAnswer}
                    onChange={(e) => setPracticeAnswer(e.target.value)}
                    placeholder="Write your explanation here..."
                    className="w-full min-h-28 p-3.5 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    type="button"
                    onClick={handleEvaluatePractice}
                    disabled={!practiceAnswer.trim() || isEvaluating}
                    className="btn-primary px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
                  >
                    {isEvaluating ? "Evaluating..." : "Evaluate Answer"}
                  </button>
                  {practiceResult && (
                    <div className="mt-2 p-4 rounded-lg border border-primary/30 bg-primary/5 space-y-1.5 text-sm">
                      <p className="font-semibold text-primary">Score: {practiceResult.score ?? 0} / 10</p>
                      <p className="text-xs text-foreground leading-relaxed">{practiceResult.feedback}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Non-overlapping Pinned Footer */}
          {enrollment && activeLesson && (
            <div className="shrink-0 px-6 py-3 bg-card/90 backdrop-blur border-t border-border flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeLessonIndex === 0}
                  onClick={() => setActiveLessonIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" /> Previous
                </button>
                <span className="text-xs text-muted-foreground px-2">
                  Lesson {activeLessonIndex + 1} / {course.lessons.length}
                </span>
                <button
                  type="button"
                  disabled={activeLessonIndex >= course.lessons.length - 1}
                  onClick={() => setActiveLessonIndex((prev) => Math.min(course.lessons.length - 1, prev + 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleMarkComplete}
                disabled={isCurrentCompleted || isMarkingComplete}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold transition-all ${
                  isCurrentCompleted
                    ? "bg-green-500/15 text-green-500 border border-green-500/30 cursor-default"
                    : "btn-primary shadow-sm hover:shadow-md"
                }`}
              >
                {isMarkingComplete ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isCurrentCompleted ? (
                  <Check className="w-4 h-4" />
                ) : null}

                {isCurrentCompleted ? "Completed" : "Mark as Complete"}
              </button>
            </div>
          )}
        </div>

        {/* Right: Clean Sidebar Syllabus */}
        <div className="w-full lg:w-[340px] border-t lg:border-t-0 lg:border-l border-border bg-card/20 flex flex-col shrink-0 h-full overflow-hidden">
          <div className="p-4 border-b border-border shrink-0 bg-primary/5 flex items-center gap-3">
            <img
              src={`https://ui-avatars.com/api/?name=${encodeURIComponent(
                course.celebrityTeacher || course?.instructor?.name || "AI Tutor"
              )}&background=8B5CF6&color=fff&bold=true`}
              alt={course.celebrityTeacher || course?.instructor?.name || "Instructor"}
              className="w-10 h-10 rounded-full object-cover border-2 border-secondary shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-secondary uppercase tracking-wider">
                Course Mentor
              </p>
              <p className="text-sm font-semibold truncate text-foreground">
                {course.celebrityTeacher || course?.instructor?.name || "AI Course Tutor"}
              </p>
            </div>
          </div>

          <div className="px-4 py-3.5 border-b border-border shrink-0 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-sm">Course Content</h3>
              <p className="text-xs text-muted-foreground">
                {completedLessonIds.size} of {course.lessons.length} completed
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 pb-24 space-y-1.5">
            {course.lessons.length === 0 ? (
              <div className="text-center p-6 text-sm text-muted-foreground">
                No lessons available yet.
              </div>
            ) : (
              course.lessons.map((lesson: PlayerLesson, i: number) => {
                const isActive = activeLessonIndex === i;
                const isCompleted = completedLessonIds.has(lesson.id);
                return (
                  <button
                    key={lesson.id}
                    onClick={() => setActiveLessonIndex(i)}
                    className={`w-full flex items-start gap-3 p-3 rounded-lg text-left transition-colors ${
                      isActive
                        ? "bg-primary/10 border border-primary/30"
                        : "hover:bg-muted/40 border border-transparent"
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {isCompleted ? (
                        <CheckCircle className="w-4 h-4 text-green-500" />
                      ) : isActive ? (
                        <PlayCircle className="w-4 h-4 text-primary" />
                      ) : (
                        <CheckCircle className="w-4 h-4 text-muted-foreground/30" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-medium leading-tight mb-1 ${
                          isActive
                            ? "text-primary"
                            : isCompleted
                            ? "text-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        {lesson.order}. {lesson.title}
                      </p>

                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {lesson.videoUrl ? "Video" : "Article"}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
        <AITutorDock
          courseId={course.id}
          courseTitle={course.title}
          celebrityTeacher={course.celebrityTeacher}
          activeLessonTitle={activeLesson?.title}
          teachRequest={teachRequest}
        />
      </div>
    </div>
  );
}