import React from 'react';
import { Mic, MicOff } from 'lucide-react';

interface MicButtonProps {
  isListening: boolean;
  isSupported?: boolean;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
}

export const MicButton: React.FC<MicButtonProps> = ({
  isListening,
  isSupported = true,
  disabled = false,
  onClick,
  className = '',
}) => {
  if (!isSupported) {
    return (
      <button
        type="button"
        disabled
        title="Microphone not supported in this browser. Please type."
        className="p-2.5 rounded-full bg-muted/40 text-muted-foreground/50 cursor-not-allowed border border-border"
      >
        <MicOff className="w-4 h-4" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={isListening ? "Listening... click to stop" : "Speak your question"}
      className={`relative p-2.5 rounded-full transition-all duration-200 flex items-center justify-center border ${
        isListening
          ? "bg-red-500 text-white border-red-600 shadow-md shadow-red-500/30 scale-105"
          : "bg-muted/80 hover:bg-muted text-foreground border-border hover:border-primary/40 hover:text-primary"
      } ${disabled ? "opacity-50 cursor-not-allowed" : ""} ${className}`}
    >
      {isListening && (
        <span className="absolute -inset-1 rounded-full bg-red-400/40 animate-ping pointer-events-none" />
      )}
      <Mic className={`w-4 h-4 ${isListening ? "animate-pulse" : ""}`} />
    </button>
  );
};

