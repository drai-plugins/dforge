// The cockpit mod's $.state contract. Plan, Handoff and Report are the
// shapes hooks/cockpit/model.mjs returns (its .d.mts says the same).

/** Why a press came to nothing, as press.mjs words it with its next step: no string that another file wrote stands in its place. */
export type Worded = string & { readonly isWorded: true }
/** The same in two parts, as the pane draws it: the reason may be cut, the next step has rows of its own and is whole. */
export type Parted = { readonly why: string; readonly next: string; readonly isWorded: true }

export type Plan = {
  title: string
  asks: number
  /** The asks' own numbers: a design's part takes some of them. */
  askNumbers: number[]
  /** It has a Design line: it is a part of that design. */
  isPart: boolean
  panel: { confirmed: number; refuted: number } | 'done' | null
  approved: string | null
  /** The line that closes the plan; null while it is open. */
  closed: { date: string; why: string } | null
  /** The folder it is built in, from the main checkout; null when that is the checkout itself. */
  worktree: string | null
  branch: string | null
  /** Its Landed line's words: where a plan built in a worktree landed. */
  landed: string | null
  /** What dforge made its branch from; null for a build on a branch of the owner's. */
  from: { branch: string; commit: string } | null
  /** The piece whose branch its own was made from, while its From line still names that one; null for none. */
  stackedOn: string | null
  /** Its Branch line says that dforge made the branch for it. */
  isMade: boolean
  /** Where its own text needs it to be built, and why; the reason empty where none is given. */
  place: { name: 'This checkout' | 'New branch' | 'New worktree' | 'Background'; why: string } | null
  landsBy: 'merge' | 'pull request' | 'keep' | null
  /** The link of its open pull request. */
  pullRequest: string | null
  /** Its Takes line's words: the deferred items it takes up. */
  takes: string | null
  /** The Run line of its auto run in Codex while that is on. */
  codexRun: string | null
  /** The headings of its Phases that name one in a form nobody reads; left out when there is none. */
  phasesUnread?: string[]
  gates: { name: string; isCi: boolean }[]
  /**
   * `building`: the commit the phase's work started from, or true when its mark names none.
   * `deferred`: left out, the items its mark names; `needs`: the phases it needs, all before it
   * when absent; `waits`: it cannot be built yet, the items it waits for.
   */
  phases: { n: number; name: string; done: boolean; building: string | true | null; deferred?: number[]; needs?: number[]; waits?: number[] }[] | null
  marked: boolean
  sessions: { k: number; phases: number[] | 'verify'; verify?: true }[]
  problems: string[]
}

export type Handoff = { n: number | null; date: string | null; next: string | null; step: string | null; done: number; notVerified: number; gaps: number }

/** A handoff note that stands in this checkout (hooks/cockpit/model.mjs's notesIn), with what it says of itself. */
export type CockpitNote = {
  /** From the repository root. */
  path: string
  mtimeMs: number
  /** Its plan's title, else its piece's name. */
  name: string
  n: number | null
  date: string | null
  /** Its first next step, whole. */
  step: string | null
  /** The plan beside it, from the repository root; null for work with none. */
  plan: string | null
  isQuestions: boolean
}

/**
 * How the last press on `Copy prompt` or `Put in input` ended, in the desktop app: `at`
 * names the Resume it stands for, '' for the one on show. `did` for the two seconds that
 * the button says so, else `why` it did not go, with the prompt itself.
 */
export type CockpitHanded = { at: string; line: string; did: 'copied' | 'filled' | null; why: string | null }

/**
 * The next step an answer ended with (hooks/cockpit/model.mjs's promptForm), checked
 * as it was said: `plan` and `build` can be sent, `copy` is a line to paste.
 */
export type CockpitNext = {
  kind: 'plan' | 'build' | 'copy'
  text: string
  /** The design or the plan it names, from the repository root; null for a line to paste. */
  path: string | null
  /** The same answer asked its owner something. */
  isAsking: boolean
}

export type Report =
  | {
      rows: { n: number | null; label: string; asked: string; result: 'done and checked' | 'not verified' | 'gap'; items?: number[] }[]
      unread: string[]
      gates: { pass: number; fail: number; ci: number; none: number }
      gateRows: { name: string; result: 'pass' | 'fail' | 'doubt' | 'ci' }[]
      /** The commit it was written for. */
      head: string | null
      /** The last commit somebody else has read, and the confirmed findings left, '' for none; null for what it does not say. */
      review: { read: string | null; open: string | null }
    }
  | { error: string }

