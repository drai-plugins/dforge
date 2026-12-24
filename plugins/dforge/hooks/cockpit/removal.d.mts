// Types for removal.mjs.
import type { FsEntry } from 'claude-code'

/** What it asks of `$.fs`. */
export type LeftFs = {
  stat: (path: string) => Promise<{ kind: string; isLink: boolean }>
  list: (path: string) => Promise<readonly Pick<FsEntry, 'name' | 'kind' | 'isLink'>[]>
  remove: (path: string) => Promise<void>
}
export function clearLeft(fs: LeftFs, folder: string): Promise<string | null>
