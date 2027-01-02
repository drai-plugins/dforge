// The constants of the cockpit, and what this process alone remembers. The files import each other in a circle, so
// what is worked out while they load stands here: this file takes no value from any of them.

import type { Task } from './agents.mjs'
import type { NoteGap } from './handoff.mjs'
import type { Parted, Worded } from '../../types'
import type { Writing } from './handoff'
import type { Closing } from './land'
import type { OwnLanding } from './landself'
import type { Listing } from './plans'
import type { Settings } from './project'
import type { Ended, Step, Wish } from './run'
import type { Terminal } from './seat'
import type { StartWish } from './start'
import type { Running } from './waits'

export const PANE = 'dforge-cockpit'
export const COMMAND = 'dforge:cockpit'
// Its short form, which the engine runs in the middle of a turn too: a command that comes from a Markdown file, as the long one does, it holds back to the turn's end.
export const SHORT = 'cockpit'
export const ARGUMENTS = '[full | settings | run [<plan>] | stop | resume | handoff | budget <tokens> | deferred]'
export const COLUMNS = 56
export const POLL_MS = 1000
export const REPO_MS = 5000
// A pane that nothing has moved for a minute reads the folder and the repository less often.
export const IDLE_MS = 60_000
export const IDLE_FILES_MS = 5000
export const IDLE_REPO_MS = 30_000
/** How often the folders of work with no plan are listed: another session writes one into a folder that was seen here before. */
export const PLANLESS_MS = 30_000
export const MINUTE_MS = 60_000
// After a turn the session is given this long to settle before a run goes on.
export const SETTLE_MS = 1000
export const CLEAR_RETRY_MS = 2000
// The waits before a store or a disk that refused is asked again: a hook has 10 s in all, a timer's work has time for more.
export const BUSY_WAITS = [100, 200, 400, 800]
export const PATIENT_WAITS = [...BUSY_WAITS, 2000, 5000, 10_000]
// A live run that nothing would move for this long is stopped, and a step of it that takes this long is given up.
export const QUIET_MS = 2 * MINUTE_MS
export const STEP_MS = 5 * MINUTE_MS
// How long the listing of a stopped session's files may take; under a hook, which has less.
export const LIST_MS = 30_000
export const HOOK_LIST_MS = 5000
// A failed turn with this much of the window in use failed on its size.
export const FULL = 0.95
// Work a turn left in the background starts the next one as it ends. A server never does: a run, and a landing, wait this
// long for it, which is over the 45 minutes that the skills allow a command and under the hour of the prompt cache.
export const WORK_MS = 50 * 60_000
// After a session's last word nothing of its own runs on but what it named: any other command is somebody else's, and holds
// the run no longer than this.
export const OTHERS_MS = 20 * 60_000
// How long a run's session waits for its agents before its owner hears of it.
export const LONG_WAIT_MS = 60 * MINUTE_MS
// How long a command of the main agent may hold the session in the foreground.
export const HOLD_MS = 2 * MINUTE_MS
export const OLD_FOLDER = 'docs/plans'
// The desktop's card fill, a faint gray that lifts a card off the pane in either theme.
export const FILL = '#8080800f'

// How this process spells each checkout it stood in, by folderKey: one root for all of them, so that roots compare as they are.
export const spelled = new Map<string, string>()

// Each folder in work/ and plans/ as last listed. Only those with a plan shown or a note are listed at every look:
// the rest when a turn has ended, on Refresh, and when the names in work/ or plans/ change.
export const listed = new Map<string, Listing>()