/** The cards, the settings, the pages behind them (the Reset question, the icons, what dforge does by itself), or the auto run's question. */
export type CockpitView = 'cards' | 'settings' | 'reset' | 'icons' | 'automatic' | 'run'

/** The auto run's question: start on a plan, or go on with a stopped run, or why neither can be. */
/** The landing that this session carries out by a press or a typed line, while its turn is on; `title`: its plan's, '' for one that was never read. */
export type CockpitClosing = { piece: string; title: string; by: 'merge' | 'pull request'; into: string }

export type CockpitAsk = {
  plan: string
  /** The checkout it was asked about. */
  root: string
  title: string
  /** The phases still to build and the sessions they take; null when the plan cannot be read. */
  left: string | null
  branch: string | null
  /** The commit, for a checkout on no branch. */
  revision: string | null
  /** How many files have uncommitted changes; null when the checkout does not say. */
  changes: number | null
  mode: string | null
  refused: string | null
  /** How a stopped run can go on; null when the question is a first start. */
  ways: { here: boolean; fresh: true } | null
  /** Why that run stopped, how many sessions it had, and the choices it took. */
  kind: CockpitRunStop | null
  /** Which progress stop it was; absent for any other. */
  why?: CockpitRun['why']
  /** The session that held it: the answer is for that run alone; null for a first start. */
  owner: string | null
  sessions: number
  choices: CockpitChoice[]
  /**
   * What is uncommitted and may be the stopped session's or the owner's, when it
   * left no list: the question is then whose it is. Null when there is a list,
   * or the session still works and will leave one.
   */
  unlisted: string[] | null
  /** How many files each folder in it holds that is too big to list. */
  folders: Record<string, number>
  /** Why the plan's branch would not land by itself after the report of a first run, as things stand; null for nothing known. */
  lands?: string | null
  /** How many steps the plan's Approvals allow a run; absent or 0 for none. */
  steps?: number
  /** What its landing would wait for in the main checkout, as things stand. */
  late?: string | null
  /** How the plan's line says its branch lands, null for no such line. */
  landsBy?: 'merge' | 'pull request' | 'keep' | null
  /** The branch it lands in, null for one that is not known. */
  into?: string | null
  /** Why the last press in it started nothing, shown as its last row until the next press; absent when none. */
  notStarted?: Parted
}

/** A choice an auto run took for the owner, as the plan's Log names it. */
export type CockpitChoice = { n: number; name: string }

export type OpenAtStart = 'never' | 'with-plan' | 'always'

export type CockpitCard = 'account' | 'context' | 'subs' | 'shells' | 'agents' | 'plans' | 'repo'

export type CockpitOptions = {
  /** The cards not shown: a card added later shows, and Shells always does. */
  hidden: CockpitCard[]
  /** Whether the Account card shows the usage limits. */
  limits: boolean
  openAtStart: OpenAtStart
  collapsed: CockpitCard[]
  /** The handoff budget in tokens; up to 100 it is a share of the context window in percent: 50 until the owner sets one, or what an older dforge kept. */
  budget: number
  /** Which signs the pane is drawn with: pictures, a Nerd Font's, or plain shapes. */
  icons: 'picture' | 'nerd' | 'plain'
  /** Whether a session is told to hand off once the budget is passed, a build inside its phase too, and where no plan is in hand. */
  handOff: boolean
  handOffInside: boolean
  offerHandoff: boolean
  /** Whether an idle session is woken before its prompt cache expires, and hands off where its question stays open. */
  keepWarm: boolean
  askDialog: boolean
  away: boolean
  /** Whether a run goes on by itself after a limit, an error or a full context, defers what only its owner can do, and lands its branch. */
  carryOn: boolean
  defer: boolean
  land: boolean
  /** Whether a command of the main agent is held to two minutes in the foreground. */
  holdShell: boolean
  noAttribution: boolean
  /** Whether the cockpit fetches the branch's remote by itself, every 15 minutes. */
  fetch: boolean
}

export type CockpitShown = {
  /** The plan's path from the repository root, with forward slashes. */
  path: string
  /** When the plan's file was last written. */
  mtimeMs: number
  plan: Plan | null
  choices: CockpitChoice[]
  /** Why the plan could not be read; its last reading stays in `plan`. */
  error: string | null
  note: Handoff | null
  /** The note could not be read again: `note` is its last reading. */
  isNoteStale?: boolean
  report: Report | null
  reportPath: string | null
  /** Where it is built: in this checkout, on another branch or in a worktree elsewhere, or in one that is gone. */
  stands: 'here' | 'elsewhere' | 'gone'
}

