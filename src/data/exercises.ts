import type { Equipment, Exercise, ExerciseType, MuscleGroup } from '../lib/types'

type Row = [name: string, muscles: MuscleGroup[], equipment: Equipment, type: ExerciseType, instructions: string]

/**
 * Built-in exercise library. Ids are stable (`b_<slug>`) so logged history keeps pointing at
 * the right exercise across app updates. Instructions are short coaching cues, not medical advice.
 */
const ROWS: Row[] = [
  // Chest
  ['Barbell Bench Press', ['Chest', 'Triceps', 'Shoulders'], 'Barbell', 'Strength', 'Lie on the bench with eyes under the bar, feet planted. Grip slightly wider than shoulders, squeeze shoulder blades together. Lower the bar to mid-chest with control, then press up and slightly back over the shoulders.'],
  ['Incline Barbell Bench Press', ['Chest', 'Shoulders', 'Triceps'], 'Barbell', 'Strength', 'Set the bench to 30–45°. Unrack with shoulder blades pinched, lower the bar to the upper chest, and press back up over the shoulders.'],
  ['Dumbbell Bench Press', ['Chest', 'Triceps', 'Shoulders'], 'Dumbbell', 'Strength', 'Lie back with dumbbells at chest level, wrists stacked over elbows. Press up until arms are straight without clanking the weights, then lower slowly to a comfortable stretch.'],
  ['Incline Dumbbell Press', ['Chest', 'Shoulders', 'Triceps'], 'Dumbbell', 'Strength', 'On a 30–45° bench, press dumbbells from upper-chest level to above the shoulders. Keep elbows about 45° from the body.'],
  ['Push-Up', ['Chest', 'Triceps', 'Core'], 'Bodyweight', 'Strength', 'Hands just wider than shoulders, body in a straight line from head to heels. Lower until the chest is near the floor, then push back up. Elevate the hands to make it easier.'],
  ['Cable Fly', ['Chest'], 'Cable', 'Strength', 'Set pulleys at chest height. With a slight bend in the elbows, bring the handles together in a wide hugging arc, squeeze, and return under control.'],
  ['Machine Chest Press', ['Chest', 'Triceps'], 'Machine', 'Strength', 'Adjust the seat so handles line up with mid-chest. Press forward without locking out hard, then return slowly.'],
  ['Dip', ['Chest', 'Triceps', 'Shoulders'], 'Bodyweight', 'Strength', 'Support yourself on parallel bars, lean slightly forward, and lower until the upper arms are about parallel to the floor. Press back up. Use an assisted machine or band if needed.'],

  // Back
  ['Deadlift', ['Back', 'Hamstrings', 'Glutes'], 'Barbell', 'Strength', 'Bar over mid-foot, hip-width stance. Hinge to grip the bar, flatten the back, and brace. Push the floor away, keeping the bar close, and stand tall. Lower by hinging at the hips.'],
  ['Pull-Up', ['Back', 'Biceps'], 'Bodyweight', 'Strength', 'Hang from the bar with an overhand grip slightly wider than shoulders. Pull your chest toward the bar by driving elbows down, then lower to a full hang. Log added weight, or leave weight blank for bodyweight.'],
  ['Chin-Up', ['Back', 'Biceps'], 'Bodyweight', 'Strength', 'Underhand, shoulder-width grip. Pull until the chin clears the bar, then lower with control.'],
  ['Lat Pulldown', ['Back', 'Biceps'], 'Cable', 'Strength', 'Sit with thighs secured, grip the bar wide. Pull it to your upper chest while leaning back slightly, then let it rise slowly to a full stretch.'],
  ['Barbell Row', ['Back', 'Biceps'], 'Barbell', 'Strength', 'Hinge forward to roughly 45° with a flat back. Pull the bar to the lower ribs, squeeze the shoulder blades, and lower with control.'],
  ['Dumbbell Row', ['Back', 'Biceps'], 'Dumbbell', 'Strength', 'Support one hand and knee on a bench. Row the dumbbell toward your hip, keeping the elbow close, then lower to a full stretch.'],
  ['Seated Cable Row', ['Back', 'Biceps'], 'Cable', 'Strength', 'Sit tall with a slight knee bend. Pull the handle to your stomach, squeeze the shoulder blades together, and return without rounding forward.'],
  ['Chest-Supported Row', ['Back'], 'Machine', 'Strength', 'Lie chest-down on the pad. Row the handles back, pause with shoulder blades squeezed, and lower slowly.'],
  ['Face Pull', ['Shoulders', 'Back'], 'Cable', 'Strength', 'Rope attachment at face height. Pull toward your face, separating the hands and rotating the thumbs back. Keep elbows high.'],
  ['Back Extension', ['Back', 'Glutes', 'Hamstrings'], 'Machine', 'Strength', 'Hips on the pad, hinge down with a neutral spine, then raise until your body forms a straight line. Avoid over-arching at the top.'],

  // Shoulders
  ['Overhead Press', ['Shoulders', 'Triceps'], 'Barbell', 'Strength', 'Standing, bar at the front of the shoulders. Brace your core and glutes, press the bar straight overhead while moving your head back, then through once it passes.'],
  ['Seated Dumbbell Shoulder Press', ['Shoulders', 'Triceps'], 'Dumbbell', 'Strength', 'Back supported, dumbbells at shoulder height. Press overhead until arms are nearly straight, then lower to ear level.'],
  ['Lateral Raise', ['Shoulders'], 'Dumbbell', 'Strength', 'With a slight elbow bend, raise the dumbbells out to the sides up to shoulder height. Lead with the elbows and lower slowly.'],
  ['Cable Lateral Raise', ['Shoulders'], 'Cable', 'Strength', 'Stand side-on to a low pulley. Raise the handle out to shoulder height across the body, then lower under control.'],
  ['Rear Delt Fly', ['Shoulders', 'Back'], 'Dumbbell', 'Strength', 'Hinge forward with a flat back. Raise the dumbbells out to the sides with soft elbows, squeezing the upper back.'],
  ['Arnold Press', ['Shoulders', 'Triceps'], 'Dumbbell', 'Strength', 'Start with palms facing you at chin height. Rotate the palms outward as you press overhead, then reverse on the way down.'],

  // Arms
  ['Barbell Curl', ['Biceps', 'Forearms'], 'Barbell', 'Strength', 'Stand tall, elbows at your sides. Curl the bar up without swinging, squeeze, and lower fully.'],
  ['Dumbbell Curl', ['Biceps'], 'Dumbbell', 'Strength', 'Curl the dumbbells with palms up, keeping elbows still. Lower slowly to a full stretch.'],
  ['Hammer Curl', ['Biceps', 'Forearms'], 'Dumbbell', 'Strength', 'Palms facing each other throughout. Curl up and lower with control.'],
  ['Incline Dumbbell Curl', ['Biceps'], 'Dumbbell', 'Strength', 'Sit back on a 45–60° bench with arms hanging. Curl without letting the elbows drift forward.'],
  ['Cable Curl', ['Biceps'], 'Cable', 'Strength', 'Low pulley with a straight or EZ bar. Curl up, squeeze, and lower against the cable tension.'],
  ['Triceps Pushdown', ['Triceps'], 'Cable', 'Strength', 'Elbows pinned to your sides. Push the bar or rope down until arms are straight, then return to about 90°.'],
  ['Overhead Triceps Extension', ['Triceps'], 'Dumbbell', 'Strength', 'Hold one dumbbell overhead with both hands. Lower it behind your head by bending the elbows, then extend back up.'],
  ['Skull Crusher', ['Triceps'], 'Barbell', 'Strength', 'Lying on a bench with an EZ bar over the shoulders. Bend at the elbows to lower the bar toward your forehead, then extend.'],
  ['Close-Grip Bench Press', ['Triceps', 'Chest'], 'Barbell', 'Strength', 'Bench press with hands about shoulder-width and elbows tucked closer to the body.'],
  ['Wrist Curl', ['Forearms'], 'Dumbbell', 'Strength', 'Forearms resting on your thighs, palms up. Curl the wrists up and lower slowly.'],
  ["Farmer's Carry", ['Forearms', 'Core', 'Full body'], 'Dumbbell', 'Strength', 'Hold heavy dumbbells or kettlebells at your sides. Walk tall with braced core and shoulders back. Log the weight per hand and the reps as distance or seconds.'],

  // Legs
  ['Back Squat', ['Quads', 'Glutes', 'Hamstrings'], 'Barbell', 'Strength', 'Bar on the upper back, feet about shoulder-width. Brace, sit down and back between your hips until thighs are at least parallel if comfortable, then drive up through the whole foot.'],
  ['Front Squat', ['Quads', 'Glutes', 'Core'], 'Barbell', 'Strength', 'Bar resting on the front of the shoulders, elbows high. Squat down with an upright torso and stand back up.'],
  ['Goblet Squat', ['Quads', 'Glutes'], 'Dumbbell', 'Strength', 'Hold a dumbbell or kettlebell at your chest. Squat between your knees with an upright chest, then stand.'],
  ['Leg Press', ['Quads', 'Glutes'], 'Machine', 'Strength', 'Feet shoulder-width on the platform. Lower until knees are near 90° without your lower back lifting off the pad, then press back up.'],
  ['Romanian Deadlift', ['Hamstrings', 'Glutes', 'Back'], 'Barbell', 'Strength', 'Soft knees, hinge at the hips pushing them back, sliding the bar down the thighs until you feel a hamstring stretch. Stand back up by driving the hips forward.'],
  ['Dumbbell Romanian Deadlift', ['Hamstrings', 'Glutes'], 'Dumbbell', 'Strength', 'Same hinge as the barbell version with dumbbells in front of the thighs.'],
  ['Bulgarian Split Squat', ['Quads', 'Glutes'], 'Dumbbell', 'Strength', 'Rear foot on a bench behind you. Lower straight down until the front thigh is near parallel, then drive up through the front foot.'],
  ['Walking Lunge', ['Quads', 'Glutes'], 'Dumbbell', 'Strength', 'Step forward and lower until both knees are about 90°. Push off and step through into the next rep.'],
  ['Leg Extension', ['Quads'], 'Machine', 'Strength', 'Pad on the lower shins. Extend the knees fully, pause, and lower under control.'],
  ['Lying Leg Curl', ['Hamstrings'], 'Machine', 'Strength', 'Lie face down with the pad above the heels. Curl toward your glutes, then lower slowly.'],
  ['Seated Leg Curl', ['Hamstrings'], 'Machine', 'Strength', 'Thigh pad snug, curl the pad down and back, then return with control.'],
  ['Hip Thrust', ['Glutes', 'Hamstrings'], 'Barbell', 'Strength', 'Upper back against a bench, bar over the hips. Drive the hips up until your torso is level, squeeze the glutes, and lower.'],
  ['Glute Bridge', ['Glutes', 'Hamstrings'], 'Bodyweight', 'Strength', 'Lie on your back with knees bent. Push through the heels to raise the hips, squeeze, and lower.'],
  ['Standing Calf Raise', ['Calves'], 'Machine', 'Strength', 'Balls of the feet on the platform. Rise as high as possible, pause, then lower to a full stretch.'],
  ['Seated Calf Raise', ['Calves'], 'Machine', 'Strength', 'Knees under the pad. Raise the heels as high as possible and lower slowly.'],
  ['Step-Up', ['Quads', 'Glutes'], 'Dumbbell', 'Strength', 'Step onto a box with one foot and drive up to stand on it. Lower with control and repeat.'],
  ['Kettlebell Swing', ['Glutes', 'Hamstrings', 'Full body'], 'Kettlebell', 'Strength', 'Hinge to hike the bell back between the legs, then snap the hips forward to float it to chest height. The arms guide; the hips power it.'],

  // Core
  ['Plank', ['Core'], 'Bodyweight', 'Strength', 'Forearms under shoulders, body straight from head to heels, glutes and abs tight. Log seconds in the reps field.'],
  ['Side Plank', ['Core'], 'Bodyweight', 'Strength', 'On one forearm with hips lifted in a straight line. Log seconds in the reps field.'],
  ['Hanging Knee Raise', ['Core'], 'Bodyweight', 'Strength', 'Hang from a bar and raise your knees toward your chest without swinging. Lower slowly.'],
  ['Cable Crunch', ['Core'], 'Cable', 'Strength', 'Kneel facing a high pulley holding a rope by your head. Crunch down by flexing the spine, then return.'],
  ['Ab Wheel Rollout', ['Core'], 'Other', 'Strength', 'From your knees, roll the wheel forward as far as you can control without the lower back sagging, then pull back.'],
  ['Dead Bug', ['Core'], 'Bodyweight', 'Strength', 'On your back, arms up and knees at 90°. Slowly extend the opposite arm and leg while keeping the lower back pressed down.'],
  ['Pallof Press', ['Core'], 'Cable', 'Strength', 'Stand side-on to a cable at chest height. Press the handle straight out and resist the pull to rotate, then return.'],
  ['Russian Twist', ['Core'], 'Bodyweight', 'Strength', 'Seated, lean back slightly with feet down or raised. Rotate the torso side to side, optionally holding a weight.'],

  // Full body
  ['Power Clean', ['Full body', 'Back', 'Quads'], 'Barbell', 'Strength', 'From a deadlift start, accelerate the bar up the thighs, extend the hips explosively, and pull yourself under to catch the bar on the front of the shoulders. Learn with a coach before going heavy.'],
  ['Thruster', ['Full body', 'Quads', 'Shoulders'], 'Dumbbell', 'Strength', 'Front squat with dumbbells at the shoulders, then use the drive out of the bottom to press them overhead in one motion.'],
  ['Burpee', ['Full body'], 'Bodyweight', 'Strength', 'Squat down, kick the feet back to a plank, bring them back in, and jump up. Step instead of jumping to make it easier.'],
  ['Sled Push', ['Full body', 'Quads'], 'Other', 'Strength', 'Lean into the sled with arms extended and drive with short, powerful steps. Log the load and the distance in the reps field.'],

  // Cardio (machine-based; outdoor running/cycling are logged in Cardio)
  ['Rowing Machine', ['Full body', 'Back'], 'Machine', 'Cardio', 'Drive with the legs, then lean back slightly and pull the handle to the lower ribs. Return in reverse order: arms, body, legs.'],
  ['Stair Climber', ['Quads', 'Glutes', 'Calves'], 'Machine', 'Cardio', 'Stand tall and avoid leaning on the rails. Choose a pace you can sustain.'],
  ['Assault Bike', ['Full body'], 'Machine', 'Cardio', 'Push and pull the handles while pedaling. Great for intervals.'],
  ['Jump Rope', ['Calves', 'Full body'], 'Other', 'Cardio', 'Small hops on the balls of the feet, turning the rope from the wrists.'],

  // Mobility
  ['Hip Flexor Stretch', ['Quads', 'Glutes'], 'Bodyweight', 'Mobility', 'Half-kneeling, tuck the pelvis under and shift forward gently until you feel a stretch at the front of the back hip. Hold 30–60 seconds per side.'],
  ['World’s Greatest Stretch', ['Full body'], 'Bodyweight', 'Mobility', 'From a lunge, place the same-side hand inside the front foot, rotate the other arm to the ceiling, then shift back to stretch the hamstring. Repeat on both sides.'],
  ['Cat-Cow', ['Back', 'Core'], 'Bodyweight', 'Mobility', 'On hands and knees, alternate slowly between rounding and arching the spine with your breath.'],
  ['Thoracic Rotation', ['Back'], 'Bodyweight', 'Mobility', 'Side-lying with knees bent, open the top arm across your body toward the floor behind you, following it with your eyes.'],
  ['Band Pull-Apart', ['Shoulders', 'Back'], 'Band', 'Mobility', 'Hold a band at shoulder height with straight arms. Pull it apart until it touches your chest, squeezing the shoulder blades.'],
  ['Deep Squat Hold', ['Quads', 'Glutes'], 'Bodyweight', 'Mobility', 'Sink into a comfortable deep squat, holding onto something if needed. Breathe and hold 30–60 seconds.'],
  ['Hamstring Stretch', ['Hamstrings'], 'Bodyweight', 'Mobility', 'Heel on a low step, hinge forward from the hips with a flat back until you feel a stretch. Hold 30–60 seconds.'],
  ['Foam Rolling', ['Full body'], 'Other', 'Mobility', 'Roll slowly over tight areas for 30–90 seconds each. Keep the pressure moderate.'],
]

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

export const BUILTIN_EXERCISES: Exercise[] = ROWS.map(([name, muscles, equipment, type, instructions]) => ({
  id: `b_${slug(name)}`,
  createdAt: 0,
  updatedAt: 0,
  name,
  muscles,
  equipment,
  type,
  instructions,
  custom: false,
}))

export const MUSCLE_GROUPS: MuscleGroup[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Forearms',
  'Core',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Full body',
]
export const EQUIPMENT: Equipment[] = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Band', 'Other']
export const EXERCISE_TYPES: ExerciseType[] = ['Strength', 'Cardio', 'Mobility']
export const CARDIO_ACTIVITIES = ['Running', 'Walking', 'Cycling', 'Swimming', 'Hiking', 'Elliptical']
