// The cockpit: a pane over the account, the context, the plan in hand, its
// verification report and the repository. It reads files and asks the
// engine; the processes it runs are a few of git's and claude's (the README
// names them), and the only files it writes are, under the owner's home,
// their settings, its claims on handoff notes and, for each plan, its
// owner's answers with the uses of what they approved and how its landing
// went; and in the project's `.dforge/`, which Git does not see, the auto
// runs of its checkouts, the background sessions started for them, the picked plans, the sizes of built phases, the time
// of the last fetch and when each thing it does by itself last came. Under an answer that left a handoff note and not
// the prompt to go on with, it shows that prompt. It acts in ten cases only:
// for an auto run the owner started it clears the conversation and submits
// the next prompt, and after its report the one that lands the branch as
// they said; at their Resume it does so once; at Plan them it sends the
// prompt that plans the items they picked of what runs left to them; before
// its prompt cache expires it wakes an idle session that waits for work, and
// has one whose owner has not answered hand off; it holds a shell in the
// foreground to two minutes; while a judge reads the checkout it refuses the
// session's changes to it, and ends a command of the judge's at its limit;
// and at a hand-off, a stop or a report it asks once about the session's own
// commands that still run, and stops those nobody names.
//
// This file holds the hooks alone; what they call stands beside it, by topic.
import type { Register } from 'claude-code'