/** A design with no plan yet, by its Status line: `parts` of its roadmap, those `left` to plan by name, and the `next` as a prompt names it. */
export type CockpitDesign = { path: string; mtimeMs: number; name: string; parts: { left: string[]; all: number; next: string } | null; open?: string }

export type CockpitSnapshot = {
  /** The open plans in docs/dforge/work and docs/dforge/plans, in the switcher's order. */
  plans: string[]
  shown: CockpitShown | null
  /** The handoff notes that stand in this checkout, the newest first. */
  notes: CockpitNote[]
  /** The designs that have no plan yet, the newest first; none in a linked worktree. */
  designs: CockpitDesign[]
  /** The dforge plans left in docs/plans, counted when those two hold none. */
  oldPlans: number
  /** Those in docs/dforge/plans in a form that is not read, counted when no plan is. */
  unread: number
  /** The shown plan or its folder could not be read: the reading is the last one. */
  isStale: boolean
}

export type CockpitContext = {
  tokens?: number
  window: number
  compactAt: number | null
  /** When the session began; `/clear` starts it over. */
  startedAt?: number
  /** The last read failed: the figures are the ones before, drawn stale. */
  isStale?: boolean
}

/** The session's tokens so far, subagents included: `input` counts the cached ones, `cached` the part the prompt cache served. */
export type CockpitTokens = { input: number; cached: number; output: number }

/** The conversation's agents so far: the totals by type, kept with the transcript, and an entry only for each one that runs. */
export type CockpitAgents = {
  types: { type: string; count: number; input: number; cached: number; output: number }[]
  /** `input` and `output`: of this run of it. `isWorkflow`: a workflow's script started it. */
  running: { id: string; type: string; description: string; startedAt: number; input: number; output: number; isWorkflow?: true }[]
}

/**
 * What the session waits for: how many of each kind, and the three that wait
 * longest; `kept`: how often it was woken to keep its prompt cache. A
 * command's text is drawn and never stored.
 */
export type CockpitWaiting = { counts: [kind: string, n: number][]; kept: number; shown: { kind: string; name: string; age: string }[] }

/** What runs beside the session but its agents, the longest first: a command by its name, and what else the engine names; `watching`: what only watches, in one line, null for nothing. */
export type CockpitShells = { running: { kind: string; name: string; since: number }[]; watching: string | null }

/** One background session of this project: how it stands (`on` goes on, `need` waits for the owner), in words and `short` for a narrow pane; `since` it is there, and the plan that it builds. `profile`: another one than this session's. */
export type CockpitSub = { mark: 'need' | 'on' | 'done'; title: string; words: string; short?: string; id: string | null; since: number | null; plan: string | null; profile: string | null }
/** The background sessions, those that need the owner first; `isUnlisted`: claude agents could not be read; `profile`: this session's own. */
export type CockpitSubs = { rows: CockpitSub[]; isUnlisted: boolean; profile: string | null }

export type CockpitLimit = { kind: string; percent: number; resetsAt: number | null }

/** The rate limits, and whether a reply came this session (before one, none are known). */
export type CockpitUsage = { limits: CockpitLimit[]; hasReply: boolean }

/** The account file's reading (hooks/cockpit/account.mjs's accountFrom). */
export type CockpitAccount = {
  isRead: boolean
  hasLogin: boolean
  email: string | null
  plan: string | null
  name: string | null
  organization: string | null
  role: string | null
  billing: string | null
  key: string
  color: string
  /** The last read failed: the reading is the one before, drawn stale. */
  isStale?: boolean
}

export type CockpitEngine = { model: string | null; effort: string | number | null }

export type CockpitRepo = {
  repo: {
    name: string
    /** The checkout's folder, null when the engine names none. */
    path?: string | null
    branch?: string | null
    revision?: string | null
    unpublished?: number
    counts?: Record<'conflict' | 'modified' | 'added' | 'deleted' | 'untracked', number>
    /** How far the branch stands from its upstream, by git; null when git was not run or failed. */
    track?: { upstream: string | null; ahead: number; behind: number; isGone: boolean } | null
    /** The last fetch, from the FETCH_HEAD files; null when not read. */
    fetch?: { goodAt: number | null; failedAt: number | null; busyAt: number | null; isRunning: boolean; own?: { at: number; words: string } } | null
  } | null
  state: 'reading' | 'none' | 'untrusted' | null
  /** The last read failed: the reading is the one before, drawn stale. */
  failed: boolean
}

