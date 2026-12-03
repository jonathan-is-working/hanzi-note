/** Backup port: local native DocumentPicker plugin (Storage Access Framework). */
import { registerPlugin } from '@capacitor/core'

interface DocumentPickerPlugin {
  /** Opens "Save as" (ACTION_CREATE_DOCUMENT). NEVER pass the content here (see native plugin). */
  createDocument(o: { filename: string; mimeType: string }): Promise<{ uri: string }>
  /** Writes `content` as UTF-8 to a URI returned by createDocument. */
  writeDocument(o: { uri: string; content: string }): Promise<{ bytes: number }>
  /** Opens the picker (ACTION_OPEN_DOCUMENT) and returns the UTF-8 text. */
  openDocument(o: { mimeTypes: string[] }): Promise<{ uri: string; name: string | null; content: string }>
}

export const DocumentPicker = registerPlugin<DocumentPickerPlugin>('DocumentPicker')

/** Two-step export: pick the location, then write. */
export async function saveTextAs(filename: string, mimeType: string, content: string) {
  const { uri } = await DocumentPicker.createDocument({ filename, mimeType })
  const { bytes } = await DocumentPicker.writeDocument({ uri, content })
  return { uri, bytes }
}

/** True when the user dismissed the system picker. */
export const isCancelled = (e: unknown): boolean => (e as { code?: string } | null)?.code === 'CANCELLED' || /cancel/i.test(String(e))
