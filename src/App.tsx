import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/Layout'
import { AuthProvider, useAuth } from './lib/auth'
import { usePushScheduleSync } from './lib/push'
import type { Reminder } from './lib/types'
import { useApplyTheme, useSettings } from './lib/settings'
import { Dashboard } from './pages/Dashboard'
import { Onboarding } from './pages/Onboarding'
import { ProfilePage } from './pages/Profile'
import { CheckinPage } from './features/checkin/CheckinPage'
import { BodyPage } from './features/progress/Body'
import { HabitsPage } from './features/progress/Habits'
import { PhotosPage } from './features/progress/Photos'
import { ProgressLayout } from './features/progress/ProgressLayout'
import { RecoveryPage } from './features/progress/Recovery'
import { ReportsPage } from './features/progress/Reports'
import { TrendsPage } from './features/progress/Trends'
import { FoodLogPage } from './features/nutrition/FoodLog'
import { FoodsPage } from './features/nutrition/Foods'
import { GroceryPage } from './features/nutrition/Grocery'
import { MealPlanPage } from './features/nutrition/MealPlan'
import { NutritionLayout } from './features/nutrition/NutritionLayout'
import { CardioPage } from './features/training/Cardio'
import { HistoryPage } from './features/training/History'
import { ExerciseDetail, LibraryPage } from './features/training/Library'
import { TrainingOverview } from './features/training/Overview'
import { RoutineEditor, RoutinesPage } from './features/training/Routines'
import { TrainingLayout } from './features/training/TrainingLayout'
import { WorkoutEditor } from './features/training/WorkoutEditor'

export default function App() {
  const settings = useSettings()
  useApplyTheme(settings?.theme)

  if (!settings) return null // IndexedDB opening: a few ms

  return (
    <AuthProvider>
      <PushScheduleSync reminders={settings.reminders} />
      {!settings.onboarded ? (
        <Onboarding settings={settings} />
      ) : (
        <BrowserRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<Dashboard settings={settings} />} />
              <Route path="training" element={<TrainingLayout />}>
                <Route index element={<TrainingOverview settings={settings} />} />
                <Route path="routines" element={<RoutinesPage />} />
                <Route path="routines/:id" element={<RoutineEditor />} />
                <Route path="library" element={<LibraryPage />} />
                <Route path="exercise/:id" element={<ExerciseDetail />} />
                <Route path="cardio" element={<CardioPage settings={settings} />} />
                <Route path="history" element={<HistoryPage settings={settings} />} />
                <Route path="workout/:id" element={<WorkoutEditor />} />
              </Route>
              <Route path="nutrition" element={<NutritionLayout />}>
                <Route index element={<FoodLogPage settings={settings} />} />
                <Route path="foods" element={<FoodsPage />} />
                <Route path="plan" element={<MealPlanPage />} />
                <Route path="grocery" element={<GroceryPage />} />
              </Route>
              <Route path="progress" element={<ProgressLayout />}>
                <Route index element={<TrendsPage settings={settings} />} />
                <Route path="body" element={<BodyPage settings={settings} />} />
                <Route path="photos" element={<PhotosPage />} />
                <Route path="recovery" element={<RecoveryPage settings={settings} />} />
                <Route path="habits" element={<HabitsPage />} />
                <Route path="reports" element={<ReportsPage settings={settings} />} />
              </Route>
              <Route path="checkin" element={<CheckinPage />} />
              <Route path="coach" element={<Navigate to="/checkin" replace />} />
              <Route path="profile" element={<ProfilePage settings={settings} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      )}
    </AuthProvider>
  )
}

function PushScheduleSync({ reminders }: { reminders: Reminder[] }) {
  const { session } = useAuth()
  usePushScheduleSync(reminders, Boolean(session))
  return null
}