import type { CockpitHanded } from '../../types'
import { modelName, saidEffort, setEffort } from './account.mjs'
import { addAgent, agentTotals, asksOwner, endAgent, isWatch, settleLeftover } from './agents.mjs'
import { deferredCount } from './deferred.mjs'
import { appWidget } from './desktop'
import { lineElsewhere } from './handoff.mjs'
import { iconsOf } from './icons.mjs'
import { APP, paletteFor } from './palette.mjs'
import { pieceName } from './model.mjs'
import { isModeInWay } from './press.mjs'
import { PLACED_LINE, PLANNING_LINE, backgroundPick, worktreePick, placedPick, mendedWords, failureIn, elsewhereWords, isEnding, missedPick, runNameOf, runPlanOf, startPick } from './run.mjs'
import { CARDS, ESCAPE_FOCUS, escapeStep, handoffLines, optionsFrom } from './settings.mjs'
import type { CardKey } from './settings.mjs'
import { homeOf } from './storage'
import { accountCard, agentsCard, builtCard, contextCard, SUBS_SHOWN, subsCard, deferredCard, deferredKey, DESIGNS_LIST, HANDOFFS_LIST, SAID, designsCard, escapeKeeps, handKey, handoffsCard, headKey, headerRow, noPlansCard, plansCard, promptRows, repoCard, resumeRows, shellsCard, stopRows, HAND_BUTTONS, saidRows, wholeHeaderRows } from './view.mjs'
import { stripRows } from './strip.mjs'
import { getView, getSeat, getCovered, putCovered, getNotResumed, putNotResumed, getPlan, getSnapshot, getOptions, getContext, getUsage, putUsage, getTokens, getWaiting, getSubs, getShells, getAccount, getEngine, putEngine, getRemote, getTheme, getVersion, getRepo, getMinute, getBeat, getHandoff, getHand, getRun, getClosing, getStarts, getWorker, getAwaited, getStarting, getPicked, putPlaced, getNext, getList, getPage, getWorktree, getLeave, getCopied, getHanded, getRemovals, getStrays, getLandings, getSending, getDeferred, getPicking, getDesigning, getAside } from './state'
import { COUNTED_ABOVE, counted, dismissLanding, liftHalt, refusedInRun } from './answers'
import { askRun, drawAsk, hiddenButton, pressRun, stopRun, stoppedIn, tellLost } from './ask'
import { handoffNow, setHandoff } from './budget'
import { areDesignsOpen, askDeferred, openPicks, pressDeferred, pressDesign, turnDeferred } from './deferred'
import { DEFERRED_BUTTONS, HANDOFF_BUTTONS, drawCard, drawPage, drawRow, drawSettings, iconsFor } from './draw'
import { WRITING, dropPress, hasHandButton, hasShort, heardPress, lookAgain, notHanded, onHand, pressHand, showHand, takeShort } from './handoff'
import { carryOn, isNearlyFull, isPastLimit, leaveRun, leaveWait, passLimit, wake } from './judge'
import { LANDINGS_OF, answersSoon, closePassed, giveMerge, heardClose, hideClosing, landingsDrawn, pressCopy, pressHanded, pressLanding, pressLeave, pressOnce, pressing, stampMerge, takeMerge } from './land'
import { endFound, goneOn, heardAtPrompt, heardLanding, keepEnd, keepLanding, landAgain, landBeat, landTimer, landingTurn, leaveLanding } from './landself'
import { ARGUMENTS, COLUMNS, COMMAND, NOT_LOOKED, PANE, POLL_MS, SETTLE_MS, SHORT, mem } from './memory'
import { OWNERS_COMMANDS, currentRoot, heardOwners, lostRunOf, readAccount, readContext, readRemote, stir } from './plans'
import { acted, isSwitchOn, loadOptions, takeOver } from './project'
import type { Card } from './project'
import { changeFile, checkWritten, forgetNotes, forgetWritten, handOff, heardNote, showDue, toldProblems } from './prompt'
import { REMOVE_LABELS, keptAsItWas, pressRemove, ringOnRepo, setRemoval } from './remove'
import { forgetRepo, readRepo } from './repo'
import { ONLY_TERMINAL, WORKING, askResume, drawnNote, hiddenHandoff, isNewChat, leaveList, notResumed, pressHandoff, readNext, sayWaiting, shelfOf, thereIn } from './resume'
import { FAILURE_MS, OWNER_ORIGINS, cancelRetry, followAgain, held, heldBy, isLive, keepKnown, letGo, planFacts, readRun, showLive, takeEdits, workAgain, workWait } from './run'
import { WHOLE_COLUMNS, actsHere, appJoined, askBudget, band, cameByItself, docks, focus, glanceNow, glanceOrBroken, headNow, heardBand, heardPane, heardReason, isUnseen, moveBudget, openAsked, openDock, openWhole, opensAtStart, pressCard, pressHead, seat, showView, shownAt, sit, standAside, takeSeat, toggleCollapsed, whole } from './seat'
import { BACKGROUND_CONTEXT, CLOSED, ELSEWHERE_CONTEXT, MISSED, MISSED_CONTEXT, NOT_ASKED, NOT_ASKED_LANDING, NOT_STARTED_AS, OLD_CONTEXT, OPENED, OTHERS_CONTEXT, OWNER_WRITES, PICKED, dropModeWait, heardState, holdsOld, modeChanged, modeContext, otherFolder, permissionMode, planHere, planNamed, refusedBy, runPlanned, say, sendBack, whyNot, wordsOf } from './start'
import { backgroundRun, heldBack, moveForPick, pressBackground, startAtStop, subsAgain } from './subs'
import { AWAY_LINE, ENDED, agentsNow, askInDialog, askOwner, atWork, awayNow, cacheTimer, changeAgents, checkSession, countAgent, forgetWork, heardRun, holdEnd, holdShell, isPlaced, isShown, keepCache, keepQuestion, knownFor, later, letStay, openCalls, otherWork, passEnding, sayEnd, saysMore, setAway, staying, stepped, taskEnded, taskName, tick, watchOf } from './waits'
import type { Running } from './waits'
import { compactedNow, countPhase, countTokens, heardPrompt, heardThere, heardWork, isBuiltAway, takesUp, tokensFrom } from './work'
import { dropStart, keepPick, takePick } from './worktree'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    // Ahead of all that can fail or takes its time: the pane is drawn and kept whatever comes of the rest.
    mem.timer?.cancel()
    mem.timer = $.clock.every(POLL_MS, () => tick($).catch(() => undefined))
    later($, () => tellLost($))
    later($, async () => {
      await takePick($)
      if (mem.wish !== null) wake($)
    })
    later($, () => hideClosing($))
    mem.isInteractive = e.isInteractive
    mem.isTerminal = e.surface === 'terminal' && mem.isInteractive
    mem.hasAppJoined = mem.isClosedByOwner = false
    mem.modeWait?.look.cancel()
    mem.modeWait = null
    mem.actTimer?.cancel()
    mem.ownLanding = mem.closing = null
    landTimer?.cancel()
    landBeat?.cancel()
    mem.mergeHeld?.beat.cancel()
    mem.mergeHeld = null
    mem.runFiles = { of: '', files: new Set() }
    letGo($)
    mem.wish = mem.endHeard = null
    mem.isTurnLive = mem.isFoundLive = mem.isRunsTurn = mem.hasOwnerTyped = false
    mem.doing = { status: 'idle' }
    forgetRepo()
    forgetWork()
    forgetWritten()
    // A question asked before a resume, or before this load, still stands.
    later($, async () => {
      if ((await awayNow($)).askedAt !== null) await keepCache($)
    })
    later($, () => landAgain($))
    later($, () => followAgain($))
    later($, () => takeShort($))
    mem.sessionId = ''
    mem.wasPlaced = false
    mem.settings = NOT_LOOKED
    await checkSession($).catch(() => undefined)
    mem.startedIn ??= await currentRoot($).catch(() => null)
    await takeOver($).catch(() => undefined)
    // A session starts on the cards, whatever view the last one left.
    await showView($, 'cards').catch(() => undefined)
    // In a terminal its layout decides, which the band's first drawing says, before this or just after it: the start waits for none.
    mem.isSeatDue = mem.isTerminal
    if (mem.isTerminal) {
      if (band !== null) later($, () => takeSeat($))
      return started
    }
    const { openAtStart } = await getOptions($).catch(() => optionsFrom(mem.settings.value ?? {}))
    const opens = await opensAtStart($, openAtStart)
    if (opens) await cameByItself($, await isPlaced($).catch(() => false)).catch(() => undefined)
    const opened = opens ? await openDock($, false).catch(() => null) : null
    if (mem.isInteractive && opened?.isPlaced !== true) $.clock.after(SETTLE_MS, () => void sayWaiting($, openAtStart === 'with-plan').catch(() => undefined))
    return started
  })

  // A main-loop turn's end: an answered one is a reply, and while placed the context and the repository are read.
  on('turn.complete', async ($, e, next) => {
    stir()
    mem.isWholeDue = true
    // A permission prompt that the owner answers with no ends the turn as an answer with no words.
    const reason = e.reason === 'answer' && e.answer.trim() === '' && mem.hasWaited ? 'aborted' : e.reason
    let kept: Promise<void> | undefined
    // Held to ask in a dialog, and none came: the message that asked is the turn's answer.
    const words = e.agentId === undefined && mem.askedBy !== null && !asksOwner(e.answer) ? mem.askedBy : e.answer
    if (e.agentId === undefined) {
      mem.askedBy = null
      // What a failed turn leaves running is not listed: it is what was heard of.
      if (!mem.isListed && e.reason !== 'answer') mem.left = [...atWork.values()].filter(one => one.kind !== 'subagent' && !staying.has(one.id))
      mem.isListed = false
      // Beside the rest, not ahead of it: the session's next state comes close behind.
      kept = keepEnd($, reason, words).catch(() => undefined)
    }
    const completed = await next(e)
    if (e.agentId === undefined) {
      heldBack.clear()
      openCalls.clear()
      mem.isTurnLive = mem.isFoundLive = false
      mem.isRunsTurn = false
      mem.denials = {}
      if (stoppedIn !== null) stoppedIn.till = (await $.clock.now()) + SETTLE_MS
      // Between the turns of the cockpit's own landing the claim stays: it is given back once that has ended.
      const lands = landingTurn()
      if (lands === null) await giveMerge($).catch(() => undefined)
      const isJudged = held !== null && isLive(await readRun($, held.root).catch(() => null))
      if (e.reason === 'answer' && saysMore(words)) await passEnding($)
      const said = sayEnd($, e.reason, words, isJudged || lands !== null)
      const wasPressed = mem.writing !== null
      if (mem.writing?.isSent) heardPress($, mem.writing, e.reason, said)
      else if (mem.lacking !== null) later($, () => lookAgain($))
      if (said.isAnswer && said.isNew) later($, () => readNext($, said.answer))
      if (e.reason === 'aborted') await keepPick($, null).catch(() => undefined)
      else await takePick($).catch(() => undefined)
      if (e.reason === 'aborted' && mem.wish !== null && 'isPicked' in mem.wish && mem.wish.isPicked && mem.wish.isTyped !== true) mem.wish = null
      if (e.reason === 'aborted') dropModeWait($, 'its turn was interrupted')
      const unbegun = e.reason === 'aborted' ? dropStart('you interrupted the turn that makes its worktree') : null
      if (unbegun !== null) say($, unbegun)
      // Nobody is at the prompt of a landing: how its turn ended is the cockpit's to judge.
      if (lands !== null) await heardLanding($, lands, reason, said.answer).catch(() => undefined)
      else if (!isJudged && said.isNew) {
        if (asksOwner(said.answer)) mem.questionAt = await $.clock.now()
        await handOff($, said.answer, (await awayNow($)).isTold, wasPressed).catch(() => undefined)
      } else if (!isJudged) await showDue($).catch(() => undefined)
      mem.isOwnerNext = mem.hasOwnerQueued
      if (mem.hasOwnerQueued) forgetNotes()
      const away = await awayNow($)
      if (lands === null && said.isAnswer && said.isNew && away.hasSkill && away.askedAt === null && asksOwner(said.answer)) await setAway($, { askedAt: await $.clock.now() }).catch(() => undefined)
      if (held !== null) {
        // A turn that failed or was cut short is judged at once, whatever it left running; at a full context, once its failure is heard or a moment has passed.
        const isUnheard = reason === 'error' && mem.failure === null && (await isNearlyFull($))
        const isWhole = mem.ending !== null || isEnding(said.answer)
        const waits = reason === 'answer' ? await workWait($, isWhole) : isUnheard ? FAILURE_MS : 0
        const now = await $.clock.now()
        mem.ended = { reason, answer: said.answer, dueAt: waits === 0 ? 0 : now + waits, isJudged, isWhole, stopReason: mem.stepStop, failure: mem.failure }
        // The time the run's line names is kept, and not at the next beat.
        if (waits > 0) $.clock.after(waits, () => wake($))
        if (heldBy(now) !== null) later($, () => showLive($))
      }
      await kept
      mem.endHeard = null
      mem.hasWaited = false
      const own = mem.ownTurn
      mem.ownTurn = null
      if (own === null || own === 'press') mem.idleSince = await $.clock.now()
      if (e.reason !== 'answer') later($, () => keepQuestion($, e.reason, own))
      else if (mem.left.length > 0 || (await awayNow($)).askedAt !== null) later($, () => keepCache($))
      if (mem.wish !== null || mem.ended !== null) wake($)
      later($, () => keepKnown($))
      const usage = await getUsage($)
      // An interrupted or failed turn is no reply: the limits are still unknown.
      if (!usage.hasReply && e.reason === 'answer') await putUsage($, () => ({ ...usage, hasReply: true }))
      later($, async () => {
        if ((await handoffNow($)).phase !== undefined) await readContext($).then(async () => countPhase($, await currentRoot($))).catch(() => undefined)
        if (!(await isShown($))) return
        if (mem.isAccountDue) await Promise.all([readAccount($), readRemote($)]).catch(() => undefined)
        mem.isAccountDue = false
        await Promise.all([readContext($, true).then(() => showHand($)).catch(() => undefined), readRepo($).catch(() => undefined)])
      })
    } else {
      const { agentId } = e
      if ((await agentsNow($)).running.some(one => one.id === agentId)) await changeAgents($, agents => endAgent(agents, agentId))
    }
    return completed
  })

  // The model and effort the main loop's requests go out with, and, placed or
  // not, the context and the budget the model is told of. Every loop's
  // requests, a subagent's too, count into the tokens.
  on('turn.step', async function* ($, e, next) {
    stir()
    let taking: Promise<void> | undefined
    const isTurnsFirst = !mem.isTurnLive
    if (e.agentId === undefined) {
      // The turn's first request: its tools wait for the answer, and so for this.
      if (!mem.isTurnLive) {
        if (mem.wish?.kind === 'resume') {
          mem.wish = null
          notResumed($, WORKING)
        } else if (mem.wish?.kind === 'handoff') {
          mem.wish = null
          dropPress($, WORKING)
        }
        taking = workAgain($)
          .catch(() => undefined)
          .then(() => takeEdits($))
          .catch(() => undefined)
        if (mem.isOwnerNext && mem.ownTurn === null) await setAway($, { askedAt: null }).catch(() => undefined)
        mem.isOwnerNext = false
        mem.turnsBegun += 1
        // So is one of the landing that follows it.
        const lands = landingTurn()
        mem.isRunsTurn = (held !== null && mem.isRunOn) || lands !== null
        if (lands !== null) {
          Object.assign(lands, { ended: null, quiet: 0 })
          later($, () => keepLanding($))
        }
        mem.failure = null
        mem.stepStop = null
        mem.isAgentsTold = false
      }
      // A turn runs: the one before is past, and so is the retry it waited for.
      mem.isTurnLive = true
      mem.isFoundLive = false
      const wasHeld = mem.ended !== null && mem.left.length > 0
      mem.ended = mem.endHeard = null
      mem.left = []
      // A turn that was held goes on: how it ends now says what it leaves.
      mem.isListed = false
      if (mem.retryAt !== null || wasHeld) later($, () => showLive($))
      cancelRetry()
      if (isTurnsFirst) later($, () => keepKnown($))
      cacheTimer?.cancel()
    }
    // The merge claim of a Close this session carries out: taken as its turn begins, stamped at each step.
    if (e.agentId === undefined) await (isTurnsFirst ? takeMerge($) : stampMerge($)).catch(() => undefined)
    // Beside the request, not ahead of it: what is said here rides the next one anyway.
    const deciding = e.agentId === undefined ? stepped($, e, isTurnsFirst).catch(() => undefined) : undefined
    const answered = yield* next(e)
    if (e.agentId === undefined) mem.stepStop = answered.stopReason ?? null
    await deciding
    await taking
    if (answered.usage) {
      await countTokens($, answered.usage).catch(() => undefined)
      if (e.agentId !== undefined) await countAgent($, e.agentId, answered.usage).catch(() => undefined)
    }
    return answered
  })

  // An agent that starts, or one that is resumed. A workflow's are raised here too, and in no list.
  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    const { agentId } = spawned
    if (agentId !== undefined) {
      const startedAt = await $.clock.now()
      const agent = { id: agentId, type: e.subagentType, description: e.description, startedAt, isResumed: e.resume !== undefined, isWorkflow: e.workflow !== undefined }
      await changeAgents($, agents => addAgent(agents, agent)).catch(() => undefined)
    }
    return spawned
  })

  // A command or an agent runs, its permission given: the main turn's is open until it answers.
  on('tool.run', { tool: 'Bash' }, ($, e, next) => heardRun($, 'shell', e, () => heardNote($, e.command, true, () => next(e))))
  on('tool.run', { tool: 'PowerShell' }, ($, e, next) => heardRun($, 'shell', e, () => heardNote($, e.command, true, () => next(e))))
  on('tool.run', { tool: 'Write' }, ($, e, next) => heardNote($, e.file_path, false, () => next(e)))
  on('tool.run', { tool: 'Edit' }, ($, e, next) => heardNote($, e.file_path, false, () => next(e)))
  on('tool.run', { tool: 'Agent' }, ($, e, next) => heardRun($, 'agent', e, () => next(e)))
  on('tool.run', { tool: 'Monitor' }, ($, e, next) => heardRun($, 'monitor', e, () => next(e)))
  // One that the session stops ends with no row either.
  on('tool.run', { tool: 'TaskStop' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && !ran.isError && e.task_id !== undefined) atWork.delete(e.task_id)
    return ran
  })

  // Before its permission is asked for: once it runs, the engine lets no hook change it.
  on('tool.call', { tool: 'Bash' }, ($, e, next) => heardWork($, e, e.command, () => holdShell($, e, sent => counted($, sent, next)))).catch(($, e, next) => next(e))
  on('tool.call', { tool: 'PowerShell' }, ($, e, next) => heardWork($, e, e.command, () => holdShell($, e, sent => counted($, sent, next)))).catch(($, e, next) => next(e))
  // The model goes into another worktree; the cockpit's own moves have their prompt after them.
  on('tool.call', { tool: 'EnterWorktree' }, async ($, e, next) => {
    const called = await next(e)
    return e.agentId === undefined && next.origin?.plugin === 'engine' ? heardThere($, called).catch(() => called) : called
  }).catch(($, e, next) => next(e))
  // Any other call that a line of the Approvals may name, a paid tool of an MCP server before all.
  on('tool.call', ($, e, next) => (COUNTED_ABOVE.includes(e.tool) ? next(e) : counted($, e, next))).catch(($, e, next) => next(e))

  // What the host asks to be written under each commit and pull request.
  on('attribution.text', async ($, e, next) => ((await isSwitchOn($, 'noAttribution')) ? { text: '' } : next(e))).catch(($, e, next) => next(e))
  on('tool.call', { tool: 'Write' }, ($, e, next) => changeFile($, e.file_path, e, () => heardWork($, e, e.file_path, () => checkWritten($, e, next))))
  on('tool.call', { tool: 'Edit' }, ($, e, next) => changeFile($, e.file_path, e, () => heardWork($, e, e.file_path, () => checkWritten($, e, next))))
  on('tool.call', { tool: 'NotebookEdit' }, ($, e, next) => changeFile($, e.notebook_path, e, () => next(e)))

  // A compaction of the main conversation that stands (not a precompute, not
  // a skip) forgets the note.
  on('session.compact', async ($, e, next) => {
    const compacted = await next(e)
    if (e.agentId === undefined && e.trigger !== 'precompute' && compacted.messages !== undefined) {
      toldProblems.clear()
      await compactedNow($).catch(() => undefined)
    }
    return compacted
  }).catch(($, e, next) => next(e))

  // Remote Control clients joining and leaving; the terminal raises neither.
  on('session.attach', async ($, e, next) => {
    const joined = await next(e)
    if (e.surface === 'desktop') later($, () => appJoined($))
    await readRemote($)
    return joined
  }).catch(($, e, next) => next(e))

  on('ui.close', { id: PANE }, ($, e, next) => {
    if (e.origin.kind !== 'unload') mem.isClosedByOwner = true
    if (mem.isTerminal && e.origin.kind === 'person') {
      // Escape in the whole view goes back to the card where no pane can dock; else it is the pane that its owner puts away.
      const to = whole !== null && !docks() ? 'card' : 'closed'
      later($, () => standAside($, to))
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.detach', async ($, e, next) => {
    const left = await next(e)
    await readRemote($)
    return left
  }).catch(($, e, next) => next(e))

  // ---- The auto run's ears ----

  // Just before a main turn's turn.complete, the engine says what it leaves running. What only watches is no work: nothing waits for it.
  on('classic.Stop', async ($, e, next) => {
    const now = await $.clock.now()
    const running = (e.background_tasks ?? []).filter(one => !ENDED.includes(one.status))
    for (const id of staying) if (!running.some(one => one.id === id)) staying.delete(id)
    const tasks = running.filter(one => !isWatch(one)).map((one): Running => {
      const { since, isOwn, agentId, output } = atWork.get(one.id) ?? { since: now, isOwn: false, agentId: null, output: null }
      return { id: one.id, kind: one.type, name: taskName(one), since, isOwn, agentId, output }
    })
    atWork.clear()
    for (const one of tasks) atWork.set(one.id, one)
    mem.left = tasks.filter(one => !staying.has(one.id))
    mem.watches = [...running.filter(one => isWatch(one)), ...tasks.filter(one => staying.has(one.id)).map(watchOf)]
    mem.isListed = true
    const stopped = await next(e)
    // Another hook that holds the turn brings its end here again.
    if (stopped.block !== undefined) return stopped
    const answer = e.last_assistant_message ?? ''
    const block = await holdEnd($, answer).catch(() => null)
    if (block !== null) return { ...stopped, block }
    const asks = await askInDialog($, answer).catch(() => null)
    if (asks !== null) return { ...stopped, block: asks }
    // A `Stays:` line counts at the end of any turn, but in a live run: what the line names may be the gate that its session waits for, and it says so again where the run hands off.
    if (!mem.isRunOn && mem.ending?.isSettled !== false) letStay(settleLeftover(otherWork(), '', answer).kept)
    // A Background or New worktree pick of this turn: once, whatever it says.
    const kept = await getPicked($).catch(() => null)
    const start = mem.pendingStart ?? (kept?.kind === 'background' || kept?.kind === 'move' ? { kind: kept.kind, plan: kept.plan } : null)
    mem.pendingStart = null
    if (start !== null) await keepPick($, null).catch(() => undefined)
    mem.madeTrees = []
    const said = await (start === null ? moveForPick($) : startAtStop($, start)).catch(() => null)
    return said === null ? stopped : { ...stopped, block: said }
  }).catch(($, e, next) => next(e))

  // A main turn that failed: its error, heard before its turn.complete. A sub-agent's is not the run's.
  on('classic.StopFailure', async ($, e, next) => {
    const heard = failureIn(e)
    // An agent's stands only where the main loop has none.
    if (heard !== null && (e.agent_id === undefined || mem.failure === null)) {
      mem.failure = heard
      if (mem.ended !== null && mem.ended.reason === 'error' && mem.ended.failure === null) {
        mem.ended = { ...mem.ended, failure: heard, dueAt: 0 }
        wake($)
      }
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // The engine's row of a task that ended: it leaves what the session waits for. Between turns, the due row may come with it.
  on('ui.render', { component: 'UserMessage', plugin: '*' }, async ($, e, next) => {
    const task = (e.props as { task?: { id?: string; status?: string } }).task
    if (task?.id !== undefined && ENDED.includes(task.status ?? '')) taskEnded($, task.id)
    return next(e)
  })

  on('session.state', async ($, e, next) => {
    if (e.status === 'waiting' && mem.doing.status !== 'waiting') mem.waitsBegun += 1
    mem.doing = { status: e.status, ...(e.waitingFor === undefined ? {} : { waitingFor: e.waitingFor }) }
    if (e.status === 'waiting') mem.hasWaited = true
    if (e.status === 'idle') await endFound($).catch(() => undefined)
    if (e.status === 'idle' && (mem.wish !== null || mem.ended !== null || mem.writing?.isDue)) wake($)
    if (held !== null) later($, () => heardState($))
    if (mem.ownLanding !== null) later($, () => heardAtPrompt($).catch(() => undefined))
    return next(e)
  }).catch(($, e, next) => next(e))

  // The owner's /resume, /clear, /branch or /rewind: the run was the conversation's that is left.
  on('session.load', async ($, e, next) => {
    const loaded = await next(e)
    if (!mem.isOwnClear && loaded.id !== undefined) {
      subsAgain.length = 0
      await leaveRun($, 'cleared').catch(() => undefined)
      await leaveLanding($, 'its conversation was left').catch(() => undefined)
    }
    if (loaded.id !== undefined) later($, () => keepCache($))
    return loaded
  })

  on('session.end', async ($, e, next) => {
    // What was picked in a conversation goes with it.
    if (e.reason === 'clear' || e.reason === 'resume') await keepPick($, null).catch(() => undefined)
    if (!mem.isOwnClear) await leaveLanding($, e.reason === 'clear' || e.reason === 'resume' ? 'its conversation was left' : 'its session was closed').catch(() => undefined)
    mem.closing = null
    await giveMerge($).catch(() => undefined)
    const unbegun = mem.isOwnClear ? null : dropStart('its conversation was left')
    if (unbegun !== null) say($, unbegun)
    liftHalt($)
    forgetWork()
    forgetWritten()
    if (!mem.isOwnClear) await leaveRun($, e.reason === 'clear' || e.reason === 'resume' ? 'cleared' : 'closed').catch(() => undefined)
    // No start follows a clear, and it takes along what the start said.
    if (e.reason === 'clear' && !mem.isOwnClear && mem.isInteractive) $.clock.after(SETTLE_MS, () => void sayWaiting($, false).catch(() => undefined))
    return next(e)
  }).catch(($, e, next) => next(e))

  // The permission mode changed: a pick that waits for it may go.
  on('state.set', { plugin: 'engine', key: 'mode' }, async ($, e, next) => {
    const done = await next(e)
    if (mem.modeWait !== null) later($, () => modeChanged($))
    return done
  }).catch(($, e, next) => next(e))

  on('prompt.submit', async ($, e, next) => {
    if (e.origin?.kind === 'auto-continuation' && (await isPastLimit($, e.text).catch(() => false))) {
      later($, () => carryOn($))
      return { drop: 'dforge: this conversation was an auto run, which goes on in a fresh session, or not at all once you stopped it.' }
    }
    if (e.origin?.kind !== 'plugin') actsHere()
    const beside: string[] = []
    const isOwners = e.origin === undefined || OWNER_ORIGINS.includes(e.origin.kind)
    if (isOwners) {
      dropModeWait($, 'you typed a prompt')
      if (mem.writing !== null) {
        if (mem.wish?.kind === 'handoff') mem.wish = null
        dropPress($, 'you typed a prompt.')
      }
      if (mem.lacking !== null) {
        mem.lacking = null
        later($, () => showHand($))
      }
      // "go on" is the word a run that waits for you waits for: its turn is the run's.
      mem.hasOwnerTyped = !(mem.isRunOn && /^go on\b/i.test(e.text.trim()))
      later($, () => keepKnown($))
      if (mem.hasOwnerTyped) {
        await passLimit($, null).catch(() => undefined)
        later($, () => leaveWait($))
      }
      if (mem.hasOwnerTyped && mem.isRunOn) beside.push(OWNER_WRITES)
      mem.wakes = 0
      await setAway($, { askedAt: null, isTold: false }).catch(() => undefined)
      if (mem.isTurnLive) mem.hasOwnerQueued = true
      else forgetNotes()
      await goneOn($, e.text).catch(() => undefined)
      later($, () => keepKnown($))
    }
    // Asked ahead of heardPrompt, which takes a phase in hand for this session's own.
    if (isOwners) {
      const other = await takesUp($, e.text)
      if (other !== null) beside.push(other)
      const at = await currentRoot($).catch(() => '')
      mem.lineThere = lineElsewhere(e.text, at, mem.lineThere, await isBuiltAway($, at, e.text).catch(() => false))
    }
    await heardPrompt($, e.text).catch(() => undefined)
    if (isOwners) closePassed(e.text)
    await heardClose($, e.text).catch(() => undefined)
    return next(beside.length === 0 ? e : { ...e, context: [...(e.context ?? []), ...beside] })
  }).catch(($, e, next) => next(e))

  // The start question: the pick is read from the dialog's own result. One that the owner leaves open is closed before the prompt cache expires. A start dialog that offers what
  // cannot be carried out goes back to the model first, with the words to ask in. One of a run's own turn is not opened at all: it would stand there till the morning. By what this
  // process knows alone, for a record that cannot be read must not let it through.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, asked, next) => {
    let e = asked
    if (e.agentId === undefined && next.origin?.plugin === 'engine' && mem.isRunsTurn && !mem.hasOwnerTyped) {
      const isLanding = landingTurn() !== null
      if (isLanding || mem.isRunOn || held === null) {
        acted($, 'noQuestions')
        return refusedInRun($, isLanding ? NOT_ASKED_LANDING : NOT_ASKED)
      }
    }
    const isMain = mem.isTerminal && e.agentId === undefined && next.origin?.plugin === 'engine'
    if (isMain) {
      const sent = await sendBack($, e).catch(() => null)
      if (sent !== null && 'deny' in sent) {
        acted($, 'noQuestions')
        return sent
      }
      if (sent !== null) e = sent.mended
    }
    const answered = await askOwner($, e, next)
    const called = e === asked || answered.deny !== undefined ? answered : { ...answered, context: [...(answered.context ?? []), mendedWords(e)] }
    if (isMain && called.deny === undefined && !called.isError) {
      const settled = placedPick(e, called.result)
      if (settled !== null) await putPlaced($, now => [...now.filter(one => one !== settled), settled]).catch(() => undefined)
      const found = startPick(e, called.result)
      const background = backgroundPick(e, called.result)
      // New worktree in Where asked alone, as dforge:planning §5 asks it.
      const moved = found === null ? worktreePick(e, called.result) : null
      const folder = found === null && background === null && moved === null ? null : await otherFolder($, e)
      if (folder !== null) {
        const what = found !== null ? (found.pick === 'auto' ? 'Auto run' : 'New session') : background !== null ? 'Background session' : 'New worktree'
        say($, `${what} not started: ${elsewhereWords(`${folder}/${found?.plan ?? background ?? moved}`, folder)}`)
        return { ...called, context: [...(called.context ?? []), OTHERS_CONTEXT] }
      }
      const isElsewhere = found?.isWorktree === true || moved !== null
      // The cockpit starts the background session, or moves this session into the new worktree, when this turn ends.
      mem.pendingStart = background !== null ? { kind: 'background', plan: background } : isElsewhere ? { kind: 'move', plan: found?.plan ?? moved! } : null
      const picked = isElsewhere ? null : found
      if (picked !== null) mem.wish = { kind: picked.pick === 'auto' ? 'start' : 'new', plan: picked.plan, isPicked: true }
      await keepPick($, picked !== null ? { kind: picked.pick === 'auto' ? 'start' : 'new', plan: picked.plan } : mem.pendingStart).catch(() => undefined)
      const missed = missedPick(e, called.result)
      if (missed !== null) say($, MISSED[missed])
      // A pick in plan mode or dontAsk waits for the mode first, whatever the checkout holds.
      const mode = picked?.pick === 'auto' ? await permissionMode($) : undefined
      const waits = isModeInWay(mode) ? modeContext(mode!) : null
      // Background starts nothing in this session: the cockpit starts it at the turn's end.
      const said = background !== null ? BACKGROUND_CONTEXT : isElsewhere ? ELSEWHERE_CONTEXT : picked !== null ? (waits ?? ((await holdsOld($, picked).catch(() => false)) ? OLD_CONTEXT : PICKED[picked.pick])) : missed !== null ? MISSED_CONTEXT : null
      if (said !== null) return { ...called, context: [...(called.context ?? []), said] }
      if (settled !== null) return { ...called, context: [...(called.context ?? []), PLACED_LINE] }
    }
    return called
  })

  on('skill.prompt', async ($, e, next) => {
    const prompt = await next(e)
    if (e.pluginName !== 'dforge') return prompt
    const skill = e.skill.replace(/^dforge:/, '')
    const known = await knownFor($, skill).catch(() => [])
    if (known.length > 0) acted($, 'informs')
    if (skill === 'verifying') await setHandoff($, kept => (kept.plan === undefined ? kept : { ...kept, verify: true })).catch(() => undefined)
    if (mem.isInteractive) await setAway($, { hasSkill: true }).catch(() => undefined)
    const lines = [...(mem.isTerminal && /^(dforge:)?planning$/.test(e.skill) ? [PLANNING_LINE] : []), ...known, ...(mem.isInteractive ? [AWAY_LINE] : [])]
    return lines.length === 0 ? prompt : { ...prompt, text: [prompt.text, ...lines].join('\n\n') }
  }).catch(($, e, next) => next(e))

  on('command.run', ($, e, next) => {
    if (e.command !== COMMAND && e.command !== SHORT && e.origin?.kind !== 'plugin') actsHere()
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: OWNERS_COMMANDS }, async ($, e, next) => {
    const ran = await next(e)
    mem.isAccountDue = true
    later($, () => heardOwners($))
    return ran
  }).catch(($, e, next) => next(e))

  // An effort set between two turns, before a run's start above all: no request has told of it yet.
  on('command.run', { command: 'effort' }, async ($, e, next) => {
    const ran = await next(e)
    const effort = setEffort(ran.text)
    const engine = effort === null ? null : await getEngine($)
    if (engine?.model != null) {
      mem.heardEffort = { model: modelName(engine.model), effort }
      await putEngine($, () => ({ model: engine.model, effort }))
    }
    return ran
  }).catch(($, e, next) => next(e))

  // What a command answers in the middle of a turn the engine prints only once that turn is over: whoever stops it, or is refused, reads so at once.
  on('command.run', { command: SHORT }, async ($, e, next) => {
    const isInTurn = mem.isTurnLive
    const ran = await next(e)
    if (!hasShort || !isInTurn || ran.text === undefined || ran.text === OPENED || ran.text === CLOSED) return ran
    say($, ran.text)
    return { ...ran, text: 'Answered above, as it was typed.' }
  }).catch(($, e, next) => next(e))

  on('command.run', { command: [COMMAND, SHORT] }, async ($, e, next) => {
    if (e.command === SHORT && !hasShort) return next(e)
    const args = (e.args ?? '').trim()
    if (args !== '') actsHere()
    // With the pane closed nothing has looked at the settings since the last step.
    await loadOptions($).catch(() => undefined)
    if (mem.isTerminal && e.presentation !== undefined) mem.room = { isFullscreen: e.presentation.isFullscreen, columns: e.presentation.columns }
    if (args === 'full') {
      await showView($, 'cards')
      const opened = await openWhole($)
      return { text: opened.isPlaced ? OPENED : `Cockpit waiting: ${opened.reason ?? 'no surface placed it'}` }
    }
    if (args === 'settings') {
      await showView($, 'settings')
      // Asked for a pane that stands too: it was typed in the prompt, and without the keys no ring stands in the pane.
      const opened = await openAsked($)
      await focus($, 'settings-back')
      return { text: opened.isPlaced ? OPENED : `Cockpit waiting: ${opened.reason ?? 'no surface placed it'}` }
    }
    if (/^budget\b/.test(args)) return { text: await askBudget($, args.slice('budget'.length).trim()) }
    if (args === 'handoff') {
      if (!mem.isTerminal) return { text: ONLY_TERMINAL }
      const why = await pressHand($).catch(whyNot)
      if (why === WRITING) return { text: 'A handoff is being written.' }
      return { text: why === null ? 'The session writes its note, then goes on from it in a cleared conversation.' : `Not handed off: ${why}` }
    }
    if (/^run\b/.test(args) && mem.writing !== null) return { text: await askRun($, { isTyped: true }) }
    if (args === 'run') return { text: await askRun($, { isTyped: true }) }
    if (args === 'stop') return { text: await stopRun($, undefined, e.command === COMMAND) }
    if (args === 'resume') return { text: await askResume($).catch((error: unknown) => `Not resumed: ${whyNot(error)}`) }
    if (args === 'deferred') return { text: await askDeferred($) }
    const name = runNameOf(args)
    const named = name === null ? null : await planNamed($, name).catch(() => null)
    if (name !== null && named === null) return { text: `Auto run not started: no plan here is named "${name}". /${e.command} run <plan> takes its path or its folder's name.` }
    const written = named ?? runPlanOf(args)
    // A plan a worktree of this main checkout builds, and no session there: its background session starts.
    const inBackground = typeof written === 'string' ? await backgroundRun($, written).catch(() => null) : null
    if (inBackground !== null) return { text: inBackground }
    const planned = typeof written === 'string' ? await planHere($, written) : null
    if (planned !== null && planned.folder !== null) return { text: `Auto run not started: ${elsewhereWords(written!, planned.folder)}` }
    if (planned !== null) return { text: await runPlanned($, planned.plan).catch((error: unknown) => NOT_STARTED_AS(wordsOf(refusedBy(error)))) }
    if (args !== '') return { text: `Usage: /${e.command} ${ARGUMENTS}` }

    const isAskedFor = await isUnseen($).catch(() => false)
    actsHere()
    // A card that stands because the host held the pane back gives way to it now that its owner asks.
    if (!isAskedFor && (seat === 'card' ? !docks() : await isPlaced($))) {
      if (seat !== 'card') await $.ui.close({ id: PANE })
      await standAside($, 'closed')
      return { text: CLOSED }
    }

    await showView($, 'cards')
    if (mem.isTerminal && !docks()) await sit($, 'card')
    else {
      const opened = await openDock($, true)
      if (!mem.isTerminal && !opened.isPlaced) return { text: `Cockpit waiting: ${opened.reason ?? 'no surface placed it'}` }
    }
    return { text: OPENED }
  }).catch(($, e, next) => next(e))

  // Whoever presses in the pane looks at it.
  on('ui.key', { component: 'Pane', requestId: PANE }, ($, e, next) => (stir(), actsHere(), next(e)))
  on('ui.press', { plugin: 'dforge' }, ($, e, next) => (stir(), actsHere(), next(e)))

  // Escape steps back: out of the Reset question, the settings, the auto run's question, Remove's, a list in the plan's place.
  on('ui.key', { component: 'Pane', requestId: PANE, key: 'escape' }, async ($, e, next) => {
    const [view, { hidden, collapsed }, removals] = await Promise.all([getView($), getOptions($), getRemovals($)])
    const back = escapeStep(view)
    const asked = view === 'cards' ? escapeKeeps({ hidden, collapsed, removals }) : null
    const ring = view !== 'cards' ? ESCAPE_FOCUS[view] : asked === null ? await leaveList($) : null
    if (asked !== null) await setRemoval($, asked, keptAsItWas)
    else if (view === 'cards') {
      if (ring === null) return next(e)
    } else if (back === null) return next(e)
    else await showView($, back)
    // Escape hands the keys back to the prompt even when taken: an open asked
    // from this hook takes them again, then the ring lands where the step left.
    await $.ui.open({ id: PANE, title: 'dforge', columns: COLUMNS, focus: true }).catch(() => undefined)
    if (asked !== null) await ringOnRepo($, asked)
    else await focus($, ring!)
    return {}
  })

  // The header's keys and Back's: named to the host, each would stand before its button's name, for which the dock's one row has no room. With Ctrl or Alt a letter is the prompt's, here and in each hook below.
  on('ui.key', { component: 'Pane', requestId: PANE, key: ['s', 'r', '[', ']', 'b'] }, async ($, e, next) => {
    if (e.ctrl || e.meta) return next(e)
    const [view, { count, isList }] = await Promise.all([getView($), headNow($)])
    const label = headKey({ key: e.key, view, count, isList })
    if (label === null) return next(e)
    later($, () => pressHead($, label))
    return {}
  })

  // "=" raises the budget too, for keyboards where "+" needs Shift. A file is written for it: the key is taken first, as those below are.
  on('ui.key', { component: 'Pane', requestId: PANE, key: '=' }, async ($, e, next) => {
    if ((await getView($)) !== 'settings') return next(e)
    later($, () => moveBudget($, true, 'budget-raise'))
    return {}
  })

  // The run's keys hold while Plans is collapsed; open, its buttons have them,
  // but for a plan built elsewhere, which has none. A key waits 50 ms for its
  // hook and then goes to the prompt as well: the press is done after it was
  // taken.
  on('ui.key', { component: 'Pane', requestId: PANE, key: ['a', 'x', 'd'] }, async ($, e, next) => {
    if (e.ctrl || e.meta) return next(e)
    const label = await hiddenButton($, e.key)
    if (label === undefined) return next(e)
    later($, () => pressRun($, label))
    return {}
  })

  // The handoffs' keys, held where no button has them, as the run's are above.
  on('ui.key', { component: 'Pane', requestId: PANE, key: ['e', 'l'] }, async ($, e, next) => {
    if (e.ctrl || e.meta) return next(e)
    const press = await hiddenHandoff($, e.key)
    if (press === undefined) return next(e)
    later($, () => pressHandoff($, press.label, press.due))
    return {}
  })

  // The Deferred list's, held where no button has it, as the run's are above.
  on('ui.key', { component: 'Pane', requestId: PANE, key: 'f' }, async ($, e, next) => {
    if (e.ctrl || e.meta) return next(e)
    const [view, { hidden, collapsed }, picking, groups, { isList }] = await Promise.all([getView($), getOptions($), getPicking($), getDeferred($), headNow($)])
    if (!deferredKey({ view, hidden, collapsed, isOpen: picking !== null, isList, items: groups.length })) return next(e)
    later($, () => turnDeferred($))
    return {}
  })

  // Hand off's, held where no button has it, as the run's are above.
  on('ui.key', { component: 'Pane', requestId: PANE, key: 'h' }, async ($, e, next) => {
    if (e.ctrl || e.meta) return next(e)
    const [view, { hidden, collapsed }, hand, shownRun] = await Promise.all([getView($), getOptions($), getHand($), getRun($)])
    const does = handKey({ view, hidden, collapsed, isWriting: mem.writing !== null, hasButton: hasHandButton(hand, shownRun) })
    if (does === null) return next(e)
    if (does === 'busy') notHanded($, WRITING)
    else later($, () => onHand($))
    return {}
  })

  // The handoff prompt's row: whole, where the engine would cut it at a line, and nothing beside it to copy along; a stop's, why and the way on.
  on('ui.render', { plugin: 'dforge', component: 'next' }, ($, e) => {
    const { Box, Text } = $.ui.resolve(e) as any
    const data = (e.props as any).data
    const isStop = data?.stop === true && typeof data.way === 'string'
    const isLine = data?.resume === true
    const rows = isStop ? stopRows(e.props.text.endsWith(data.way) ? e.props.text.slice(0, -data.way.length).trim() : '', data.way) : isLine ? resumeRows(data.isRun === true) : promptRows(e.props.text, e.surface === 'terminal', data?.isRun === true)
    return (
      <Box flexDirection="column">
        {rows.map((row, index) => (
          <Text key={`next-${index}`} color={row.color} dimColor={row.dim}>
            {row.text}
          </Text>
        ))}
      </Box>
    )
  })

  // The start screen names the effort the session was started at, before any request does.
  on('ui.render', { component: 'Welcome' }, async ($, e, next) => {
    const effort = e.props.isLive && !mem.hasStepped ? saidEffort(e.props.model) : null
    if (effort !== null && effort !== mem.heardEffort?.effort) {
      later($, async () => {
        const model = await $.session.model()
        if (!model || mem.hasStepped) return
        mem.heardEffort = { model: modelName(model), effort }
        if ((await getEngine($)) !== null) await putEngine($, now => (now === null || mem.hasStepped ? now : { ...now, effort }))
      })
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // The card above the input: the band is also what says how the terminal stands.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    heardBand($, e)
    await getSeat($)
    if (seat !== 'card' || e.props.hasSurvey) return next(e)
    const elements = $.ui.resolve(e) as any
    const { Box } = elements
    const [{ facts, shelf }, theme, { icons }] = await Promise.all([glanceNow($), getTheme($), getOptions($)])
    const table = { ...elements, isDesktop: false, isWhole: false, palette: paletteFor(theme), answers: answersSoon($) }
    const glance = glanceOrBroken(facts)
    const lacks = facts.hand?.lacks ?? null
    // That it is the note which lacks it stands in the frame above that row.
    heardReason($, lacks !== null && glance.below?.words === lacks ? { ...glance.below, words: `the note lacks: ${lacks}` } : glance.below)
    const rows = stripRows(glance, { columns: e.props.bodyColumns, maxRows: e.props.maxRows, command: hasShort ? SHORT : COMMAND }, iconsOf(icons))
    return (
      <Box key="card" flexDirection="column">
        {rows.map((row, index) => drawRow(table, `card-${index}`, row, label => pressCard($, label, shelf.resumes.get(''))))}
      </Box>
    )
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    heardPane($, e)
    const isWhole = e.surface === 'terminal' && (e.props.placement === 'full' || (whole !== null && e.props.placement === 'inline'))
    const columns = isWhole ? Math.min(WHOLE_COLUMNS, e.props.bodyColumns) : e.props.bodyColumns
    const elements = $.ui.resolve(e) as any
    const width = Math.max(10, columns - 4)
    // Asked for at once: each read is a trip to the engine.
    const [view, snapshot, options, context, account, usage, repo, engine, remote, minute, beat, spent, theme, version, shownRun, agents, waiting, subs, shells, asides, step, listOpen, page, picked, hand, worktree, linked, copied, removals, strays, landings, groups, picking, designing, pressed, starts, worker, begins, closes, awaited, handoff, handed, covered, notSent, home] = await Promise.all([
      getView($),
      getSnapshot($),
      getOptions($),
      getContext($),
      getAccount($),
      getUsage($),
      getRepo($),
      getEngine($),
      getRemote($),
      getMinute($),
      getBeat($),
      getTokens($),
      getTheme($),
      getVersion($),
      getRun($),
      agentsNow($),
      getWaiting($),
      getSubs($),
      getShells($),
      getAside($),
      getNext($),
      getList($),
      getPage($),
      getPlan($),
      getHand($),
      getWorktree($),
      getLeave($),
      getCopied($),
      getRemovals($),
      getStrays($),
      getLandings($),
      getDeferred($),
      getPicking($),
      getDesigning($),
      getSending($),
      getStarts($),
      getWorker($),
      getStarting($),
      getClosing($),
      getAwaited($),
      getHandoff($),
      getHanded($),
      getCovered($),
      getNotResumed($),
      homeOf($).catch(() => ''),
    ])
    const soon = answersSoon($)
    // A press in the whole view takes the words of the last one away.
    const unsay = async (press: () => unknown) => {
      if (isWhole) await putCovered($, () => null)
      if (notSent !== null) await putNotResumed($, () => null)
      return press()
    }
    const answers = (press: () => unknown) => soon(isWhole || notSent !== null ? () => unsay(press) : press)
    const table: any = { ...elements, handed: null as CockpitHanded | null, width, isDesktop: e.surface === 'desktop', isWhole, columns, palette: e.surface === 'desktop' ? APP : paletteFor(theme), answers }
    // Said in the conversation, which this view covers: under its first row.
    table.covered = isWhole && covered !== null ? saidRows('▲ ', { color: 'yellow', bold: true }, covered, columns).map((row, index) => drawRow(table, `covered-${index}`, row, () => undefined)) : null
    const { Box, Button, Text } = table
    if (e.props.placement === 'widget') {
      const { facts } = await glanceNow($)
      // No buttons there, so nothing says to press one.
      return appWidget(table, glanceOrBroken({ ...facts, hand: facts.hand && { ...facts.hand, hasButton: false } }), iconsFor(table, options.icons))
    }
    if (view === 'run') return drawAsk($, table, columns)
    if (view !== 'cards') return drawSettings($, table, view, columns)
    const ic = iconsFor(table, options.icons)
    const shown = snapshot?.shown ?? null
    const { index, list } = shownAt(snapshot)
    const count = list.length
    const line = context === null ? 0 : handoffLines(options.budget, context.window).first

    // Only there a press clears the conversation; the app has the prompt to copy where the terminal has Resume.
    const canResume = mem.isTerminal && e.surface === 'terminal'
    const hasPrompt = canResume || table.isDesktop
    const shelf = shelfOf({ snapshot, shownRun, step, list: listOpen, isNew: isNewChat(spent, picked), canResume: hasPrompt, took: handoff.took, worker, there: thereIn(worktree) })
    const { noteEnd, others, next } = shelf
    const designs = snapshot?.designs ?? []
    const areDesignsShown = areDesignsOpen(designing, snapshot)
    const isList = shelf.isList || picking !== null || areDesignsShown
    const deferred = deferredCount(groups, shown === null ? null : pieceName(shown.path))
    const itemsOf = (piece: string) => groups.find(one => one.piece === piece)?.items.length ?? 0
    // After a reload no press is at work, whatever the state still says.
    const sending = pressing.has('send') ? pressed : null
    const landed = landingsDrawn({ landings, closes, sending, shown: shown?.path ?? null }).map(one => ({ ...one, items: itemsOf(one.piece), isSending: sending === one.piece }))

    const totals = agentTotals(agents)
    const kept = waiting?.kept ?? 0
    const isHidden = (key: CardKey) => options.hidden.includes(key)
    const isFolded = (key: CardKey) => (!isWhole && options.collapsed.includes(key)) || isHidden(key)

    const builders: Record<CardKey, () => Card | null> = {
      account: () =>
        account === null
          ? null
          : accountCard(
              { account, engine, remote, limits: usage.limits, hasReply: usage.hasReply, now: minute, showLimits: options.limits },
              width,
              ic,
            ),
      context: () => contextCard({ context, line, hand: hand.words === null && !hand.isWriting && hand.lacks === null ? null : { ...hand, hasButton: canResume && hasHandButton(hand, shownRun) }, spent: tokensFrom(spent) }, width, ic),
      subs: () => subsCard({ ...subs, home, now: Math.max(minute, beat) }, width, ic),
      shells: () => shellsCard({ ...shells, kept, now: beat, isCollapsed: isFolded('shells') }, width, ic),
      agents: () => (totals.count === 0 ? null : agentsCard({ totals, now: beat, kept, isAlone: shells.running.length === 0, isCollapsed: isFolded('agents') }, width, ic)),
      plans: () =>
        snapshot === null
          ? null
          : picking !== null
            ? deferredCard({ groups, page: picking.page, picks: openPicks(groups, picking.picks), said: groups.length === 0 ? null : picking.said, isWhole }, width, ic)
          : areDesignsShown
            ? designsCard({ designs, page: designing.page, now: minute, said: designing.said }, width, ic)
          : shelf.isList
            ? handoffsCard({ notes: shelf.notes, page, usedPlan: shelf.usedPlan, canResume: hasPrompt, now: minute, notResumed: isWhole ? null : notSent }, width, ic)
            : shown === null
              ? noPlansCard({ oldPlans: snapshot.oldPlans, unread: snapshot.unread, lostRun: lostRunOf(shownRun, snapshot), others, next, landings: landed, deferred, designs, notPlanned: designing.said, notResumed: isWhole ? null : notSent }, width, ic)
              : plansCard(
                {
                  ...planFacts({ shown, shownRun, asides, startedAt: context?.startedAt, now: minute, worktree, sending, begins, closes, starts, worker, awaited, takes: handoff.takes }),
                  // The fact stands in one place: here again while that section draws no row of it.
                  isInSubs: !isFolded('subs') && subs.rows.slice(0, SUBS_SHOWN).some(one => one.plan === shown.path),
                  isNoteStale: shown.isNoteStale,
                  ...drawnNote(shelf),
                  reportPath: shown.reportPath,
                  isCollapsed: isFolded('plans'),
                  isWhole,
                  lostRun: lostRunOf(shownRun, snapshot),
                  landings: landed,
                  deferred,
                  designs,
                  noteEnd,
                  others,
                  next,
                  // Over the whole window it stands under the first row.
                  notResumed: isWhole ? null : notSent,
                },
                width,
                ic,
              ),
      repo: () => (repo === null ? null : repoCard({ repo: repo.repo, failed: repo.failed, state: repo.state, isWhole, now: minute, worktree: linked, removals: removals.map(({ piece, branch, step }) => ({ piece, branch, step })), strays, copied, home }, width, ic)),
    }
    // Agents, hidden, stands folded while one runs: nothing else would say what the session waits for.
    const cards = CARDS.filter(key => !isHidden(key) || (key === 'agents' && totals.running.length > 0))
      .map(key => builtCard(key, builders[key], width, ic))
      .filter((card): card is Card => card !== null)
    /** The prompt that a note, a step or a sentence to say stands for as it is drawn. */
    const promptAt = (at: string) => (at === SAID ? cards.flatMap(card => card.rows.flat()).find(one => one.prompt !== undefined)?.prompt : shelf.resumes.get(at)?.target.text)
    // What was drawn when it was pressed is not what stands there now.
    if (handed !== null && promptAt(handed.at) === handed.line) table.handed = handed

    return drawPage(
      table,
      (isWhole ? wholeHeaderRows : (...given: Parameters<typeof headerRow>) => [headerRow(...given)])({ version, index, count, isList }, columns).map((row, line) => drawRow(table, line === 0 ? 'header' : `header-${line}`, row, label => pressHead($, label))),
      cards.map(card => drawCard(table, card, isFolded(card.key as CardKey), isWhole || isHidden(card.key as CardKey) ? null : () => toggleCollapsed($, card.key as CardKey), (label, at) => (label === 'Hand off' ? onHand($) : label === 'Run in background' ? pressBackground($) : label === 'Leave' ? pressOnce('send', () => pressLeave($)) : label === 'Copy' || label === 'Copy path' ? pressCopy($, e.surface) : HAND_BUTTONS.includes(label) ? pressOnce('hand', () => pressHanded($, label, at ?? '', promptAt(at ?? ''), e.surface)) : label in LANDINGS_OF ? pressOnce('send', () => pressLanding($, label, at), canResume) : label === 'Dismiss' && at !== undefined ? dismissLanding($, at) : REMOVE_LABELS.includes(label) ? pressOnce('remove', () => pressRemove($, label, at)) : label === 'Plan' || at === DESIGNS_LIST ? pressDesign($, label, at, canResume) : at === HANDOFFS_LIST ? pressHandoff($, label, undefined) : DEFERRED_BUTTONS.includes(label) || (label === 'More' && picking !== null) ? pressDeferred($, label, at, canResume) : HANDOFF_BUTTONS.includes(label) ? pressHandoff($, label, shelf.resumes.get(at ?? '')) : pressRun($, label, false, at)))),
      'md',
    )
  })
}
