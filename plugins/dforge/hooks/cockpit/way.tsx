// The one way in of every press: of the pane and its keys, of the card, and by the command. What may keep it from going press.mjs says, asked by each of those below before it does anything.

import { askRun, pressRun, stopRun } from './ask'
import { dismissLanding } from './answers'
import { askDeferred, pressDeferred, pressDesign } from './deferred'
import { DEFERRED_BUTTONS, HANDOFF_BUTTONS } from './draw'
import { notHanded, onHand, pressHand } from './handoff'
import { pressCopy, pressHanded, pressLanding, pressLeave, pressOnce } from './land'
import { COMMAND, mem } from './memory'
import { LANDINGS_OF, busyWith, noSuchPlan, notDone, notOurs } from './press.mjs'
import type { LandingPress, RemovePress } from './press.mjs'
import { REMOVE_LABELS, pressRemove } from './remove'
import { askResume, openList, pressHandoff } from './resume'
import type { Resumed } from './resume'
import { runNameOf, runPlanOf } from './run.mjs'
import { openWhole, pressHead, showView } from './seat'
import { OPENED, planHere, planNamed, refusedBy, runPlanned, say } from './start'
import { backgroundRun, pressBackground } from './subs'
import { DESIGNS_LIST, HANDOFFS_LIST, HAND_BUTTONS } from './view.mjs'

/**
 * What a button was drawn with. `at`: what it stands beside, a worktree, a plan, a note, an item or a list; `due`: what its Resume
 * sends, and `line` what its Copy prompt hands out; `mayClear`: whether the surface that it stands on may clear the conversation;
 * `isPicking`: the Deferred list stands there.
 */
type Drawn = { at?: string | undefined; due?: Resumed | undefined; line?: string | undefined; mayClear?: boolean; isPicking?: boolean; surface?: string }

/** A press on a button of the pane or of the run's question, or on its key. */
export async function pressButton($: any, label: string, { at, due, line, mayClear = true, isPicking = false, surface = 'terminal' }: Drawn = {}): Promise<unknown> {
  if (label === 'Back') return pressHead($, label)
  if (label === 'Hand off') return onHand($)
  if (label === 'Run in background') return pressBackground($)
  if (label === 'Leave') return pressLeave($)
  if (label === 'Copy' || label === 'Copy path') return pressCopy($, surface)
  if (HAND_BUTTONS.includes(label)) return pressOnce('hand', () => pressHanded($, label, at ?? '', line, surface))
  if (label in LANDINGS_OF) return pressLanding($, label as LandingPress, at, mayClear)
  if (label === 'Dismiss' && at !== undefined) return dismissLanding($, at)
  if (REMOVE_LABELS.includes(label)) return pressRemove($, label as RemovePress, at)
  if (label === 'Plan' || at === DESIGNS_LIST) return pressDesign($, label, at, mayClear)
  if (at === HANDOFFS_LIST) return pressHandoff($, label, undefined)
  if (DEFERRED_BUTTONS.includes(label) || (label === 'More' && isPicking)) return pressDeferred($, label, at, mayClear)
  if (HANDOFF_BUTTONS.includes(label)) return pressHandoff($, label, due)
  return pressRun($, label, false, at)
}

async function holdsDraft($: any): Promise<boolean> {
  return ((await $.prompt.read().catch(() => null))?.text ?? '').trim() !== ''
}

/** The card's one button, which does what the pane's does; what takes more than a press opens the whole view. `piece`: the plan whose landing its Stop is for, where the card names one in the place of a plan. */
export async function pressCard($: any, label: string, due: Resumed | undefined, piece?: string): Promise<unknown> {
  if (label === 'Resume' || label === 'Hand off') return pressButton($, label, { due })
  // With words in the input the host gives no whole window but some rows over it, which would hide the most of what is asked.
  if (label !== 'Stop' && mem.room?.isFullscreen === true && (await holdsDraft($))) return say($, notDone('Cockpit not opened', busyWith({ is: 'text' })))
  if (label === 'Auto run' || label === 'Go on' || label === 'Stop') return pressRun($, label, true, label === 'Stop' ? piece : undefined)
  if (label === 'Open') {
    await showView($, 'cards')
    return openWhole($)
  }
  const said = await (label === 'Deferred' ? askDeferred($, true) : openList($, true))
  if (said !== OPENED) say($, said)
}

/** What a typed `command` answers that presses: `handoff`, `run`, `run <plan>`, `stop` and `resume`; null for other words. */
export async function pressTyped($: any, command: string, args: string): Promise<string | null> {
  if (args === 'handoff') {
    const said = await pressHand($).catch((error: unknown) => notHanded(refusedBy(error)))
    return said === null ? 'The session writes its note, then goes on from it in a cleared conversation.' : `${said[0]!.toUpperCase()}${said.slice(1)}`
  }
  if (args === 'run' || (/^run\b/.test(args) && mem.writing !== null)) return askRun($, { isTyped: true })
  if (args === 'stop') return stopRun($, undefined, command === COMMAND)
  if (args === 'resume') return askResume($).catch((error: unknown) => notDone('Not resumed', refusedBy(error)))
  const name = runNameOf(args)
  const named = name === null ? null : await planNamed($, name).catch(() => null)
  if (name !== null && named === null) return notDone(NOT_STARTED, noSuchPlan(name, command))
  const written = named ?? runPlanOf(args)
  if (typeof written !== 'string') return null
  // A plan a worktree of this main checkout builds, and no session there: its background session starts.
  const inBackground = await backgroundRun($, written).catch(() => null)
  if (inBackground !== null) return inBackground
  const planned = await planHere($, written)
  if (planned === null) return null
  return planned.folder === null ? runPlanned($, planned.plan).catch((error: unknown) => notDone(NOT_STARTED, refusedBy(error))) : notDone(NOT_STARTED, notOurs(written, planned.folder))
}
const NOT_STARTED = 'Auto run not started'