/**
 * What the model was told of the handoff budget, kept with the transcript:
 * whether the reminder was told since the context was last at or under the
 * budget, and the budget last noted in tokens (null: none, read as half the
 * window; `off`: that the owner turned the handoff at the budget off;
 * `compacted`: that the host compacts before the budget they set).
 */
export type CockpitHandoff = {
  told: boolean
  noted: number | 'off' | 'compacted' | null
  /** The run's session was told that the owner turned deferring off. */
  defers?: false
  /** The second line was told: a build was to stop inside its phase. */
  cut?: true
  /** The plan this session is on, by its path from the checkout's root. */
  plan?: string
  /** The piece of work this conversation wrote in last, or was started on: its folder in work/, or its plan in plans/. */
  piece?: string
  /** The phase of that plan in hand, and the context it was last counted at: what it takes is counted from there; null until a reading. */
  phase?: { n: number; from: number | null }
  /** With no phase of that plan in hand since one ended here: the context at that end. What is read from there on is the next phase's. */
  idle?: number
  /** The handoff note this conversation went on from, as it stood then. */
  took?: { path: string; mtimeMs: number }
  /** The marked phase that a line of the owner's took up, and when the session began that heard it. */
  takes?: { plan: string; n: number; startedAt: number }
  /** This conversation runs Verify of that plan: it has read dforge:verifying. */
  verify?: true
}

/** What the first rows of Context say of a hand-off. */
export type CockpitHand = {
  /** What the session has to do past the budget; null under it. */
  words: string | null
  /** Hand off was pressed: the session writes its note, or the note is checked. */
  isWriting: boolean
  /** What that note lacked; null for nothing. */
  lacks: string | null
}

/** Why an auto run stopped: the session's own reason, or one the cockpit saw. */
export type CockpitRunStop = 'session' | 'interrupted' | 'refused' | 'limit' | 'context' | 'error' | 'lines' | 'note' | 'progress' | 'stuck' | 'cap' | 'closed' | 'cleared' | 'cockpit' | 'moved' | 'branch' | 'owner'

/**
 * One thing that was done with an auto run: a step of its own, the owner's Go on (`fresh`, `here`, `unstop`) or
 * Stop, or a Go on by itself that was refused. `why`: the cause, cut, in the words of whoever gave it.
 */
export type CockpitDeed = {
  at: number
  act: 'retry' | 'nudge' | 'mend' | 'relay' | 'wait' | 'stop' | 'finish' | 'over' | 'fresh' | 'here' | 'unstop' | 'refused'
  kind?: CockpitRunStop
  why?: string | null
  /** A Go on of the cockpit's own. */
  isAuto?: true
}

/** What the API errors were that stopped a run: a failure that no waiting mends, or a request it refuses, as the host names them; or an outage that outlasted every try. */
export type CockpitApiStop = 'authentication_failed' | 'oauth_org_not_allowed' | 'account_on_hold' | 'verification_required' | 'billing_error' | 'model_not_found' | 'invalid_request' | 'outage' | 'alone'

