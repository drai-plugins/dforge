// Drawing: runs, rows, cards and the pages of the settings, in the terminal and in the app.

import type { CockpitView, OpenAtStart } from '../../types'
import { appMark, appRow, appRun } from './desktop'
import { iconsOf, setOn } from './icons.mjs'
import type { IconSet } from './icons.mjs'
import { RADIOS, automaticRows, iconsRows, resetRows, settingsRows } from './pages.mjs'
import { paint } from './palette.mjs'
import type { CardKey, Switch } from './settings.mjs'
import { settingsPath } from './storage'
import { rowsInApp } from './view.mjs'
import { getActed, getOptions, getContext, getUsage, getMinute } from './state'
import { FILL } from './memory'
import type { Card, Run } from './project'
import { askReset, compactionOf, keepOptions, moveBudget, openPage, pressFetch, pressHead, pressSwitch, resetOptions, setOption, toggleCardShown } from './seat'

function drawRuns(table: any, key: string, runs: Run[]) {
  if (table.isDesktop) return runs.map((one, index) => appRun(table, `${key}-${index}`, one))
  const { Text } = table
  return runs.map((one, index) => (
    <Text key={`${key}-${index}`} color={paint(table.palette, one.color)} backgroundColor={paint(table.palette, one.on)} bold={one.bold} dimColor={one.dim}>
      {one.text}
    </Text>
  ))
}

// The buttons of the header, of the cards and of the auto run's question, by the label the view gives them.
export const BUTTONS: Record<string, { key: string; hotkey?: string; inWhole?: string }> = {
  // In the whole view the host writes a key before its button's sign, and `[: ◂` reads like a broken bracket.
  '◂': { key: 'plan-previous', hotkey: '[', inWhole: 'p' },
  '▸': { key: 'plan-next', hotkey: ']', inWhole: 'n' },
  Settings: { key: 'pane-settings', hotkey: 's' },
  Refresh: { key: 'pane-refresh', hotkey: 'r' },
  // The card's own: the whole view, where the way on takes more than one press.
  Open: { key: 'open', hotkey: 'o' },
  'Auto run': { key: 'run-ask', hotkey: 'a' },
  'Go on': { key: 'run-ask', hotkey: 'a' },
  Stop: { key: 'run-stop', hotkey: 'x' },
  Dismiss: { key: 'run-dismiss', hotkey: 'd' },
  Start: { key: 'run-start' },
  'Go on here': { key: 'run-here' },
  'Fresh session': { key: 'run-fresh' },
  "The run's work": { key: 'run-theirs' },
  Mine: { key: 'run-mine' },
  Cancel: { key: 'run-cancel' },
  Back: { key: 'run-back', hotkey: 'b' },
  Resume: { key: 'resume', hotkey: 'e' },
  Handoffs: { key: 'handoffs', hotkey: 'l' },
  More: { key: 'handoffs-more' },
  'Hand off': { key: 'hand-off', hotkey: 'h' },
  'Run in background': { key: 'run-background' },
  Merge: { key: 'land-merge' },
  'Pull request': { key: 'land-pr' },
  'It is merged': { key: 'land-merged' },
  Leave: { key: 'leave' },
  Copy: { key: 'copy' },
  'Copy path': { key: 'copy' },
  'Copy prompt': { key: 'copy-prompt' },
  'Put in input': { key: 'put-in' },
  Remove: { key: 'remove' },
  'Force remove': { key: 'remove-force' },
  'Keep it': { key: 'remove-keep' },
  Retry: { key: 'remove-retry' },
  OK: { key: 'remove-ok' },
  Deferred: { key: 'deferred', hotkey: 'f' },
  // The row of what is deferred: the same button by another word, for a card has one of the two.
  Show: { key: 'deferred', hotkey: 'f' },
  Pick: { key: 'pick' },
  'Plan them': { key: 'deferred-plan' },
  // Over the whole window no plugin hears a key that no button has: there it is the one that steps back.
  'Close list': { key: 'deferred-close', hotkey: 'f', inWhole: 'b' },
  Plan: { key: 'plan' },
}
export const DEFERRED_BUTTONS = ['Deferred', 'Show', 'Pick', 'Plan them', 'Close list']

export const HANDOFF_BUTTONS = ['Resume', 'Handoffs', 'More']

