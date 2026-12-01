import { Star } from "lucide-react";
import GreenCard from "./GreenCard";
import { cn } from "#lib/utils";
import { Button } from "#components/ui/button";

interface RatingCardProps {
  rating: number | null;
  comment: string;
  saved: boolean;
  submitting: boolean;
  error: string | null;
  onRate: (rating: number) => void;
  onCommentChange: (comment: string) => void;
  onSubmit: () => void;
}

function RatingCard({
  rating,
  comment,
  saved,
  submitting,
  error,
  onRate,
  onCommentChange,
  onSubmit,
}: RatingCardProps) {
  return (
    <GreenCard title={saved ? "Thanks for your feedback" : "Glad that's sorted. How was the help?"}>
      <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            disabled={saved || submitting}
            onClick={() => onRate(n)}
            className="rounded p-0.5 disabled:cursor-default"
          >
            <Star className={cn("size-5", n <= (rating ?? 0) ? "fill-amber-400 text-amber-400" : "text-emerald-600")} />
          </button>
        ))}
      </div>
      <label htmlFor="ticket-feedback-comment" className="mt-3 block font-medium">
        Message
      </label>
      <textarea
        id="ticket-feedback-comment"
        value={comment}
        onChange={(event) => onCommentChange(event.target.value)}
        disabled={saved || submitting}
        maxLength={5000}
        rows={3}
        placeholder="Tell us about your experience"
        className="mt-1 w-full resize-y rounded-md border border-emerald-200 bg-white px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:bg-emerald-50"
      />
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      {saved ? (
        <p className="mt-2">Your rating has been saved.</p>
      ) : (
        <Button
          type="button"
          size="sm"
          onClick={onSubmit}
          disabled={!rating || !comment.trim() || submitting}
          className="mt-2 h-8 bg-emerald-700 text-xs font-semibold hover:bg-emerald-800"
        >
          {submitting ? "Saving…" : "Submit feedback"}
        </Button>
      )}
    </GreenCard>
  );
}

export default RatingCard