import type { LangPref } from '../i18n'

/** e2e builds stay in French so acceptance selectors keep matching; regular builds follow the system. */
export const DEFAULT_LANG: LangPref = import.meta.env.VITE_E2E === '1' ? 'fr' : 'system'
