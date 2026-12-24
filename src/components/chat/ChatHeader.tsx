import { Ban, Flag, LogOut, SkipForward } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_CONFIG } from '@/src/config/app';
import type { MatchStatus } from '@/src/types/chat';
import { ConnectionStatus } from '@/src/components/shared/ConnectionStatus';
import { Logo } from '@/src/components/shared/Logo';
import { Button } from '@/src/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/src/components/ui/tooltip';

interface ChatHeaderProps {
  strangerId: string;
  status: MatchStatus;
  partnerDisconnected: boolean;
  onNextStranger: () => void;
  onLeaveChat: () => void;
  onOpenReport: () => void;
  onOpenBlock: () => void;
}

export function ChatHeader({
  strangerId,
  status,
  partnerDisconnected,
  onNextStranger,
  onLeaveChat,
  onOpenReport,
  onOpenBlock,
}: ChatHeaderProps) {
  return (
    <header className="shrink-0 border-b border-[#E9EAF0] bg-white">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Link
            to={APP_CONFIG.routes.home}
            aria-label="STRANGER home"
            className="hidden sm:inline-flex shrink-0"
          >
            <Logo />
          </Link>
          <span
            aria-hidden="true"
            className="hidden h-5 w-px bg-[#E9EAF0] sm:inline-block"
          />
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-[#171923] tabular-nums">
              {strangerId}
            </h1>
            <ConnectionStatus
              status={status}
              labelOverride={partnerDisconnected ? 'Stranger disconnected' : undefined}
              compact
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenBlock}
                aria-label="Block stranger"
                className="px-2.5 sm:px-3"
              >
                <Ban className="h-3.5 w-3.5 text-[#777B89]" aria-hidden="true" />
                <span className="hidden md:inline">Block</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Block and avoid re-matching</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenReport}
                aria-label="Report stranger"
                className="px-2.5 sm:px-3"
              >
                <Flag className="h-3.5 w-3.5 text-[#777B89]" aria-hidden="true" />
                <span className="hidden md:inline">Report</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Report inappropriate behavior</TooltipContent>
          </Tooltip>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onNextStranger}
            className="px-2.5 sm:px-3.5"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Next Stranger</span>
            <span className="sm:hidden">Next</span>
          </Button>

          <Button
            type="button"
            variant="dangerOutline"
            size="sm"
            onClick={onLeaveChat}
            className="px-2.5 sm:px-3.5"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Leave Chat</span>
            <span className="sm:hidden">Leave</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
