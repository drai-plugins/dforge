// The owner's settings as this process knows them, and what the cockpit keeps with the project, under its main checkout.

import type { CockpitOptions } from '../../types'
import type { PlanSizes } from './handoff.mjs'
import { actedFrom, checkoutName, cockpitFile, cockpitFrom, cockpitUnreadWords, olderCockpit, olderUnreadWords, withOlderCockpit } from './kept.mjs'
import { fileUnread, noRepository } from './press.mjs'
import { DEFAULT_OPTIONS, OLDER_KEYS, differWords, givenOptions, optionsFrom, unreadWords, withGiven } from './settings.mjs'
import type { Safety, Switch } from './settings.mjs'
import { Refused, changeKept, errnoOf, homeOf, lastKept, lookKept, readKept, readyState, settingsPath, slash, versionOf } from './storage'
import type { Values } from './storage'
import { getView, getActed, putActed, getOptions, putOptions } from './state'
import { BUSY_WAITS, MINUTE_MS, PATIENT_WAITS, mem } from './memory'
import { currentRoot, realOf } from './plans'
import { changeStored, recordsFrom } from './run'
import { drawLine } from './seat'
import { saidAfter, say } from './start'
import { later } from './waits'
import { profileOf } from './worktree'

export type Run = { text: string; color?: string; bold?: boolean; dim?: boolean; on?: string; button?: string; at?: string; name?: string; parts?: Run[]; prompt?: string }
export type Card = { key: string; title: string; titleColor: string; icon: string; color: string; headline: Run[]; rows: Run[][] }

// An atom is written only when its value changed, so an unchanged reading draws nothing.
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** The settings file as this process knows it: what stood there when it could last be read, null before that; where it stands, null when a look has to read it; and that the last look could not read it. */
export type Settings = { value: Values | null; version: number | null; isUnread: boolean }

/**
 * The options as they stand now: the file is read only when it has changed.
 * One that cannot be read leaves them as this session knew them, at its start
 * the defaults, and the owner is told once.
 */
export async function loadOptions($: any): Promise<CockpitOptions> {
  const path = await settingsPath($)
  const last = mem.settings
  if (path !== null && (last.version === null || (await versionOf($, path)) !== last.version)) {
    // One that could not be read at the last look needs no patience: whoever asks will ask again.
    const kept = await readKept($, path, last.isUnread ? [] : undefined)
    // One that a press or a later look overtook is dropped: the next look reads what stands then.
    if (mem.settings === last) {
      mem.settings = { value: kept.value ?? last.value, version: kept.version, isUnread: kept.is === 'unreadable' }
      if (mem.settings.isUnread && !last.isUnread && mem.isInteractive) say($, unreadWords(path, await showOptions($)))
    }
  }
  return showOptions($)
}

/** The options as this process knows them, drawn: a clear empties the mod's state, and this fills it again. With no home folder, or before the file could be read, what is drawn is all there is. */
export async function showOptions($: any): Promise<CockpitOptions> {
  const shown = await getOptions($)
  const options = mem.settings.value === null ? shown : (optionsFrom(mem.settings.value) as CockpitOptions)
  if (!same(shown, options)) await putOptions($, () => options)
  if (mem.arePlansHidden !== options.hidden.includes('plans')) {
    mem.arePlansHidden = !mem.arePlansHidden
    drawLine($)
  }
  return options
}

/** Whether the owner has it on, asked before each act: another session may have turned it, and this one looks at the file by itself only while its pane stands. */
export async function isSwitchOn($: any, key: Switch): Promise<boolean> {
  return (await loadOptions($))[key]
}

/**
 * The options that this profile's own store kept before there was one settings
 * file go into it, once a profile: those it lacks, and none after a Reset.
 * They hold in this session at once, whatever becomes of the file; a session
 * that nobody sees leaves the rest to the next one that is seen, for what
 * gives way is told. A store or a file that cannot be read is asked again at
 * the next start; with no home folder no file takes them, and each session
 * goes by them anew, until a press of its own.
 */
export async function takeOver($: any): Promise<void> {
  const path = await settingsPath($)
  if (path === null) {
    // What is drawn already has come through a fresh load of this plugin, with what was pressed: it stays, and is kept here too, for a clear empties what is drawn.
    const drawn = await getOptions($)
    if (!same(drawn, DEFAULT_OPTIONS)) return void (mem.settings = { ...mem.settings, value: drawn })
  } else if (mem.settings.value === null || (await olderValue($, 'givenAt')) !== undefined) return
  const stored: Values = {}
  for (const key of OLDER_KEYS) stored[key] = await olderValue($, key)
  const given = givenOptions(stored)
  if (Object.keys(given).length === 0) return
  mem.settings = { ...mem.settings, value: withGiven(mem.settings.value ?? {}, given).value }
  await showOptions($)
  if (path !== null && mem.isInteractive) later($, () => giveOptions($, path, given))
}

