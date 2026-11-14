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
        <button className="icon" aria-label="Paramètres" onClick={() => push({ name: 'settings' })}>⚙︎</button>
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
