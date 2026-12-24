import { Link } from 'react-router-dom';
import { Check, Shield } from 'lucide-react';
import { APP_CONFIG, COMMUNITY_GUIDELINES_SUMMARY } from '@/src/config/app';
import { useStrangerSession } from '@/src/hooks/useStrangerSession';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';

export function GuidelinesPromptDialog() {
  const { isGuidelinesOpen, acceptGuidelinesAndProceed, closeGuidelines } =
    useStrangerSession();

  return (
    <Dialog open={isGuidelinesOpen} onOpenChange={(open) => !open && closeGuidelines()}>
      <DialogContent>
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#635BDB]/10 text-[#635BDB]">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <DialogTitle>Before you start talking</DialogTitle>
          <DialogDescription>
            STRANGER is built for calm, respectful conversations between two people who do not know each other.
          </DialogDescription>
        </DialogHeader>

        <ul className="mt-5 space-y-3 rounded-xl border border-[#E9EAF0] bg-[#F8F9FC] p-4">
          {COMMUNITY_GUIDELINES_SUMMARY.map((rule) => (
            <li key={rule} className="flex items-start gap-2.5 text-sm leading-relaxed text-[#171923]">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" aria-hidden="true" />
              <span>{rule}</span>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-xs leading-relaxed text-[#777B89]">
          By continuing, you agree to our{' '}
          <Link
            to={APP_CONFIG.routes.terms}
            onClick={closeGuidelines}
            className="font-medium text-[#635BDB] underline underline-offset-2 hover:text-[#5148C7]"
          >
            Terms & Community Guidelines
          </Link>{' '}
          and acknowledge our{' '}
          <Link
            to={APP_CONFIG.routes.privacy}
            onClick={closeGuidelines}
            className="font-medium text-[#635BDB] underline underline-offset-2 hover:text-[#5148C7]"
          >
            Privacy Policy
          </Link>
          .
        </p>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={closeGuidelines}>
            Cancel
          </Button>
          <Button type="button" onClick={acceptGuidelinesAndProceed}>
            Agree & Start Matching
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
