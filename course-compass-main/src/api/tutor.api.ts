import API from "./client";
import { DEMO_COURSES } from "@/data/demoCourses";

export interface TutorSource {
  source: string;
  document?: string;
  page?: number;
  snippet?: string;
}

export interface TutorResponseData {
  chatId?: string;
  persona?: string;
  answer: string;
  citations: string[];
  audioUrl?: string | null;
  sources?: TutorSource[];
  fallback?: boolean;
}

export interface TutorAskParams {
  courseId: string;
  question: string;
  activeLessonId?: string;
  persona?: string;
  chatId?: string;
  voiceId?: string;
}

const getFastApiBaseUrl = () =>
  (import.meta.env.VITE_FASTAPI_URL || "http://localhost:8000")
    .replace(/\/+$/, "");

function inferPersonaFromCourse(
  courseId: string,
  explicitPersona?: string
): string {
  if (explicitPersona) return explicitPersona;

  const course = DEMO_COURSES.find((c) => c.id === courseId);
  const teacher = (course?.celebrityTeacher || "").toLowerCase();

  if (teacher.includes("salman")) return "salman";
  if (teacher.includes("shah") || teacher.includes("srk")) return "srk";
  if (teacher.includes("feynman")) return "feynman";
  if (teacher.includes("lovelace") || teacher.includes("ada")) {
    return "lovelace";
  }

  return "default";
}

function normalizeSources(rawSources: unknown): TutorSource[] {
  if (!Array.isArray(rawSources)) return [];

  return rawSources.map((src: any) => {
    if (typeof src === "string") {
      return { source: src, page: 1 };
    }

    const name = src?.source || src?.document || "Course Materials";

    return {
      source: name,
      document: src?.document || name,
      page: src?.page ?? 1,
      snippet: src?.snippet,
    };
  });
}

function sourcesToCitations(sources: TutorSource[]): string[] {
  if (sources.length === 0) return [];

  const seen = new Set<string>();
  const citations: string[] = [];

  for (const s of sources) {
    const label = s.page
      ? `${s.source} (p.${s.page})`
      : s.source;

    if (!seen.has(label)) {
      seen.add(label);
      citations.push(label);
    }
  }

  return citations;
}

export async function synthesizeTutorSpeech(
  text: string,
  persona = "default",
  voiceId?: string
): Promise<string | null> {
  if (
    !text ||
    !text.trim() ||
    text.trim() === "Not found in the uploaded documents."
  ) {
    return null;
  }

  try {
    const baseUrl = getFastApiBaseUrl();

    const res = await fetch(`${baseUrl}/api/tts/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: text.trim().slice(0, 1200),
        persona,
        voice_id: voiceId || null,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) return null;

    const data = await res.json();

    if (data?.audio_url) {
      return data.audio_url.startsWith("http")
        ? data.audio_url
        : `${baseUrl}${data.audio_url}`;
    }
  } catch {
    // Browser SpeechSynthesis handles offline fallback.
  }

  return null;
}

export const tutorApi = {
  async askTutor(
    params: TutorAskParams
  ): Promise<TutorResponseData> {
    const persona = inferPersonaFromCourse(
      params.courseId,
      params.persona
    );

    try {
      const res = await API.post("/v1/tutor/ask", {
        courseId: params.courseId,
        question: params.question,
        ...(params.chatId ? { chatId: params.chatId } : {}),
      });

      const payload = res.data?.data || res.data;

      const answer =
        payload?.answer ||
        "Not found in the uploaded documents.";

      const sources = normalizeSources(payload?.sources);
      const citations = sourcesToCitations(sources);

      const audioUrl =
        payload?.audioUrl ||
        (await synthesizeTutorSpeech(
          answer,
          persona,
          params.voiceId
        ));

      return {
        chatId: payload?.chatId || params.chatId,
        persona,
        answer,
        citations:
          citations.length > 0
            ? citations
            : ["Course Materials"],
        sources,
        audioUrl,
        fallback: false,
      };
    } catch {
      try {
        const baseUrl = getFastApiBaseUrl();

        const directRes = await fetch(
          `${baseUrl}/api/tutor/generate`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              notebookId: params.courseId,
              question: params.question,
              persona,
              chatId: params.chatId || null,
              voiceId: params.voiceId || null,
            }),
            signal: AbortSignal.timeout(15000),
          }
        );

        if (directRes.ok) {
          const data = await directRes.json();

          const answer =
            data?.answer ||
            "Not found in the uploaded documents.";

          const sources = normalizeSources(data?.sources);
          const citations = sourcesToCitations(sources);

          const rawAudio = data?.audioUrl || null;

          const audioUrl =
            rawAudio && rawAudio.startsWith("/api/")
              ? `${baseUrl}${rawAudio}`
              : rawAudio ||
                (await synthesizeTutorSpeech(
                  answer,
                  persona,
                  params.voiceId
                ));

          return {
            chatId: data?.chatId || params.chatId,
            persona,
            answer,
            citations:
              citations.length > 0
                ? citations
                : ["Course Materials"],
            sources,
            audioUrl,
            fallback: false,
          };
        }
      } catch {
        // Continue to local curriculum fallback.
      }

      const course = DEMO_COURSES.find(
        (c) => c.id === params.courseId
      );

      const q = params.question.toLowerCase();

      const matchedLesson = course?.lessons.find(
        (l) =>
          q.split(/\s+/).some(
            (word) =>
              word.length > 3 &&
              l.title.toLowerCase().includes(word)
          ) ||
          q.split(/\s+/).some(
            (word) =>
              word.length > 3 &&
              l.content.toLowerCase().includes(word)
          )
      );

      if (matchedLesson) {
        const audioUrl = await synthesizeTutorSpeech(
          matchedLesson.content,
          persona,
          params.voiceId
        );

        return {
          chatId:
            params.chatId || `local-${Date.now()}`,
          persona,
          answer: matchedLesson.content,
          citations: [
            `${matchedLesson.title} (Lesson ${matchedLesson.order})`,
          ],
          sources: [
            {
              source: matchedLesson.title,
              page: matchedLesson.order,
              snippet: matchedLesson.content,
            },
          ],
          audioUrl,
          fallback: true,
        };
      }

      return {
        chatId: params.chatId || `local-${Date.now()}`,
        persona,
        answer: "Not found in the uploaded documents.",
        citations: [],
        sources: [],
        audioUrl: null,
        fallback: true,
      };
    }
  },

  async askQuestion(
    question: string,
    options?: {
      courseId?: string;
      chatId?: string;
      persona?: string;
    }
  ): Promise<TutorResponseData> {
    if (options?.courseId) {
      return tutorApi.askTutor({
        courseId: options.courseId,
        question,
        chatId: options.chatId,
        persona: options.persona,
      });
    }

    return {
      answer: `Mock response for: ${question}`,
      citations: ["Lesson Content"],
      sources: [
        {
          source: "Lesson Content",
          page: 1,
        },
      ],
      audioUrl: null,
      fallback: true,
    };
  },

  async generateCourseQuiz(
    courseId: string,
    topic: string,
    numQuestions = 3
  ) {
    const res = await API.post(
      `/v1/tutor/courses/${encodeURIComponent(courseId)}/quiz`,
      {
        topic,
        numQuestions,
      }
    );

    return res.data?.data || res.data;
  },

  async evaluateAssignment(
    courseId: string,
    question: string,
    studentAnswer: string
  ) {
    const res = await API.post(
      `/v1/tutor/courses/${encodeURIComponent(courseId)}/evaluate`,
      {
        question,
        studentAnswer,
      }
    );

    return res.data?.data || res.data;
  },
};