/** An auto run's record, kept in the file of its checkout under the project's `.dforge/runs/` (hooks/cockpit/run.mjs checks and moves it). */
export type CockpitRun = {
  /** The plan's path from the repository root. */
  plan: string
  /** The session that builds now, or built last. */
  owner: string
  /** When that session last said it is there. */
  stampedAt: number
  state: 'running' | 'waiting' | 'stopped' | 'finished'
  /** What a waiting run waits for, in the engine's words, or `you` when the owner talks in its session. */
  waitingFor?: string
  /** Since when a run waits at what its session asked: a second prompt right after the first is another wait. Absent in a record of an older dforge. */
  waitedAt?: number
  kind?: CockpitRunStop
  /** The session's own reason, cut and cleaned: shown, never put in a prompt. */
  reason?: string
  /** The full usage window, and its reset. */
  limit?: string
  resetsAt?: number | null
  /** How the last turn that was no answer ended, as it came: what a real usage limit looks like is not known yet. */
  ending?: { reason: string; text: string; limits: { kind: string; percent: number }[] }
  /** Stopped with a turn still running in its session, which stamps it until that turn ends. */
  isTurnOn?: true
  planned: number
  cap: number
  sessions: { id: string; startedAt?: number; tokens?: number; usd?: number; agents?: { count: number; input: number; output: number } }[]
  /** The most phases seen marked done, and the head, at the last hand-off, or at the start. */
  phasesDone: number
  head: string | null
  /** What was uncommitted when a stopped run's session last worked: anything since is the owner's. */
  leftFiles?: string[]
  /** The files with uncommitted changes of the owner's: from before the run, and from while it was stopped. */
  ownerFiles: string[]
  /** The same, never made shorter, each group with the commit from which on none of it may stand in what the run commits; absent in an older record. */
  theirs?: { since: string | null; files: string[] }[]
  /** Those of `ownerFiles` that stood in the worktree made for the plan as the run began: its set-up's, or the owner's. */
  setUp?: string[]
  retries: number
  nudged: boolean
  /** Hand-offs in a row that finished no phase, while phases are left. */
  still?: number
  /** Hand-offs since every phase was built, without the report. */
  after?: number
  /** Which progress stop: two sessions with no phase, or three of Verify without its report; two cuts that wrote nothing, or a phase's third. Which API errors, for a stop of that kind; and of `branch`, whether the checkout was on another one than the plan names, or on the default one with none named. */
  why?: 'still' | 'verify' | 'idle' | 'cuts' | 'away' | 'default' | CockpitApiStop
  /** Where a hand-off stood that stopped the run as `branch`: the branch checked out, null on a detached head, and the plan's own; with none (`default`) the commit from before the plan's first one there, null where the run does not know it. */
  stray?: { on: string | null; plan: string | null; before?: string | null }
  /** The phase that a stop of `cuts` names. */
  phase?: number
  /** The session was told what its note lacks. */
  mended?: boolean
  /** Hand-offs inside a phase in a row that brought neither a commit nor a file. */
  idle?: number
  /** How many sessions were stopped inside one phase. */
  cuts?: { phase: number; n: number }
  /** The last session stopped inside this phase, null for Verify, and left these uncommitted: the run's, and those whose nobody knows. */
  cutFiles?: { phase: number | null; ours: string[]; unknown: string[]; /** Left by a session that died, of whose work no note tells. */ isDead?: true }
  /** A stop the cockpit carries on by itself: a usage limit's reset waited for, a full context renewed. */
  auto?: true
  /** When an auto stop was made: only the owner's acts and a new stop change it, never a wait's stamp. */
  stoppedAt?: number
  /** The session that stamps a wait for a limit's reset, and takes it up. */
  waitsIn?: string
  /** The reset of the limit this run took up by itself: a later one no later than it is a plain stop. */
  takenUp?: number
  /** How the plan's text stood as its session's last turn ended (claims.mjs's keyName of it); absent when it could not be read then. With another text nothing goes on by itself. */
  stood?: string
  /** A fresh session went on by itself after a full context since the last hand-off. */
  renewed?: true
  /** The plan that starts by itself once this run finishes: Go on with it first. */
  then?: string
  /** The commit a run set aside was set aside at: kept under its aside key alone. */
  asideAt?: string
  /** A run taken back from aside, until its next session: its own commits, after `from` up to `to`; those after `to` are another plan's. */
  back?: { from: string | null; to: string }
  /** The last twenty things done with it, the latest last. */
  did?: CockpitDeed[]
}

/**
 * What one process alone knows of the run it follows, held by the host so that a fresh load of this plugin takes
 * it up again: never written to a file.
 */
export type CockpitKnown = {
  /** The run's checkout, and its session. */
  root: string
  owner: string
  /** How its last main turn ended, while that is not judged, and the work it left running. */
  ended: { reason: string; answer: string; dueAt: number; isJudged: boolean; isWhole: boolean; stopReason: string | null; failure: string | null } | null
  left: { id: string; kind: string; name: string; since: number; isOwn: boolean; agentId: string | null }[]
  /** When it tries again after an API error. */
  retryAt: number | null
  /** The owner typed since the last turn was judged; the turn in hand began as the run's. */
  hasOwnerTyped: boolean
  isRunsTurn: boolean
  /** The files that its sessions wrote, by their whole paths. */
  files: string[]
  /** The owner went on in its conversation once the report was there. */
  isTakenUp: boolean
}

