import type { ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import Landing from './pages/Landing'
import Setup from './pages/Setup'
import Calibrate from './pages/Calibrate'
import Session from './pages/Session'
import Progress from './pages/Progress'
import FaceSession from './pages/FaceSession'
import { getProfile } from './lib/store'
import { LanguageSelect, useI18n } from './i18n'
import VoiceDock from './voice/VoiceDock'

function NeedsProfile({ children }: { children: ReactNode }) {
  return getProfile() ? <>{children}</> : <Navigate to="/setup" replace />
}

export default function App() {
  const { t } = useI18n()
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={28} height={28} />
          <span>Neuros</span>
        </NavLink>
        <nav>
          <NavLink to="/setup">{t('nav.setup')}</NavLink>
          <NavLink to="/calibrate">{t('nav.calibrate')}</NavLink>
          <NavLink to="/session">{t('nav.session')}</NavLink>
          <NavLink to="/face">{t('nav.face')}</NavLink>
          <NavLink to="/progress">{t('nav.progress')}</NavLink>
        </nav>
        <LanguageSelect />
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/calibrate" element={<NeedsProfile><Calibrate /></NeedsProfile>} />
          <Route path="/session" element={<NeedsProfile><Session /></NeedsProfile>} />
          <Route path="/face" element={<FaceSession />} />
          <Route path="/progress" element={<NeedsProfile><Progress /></NeedsProfile>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">{t('footer')}</footer>
      <VoiceDock />
    </div>
  )
}
