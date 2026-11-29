import type { ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import Landing from './pages/Landing'
import Setup from './pages/Setup'
import Calibrate from './pages/Calibrate'
import Session from './pages/Session'
import Progress from './pages/Progress'
import { getProfile } from './lib/store'

function NeedsProfile({ children }: { children: ReactNode }) {
  return getProfile() ? <>{children}</> : <Navigate to="/setup" replace />
}

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/logo.svg" alt="" width={28} height={28} />
          <span>Neuros</span>
        </NavLink>
        <nav>
          <NavLink to="/setup">Profile &amp; plan</NavLink>
          <NavLink to="/calibrate">Healthy hand</NavLink>
          <NavLink to="/session">Session</NavLink>
          <NavLink to="/progress">Progress</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/calibrate" element={<NeedsProfile><Calibrate /></NeedsProfile>} />
          <Route path="/session" element={<NeedsProfile><Session /></NeedsProfile>} />
          <Route path="/progress" element={<NeedsProfile><Progress /></NeedsProfile>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">
        Neuros prototype · runs fully in your browser · camera video never leaves this device
      </footer>
    </div>
  )
}