/** The usage limit that stopped the run of the conversation `session`, and when it resets. */
export type CockpitPastLimit = { session: string; resetsAt: number }

/** The same of the landing after a run, which has let go of that run by then: `landing` is null once it has ended. */
export type CockpitCarried = {
  /** The session that carries it out. */
  session: string
  landing: CockpitOwnLanding | null
  /** The owner stopped it: until their next word no turn here lands. */
  isHalted: boolean
  /** The files that the run's sessions wrote, by their whole paths. */
  files: string[]
}

/** A part that another one waits for: its name while it has no report, or with the branch that it has landed in, where that is not the other's. */
export type CockpitAwaited = string | { label: string; landedIn: string }

/** What one turn of a landing into a worktree of the owner's does, and where: 'branch' and 'request' in the worktree that built the plan, 'home' in the one that it lands in. */
export type CockpitLandingStep = 'branch' | 'home' | 'request'

/** The landing that a session carries out for the run it finished: from the report until it has ended, however it ended. */
export type CockpitOwnLanding = {
  /** Where the run built its plan, the plan's path and title there, and the main checkout. */
  at: string
  path: string
  title: string
  mainRoot: string
  /** The checkout that it lands in: the one that has the plan's base branch out. The main checkout where a landing from before has none. */
  home?: string
  /** The run's session, and the plan kept to follow that run, which starts once the landing has ended. */
  owner: string
  then: string | null
  /** What the owner had uncommitted as that run began or went on, and all that its record calls theirs; what else lay uncommitted where it was built at the last look. */
  theirs: { since: string | null; files: string[] }[]
  known: readonly string[]
  loose: readonly string[]
  by: 'merge' | 'pull request'
  /** The branch that it lands in: the one the plan's was made from, or where the remote lacks that the default one, for a pull request. */
  into: string
  /** What Plans tells of it. */
  view: CockpitLandingView
  /** The prompt that its session stands at: since when, and what its owner was told of it; absent while it stands at none. */
  prompt?: { at: number; told: string | null }
  /** The prompt is in, and how its turn ended is not judged yet: what the session does until then is the landing's. */
  isSent: boolean
  /** That prompt, or the ask how it ended, is the last that went in here: after any other no turn is the landing's. */
  hasPrompt: boolean
  /** Its last turn's end, judged from `dueAt` on: later while that turn left work running. */
  ended: { reason: string; answer: string; dueAt: number } | null
  /** Asked once how it ended; another session's claim was there first as its turn began. */
  isAsked: boolean
  isBeaten: boolean
  /** The owner has gone on in its session since: the conversation is theirs. */
  isTaken: boolean
  /** It waited at the last look for a command that its session named as staying, and that may bring what the report lacks. */
  isMending: boolean
  /** The step that its last prompt named, null or absent for a landing in the main checkout, and whether the branch was brought up to date once. */
  step?: CockpitLandingStep | null
  isBrought?: boolean
  /** How often the branch was brought up to date, since when it waits, and how many looks found the session idle with nothing to judge. */
  moves: number
  waitsSince: number | null
  /** Since when it waits for a main checkout that is busy; absent while it does not. */
  busySince?: number
  quiet: number
}

/** The repository's auto run as the pane draws it. */
export type CockpitShownRun = {
  run: CockpitRun
  /** Another session builds it now. */
  isElsewhere: boolean
  /** This session is the one it builds in, or built in last. */
  isHere: boolean
  /** This session builds or built it, and its turn still runs. */
  isTurnRunning: boolean
  /** When it tries again after an API error; null when no retry waits. Kept in memory alone. */
  retryAt: number | null
  /** What holds its next step back, and when it goes on all the same. */
  waits: { what: string; by: number } | null
  /** The title of the plan kept to follow a stopped run. */
  then: string | null
}

/** What an unanswered question hangs on, kept with the transcript. */
export type CockpitAway = {
  /** The conversation used a dforge skill. */
  hasSkill: boolean
  /** Since when a question stands open: one asked in chat, or a dialog that was closed for the handoff. */
  askedAt: number | null
  /** The model was told of it; the owner has not written or answered since. */
  isTold: boolean
}

/** An ignored entry of a worktree, by its path there: `bytes` null when its size could not be read, `isOver` when it holds more files than are counted. */
export type CockpitSeenEntry = { name: string; bytes: number | null; isOver: boolean }