// Each file's text by path, kept while its mtime holds.
export const texts = new Map<string, { mtimeMs: number; text: string }>()
// Each checkout's root and its repository's main one, as the engine spells them: they hold as long as it does.
export const copies = new Map<string, { root: string; mainRoot: string }>()
// The branch checked out at each root, null on a detached head and undefined where the engine names none: when it was read, and how long that took.
export const branches = new Map<string, { branch: string | null | undefined; readAt: number; tookMs: number }>()
/** The readings of a branch in flight: one at a time for each root. */
export const branchReads = new Map<string, Promise<string | null | undefined>>()
export const NOT_LOOKED: Settings = { value: null, version: null, isUnread: false }
/** What this process alone knows, in the variables that more than one file writes: an import cannot be assigned to. */
export const mem = {
  timer: null as { cancel: () => void } | null,
  sessionId: '',
  // Whether the pane was placed at the last tick: a pane placed late is read as on open.
  wasPlaced: false,
  root: '',
  // The session's root that `root` was found from: /cd and a worktree move it.
  rootStart: '',
  // The budget presses, one after another, so overlapping ones each count.
  budgetPress: Promise.resolve() as Promise<void>,
  // What the folders looked like at the last reading, so unchanged ones are not reread.
  signature: '',
  listedNames: '',
  shownFolders: new Set<string>(),
  isWholeDue: true,
  lastPlanlessAt: 0,
  // The readings of the folders by number: the last one begun, and the last one kept. One that ends after a later one was kept is dropped.
  filesBegun: 0,
  filesKept: 0,
  // The listing that a reading in hand is of, so that a slow one is not begun again each second.
  filesReading: null as { no: number; sign: string } | null,
  lastFilesAt: 0,
  // The same for the run's row: its readings by number, and the last one drawn.
  rowsBegun: 0,
  rowsDrawn: 0,
  // When a turn, a key or a full reading last moved the session; null: since the last tick.
  movedAt: null as number | null,
  lastRepoAt: 0,
  /** The branch that the last reading of the folders saw checked out; undefined where no plan names one. */
  foldersBranch: undefined as string | null | undefined,
  // How long the last repository read by itself took: a slow one is repeated less often.
  lastRepoMs: 0,
  lastMinute: -1,
  // The repository read in flight: one at a time, a second caller waits for it.
  repoRead: null as Promise<void> | null,
  // Whether an open plan names a branch: only then does the checkout's matter.
  isBranchNamed: false,
  settings: NOT_LOOKED,
  /** The checkout that this process was started in, as far as it is known: the system holds that folder to the process's end, wherever its session went since. */
  startedIn: null as string | null,
  /** The plan file this session wrote last: what it is at work on while it plans. */
  wrotePlan: null as { root: string; path: string } | null,
  /** The effort last heard, and of which model: from the start screen, which knows of `--effort` as no setting does, then from each request. It outlives a /clear, which empties the mod's state. */
  heardEffort: null as { model: string; effort: string | number | null } | null,
  hasStepped: false,
  /** Such a command has come back, as its dialog opened or once it was done, nobody says which: what it changes is read then, and once more at the next turn's end. */
  isAccountDue: false,
  // Whether a fetch was asked for (turned on) and waits for its moment.
  isFetchAsked: false,
  /** The titles of the plans in flight here, looked up once for each crossing of the budget by a session on none; null: not yet. */
  others: null as string[] | null,
  /** The owner's last line that goes on with work outside this checkout: heard once the session has gone in there. */
  lineThere: null as string | null,
  /** The owner's last line that goes on with another plan, typed while a turn runs: that turn is still on the plan before it. */
  lineNext: null as string | null,
  /** The phases in hand, as `<plan> <n>`, that this conversation left for another plan: its own when it comes back. */
  leftPhases: new Set<string>(),
  /** When an answer last asked the owner something that they have not answered since; null: nothing stands open. */
  questionAt: null as number | null,
  /** The owner typed while a turn ran: their prompt counts once it has ended. */
  hasOwnerQueued: false,
  /** An answer named the note it wrote: the row is shown once nothing runs here; `isOver` as showPrompt's, `isStop` the stopped run's row, `hasLine` that the answer ended with the prompt. */
  rowDue: null as { isOver: boolean; isStop: boolean; hasLine: boolean } | null,
  /** The same of every session of the run that this process builds, `of` its checkout and plan: a clear forgets the others. */
  runFiles: { of: '', files: new Set() } as { of: string; files: Set<string> },
  /** The work the last main turn left running in the background, agents included, by the engine's id: until its end is heard, or the next main turn's first request. */
  left: [] as Running[],
  /** Whether the engine listed what runs on at the end of the turn in hand: it does not for one that failed or was cut short. */
  isListed: false,
  /** What only watches, as the last main turn left it: it lives on through a clear. */
  watches: [] as (Task & { id: string })[],
  /**
   * How the conversation ended while commands of its own still ran: the answer
   * that counts, what was listed, and whether the turn was held for it. Once
   * `isSettled` it stands through the turns that a stopped command wakes, until
   * the owner writes. `mayWake`: an agent's command was stopped, so such a turn
   * may still come; a kept one that ended since makes the next turn its own.
   */
  ending: null as { answer: string; listed: Running[]; isHeld: boolean; isSettled: boolean; mayWake: boolean } | null,
  /** The report this session wrote since the last main turn's end: that turn ends with it. */
  newReport: null as string | null,
  /** Until when nothing follows from an ending: while its commands are stopped, and a moment longer when the end of one may wake its agent. */
  restsUntil: 0,
  // A person is at this session, in a terminal or on the desktop.
  isInteractive: false,
  /** How often a session that waits was woken for its prompt cache since its owner last wrote or answered. */
  wakes: 0,
  /** The turn in hand, or the one about to start, when it is the mod's own: a wake-up, the handoff of an owner who is away, or the one they pressed for. */
  ownTurn: null as 'wake' | 'handoff' | 'press' | null,
  /** When the last turn ended that was not the mod's own, or a dialog was closed: since then nobody is here. */
  idleSince: 0,
  /** The owner typed while the last turn ran: the next one answers what that turn asked. */
  isOwnerNext: false,
  /** The message that this turn's end was held for; null once the owner has answered a dialog. */
  askedBy: null as string | null,
  room: null as Terminal | null,
  /** The start waits for the band's first drawing, which says what the terminal is. */
  isSeatDue: false,
  /** Whether the options hide the Plans card. */
  arePlansHidden: false,
  /** Whether the app has joined this session, and whether its owner closed the pane in it. */
  hasAppJoined: false,
  isClosedByOwner: false,
  // Whether a person is at a terminal's prompt here: only there can a mod clear the conversation.
  isTerminal: false,
  /** What the owner asked for, carried out once the session is idle. */
  wish: null as Wish | null,
  /** The owner went on in the run's conversation once its report was there: it is theirs, whatever the run's end finds. */
  isTakenUp: false,
  /** The run's end in hand, or the last one: `isTheirs` once the owner stopped or left that run, so that nothing lands or follows by itself. They may do so while it is carried out. */
  runEnd: { isTheirs: false },
  /** How often each plan's start dialog was sent back in the main turn in hand. */
  denials: {} as Record<string, number>,
  ended: null as Ended | null,
  /** The same of the turn that has just ended, for the host alone: what a fresh load of the plugin goes by while this module still asks what it judges that turn by. Its `dueAt` is rather too late than too early. */
  endHeard: null as Ended | null,
  /** The main loop's StopFailure of the turn in hand, and why its last step stopped: kept from the turn's first request. */
  failure: null as string | null,
  stepStop: null as string | null,
  isTurnLive: false,
  /** That turn is taken for granted: the plugin was loaded anew while the host called the session busy, which it does for a command of its own too, and nothing of a turn was heard since. */
  isFoundLive: false,
  /** The turn in hand began as a live run's: a Stop ends the run, and not what the turn still does. */
  isRunsTurn: false,
  /** The turn in hand waited on the owner: one that then ends with no words was declined by them. */
  hasWaited: false,
  acting: null as Step | null,
  /** How many main turns have begun: a judgement that one overtakes gives way to that turn's end. */
  turnsBegun: 0,
  /** Whether the followed run was live when its record was last seen. */
  isRunOn: false,
  /** What was uncommitted as a run's session left off, listed once: null when it could not be, undefined until it is, however long that takes. */
  leftList: null as { root: string; owner: string; files?: string[] | null; reading: Promise<string[] | null> } | null,
  /** The mod's own clear raises session.end as the owner's does: this tells them apart. */
  isOwnClear: false,
  /** The owner typed since the last turn was judged: a nudge before it no longer counts. */
  hasOwnerTyped: false,
  /** The session's latest state, so overlapping reports of it end on the last one. */
  doing: { status: 'idle' } as { status: string; waitingFor?: string },
  isResetTold: false,
  /** The owner heard that the run waits for its agents, since its last turn began. */
  isAgentsTold: false,
  actTimer: null as { cancel: () => void } | null,
  retryTimer: null as { cancel: () => void } | null,
  /** When that retry comes, for the line and the row. */
  retryAt: null as number | null,
  waitTimer: null as { cancel: () => void } | null,
  /** The run that this session has claimed and joins once its conversation is cleared, by its checkout and the session that claimed it. */
  joining: null as { root: string; owner: string } | null,
  /** The last of the run's lines that was drawn. */
  linesDrawn: 0,
  /** How many waits this session has begun: two prompts, one right after the other, are two, though the disk had no time for what lay between. */
  waitsBegun: 0,
  /** Why the grant in hand started nothing: a press in the pane's question shows it there too. */
  refusedNow: null as { here: Parted; there: Worded } | null,
  /** A pick that waits for plan mode or dontAsk to end: the wish, its plan's title, and the look every 5 s that backs the mode's own event up. */
  modeWait: null as { due: StartWish; title: string; look: { cancel: () => void } } | null,
  /** What a Background or New worktree pick leaves for its turn's Stop. */
  pendingStart: null as { kind: 'background' | 'move'; plan: string } | null,
  /** The last list asked for, from then on: whoever wants it meanwhile waits for that one, and a failure holds as long as a list, for a slow machine would else be asked without a rest. */
  agentsSeen: null as { at: number; list: Promise<unknown[] | null> } | null,
  /** What the last one that was answered said, until a newer answer is there. */
  agentsHeard: null as { list: unknown[] | null } | null,
  /** The folders of the worktrees that this turn's shell has made, whose plans do not name them yet. */
  madeTrees: [] as string[],
  /** The owner stopped a landing of this session: until their next press, or word with no turn running, no turn here lands, nor one that a command it left behind wakes. */
  isHalted: false,
  /** The landing that their interrupt ended, as long as that holds, and how far that end is: a stop of theirs that waited behind its turn is answered with it. */
  cutShort: null as { own: OwnLanding; end: Promise<void> } | null,
  landingsReadAt: 0,
  /** Whether such a change waits for the repository to be read whole. */
  isRepoDue: false,
  closing: null as Closing | null,
  /** The merge claim this turn holds, the version it stands at, and the minute's stamp that keeps it. */
  mergeHeld: null as { file: string; version: number; beat: { cancel: () => void } } | null,
  ownLanding: null as OwnLanding | null,
  deferredReadAt: 0,
  belowReadAt: 0,
  /** The wish a press in the pane's question made, while it waits to be granted: a refusal of it shows in the question. */
  pressedWish: null as Wish | null,
  writing: null as Writing | null,
  /** What the note of the last press lacked, until the next press, the owner's next prompt, or a note that lacks nothing. */
  lacking: null as NoteGap[] | null,
}
