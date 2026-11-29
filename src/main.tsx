import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { I18nProvider } from './i18n'
import { VoiceProvider } from './voice/VoiceProvider'
import './styles.css'

// "/" locally and in Docker, "/neuros-rehab" on GitHub Pages.
const BASENAME = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL.slice(0, -1) || '/' : import.meta.env.BASE_URL

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <BrowserRouter basename={BASENAME}>
        <VoiceProvider>
          <App />
        </VoiceProvider>
      </BrowserRouter>
    </I18nProvider>
  </StrictMode>,
)
