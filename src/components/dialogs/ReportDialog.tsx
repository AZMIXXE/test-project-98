import { useMemo, useState } from 'react';
import { Flag } from 'lucide-react';
import { REPORT_REASONS } from '@/src/config/app';
import type { ChatMessage, ReportEvidenceItem, ReportReason } from '@/src/types/chat';
import { PROTOCOL_LIMITS } from '@/src/utils/protocol';
import { formatMessageTime } from '@/src/utils/format';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/src/components/ui/radio-group';
import { Textarea } from '@/src/components/ui/textarea';

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  strangerId?: string;
  recentMessages: ChatMessage[];
  onSubmitReport: (payload: {
    reason: ReportReason;
    details: string;
    includeEvidence: boolean;
    evidenceMessages: ReportEvidenceItem[];
    blockAlso?: boolean;
  }) => Promise<boolean>;
  onLeaveAfterReport?: () => void;
}

export function ReportDialog({
  open,
  onOpenChange,
  strangerId,
  recentMessages,
  onSubmitReport,
  onLeaveAfterReport,
}: ReportDialogProps) {
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [includeEvidence, setIncludeEvidence] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [blockAlso, setBlockAlso] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const reportableMessages = useMemo(
    () =>
      recentMessages
        .filter((m) => m.sender === 'self' || m.sender === 'stranger')
        .slice(-10),
    [recentMessages]
  );

  const resetForm = () => {
    setDetails('');
    setReason('harassment');
    setIncludeEvidence(false);
    setSelectedIds([]);
    setBlockAlso(true);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!submitting) {
      onOpenChange(nextOpen);
      if (!nextOpen) resetForm();
    }
  };

  const toggleMessageId = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= PROTOCOL_LIMITS.maxEvidenceMessages) return prev;
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const evidenceMessages: ReportEvidenceItem[] = includeEvidence
      ? reportableMessages
          .filter((m) => selectedIds.includes(m.id))
          .map((m) => ({
            sender: m.sender === 'self' ? 'self' : 'stranger',
            content: m.content,
            timestamp: m.timestamp,
          }))
      : [];

    setSubmitting(true);
    const ok = await onSubmitReport({
      reason,
      details,
      includeEvidence: includeEvidence && evidenceMessages.length > 0,
      evidenceMessages,
      blockAlso,
    });
    setSubmitting(false);

    if (ok) {
      const shouldLeave = blockAlso;
      handleOpenChange(false);
      if (shouldLeave) {
        onLeaveAfterReport?.();
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#DC4C4C]/10 text-[#DC4C4C]">
            <Flag className="h-5 w-5" aria-hidden="true" />
          </div>
          <DialogTitle>Report {strangerId ?? 'this stranger'}</DialogTitle>
          <DialogDescription>
            Conversations are never submitted silently. Choose a reason below and optionally pick specific messages only if you consent to share them.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <RadioGroup
            value={reason}
            onValueChange={(val) => setReason(val as ReportReason)}
            aria-label="Report reason"
            className="gap-2"
          >
            {REPORT_REASONS.map((option) => (
              <label
                key={option.value}
                htmlFor={`report-${option.value}`}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E9EAF0] p-3 transition-colors hover:bg-[#F8F9FC] has-[[data-state=checked]]:border-[#635BDB] has-[[data-state=checked]]:bg-[#635BDB]/[0.03]"
              >
                <RadioGroupItem
                  id={`report-${option.value}`}
                  value={option.value}
                  className="mt-0.5"
                />
                <span className="flex flex-col">
                  <span className="text-sm font-medium text-[#171923]">{option.label}</span>
                  <span className="text-xs leading-relaxed text-[#777B89]">
                    {option.description}
                  </span>
                </span>
              </label>
            ))}
          </RadioGroup>

          <div className="space-y-1.5">
            <label htmlFor="report-details" className="text-xs font-medium text-[#171923]">
              Optional context
            </label>
            <Textarea
              id="report-details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Briefly describe what happened (avoid sharing sensitive personal information)."
              maxLength={PROTOCOL_LIMITS.maxReportDetailsChars}
              rows={3}
            />
          </div>

          {reportableMessages.length > 0 && (
            <div className="space-y-2.5 rounded-xl border border-[#E9EAF0] bg-[#F8F9FC] p-3.5">
              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-[#171923]">
                <input
                  type="checkbox"
                  checked={includeEvidence}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIncludeEvidence(checked);
                    if (!checked) setSelectedIds([]);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-[#C9CCD8] accent-[#635BDB] cursor-pointer"
                />
                <span className="leading-snug">
                  <span className="font-medium">Include selected messages as evidence</span>
                  <span className="mt-0.5 block text-xs text-[#777B89]">
                    Optional · Select up to {PROTOCOL_LIMITS.maxEvidenceMessages} recent messages only with your explicit consent.
                  </span>
                </span>
              </label>

              {includeEvidence && (
                <div className="max-h-44 space-y-1.5 overflow-y-auto pt-1">
                  {reportableMessages.map((msg) => {
                    const checked = selectedIds.includes(msg.id);
                    const disabledSelection =
                      !checked && selectedIds.length >= PROTOCOL_LIMITS.maxEvidenceMessages;
                    return (
                      <label
                        key={msg.id}
                        className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#E9EAF0] bg-white px-2.5 py-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabledSelection}
                          onChange={() => toggleMessageId(msg.id)}
                          className="mt-0.5 h-3.5 w-3.5 accent-[#635BDB]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="text-[#777B89]">
                            {msg.sender === 'self' ? 'You' : strangerId ?? 'Stranger'}
                            {' · '}
                            <span className="font-mono tabular-nums">
                              {formatMessageTime(msg.timestamp)}
                            </span>
                          </span>
                          <span className="mt-0.5 block truncate text-[#171923]">
                            {msg.content}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#171923]">
            <input
              type="checkbox"
              checked={blockAlso}
              onChange={(e) => setBlockAlso(e.target.checked)}
              className="h-4 w-4 rounded border-[#C9CCD8] accent-[#635BDB] cursor-pointer"
            />
            <span>Block this stranger and leave conversation</span>
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Report'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
