import { Link } from 'react-router-dom'
import { useWhy } from '../lib/settings'
import { Button, Note, Sheet } from './ui'

/**
 * Entry point for the AI Coach. The conversational coach is built in Stage 5 and needs a
 * server-side function holding the AI API key, so this sheet states that plainly instead of
 * pretending. It already shows exactly which of the user's data the coach will draw on.
 */
export function CoachSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const why = useWhy()
  const hasWhy = Boolean(why && (why.whyStarted || why.accomplish || why.lowMotivation))
  return (
    <Sheet open={open} onClose={onClose} title="AI Coach">
      <div className="flex flex-col gap-4">
        <div className="rounded-lg border border-line bg-card p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-accent">Not connected yet</p>
          <p className="mt-1.5 text-sm leading-relaxed">
            The coach conversation arrives in Stage 5. It needs an AI API key that is kept on a server, never inside
            the app, so nothing here is a simulated reply.
          </p>
        </div>
        <div>
          <h3 className="mb-2 font-display text-sm font-bold">What it will draw on</h3>
          <ul className="flex flex-col gap-1.5 text-sm text-text-2">
            <li>• Your WHY {hasWhy ? <span className="text-good">(written)</span> : '(not written yet)'}</li>
            <li>• Workouts, cardio and strength trends</li>
            <li>• Nutrition and hydration consistency</li>
            <li>• Habits, sleep and recovery check-ins</li>
            <li>• Apple Health activity and sleep, once you authorise it</li>
          </ul>
        </div>
        <Note>
          It will encourage, reflect and suggest realistic adjustments. It won't shame missed days, push extreme
          dieting or diagnose anything medical.
        </Note>
        {!hasWhy && (
          <Link to="/why" onClick={onClose}>
            <Button variant="primary" className="w-full">
              Write your WHY now
            </Button>
          </Link>
        )}
      </div>
    </Sheet>
  )
}
