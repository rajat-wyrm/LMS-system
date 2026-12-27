
import API from "./client";

export interface TutorResponse {
  answer: string;
  sources?: string[];
  courseId: string;
  notebookId?: string;
  chatId: string;
}

export const tutorApi = {
  async askQuestion(
    courseId: string,
    question: string,
    chatId?: string
  ): Promise<TutorResponse> {
    const response = await API.post("/v1/tutor/ask", {
      courseId,
      question,
      ...(chatId ? { chatId } : {}),
    });

    return response.data.data ?? response.data;
  },
};
