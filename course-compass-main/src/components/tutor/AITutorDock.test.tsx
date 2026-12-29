import AITutorDock from "./AITutorDock";
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";

import { tutorApi } from "@/api/tutor.api";

vi.mock("@/api/tutor.api", () => ({
  tutorApi: {
    askQuestion: vi.fn(),
  },
}));

describe("AITutorDock", () => {
  const askQuestionMock = vi.mocked(
    tutorApi.askQuestion
  );

  beforeEach(() => {
    vi.clearAllMocks();
    askQuestionMock.mockReset();

    askQuestionMock.mockResolvedValue({
      answer: "This is a mock tutor response.",
      chatId: "test-chat-id",
      courseId: "test-course-id",
    });
  });

  const openTutor = () => {
    fireEvent.click(
      screen.getByRole("button", {
        name: "Open AI Tutor",
      })
    );
  };

  const sendQuestion = (question: string) => {
    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Ask your tutor",
      }),
      {
        target: { value: question },
      }
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Send message",
      })
    );
  };

  it("opens and displays the welcome message", () => {
    render(
      <AITutorDock courseId="test-course-id" />
    );

    openTutor();

    expect(
      screen.getByText(/Hi! I am your AI Tutor/i)
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Your learning assistant/i)
    ).toBeInTheDocument();
  });

  it("sends a question and displays the tutor response", async () => {
    render(
      <AITutorDock courseId="test-course-id" />
    );

    openTutor();

    sendQuestion("What is this lesson about?");

    expect(
      await screen.findByText(
        "This is a mock tutor response."
      )
    ).toBeInTheDocument();

    expect(
      tutorApi.askQuestion
    ).toHaveBeenCalledWith(
      "What is this lesson about?",
      expect.objectContaining({
        courseId: "test-course-id",
        chatId: undefined,
        persona: "default",
      })
    );
  });

  it("maintains the same conversation for follow-up questions", async () => {
    askQuestionMock
      .mockResolvedValueOnce({
        answer: "React is a JavaScript library.",
        chatId: "conversation-123",
        courseId: "test-course-id",
      })
      .mockResolvedValueOnce({
        answer: "React uses components.",
        chatId: "conversation-123",
        courseId: "test-course-id",
      });

    render(
      <AITutorDock courseId="test-course-id" />
    );

    openTutor();

    sendQuestion("What is React?");

    await screen.findByText(
      "React is a JavaScript library."
    );

    sendQuestion("Explain it further.");

    await screen.findByText(
      "React uses components."
    );

    expect(
      tutorApi.askQuestion
    ).toHaveBeenNthCalledWith(
      1,
      "What is React?",
      expect.objectContaining({
        courseId: "test-course-id",
        chatId: undefined,
        persona: "default",
      })
    );

    expect(
      tutorApi.askQuestion
    ).toHaveBeenNthCalledWith(
      2,
      "Explain it further.",
      expect.objectContaining({
        courseId: "test-course-id",
        chatId: "conversation-123",
        persona: "default",
      })
    );

    expect(
      screen.getByText("What is React?")
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "React is a JavaScript library."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText("Explain it further.")
    ).toBeInTheDocument();

    expect(
      screen.getByText("React uses components.")
    ).toBeInTheDocument();
  });

  it("displays learner and tutor messages in the correct order", async () => {
    askQuestionMock
      .mockResolvedValueOnce({
        answer: "First answer",
        chatId: "chat-123",
        courseId: "test-course-id",
      })
      .mockResolvedValueOnce({
        answer: "Second answer",
        chatId: "chat-123",
        courseId: "test-course-id",
      });

    render(
      <AITutorDock courseId="test-course-id" />
    );

    openTutor();

    sendQuestion("First question");

    await screen.findByText("First answer");

    sendQuestion("Second question");

    await screen.findByText("Second answer");

    const conversationOrder = [
      "First question",
      "First answer",
      "Second question",
      "Second answer",
    ];

    const renderedMessages =
      screen.getAllByText(
        /First question|First answer|Second question|Second answer/
      );

    expect(
      renderedMessages.map(
        (element) => element.textContent
      )
    ).toEqual(conversationOrder);
  });

  it("preserves existing messages when the API fails", async () => {
    askQuestionMock
      .mockResolvedValueOnce({
        answer: "Previous successful answer",
        chatId: "chat-123",
        courseId: "test-course-id",
      })
      .mockRejectedValueOnce(
        new Error("API failed")
      );

    const consoleSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      render(
        <AITutorDock courseId="test-course-id" />
      );

      openTutor();

      sendQuestion("First question");

      await screen.findByText(
        "Previous successful answer"
      );

      sendQuestion("Second question");

      await screen.findByText(
        /Your previous messages are safe/i
      );

      expect(
        screen.getByText("First question")
      ).toBeInTheDocument();

      expect(
        screen.getByText(
          "Previous successful answer"
        )
      ).toBeInTheDocument();

      expect(
        screen.getByText("Second question")
      ).toBeInTheDocument();

      expect(
        tutorApi.askQuestion
      ).toHaveBeenNthCalledWith(
        2,
        "Second question",
        expect.objectContaining({
          courseId: "test-course-id",
          chatId: "chat-123",
          persona: "default",
        })
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("starts a new conversation with clean context", async () => {
    askQuestionMock
      .mockResolvedValueOnce({
        answer: "Old conversation answer",
        chatId: "old-chat-id",
        courseId: "test-course-id",
      })
      .mockResolvedValueOnce({
        answer: "New conversation answer",
        chatId: "new-chat-id",
        courseId: "test-course-id",
      });

    render(
      <AITutorDock courseId="test-course-id" />
    );

    openTutor();

    sendQuestion("Old question");

    await screen.findByText(
      "Old conversation answer"
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "New conversation",
      })
    );

    expect(
      screen.getByText(/Hi! I am your AI Tutor/i)
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Old question")
    ).not.toBeInTheDocument();

    expect(
      screen.queryByText(
        "Old conversation answer"
      )
    ).not.toBeInTheDocument();

    sendQuestion("New question");

    await screen.findByText(
      "New conversation answer"
    );

    expect(
      tutorApi.askQuestion
    ).toHaveBeenNthCalledWith(
      2,
      "New question",
      expect.objectContaining({
        courseId: "test-course-id",
        chatId: undefined,
        persona: "default",
      })
    );
  });

  it("retains the same conversation when the tutor is closed and reopened", async () => {
    askQuestionMock
      .mockResolvedValueOnce({
        answer: "Previous answer",
        chatId: "chat-123",
        courseId: "test-course-id",
      })
      .mockResolvedValueOnce({
        answer: "Follow-up answer",
        chatId: "chat-123",
        courseId: "test-course-id",
      });

    render(
      <AITutorDock courseId="test-course-id" />
    );

    openTutor();

    sendQuestion("First question");

    await screen.findByText("Previous answer");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Close AI Tutor",
      })
    );

    openTutor();

    expect(
      screen.getByText("First question")
    ).toBeInTheDocument();

    sendQuestion("Follow-up question");

    await screen.findByText("Follow-up answer");

    await waitFor(() => {
      expect(
        tutorApi.askQuestion
      ).toHaveBeenNthCalledWith(
        2,
        "Follow-up question",
        expect.objectContaining({
          courseId: "test-course-id",
          chatId: "chat-123",
          persona: "default",
        })
      );
    });
  });
})