// One row of the view, already cut to its width: its words, and its buttons among them, whose presses answer soon, whatever they wait for. The key is the one's alone that `at` does not tell from another.
export function drawRow(table: any, key: string, row: Run[], onPress: (label: string, at?: string) => unknown) {
  const { Box, Button, Text } = table
  const drawButton = (one: Run) => {
    const label = one.button!
    // One of a page goes by a name of its own.
    const { key: name, hotkey, inWhole = hotkey }: { key: string; hotkey?: string; inWhole?: string } = one.name === undefined ? BUTTONS[label]! : { key: one.name, hotkey: PAGE_KEYS[one.name] }
    const at = one.name ?? one.at
    const own = one.at === undefined ? name : `${name}-${one.at}`
    // One in words of its own: an item of the Deferred list, Copied, and the header's. The host has its key where no plugin hears one: on the desktop and in the whole view.
    if (one.text !== `[ ${label} ]`) {
      return (
        <Button key={own} label={label} hotkey={table.isDesktop ? hotkey : table.isWhole ? inWhole : undefined} plain hover={{ bold: true }} onPress={() => table.answers(() => onPress(label, at))}>
          {drawRuns(table, own, one.parts ?? [one])}
        </Button>
      )
    }
    const isBack = table.isWhole && inWhole !== hotkey
    return <Button key={own} label={label} hotkey={isBack ? inWhole : one.at === undefined ? hotkey : undefined} onPress={() => table.answers(() => onPress(label, at))} />
  }
  if (table.isDesktop) return appRow(table, key, row, drawButton)
  if (!row.some(one => one.button !== undefined)) {
    return (
      <Box key={key}>
        <Text wrap="truncate-end">{row.length === 0 ? ' ' : drawRuns(table, key, row)}</Text>
      </Box>
    )
  }
  return (
    <Box key={key} flexDirection="row">
      {row.map((one, index) => (one.button === undefined ? <Text key={`${key}-${index}`}>{drawRuns(table, `${key}-${index}`, [one])}</Text> : drawButton(one)))}
    </Box>
  )
}

/** The icons of the picked set, as the surface can draw them. */
export const iconsFor = (table: any, set: IconSet) => iconsOf(setOn(table.isDesktop, set))

/** The rows of a page or a card that a surface draws: the app's with the buttons it has, and no blank ones between them, for they stand apart by the layout. */
export const rowsFor = (table: any, rows: Run[][]): Run[][] => (table.isDesktop ? rowsInApp(rows, table.handed, table.width) : rows)

// What the pane holds: its first row stays, the header or a page's title with Back, and of the rest the terminal counts
// what lies below its edge. The app scrolls the whole of it, and sets apart by `gap`.
export function drawPage(table: any, first: unknown, rest: unknown[], gap = 'sm') {
  const { Box, isDesktop, isWhole, columns, covered } = table
  if (isDesktop) {
    return (
      <Box key="page" flexDirection="column" gap={gap}>
        {first}
        {rest}
      </Box>
    )
  }
  return (
    <Box key="page" flexDirection="column" width={isWhole ? columns : undefined}>
      {first}
      {covered}
      <Box key="page-rest" flexDirection="column" overflowY="scroll">
        {rest}
      </Box>
    </Box>
  )
}

/** The cells of the mark before a title in the app, and so of a phase's. */
const MARK_CELLS = 2

