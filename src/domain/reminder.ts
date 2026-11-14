/**
 * Rappel local (FR-NOTIF-01/02) : au plus une notification par jour, à l'heure
 * choisie, seulement si une échéance CONNUE existe à ce moment et que la séance
 * du jour n'est pas terminée. Aucune promesse d'exactitude (alarme inexacte).
 */
export interface ReminderInput {
  now: Date
  hour: number
  minute?: number
  /** Échéances des cartes actives non encore revues aujourd'hui. */
  dueTimes: Date[]
  /** File du jour vide après le dernier recalcul (rien à faire aujourd'hui). */
  todayQueueEmpty: boolean
}

export function nextReminder(i: ReminderInput): Date | null {
  for (let dayOffset = 0; dayOffset < 2; dayOffset++) {
    const at = new Date(i.now)
    at.setDate(at.getDate() + dayOffset)
    at.setHours(i.hour, i.minute ?? 0, 0, 0)
    if (at.getTime() <= i.now.getTime()) continue
    const somethingDue = i.dueTimes.some((d) => d.getTime() <= at.getTime())
    if (!somethingDue) continue
    if (dayOffset === 0 && i.todayQueueEmpty && !i.dueTimes.some((d) => d.getTime() > i.now.getTime() && d.getTime() <= at.getTime())) continue
    return at
  }
  return null
}
