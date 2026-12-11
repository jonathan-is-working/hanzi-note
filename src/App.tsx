import { Fragment, useEffect } from 'react'
import { onTap } from './adapters/reminders'
import { refreshReminder } from './app/services'
import { t } from './i18n'
import { useLang } from './i18n/useLang'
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
import { TrainingScreen } from './ui/screens/Training'

function Shell() {
  const { route, resetTo, error } = useApp()
  useLang()
  useEffect(() => {
    onTap(() => resetTo({ name: 'today' })) // FR-NOTIF-03: the notification opens Today
    void refreshReminder().catch(() => undefined) // reschedule on launch (no-op when disabled)
  }, [resetTo])

  const tab = route.name === 'today' || route.name === 'notebook'
  // Screen key: replays the enter transition on every destination change.
  const key = route.name === 'entry' ? `entry-${route.id}` : route.name
  return (
    <div className={`app ${tab ? '' : 'no-nav'}`}>
      {error && <p className="error-box body-m" role="alert" style={{ margin: 16 }}>{t('app.storageError', { error })}</p>}
      <Fragment key={key}>
        {route.name === 'today' && <TodayScreen />}
        {route.name === 'notebook' && <NotebookScreen />}
        {route.name === 'add' && <AddEntryScreen initialWord={route.word} />}
        {route.name === 'import' && <ImportScreen />}
        {route.name === 'entry' && <EntryScreen id={route.id} ids={route.ids} />}
        {route.name === 'review' && <ReviewScreen />}
        {route.name === 'settings' && <SettingsScreen />}
        {route.name === 'licenses' && <LicensesScreen />}
        {route.name === 'training' && <TrainingScreen />}
      </Fragment>
      {tab && <NavBar current={route.name as 'today' | 'notebook'} onNavigate={(t) => resetTo({ name: t })} />}
    </div>
  )
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>
}