// A rounded frame in the card's colour: its title button and headline on the
// first row, its rows below, each already cut to the frame by the view. With no
// `onToggle` the title is no button. The app gives a Button an edge of its own,
// but for one that holds a Box: its title begins where the rows do.
export function drawCard(table: any, card: Card, isCollapsed: boolean, onToggle: (() => unknown) | null, onPress: (label: string, at?: string) => unknown) {
  const { Box, Button, Text } = table
  const label = `${isCollapsed ? '▸' : '▾'} ${card.title}`
  // The app sizes a title, and has the account's own colour on the frame alone.
  const isDesktop: boolean = table.isDesktop
  const loud = isDesktop ? { size: 'heading', weight: 'semibold' } : { bold: true }
  const tint = isDesktop ? (table.palette[card.color] ?? table.palette.gray) : paint(table.palette, card.color)
  const title = [
    isDesktop ? (
      <Box key="mark" width={MARK_CELLS} flexShrink={0}>
        <Text color={tint}>{appMark(isCollapsed ? '▸' : '▾')}</Text>
      </Box>
    ) : <Text key="mark" color={tint}>{isCollapsed ? '▸ ' : '▾ '}</Text>,
    ...(card.titleColor === ''
      ? // A title of its own (the email) in the ink: the account's pastels do not read on a light theme.
        [<Text key="icon" color={tint} {...loud}>{`${card.icon} `}</Text>, <Text key="title" {...loud}>{card.title}</Text>]
      : [<Text key="title" color={tint} {...loud}>{`${card.icon} ${card.title}`}</Text>]),
  ]
  return (
    <Box key={card.key} flexDirection="column" borderStyle="round" borderColor={paint(table.palette, card.color)} {...(isDesktop ? { backgroundColor: FILL, paddingX: 'md', paddingY: 'sm', gap: 'xs' } : { paddingX: 1 })}>
      <Box key={`${card.key}-head`} flexDirection="row" justifyContent="space-between" {...(isDesktop ? { alignItems: 'center', columnGap: 'sm' } : {})}>
        {onToggle === null ? (
          <Box key={`${card.key}-title`} flexDirection="row" alignItems={isDesktop ? 'center' : undefined}>
            {title}
          </Box>
        ) : (
          <Button key={`${card.key}-title`} label={label} plain hover={{ bold: true }} onPress={onToggle}>
            {isDesktop ? <Box flexDirection="row" alignItems="center">{title}</Box> : title}
          </Button>
        )}
        <Box key={`${card.key}-headline`} flexShrink={isDesktop ? 1 : undefined}>
          <Text size={isDesktop ? 'footnote' : undefined} wrap="truncate-end">{drawRuns(table, `${card.key}-headline`, card.headline)}</Text>
        </Box>
      </Box>
      {!isCollapsed &&
        rowsFor(table, card.rows).map((row, index) => drawRow(table, `${card.key}-row-${index}`, row, onPress))}
    </Box>
  )
}

// The keys of the pages' buttons that have one. Back's is named to the host where the header's are: on the desktop and in the whole view.
const PAGE_KEYS: Record<string, string> = { 'settings-back': 'b', 'budget-lower': '-', 'budget-raise': '+', 'reset-keep': 'k' }

/** A press on a page of the settings, by its button's name. */
async function pressPage($: any, name: string): Promise<unknown> {
  const [, of, value] = /^(card|open|icons|option)-(.+)$/.exec(name) ?? []
  if (of === 'card') return toggleCardShown($, value as CardKey)
  if (of === 'open') return setOption($, 'openAtStart', value as OpenAtStart)
  if (of === 'icons') return setOption($, 'icons', value as IconSet)
  if (of === 'option') return value === 'fetch' ? pressFetch($) : pressSwitch($, value as 'limits' | Switch)
  if (name === 'budget-lower') return moveBudget($, false, name)
  if (name === 'budget-raise') return moveBudget($, true, name)
  if (name === 'settings-back') return pressHead($, 'Back')
  if (name === 'settings-icons') return openPage($, 'icons')
  if (name === 'settings-automatic') return openPage($, 'automatic')
  if (name === 'options-reset') return askReset($)
  if (name === 'reset-confirm') return resetOptions($)
  return keepOptions($)
}

/** The settings, or a page behind them: the cockpit's own options, each stored at once. */
export async function drawSettings($: any, table: any, view: CockpitView, width: number) {
  const room = { width, isWhole: table.isWhole }
  const [options, context, usage, minute, path, times] = await Promise.all([getOptions($), getContext($), getUsage($), getMinute($), settingsPath($), getActed($)])
  // Before the first reply the host's window and compaction are not this session's: no figure is made of them.
  const isKnown = context !== null && (usage.hasReply || typeof context.tokens === 'number')
  const figures = isKnown ? { window: context.window, compact: compactionOf(context) } : null
  const radios = table.isDesktop ? ['⦿', '○'] : RADIOS
  const isIn = (list: CardKey[]) => list.includes('repo')
  const paused = isIn(options.hidden) ? 'hidden' as const : isIn(options.collapsed) ? 'folded' as const : null
  const rows =
    view === 'reset'
      ? resetRows(room)
      : view === 'icons'
        ? iconsRows({ picked: options.icons, radios, isApp: table.isDesktop }, room)
        : view === 'automatic'
          ? automaticRows({ options, figures, acted: times, now: minute, paused, isApp: table.isDesktop }, room)
          : settingsRows({ options, figures, radios, hasHome: path !== null }, room, iconsFor(table, options.icons))
  const [title, ...rest] = rowsFor(table, rows).map((row, index) => drawRow(table, `settings-row-${index}`, row, (_, at) => pressPage($, at!)))
  return drawPage(table, title, rest)
}