/** The same in the file. The store keeps what it has, for a session or a dforge that is older, and when it gave it. */
async function giveOptions($: any, path: string, given: ReturnType<typeof givenOptions>): Promise<void> {
  let differs: ReturnType<typeof withGiven>['differs'] = []
  const { value } = await changeKept($, path, now => {
    const taken = withGiven(now, given)
    differs = taken.differs
    return same(taken.value, now) ? undefined : taken.value
  }, PATIENT_WAITS)
  await $.store.set('givenAt', await $.clock.now())
  if (differs.length > 0) say($, differWords(path, optionsFrom(value), given, differs))
}

/** Where a checkout's data stands: its main checkout, as the disk names it, and the name that the checkout goes by there. */
export type Spot = { main: string; name: string }
const spots = new Map<string, Spot>()

/**
 * The spot of the checkout at `at`, kept once it is known. One whose .git is a
 * folder is its own main checkout, and so is one outside Git; whose any other
 * is the engine says. Where it does not say so, nothing is known of what is
 * kept there, and that is never read as nothing.
 */
export async function spotOf($: any, at: string): Promise<Spot> {
  const known = spots.get(at)
  if (known !== undefined) return known
  const git = await $.fs.stat(`${at}/.git`).then(
    (one: any) => one.kind,
    (error: unknown) => (errnoOf(error) === 'ENOENT' ? 'none' : null),
  )
  const copy = git === 'dir' || git === null ? undefined : await $.vcs.detect({ path: at }).catch(() => undefined)
  const found = git === 'dir' ? at : (copy?.mainRoot ?? (git === 'none' && copy !== undefined ? at : null))
  if (found === null) throw new Refused(noRepository(at))
  const main = await realOf($, slash(found))
  const spot = { main, name: checkoutName(main, await realOf($, at)) }
  spots.set(at, spot)
  return spot
}

/** What the owner was told of the project's files, by its words, or by the file that cannot be read until it can be again; of this profile's own store by OLDER_STORE, once for good. */
export const toldOfFiles = new Set<string>()
const OLDER_STORE = "this profile's own store"
/** Says it once; what is told while a step is in hand waits for its end, for a clear takes along what is said before it. */
export function tellOnce($: any, words: string, key = words): void {
  if (!mem.isInteractive || toldOfFiles.has(key)) return
  toldOfFiles.add(key)
  if (mem.acting === null) say($, words)
  else saidAfter.push(words)
}

/**
 * The store that dforge had in this profile while it was installed as
 * dforge@darkraise, under the profile's folder. The host keeps a store by the
 * plugin's and the marketplace's name, so this dforge begins with an empty one.
 */
const FORMER_STORE = 'plugins/store/dforge_darkraise-928d457ff48c.json'
const FORMER_KEYS = [...OLDER_KEYS, 'givenAt', 'plans', 'sizes', 'fetched', 'runs']
let former: Promise<void> | null = null

/**
 * Copies that store into this plugin's own, from which all of it goes on as
 * below; its file stays as it is. Once for a profile that has one, and a key
 * that another session brought first stays as that one left it. A file that
 * cannot be read rejects in the host's words for a store.
 */
async function bringFormer($: any): Promise<void> {
  if ((await $.store.get('broughtAt')) !== undefined) return
  const path = `${await profileFolder($)}/${FORMER_STORE}`
  const { is, value: held } = await lookKept($, path)
  if (is === 'none') return
  if (held === null) throw new Error(`store file ${path} is unreadable`)
  for (const key of FORMER_KEYS) if (held[key] !== undefined) await $.store.set(key, held[key], { ifVersion: 0 })
  await $.store.set('broughtAt', await $.clock.now())
}

/** The folder of this profile. */
async function profileFolder($: any): Promise<string> {
  return slash((await profileOf($)) ?? `${(await homeOf($)) || '~'}/.claude`)
}

/**
 * What this profile's own store holds under `key`, where every dforge before
 * 1.0.0 kept what it kept; undefined for an empty store, and for none. One
 * that cannot be read rejects every call until its file is mended or gone, and
 * the owner is told once: what it holds does not go over meanwhile.
 */
export async function olderValue($: any, key: string): Promise<unknown> {
  try {
    former ??= bringFormer($)
    await former
    return await $.store.get(key)
  } catch (error) {
    former = null
    if (!toldOfFiles.has(OLDER_STORE)) tellOnce($, olderUnreadWords(error, `${await profileFolder($)}/plugins/store/`), OLDER_STORE)
    throw error
  }
}

