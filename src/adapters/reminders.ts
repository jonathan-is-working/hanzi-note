/**
 * Port Reminders : @capacitor/local-notifications 8.3.1.
 * Opt-in uniquement ; isExactNotification:false (alarme inexacte) ; 1 notification max (id fixe).
 * Aucune fonction de ce module n'est appelée tant que l'utilisateur n'a pas activé le rappel.
 */
import { LocalNotifications } from '@capacitor/local-notifications'

const ID = 1

export async function permissionState() {
  return (await LocalNotifications.checkPermissions()).display
}

export async function requestPermission() {
  return (await LocalNotifications.requestPermissions()).display
}

export async function cancelReminder() {
  await LocalNotifications.cancel({ notifications: [{ id: ID }] }).catch(() => undefined)
}

export async function scheduleReminder(at: Date, body: string) {
  await cancelReminder()
  await LocalNotifications.schedule({
    notifications: [{ id: ID, title: 'HanziNote', body, schedule: { at, allowWhileIdle: false }, isExactNotification: false, extra: { open: 'today' } }],
  })
}

export async function pending(): Promise<Date | null> {
  const p = (await LocalNotifications.getPending()).notifications.find((n) => n.id === ID)
  return p?.schedule?.at ? new Date(p.schedule.at) : null
}

export function onTap(handler: () => void) {
  void LocalNotifications.addListener('localNotificationActionPerformed', () => handler())
}
