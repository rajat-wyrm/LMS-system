import { useState } from "react";
import TutorAvatar, { TutorState as AvatarTutorState } from "./TutorAvatar";

export type TutorState = AvatarTutorState;

interface CelebrityAvatarProps {
  name?: string;
  state?: TutorState;
  viseme?: 0 | 1 | 2;
  persona?: string;
  size?: "sm" | "md" | "lg";
}

const PORTRAIT_BY_PERSONA: Record<string, string> = {
  salman: "/avatars/salman.jpg",
  srk: "/avatars/srk.jpg",
};

export function CelebrityAvatar({
  name = "AI Tutor",
  state = "idle",
  viseme = 0,
  persona = "default",
}: CelebrityAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const normalizedPersona = (persona || "").toLowerCase();
  const portraitSrc =
    PORTRAIT_BY_PERSONA[normalizedPersona] ||
    (name.toLowerCase().includes("salman")
      ? PORTRAIT_BY_PERSONA.salman
      : name.toLowerCase().includes("shah") || name.toLowerCase().includes("srk")
      ? PORTRAIT_BY_PERSONA.srk
      : undefined);

  const mouthLevel = viseme === 2 ? 0.85 : viseme === 1 ? 0.45 : 0;
  const subtitle =
    state === "listening"
      ? "Listening..."
      : state === "thinking"
      ? "Thinking..."
      : state === "speaking"
      ? "Speaking..."
      : "Your learning assistant";

  const ringClass =
    state === "speaking"
      ? "ring-2 ring-primary shadow-[0_0_16px_rgba(139,92,246,0.6)]"
      : state === "thinking"
      ? "ring-2 ring-amber-400/70 animate-pulse"
      : state === "listening"
      ? "ring-2 ring-emerald-400/80 animate-pulse"
      : "border border-border";

  return (
    <div className="flex items-center gap-3">
      <div className={`relative w-12 h-12 rounded-full overflow-hidden bg-muted/40 flex items-center justify-center shrink-0 transition-all duration-200 ${ringClass}`}>
        {portraitSrc && !imgFailed ? (
          <img
            src={portraitSrc}
            alt={name}
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover object-top transition-transform duration-150 ${
              state === "speaking" && viseme === 2
                ? "scale-105"
                : state === "speaking" && viseme === 1
                ? "scale-[1.02]"
                : "scale-100"
            }`}
          />
        ) : (
          <div className="scale-[0.42] origin-center">
            <TutorAvatar
              state={state}
              mouthLevel={mouthLevel}
              fallbackAnimation={state === "speaking" && viseme === 0}
              name={name}
            />
          </div>
        )}
      </div>

      <div className="min-w-0">
        <p className="font-semibold text-sm truncate">{name}</p>
        <div className="flex items-center gap-2">
          <p className="text-xs text-muted-foreground">{subtitle}</p>
          {state === "speaking" && (
            <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
              <span className={`w-0.5 rounded-full bg-primary transition-all duration-100 ${viseme === 2 ? "h-3" : viseme === 1 ? "h-2" : "h-1"}`} />
              <span className={`w-0.5 rounded-full bg-secondary transition-all duration-100 ${viseme === 2 ? "h-2" : viseme === 1 ? "h-3" : "h-1"}`} />
              <span className={`w-0.5 rounded-full bg-primary transition-all duration-100 ${viseme === 2 ? "h-3" : viseme === 1 ? "h-1.5" : "h-1"}`} />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default CelebrityAvatar;
