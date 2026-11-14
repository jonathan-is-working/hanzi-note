import { Fragment, useEffect } from 'react'
import { onTap } from './adapters/reminders'
import { refreshReminder } from './app/services'
import { AppProvider, useApp } from './ui/AppContext'
import { NavBar } from './ui/m3/components'
import { TodayScreen } from './ui/screens/Today'
import { NotebookScreen } from './ui/screens/Notebook'
import { AddEntryScreen } from './ui/screens/AddEntry'
import { ImportScreen } from './ui/screens/Import'
import { EntryScreen } from './ui/screens/Entry'
import { ReviewScreen } from './ui/screens/Review'
import { SettingsScreen } from './ui/screens/Settings'
import { LicensesScreen } from './ui/screens/Licenses'
import { DiagnosticScreen } from './ui/screens/Diagnostic'

function Shell() {
  const { route, resetTo, error } = useApp()
  useEffect(() => {
    onTap(() => resetTo({ name: 'today' })) // FR-NOTIF-03 : la notification ouvre Aujourd'hui
    void refreshReminder().catch(() => undefined) // replanification à l'ouverture (no-op si désactivé)
  }, [resetTo])

  const tab = route.name === 'today' || route.name === 'notebook'
  // Clé d'écran : rejoue la transition d'entrée à chaque changement de destination.
  const key = route.name === 'entry' ? `entry-${route.id}` : route.name
  return (
    <div className={`app ${tab ? '' : 'no-nav'}`}>
      {error && <p className="error-box body-m" role="alert" style={{ margin: 16 }}>Stockage indisponible : {error}</p>}
      <Fragment key={key}>
        {route.name === 'today' && <TodayScreen />}
        {route.name === 'notebook' && <NotebookScreen />}
        {route.name === 'add' && <AddEntryScreen initialWord={route.word} />}
        {route.name === 'import' && <ImportScreen />}
        {route.name === 'entry' && <EntryScreen id={route.id} />}
        {route.name === 'review' && <ReviewScreen />}
        {route.name === 'settings' && <SettingsScreen />}
        {route.name === 'licenses' && <LicensesScreen />}
        {route.name === 'diagnostic' && <DiagnosticScreen />}
      </Fragment>
      {tab && <NavBar current={route.name as 'today' | 'notebook'} onNavigate={(t) => resetTo({ name: t })} />}
    </div>
  )
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>
}
