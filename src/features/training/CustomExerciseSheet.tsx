import { useEffect, useState } from 'react'
import { Button, cx, Field, Input, Segmented, Sheet, TextArea } from '../../components/ui'
import { EQUIPMENT, EXERCISE_TYPES, MUSCLE_GROUPS } from '../../data/exercises'
import { save, uid } from '../../lib/db'
import type { Equipment, Exercise, ExerciseType, MuscleGroup } from '../../lib/types'

/** Create or edit a custom exercise. */
export function CustomExerciseSheet({
  open,
  onClose,
  onCreated,
  existing,
}: {
  open: boolean
  onClose: () => void
  onCreated?: (id: string) => void
  existing?: Exercise
}) {
  const [name, setName] = useState('')
  const [muscles, setMuscles] = useState<MuscleGroup[]>([])
  const [equipment, setEquipment] = useState<Equipment>('Barbell')
  const [type, setType] = useState<ExerciseType>('Strength')
  const [instructions, setInstructions] = useState('')
  const [videoUrl, setVideoUrl] = useState('')

  useEffect(() => {
    if (!open) return
    setName(existing?.name ?? '')
    setMuscles(existing?.muscles ?? [])
    setEquipment(existing?.equipment ?? 'Barbell')
    setType(existing?.type ?? 'Strength')
    setInstructions(existing?.instructions ?? '')
    setVideoUrl(existing?.videoUrl ?? '')
  }, [open, existing])

  const validUrl = !videoUrl.trim() || /^https:\/\/\S+$/i.test(videoUrl.trim())
  const valid = name.trim() && muscles.length && validUrl

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={existing ? 'Edit exercise' : 'New custom exercise'}
      footer={
        <Button
          variant="primary"
          className="w-full"
          disabled={!valid}
          onClick={async () => {
            const rec = await save<Exercise>('exercises', {
              id: existing?.id ?? `c_${uid()}`,
              createdAt: existing?.createdAt,
              name: name.trim(),
              muscles,
              equipment,
              type,
              instructions: instructions.trim(),
              videoUrl: videoUrl.trim() || undefined,
              custom: true,
            })
            onCreated?.(rec.id)
            onClose()
          }}
        >
          Save exercise
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoFocus />}</Field>
        <Field label="Type">
          {() => <Segmented label="Type" value={type} options={EXERCISE_TYPES.map((t) => ({ value: t, label: t }))} onChange={setType} />}
        </Field>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-2">Muscles (first tapped = primary)</p>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLE_GROUPS.map((m) => {
              const i = muscles.indexOf(m)
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={i >= 0}
                  onClick={() => setMuscles(i >= 0 ? muscles.filter((x) => x !== m) : [...muscles, m])}
                  className={cx(
                    'rounded-full border px-3 py-1 text-xs font-semibold',
                    i === 0 ? 'border-accent bg-accent text-on-accent' : i > 0 ? 'border-accent bg-accent-soft' : 'border-line text-text-2',
                  )}
                >
                  {m}
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-2">Equipment</p>
          <div className="flex flex-wrap gap-1.5">
            {EQUIPMENT.map((q) => (
              <button
                key={q}
                type="button"
                aria-pressed={equipment === q}
                onClick={() => setEquipment(q)}
                className={cx('rounded-full border px-3 py-1 text-xs font-semibold', equipment === q ? 'border-accent bg-accent text-on-accent' : 'border-line text-text-2')}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
        <Field label="Instructions / cues">{(id) => <TextArea id={id} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Optional" />}</Field>
        <Field label="Demonstration video link" hint={validUrl ? 'Optional. A YouTube or other https link you trust.' : 'Must start with https://'}>
          {(id) => <Input id={id} type="url" inputMode="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://" />}
        </Field>
      </div>
    </Sheet>
  )
}
