import { useEffect } from 'react'
import { onTap } from './adapters/reminders'
import { refreshReminder } from './app/services'
import { AppProvider, useApp } from './ui/AppContext'
import { TodayScreen } from './ui/screens/Today'
import { NotebookScreen } from './ui/screens/Notebook'
import { AddEntryScreen } from './ui/screens/AddEntry'
import { ImportScreen } from './ui/screens/Import'
import { EntryScreen } from './ui/screens/Entry'
import { ReviewScreen } from './ui/screens/Review'
import { SettingsScreen } from './ui/screens/Settings'
import { LicensesScreen } from './ui/screens/Licenses'
import { DiagnosticScreen } from './ui/screens/Diagnostic'
import './App.css'

function Shell() {
  const { route, push, resetTo, error } = useApp()
  useEffect(() => {
    onTap(() => resetTo({ name: 'today' })) // FR-NOTIF-03 : la notification ouvre Aujourd'hui
    void refreshReminder().catch(() => undefined) // replanification à l'ouverture (no-op si désactivé)
  }, [resetTo])

  const tab = route.name === 'today' || route.name === 'notebook'
  return (
    <div className="app">
      <header className="top">
        <h1>HanziNote</h1>
        <button className="icon" aria-label="Paramètres" onClick={() => push({ name: 'settings' })}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </header>
      {error && <p className="error">Erreur de stockage : {error}</p>}
      <main>
        {route.name === 'today' && <TodayScreen />}
        {route.name === 'notebook' && <NotebookScreen />}
        {route.name === 'add' && <AddEntryScreen initialWord={route.word} />}
        {route.name === 'import' && <ImportScreen />}
        {route.name === 'entry' && <EntryScreen id={route.id} />}
        {route.name === 'review' && <ReviewScreen />}
        {route.name === 'settings' && <SettingsScreen />}
        {route.name === 'licenses' && <LicensesScreen />}
        {route.name === 'diagnostic' && <DiagnosticScreen />}
      </main>
      {tab && (
        <nav className="tabs">
          <button className={route.name === 'today' ? 'on' : ''} onClick={() => resetTo({ name: 'today' })}>Aujourd’hui</button>
          <button className={route.name === 'notebook' ? 'on' : ''} onClick={() => resetTo({ name: 'notebook' })}>Carnet</button>
        </nav>
      )}
    </div>
  )
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>
}
