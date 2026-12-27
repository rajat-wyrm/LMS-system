import { useState } from "react";
import {
  Bot,
  X,
  Send,
  Plus,
  Loader2,
  UserRound,
} from "lucide-react";
import { tutorApi } from "@/api/tutor.api";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: string[];
}

interface AITutorDockProps {
  courseId: string;
}

export default function AITutorDock({
  courseId,
}: AITutorDockProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [chatId, setChatId] = useState<string | null>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hello! I'm your AI Tutor. Ask me anything about this course.",
    },
  ]);

  const handleNewConversation = () => {
    setChatId(null);
    setMessage("");
    setMessages([
      {
        id: "welcome-" + Date.now(),
        role: "assistant",
        content:
          "New conversation started! What would you like to learn?",
      },
    ]);
  };

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    const question = message.trim();

    if (!question || isLoading || !courseId) return;

    const userMessage: Message = {
      id: "user-" + Date.now(),
      role: "user",
      content: question,
    };

    setMessages((current) => [...current, userMessage]);
    setMessage("");
    setIsLoading(true);

    try {
      const response = await tutorApi.askQuestion(
        courseId,
        question,
        chatId || undefined
      );

      if (!response.answer || !response.chatId) {
        throw new Error(
          "Invalid response received from server."
        );
      }

      setChatId(response.chatId);

      const assistantMessage: Message = {
        id: "assistant-" + Date.now(),
        role: "assistant",
        content: response.answer,
        sources: response.sources,
      };

      setMessages((current) => [
        ...current,
        assistantMessage,
      ]);
    } catch (error) {
      console.error("AI Tutor error:", error);

      setMessages((current) => [
        ...current,
        {
          id: "error-" + Date.now(),
          role: "assistant",
          content:
            "Sorry, I couldn't get an answer. Please try again. Your previous messages are safe.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          aria-label="Open AI Tutor"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-white shadow-lg hover:bg-blue-700"
        >
          <Bot size={22} />
          AI Tutor
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 flex h-[520px] w-[350px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-xl border bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-blue-600 p-4 text-white">
            <div className="flex items-center gap-2">
              <Bot size={22} />

              <div>
                <h3 className="font-semibold">
                  AI Tutor
                </h3>

                <p className="text-xs text-blue-100">
                  Course Assistant
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleNewConversation}
                disabled={isLoading}
                title="New conversation"
                className="rounded p-1 hover:bg-blue-700 disabled:opacity-50"
              >
                <Plus size={20} />
              </button>

              <button
                onClick={() => setIsOpen(false)}
                className="rounded p-1 hover:bg-blue-700"
                title="Close"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto bg-gray-50 p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2 ${
                  msg.role === "user"
                    ? "justify-end"
                    : "justify-start"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <Bot size={18} />
                  </div>
                )}

                <div
                  className={`max-w-[80%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white"
                      : "border bg-white text-gray-800"
                  }`}
                >
                  {msg.content}

                  {msg.sources &&
                    msg.sources.length > 0 && (
                      <div className="mt-2 border-t pt-2 text-xs">
                        <p className="font-semibold">
                          Sources
                        </p>

                        {msg.sources.map(
                          (source, index) => (
                            <p key={index}>
                              {source}
                            </p>
                          )
                        )}
                      </div>
                    )}
                </div>

                {msg.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-200 text-gray-700">
                    <UserRound size={18} />
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Loader2
                  size={18}
                  className="animate-spin"
                />

                AI Tutor is thinking...
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t bg-white p-3"
          >
            <input
              aria-label="Ask your tutor"
              value={message}
              onChange={(e) =>
                setMessage(e.target.value)
              }
              placeholder="Ask your question..."
              disabled={isLoading}
              className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm outline-none focus:border-blue-500"
            />

            <button
              aria-label="Send message"
              type="submit"
              disabled={
                !message.trim() ||
                isLoading ||
                !courseId
              }
              className="rounded-lg bg-blue-600 p-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}