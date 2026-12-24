import { motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Radio,
  RefreshCw,
  Search,
  UserX,
} from 'lucide-react';
import type { MatchStatus } from '@/src/types/chat';

interface MatchingRadarProps {
  status: MatchStatus;
}

export function MatchingRadar({ status }: MatchingRadarProps) {
  const isAnimating =
    status === 'searching' || status === 'connecting' || status === 'reconnecting';

  const ringColor =
    status === 'connected' || status === 'match_found'
      ? 'border-[#16A36A]/25'
      : status === 'failed'
        ? 'border-[#DC4C4C]/25'
        : status === 'reconnecting'
          ? 'border-[#C97A10]/25'
          : 'border-[#635BDB]/20';

  const coreBg =
    status === 'connected' || status === 'match_found'
      ? 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25'
      : status === 'failed'
        ? 'bg-[#DC4C4C]/10 text-[#DC4C4C] border-[#DC4C4C]/25'
        : status === 'reconnecting'
          ? 'bg-[#C97A10]/10 text-[#C97A10] border-[#C97A10]/25'
          : status === 'cancelled' || status === 'idle'
            ? 'bg-[#F8F9FC] text-[#777B89] border-[#E9EAF0]'
            : 'bg-[#635BDB]/10 text-[#635BDB] border-[#635BDB]/25';

  return (
    <div
      className="relative mx-auto flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52"
      aria-hidden="true"
    >
      {/* Static concentric rings */}
      <div className={`absolute inset-0 rounded-full border ${ringColor}`} />
      <div className={`absolute inset-7 rounded-full border ${ringColor}`} />
      <div className={`absolute inset-14 rounded-full border ${ringColor}`} />

      {/* Animated pulse rings (compositor transform + opacity only) */}
      {isAnimating && (
        <>
          <motion.span
            className={`absolute inset-10 rounded-full border ${
              status === 'reconnecting'
                ? 'border-[#C97A10]/45'
                : 'border-[#635BDB]/40'
            }`}
            initial={{ scale: 0.72, opacity: 0.65 }}
            animate={{ scale: 1.72, opacity: 0 }}
            transition={{
              duration: 2.6,
              repeat: Infinity,
              ease: [0.16, 1, 0.3, 1],
            }}
          />
          <motion.span
            className={`absolute inset-10 rounded-full border ${
              status === 'reconnecting'
                ? 'border-[#C97A10]/35'
                : 'border-[#635BDB]/30'
            }`}
            initial={{ scale: 0.72, opacity: 0.55 }}
            animate={{ scale: 1.72, opacity: 0 }}
            transition={{
              duration: 2.6,
              delay: 1.3,
              repeat: Infinity,
              ease: [0.16, 1, 0.3, 1],
            }}
          />
        </>
      )}

      {/* Center node */}
      <motion.div
        key={status}
        initial={{ scale: 0.9, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className={`relative z-10 flex h-16 w-16 items-center justify-center rounded-full border shadow-sm ${coreBg}`}
      >
        {status === 'idle' && <Search className="h-6 w-6" />}
        {status === 'searching' && <Radio className="h-6 w-6" />}
        {(status === 'match_found' || status === 'connected') && (
          <Check className="h-7 w-7" strokeWidth={2.2} />
        )}
        {status === 'connecting' && (
          <RefreshCw className="h-6 w-6 animate-spin motion-reduce:animate-none" />
        )}
        {status === 'reconnecting' && (
          <RefreshCw className="h-6 w-6 animate-spin motion-reduce:animate-none" />
        )}
        {status === 'failed' && <AlertCircle className="h-6 w-6" />}
        {status === 'cancelled' && <UserX className="h-6 w-6" />}
      </motion.div>
    </div>
  );
}
