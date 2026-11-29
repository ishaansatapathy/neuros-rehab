import { useI18n } from '../i18n'
import { useVoice } from './VoiceProvider'

/**
 * The always-present microphone: one tap to talk, a clear "speak now" signal, the live transcript, and what the
 * assistant last said.
 */
export default function VoiceDock() {
  const { t } = useI18n()
  const { supported, enabled, phase, setEnabled, interim, heard, assistant, errorKey } = useVoice()

  const status = !supported
    ? t('voice.unsupported')
    : errorKey
      ? t(errorKey)
      : phase === 'listening'
        ? t('voice.micOn')
        : phase === 'speaking'
          ? t('voice.appSpeaking')
          : phase === 'starting'
            ? t('voice.starting')
            : t('voice.micOff')

  return (
    <div className={`voice-dock phase-${phase}`} role="region" aria-live="polite">
      <button
        className="mic"
        disabled={!supported}
        onClick={() => setEnabled(!enabled)}
        aria-pressed={enabled}
        aria-label={enabled ? t('voice.stopListening') : t('voice.tapToTalk')}
      >
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden>
          <path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
        </svg>
      </button>
      <div className="voice-text">
        <div className="voice-status">{status}</div>
        {(interim || heard) && (
          <div className="voice-heard"><strong>{t('voice.you')}:</strong> {interim || heard}</div>
        )}
        {assistant && <div className="voice-assistant">🗣️ {assistant}</div>}
        {!interim && !heard && !assistant && supported && <div className="voice-hint">{t('voice.dockHint')}</div>}
      </div>
    </div>
  )
}
