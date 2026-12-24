import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Send } from 'lucide-react';
import { APP_CONFIG } from '@/src/config/app';
import { Button } from '@/src/components/ui/button';
import { cn } from '@/src/utils/cn';

interface MessageComposerProps {
  disabled: boolean;
  isSending: boolean;
  disabledPlaceholder?: string;
  onSend: (text: string) => Promise<boolean>;
  onTypingChange?: (isTyping: boolean) => void;
}

export function MessageComposer({
  disabled,
  isSending,
  disabledPlaceholder = 'Reconnecting to resume chatting...',
  onSend,
  onTypingChange,
}: MessageComposerProps) {
  const [draft, setDraft] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const trimmed = draft.trim();
  const canSend = !disabled && !isSending && trimmed.length > 0;
  const nearLimit = draft.length > APP_CONFIG.maxMessageLength - 150;

  const stopTypingNow = () => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }
  };

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
      }
    };
  }, []);

  const signalTypingActivity = (value: string) => {
    if (disabled) return;
    if (!value.trim()) {
      stopTypingNow();
      return;
    }
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      onTypingChange?.(true);
    }
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
    }
    typingStopTimerRef.current = setTimeout(() => {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }, 1800);
  };

  const resizeTextarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  };

  const handleSubmit = async () => {
    if (!canSend) return;
    stopTypingNow();
    const textToSend = draft;
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    const ok = await onSend(textToSend);
    if (!ok) {
      setDraft(textToSend);
      requestAnimationFrame(() => resizeTextarea(textareaRef.current));
    }
    textareaRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div className="shrink-0 border-t border-[#E9EAF0] bg-white px-4 py-3 sm:px-6 sm:py-4">
      <div className="mx-auto max-w-3xl">
        <div
          className={cn(
            'flex items-end gap-2 rounded-2xl border border-[#E9EAF0] bg-[#F8F9FC] p-2 transition-colors focus-within:border-[#635BDB] focus-within:bg-white',
            disabled && 'opacity-70'
          )}
        >
          <label htmlFor="chat-message-input" className="sr-only">
            Type a message
          </label>
          <textarea
            ref={textareaRef}
            id="chat-message-input"
            rows={1}
            value={draft}
            disabled={disabled}
            maxLength={APP_CONFIG.maxMessageLength}
            onChange={(e) => {
              const nextVal = e.target.value;
              setDraft(nextVal);
              resizeTextarea(e.target);
              signalTypingActivity(nextVal);
            }}
            onBlur={stopTypingNow}
            onKeyDown={handleKeyDown}
            placeholder={disabled ? disabledPlaceholder : 'Write a message...'}
            className="max-h-[148px] min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] leading-relaxed text-[#171923] placeholder:text-[#777B89] focus:outline-none disabled:cursor-not-allowed"
          />

          <Button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!canSend}
            aria-label="Send message"
            className="h-10 shrink-0 rounded-xl px-4"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>

        <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-[#777B89]">
          <span>
            {disabled
              ? 'Sending is paused while disconnected.'
              : 'Enter to send · Shift + Enter for new line'}
          </span>
          {nearLimit && (
            <span
              className={cn(
                'font-mono tabular-nums',
                draft.length >= APP_CONFIG.maxMessageLength && 'text-[#DC4C4C] font-medium'
              )}
            >
              {draft.length}/{APP_CONFIG.maxMessageLength}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
