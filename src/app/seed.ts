/**
 * Starter word list, added once on first launch when the notebook is empty
 * (never in e2e builds, never again once marked, even if the words are deleted).
 */
import * as db from '../adapters/db'
import { toNewEntry } from '../ui/draft'
import { emptyDraft } from '../ui/components/EntryFields'

const SEED_KEY = 'seed_v1'

const LISTS: Array<{ theme: string; words: Array<[string, string, string]> }> = [
  {
    theme: 'Météo',
    words: [
      ['天气', 'tiānqì', 'météo'], ['冷', 'lěng', 'froid'], ['热', 'rè', 'chaud'], ['风', 'fēng', 'vent'],
      ['云', 'yún', 'nuage'], ['怎么样', 'zěnmeyàng', 'comment'], ['雨', 'yǔ', 'pluie'], ['雪', 'xuě', 'neige'],
      ['会', 'huì', 'pouvoir (possibilité)'], ['来', 'lái', 'venir'],
    ],
  },
  {
    theme: 'Adverbes de fréquence',
    words: [
      ['总是', 'zǒngshì', 'toujours'], ['经常', 'jīngcháng', 'souvent'], ['常常', 'chángcháng', 'souvent'],
      ['有时候', 'yǒushíhou', 'parfois'], ['很少', 'hěnshǎo', 'rarement'], ['从不', 'cóngbù', 'jamais'],
    ],
  },
]

export async function seedIfEmpty(): Promise<void> {
  if (import.meta.env.VITE_E2E === '1') return
  if (await db.getSetting<boolean>(SEED_KEY, false)) return
  if ((await db.listEntries()).length === 0) {
    await db.addEntries(LISTS.flatMap(({ theme, words }) =>
      words.map(([simplified, pinyin, meaning_fr]) => toNewEntry({ ...emptyDraft(simplified), pinyin, meaning_fr }, null, theme))))
  }
  await db.setSetting(SEED_KEY, true)
}
