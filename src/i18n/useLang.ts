import { useSyncExternalStore } from 'react'
import { lang, subscribe, type Lang } from '.'

/** Re-renders the caller when the interface language changes. */
export const useLang = (): Lang => useSyncExternalStore(subscribe, lang, lang)
