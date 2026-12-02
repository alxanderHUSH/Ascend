import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/Layout'
import { AuthProvider } from './lib/auth'
import { useApplyTheme, useSettings } from './lib/settings'
import { Dashboard } from './pages/Dashboard'
import { Onboarding } from './pages/Onboarding'
import { ProfilePage } from './pages/Profile'
import { ProgressPage } from './pages/Upcoming'
import { FoodLogPage } from './features/nutrition/FoodLog'
import { FoodsPage } from './features/nutrition/Foods'
import { GroceryPage } from './features/nutrition/Grocery'
import { LabelScanPage } from './features/nutrition/LabelScan'
import { MealPlanPage } from './features/nutrition/MealPlan'
import { NutritionLayout } from './features/nutrition/NutritionLayout'
import { CardioPage } from './features/training/Cardio'
import { HistoryPage } from './features/training/History'
import { ExerciseDetail, LibraryPage } from './features/training/Library'
import { TrainingOverview } from './features/training/Overview'
import { RoutineEditor, RoutinesPage } from './features/training/Routines'
import { TrainingLayout } from './features/training/TrainingLayout'
import { WorkoutEditor } from './features/training/WorkoutEditor'
import { WhyPage } from './pages/Why'

export default function App() {
  const settings = useSettings()
  useApplyTheme(settings?.theme)

  if (!settings) return null // IndexedDB opening: a few ms

  return (
    <AuthProvider>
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
                <Route path="scan" element={<LabelScanPage />} />
                <Route path="plan" element={<MealPlanPage />} />
                <Route path="grocery" element={<GroceryPage />} />
              </Route>
              <Route path="progress" element={<ProgressPage />} />
              <Route path="profile" element={<ProfilePage settings={settings} />} />
              <Route path="why" element={<WhyPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      )}
    </AuthProvider>
  )
}
