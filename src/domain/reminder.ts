/**
 * Local reminder (FR-NOTIF-01/02): at most one notification per day, at the
 * chosen time, only if a KNOWN due date exists then and today's session
 * is not finished. No exactness guarantee (inexact alarm).
 */
export interface ReminderInput {
  now: Date
  hour: number
  minute?: number
  /** Due dates of active cards not yet reviewed today. */
  dueTimes: Date[]
  /** Today's queue empty after the last recompute (nothing left today). */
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