/** A checkout that stands in a worktree and goes with it, by its folder there: a repository of its own, or another worktree; `isChanged`: whether that one has changes, null when git did not say. */
export type CockpitInner = { name: string; kind: 'repository' | 'worktree'; isChanged?: boolean | null }

/** What a Remove reads in a worktree. */
export type CockpitSeen = {
  /** What git calls changed or untracked; of the untracked ones that are named, the size as of an ignored entry. */
  status: { path: string; state: string; bytes?: number | null; isOver?: boolean }[]
  ignored: CockpitSeenEntry[]
  /** The folders at its top that an install or a build makes again. */
  made: CockpitSeenEntry[]
  /** How many ignored entries are not named, by the first folder they stand in, '' for the top. */
  more: { folder: string; count: number }[]
  /** The files of dforge's that the checkout it landed in lacks, or has in an older form. */
  missing: string[]
  /** That checkout, where it is not the main one. */
  home?: string
  /** The checkouts inside it: git asks for no force over one that it ignores. */
  inner: CockpitInner[]
  /** The background sessions there, which are stopped; null when the sessions could not be listed. */
  sessions: string[] | null
  branch: string
  /** Why its branch stays; null when its base branch or the default one holds its commits. */
  stays: string | null
  isUnseen?: boolean
  /** Its folder is not there any more: Git's record of it goes, and its branch. */
  isGone?: boolean
}

/** A landed worktree in the main checkout's Repo, and where its removal stands; `shown`: the list the last press showed. */
export type CockpitRemoval = {
  piece: string
  folder: string
  branch: string
  step:
    | { kind: 'listed' }
    | { kind: 'reading' }
    | { kind: 'removing'; size?: number | null }
    | { kind: 'seen'; seen: CockpitSeen; changed: string | null }
    // `isOwn`: this very process was started in the folder, and holds it to its end.
    | { kind: 'held'; session: string | null; isOwn?: true }
    | { kind: 'failed'; words: Parted }
    /** The worktree is gone: `why` its branch is not, null once it is; `isUnsigned`: Git has it on record for no plan, or not for this one alone; `left`: git's words where half of the folder stayed, and what to do. */
    | { kind: 'kept'; why: string | null; isUnsigned?: true; left?: string }
  shown: CockpitSeen | null
}

/**
 * The branches of dforge's that are in no default branch and that no other card
 * names, the newest first by name; `base`: the default branch's name;
 * `isHere`, `isFetched`: whether git was asked of the one here, and of
 * origin's as last fetched.
 */
export type CockpitStrays = { base: string; isHere: boolean; isFetched: boolean; branches: { branch: string; hasWorktree: boolean }[] }

/** Where a plan's landing stands. */
export type CockpitLandingView =
  | { state: 'landing' | 'asked' | 'moved' | 'landed'; by: 'merge' | 'pull request' | 'keep'; into: string }
  /** `promptAt`: since when its session stands at a prompt of its own; absent for every other wait. */
  | { state: 'waiting'; why: string; promptAt?: number }
  | { state: 'kept' | 'open'; why: string }
  /** `isMendable`: a session can mend what kept it from landing. */
  | { state: 'not landed'; why: string; isMendable?: true }
  /** `isUnopened`: the branch is pushed, and no request is open yet. */
  | { state: 'pull request'; isUnopened?: true }
  | { state: 'left' }

/** Another plan's landing, a row of its own; `refusal`: why the last press on it landed nothing. */
export type CockpitLanding = { piece: string; title: string; landing: CockpitLandingView; items?: number; refusal?: Parted | null; canStop?: boolean }

/** What the main checkout's Plans shows of a plan a worktree builds: its run, its session, one that starts, none, a list of sessions that could not be read, or its report; `said`, why the last start came to nothing. For any plan on a branch of dforge's: what it offers for its landing. */
export type CockpitWorktree = {
  path: string
  /** That worktree, seen from another checkout. */
  folder: string | null
  view:
    | { kind: 'run'; record: CockpitRun; id: string; now: number }
    | { kind: 'session'; id: string; isLate?: boolean }
    | { kind: 'none'; said?: Parted | null }
    | { kind: 'unlisted' }
    | { kind: 'starting' }
    | { kind: 'report'; summary: { done: number; total: number; gatesPass: number; gatesTotal: number; finished: boolean } }
    | null
  said: Parted | null
  /** The newest handoff note of the plan there, while nobody builds it and a press on it would go in. */
  note: CockpitNote | null
  /** Land it (Merge, Pull request) or a pull request open (It is merged), and why the last press landed nothing. */
  land?: { kind: 'land' | 'pull request'; isUnopened?: boolean; refusal: Parted | null } | null
  /** Where that landing stands. */
  landing?: CockpitLandingView | null
}

