import { Construction } from 'lucide-react'
import { PageHeader } from '../components/ui'

/**
 * Honest placeholder for sections still being built. It lists what is coming
 * and has no buttons that pretend to work.
 */
export function UpcomingPage({
  title,
  subtitle,
  stage,
  items,
}: {
  title: string
  subtitle: string
  stage: string
  items: { title: string; body: string }[]
}) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <div className="mb-5 flex items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3">
        <Construction className="size-5 shrink-0 text-accent" />
        <p className="text-sm text-text-2">
          <b className="text-text">Being built in {stage}.</b> The storage for this section already exists, so anything
          you log later appears on your dashboard automatically.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => (
          <div key={i.title} className="rounded-xl border border-line bg-card p-4 opacity-80">
            <h2 className="font-display text-sm font-bold">{i.title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-text-2">{i.body}</p>
          </div>
        ))}
      </div>
    </>
  )
}

export const TrainingPage = () => (
  <UpcomingPage
    title="Training"
    subtitle="Strength, cardio and your exercise library"
    stage="Stage 2"
    items={[
      { title: 'Workout logger', body: 'Sets, reps, weight and duration, with your previous performance shown beside each exercise.' },
      { title: 'Routines & splits', body: 'Build, reorder and reuse routines organised by training day and muscle group.' },
      { title: 'Exercise library', body: 'Searchable by muscle group, equipment and type, with favourites and instructions.' },
      { title: 'Personal records', body: 'Automatic PR detection and strength-progression charts per exercise.' },
      { title: 'Cardio', body: 'Running, walking, cycling and custom activities: duration, distance, pace and heart rate.' },
      { title: 'Training calendar', body: 'Completed and planned sessions at a glance.' },
    ]}
  />
)

export const NutritionPage = () => (
  <UpcomingPage
    title="Nutrition"
    subtitle="Food logging, grocery planning and meal plans"
    stage="Stage 2"
    items={[
      { title: 'Food log', body: 'Breakfast, lunch, dinner and snacks with calories, protein, carbs, fat and fiber.' },
      { title: 'Saved foods & meals', body: 'Save what you eat often, copy previous meals, edit or delete entries.' },
      { title: 'My food list', body: 'Your own list of foods you want to eat. Left empty for you to fill in.' },
      { title: 'Grocery list', body: 'Categorised, checkable and reusable, built manually or from your meal plan.' },
      { title: 'Weekly meal plan', body: 'Plan meals from your own food list; ingredients flow to the grocery list.' },
      { title: 'Daily & weekly overview', body: 'Totals against the targets you choose, without guilt for missed numbers.' },
    ]}
  />
)

export const ProgressPage = () => (
  <UpcomingPage
    title="Progress"
    subtitle="Body, performance and recovery trends"
    stage="Stage 4"
    items={[
      { title: 'Body metrics', body: 'Weight, measurements and optional body-composition estimates.' },
      { title: 'Progress photos', body: 'Private weekly photos, organised by date, with side-by-side comparison. Never analysed.' },
      { title: 'Trend charts', body: 'Strength, cardio, sleep, hydration and consistency over 7 days to all time.' },
      { title: 'Recovery', body: 'Sleep and recovery check-ins compared with training performance.' },
      { title: 'Habit calendar', body: 'Monthly view of your habits and milestone celebrations.' },
      { title: 'Reports', body: 'Weekly and monthly reviews with positive observations (Stage 6).' },
    ]}
  />
)
