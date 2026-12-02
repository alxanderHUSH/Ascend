import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/Layout'
import { AuthProvider } from './lib/auth'
import { useApplyTheme, useSettings } from './lib/settings'
import { Dashboard } from './pages/Dashboard'
import { Onboarding } from './pages/Onboarding'
import { ProfilePage } from './pages/Profile'
import { NutritionPage, ProgressPage, TrainingPage } from './pages/Upcoming'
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
              <Route path="training" element={<TrainingPage />} />
              <Route path="nutrition" element={<NutritionPage />} />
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
