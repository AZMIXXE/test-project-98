import { motion } from 'motion/react';
import { AlertCircle } from 'lucide-react';
import type { ChatMessage } from '@/src/types/chat';
import { formatMessageTime } from '@/src/utils/format';
import { cn } from '@/src/utils/cn';

interface MessageBubbleProps {
  message: ChatMessage;
  strangerLabel: string;
}

export function MessageBubble({ message, strangerLabel }: MessageBubbleProps) {
  const formattedTime = formatMessageTime(message.timestamp);

  if (message.sender === 'system') {
    return (
      <div
        role="status"
        className="my-4 flex flex-col items-center justify-center gap-1 px-4 text-center"
      >
        <p className="max-w-md text-xs leading-relaxed text-[#777B89]">
          {message.content}
          {formattedTime && (
            <>
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{formattedTime}</span>
            </>
          )}
        </p>
      </div>
    );
  }

  const isSelf = message.sender === 'self';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'flex w-full flex-col gap-1',
        isSelf ? 'items-end' : 'items-start'
      )}
    >
      <div
        className={cn(
          'max-w-[82%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words sm:max-w-[68%]',
          isSelf
            ? 'rounded-br-md bg-[#635BDB] text-white'
            : 'rounded-bl-md border border-[#E9EAF0] bg-[#F8F9FC] text-[#171923]',
          message.deliveryStatus === 'failed' && 'border border-[#DC4C4C]/40 opacity-90'
        )}
      >
        {message.content}
      </div>

      <div
        className={cn(
          'flex items-center gap-1.5 px-1 text-[11px] text-[#777B89]',
          isSelf ? 'justify-end' : 'justify-start'
        )}
      >
        <span>{isSelf ? 'You' : strangerLabel}</span>
        {formattedTime && (
          <>
            <span aria-hidden="true">·</span>
            <time dateTime={message.timestamp} className="font-mono tabular-nums">
              {formattedTime}
            </time>
          </>
        )}
        {isSelf && message.deliveryStatus === 'sending' && (
          <>
            <span aria-hidden="true">·</span>
            <span>Sending</span>
          </>
        )}
        {isSelf && message.deliveryStatus === 'failed' && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-medium text-[#DC4C4C]">
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
              Failed
            </span>
          </>
        )}
      </div>
    </motion.div>
  );
}