/** The items a run left to the owner, open, by their plan. `branch`, `folder`: a kept branch and where it is checked out, null for none. */
export type CockpitDeferred = {
  piece: string
  title: string
  list: string
  isKept: boolean
  branch: string | null
  folder: string | null
  isBuilt: boolean
  items: { n: number; what: string; kind: 'your check' | 'approval' | 'only yours' | 'push or release' | 'your file' | 'not done' | 'later' | null; why: string | null; closing: string | null }[]
}
/** The Deferred list while it stands in Plans: the page, the picks by plan and number, and why the last press did nothing. */
export type CockpitPicking = { page: number; picks: string[]; said: Parted | null }
/** The designs without a plan: whether their list stands in Plans, its page, and why the last press of Plan sent nothing. */
export type CockpitDesigning = { isOpen: boolean; page: number; said: Parted | null }

declare module 'claude-code' {
  interface PluginComponents {
    dforge: {
      /** The prompt that starts the next session, under an answer that left it out. */
      next: { text: string }
    }
  }
  interface PluginState {
    dforge: {
      view: CockpitView
      /** When each thing that dforge does by itself last came in the project, by its key. */
      acted: Record<string, number>
      /** How often the cockpit has changed its seat, for the drawing alone. */
      seat: number
      /** What was said in the conversation under the whole view. */
      covered: Parted | string | null
      /** Why the last press on a Resume sent nothing, until the next press or the end of a turn. */
      notResumed: Parted | null
      plan: string | null
      snapshot: Shaped<CockpitSnapshot | null>
      options: Shaped<CockpitOptions>
      context: CockpitContext | null
      usage: CockpitUsage
      tokens: CockpitTokens
      agents: CockpitAgents
      waiting: CockpitWaiting | null
      subs: CockpitSubs
      shells: CockpitShells
      account: CockpitAccount | null
      engine: CockpitEngine | null
      /** Whether Remote Control is on; null until that was heard. */
      remote: Shaped<boolean | null>
      repo: CockpitRepo | null
      minute: number
      /** The time that the ages of what runs are drawn from. */
      beat: number
      theme: string | null
      version: string | null
      handoff: CockpitHandoff
      hand: CockpitHand
      away: CockpitAway
      ask: Shaped<CockpitAsk | null>
      run: Shaped<CockpitShownRun | null>
      /** A start that waits for `mode` to end. */
      starts: { plan: string; mode: string } | null
      starting: string | null
      /** What the owner picked in the start question, until it is carried out or taken back. */
      picked: { kind: 'start' | 'new' | 'background' | 'move'; plan: string } | null
      /** The plans whose owner said in this conversation where they are built and how they land. */
      placed: string[]
      closing: CockpitClosing | null
      /** The other session that works on the phase marked in the plan on show, by its short id. */
      worker: { plan: string; id: string } | null
      /** The parts that the plan at `path` depends on and waits for. */
      awaited: { path: string; parts: CockpitAwaited[] } | null
      aside: Record<string, CockpitRun>
      known: Shaped<CockpitKnown | null>
      pastLimit: CockpitPastLimit | null
      carried: Shaped<CockpitCarried | null>
      worktree: CockpitWorktree | null
      /** The other plans' landings, each a row of its own. */
      landings: CockpitLanding[]
      /** The plan whose landing a press is sending, by its piece. */
      sending: string | null
      deferred: CockpitDeferred[]
      picking: CockpitPicking | null
      designing: CockpitDesigning
      /** Repo in a linked worktree: its name, and why the last Leave did not leave. */
      leave: { piece: string; refusal: Parted | null } | null
      /** The folder that Copy was pressed for: null as its refusal for the two seconds that it reads Copied, else why it is not on the clipboard. */
      copied: { path: string; refusal: string | null } | null
      handed: CockpitHanded | null
      /** The landed worktrees Repo lists, and the removal each is in. */
      removals: Shaped<CockpitRemoval[]>
      strays: CockpitStrays | null
      next: CockpitNext | null
      list: boolean | null
      /** The page of that list, from 0. */
      page: number
    }
  }
}