type Older = NonNullable<ReturnType<typeof olderCockpit>>
/** What this profile's store holds of the project, by the checkout that it was asked for from: an older dforge wrote it. Null for nothing, and once the project's file has it. */
export const olders = new Map<string, Older | null>()

/** The same, read at the first look at a checkout; it then goes into the project's file by itself. A store that does not answer holds nothing. */
async function olderOf($: any, at: string, spot: Spot): Promise<Older | null> {
  const known = olders.get(at)
  if (known !== undefined) return known
  const [plans, sizes, fetched] = await Promise.all(['plans', 'sizes', 'fetched'].map(key => olderValue($, key).then(recordsFrom, () => ({}))))
  const older = olderCockpit({ plans: plans!, sizes: sizes!, fetched: fetched! }, { ...spot, at })
  olders.set(at, older)
  if (older !== null) later($, () => changeCockpit($, at, value => value, PATIENT_WAITS))
  return older
}

/** What stands with the project of the checkout at `at`, its own pick among it. A file that cannot be read is as this session knew it, and the owner is told; one that it never could tells nothing. */
export async function cockpitAt($: any, at: string): Promise<{ plan: string | undefined; sizes: PlanSizes[]; fetchedAt: number | null }> {
  const spot = await spotOf($, at)
  const path = cockpitFile(spot.main)
  const [kept, older] = [await lookKept($, path), await olderOf($, at, spot)]
  if (kept.is === 'unreadable') tellOnce($, cockpitUnreadWords(path), path)
  else toldOfFiles.delete(path)
  const value = kept.value ?? lastKept(path) ?? (older === null ? null : {})
  if (value === null) throw new Refused(fileUnread(path))
  const { picked, sizes, fetchedAt } = cockpitFrom(older === null ? value : withOlderCockpit(value, older.value))
  return { plan: picked[spot.name], sizes, fetchedAt }
}

/**
 * Changes what stands with the project, where dforge is used: `change` gets
 * the file as it stands, with what the store of an older dforge held, and the
 * name this checkout goes by there. Only a press writes anew a file that
 * cannot be read.
 */
export async function changeCockpit($: any, at: string, change: (value: Values, name: string) => Values, waits: readonly number[], isPress = false): Promise<void> {
  if (!(await $.fs.exists(`${at}/docs/dforge`).catch(() => false))) return
  const spot = await spotOf($, at)
  const path = cockpitFile(spot.main)
  await readyState($, spot.main).catch((error: Error) => {
    tellOnce($, error.message)
    throw error
  })
  const older = await olderOf($, at, spot)
  await changeKept(
    $,
    path,
    value => {
      const next = change(older === null ? value : withOlderCockpit(value, older.value), spot.name)
      return same(next, value) ? undefined : next
    },
    waits,
    isPress ? () => lastKept(path) ?? {} : undefined,
  )
  if (older === null || olders.get(at) === null) return
  olders.set(at, null)
  // What the store does not give up is taken again by the next session, which finds it in the file.
  for (const [name, keys] of Object.entries(older.keys)) {
    if (keys.length === 0) continue
    await changeStored($, name, stored => Object.fromEntries(Object.entries(stored).filter(([key]) => !keys.includes(key))), BUSY_WAITS).catch(() => undefined)
  }
}

/** When this session last did each thing by itself, by checkout: all there is of it in a project without docs/dforge/, and what keeps the file from more than one write a minute. */
const actsSeen = new Map<string, Record<string, number>>()

/** dforge just did it by itself: its time goes to the project's file. One that the disk does not take is dropped. */
export function acted($: any, key: Switch | Safety): void {
  later($, async () => {
    const [at, now] = [await currentRoot($), await $.clock.now()]
    const seen = actsSeen.get(at) ?? {}
    if (now - (seen[key] ?? -Infinity) < MINUTE_MS) return
    actsSeen.set(at, { ...seen, [key]: now })
    await changeCockpit($, at, value => ({ ...value, acted: { ...recordsFrom(value.acted), [key]: now } }), []).catch(() => undefined)
    if ((await getView($)) === 'automatic') await showActed($)
  })
}

export async function showActed($: any): Promise<void> {
  const at = await currentRoot($)
  const kept = await spotOf($, at).then(({ main }) => lookKept($, cockpitFile(main))).catch(() => null)
  const value = actedFrom(kept?.value ?? {}, actsSeen.get(at))
  if (!same(await getActed($), value)) await putActed($, () => value)
}
