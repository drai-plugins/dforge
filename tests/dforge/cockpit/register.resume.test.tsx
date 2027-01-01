import { expect, test } from 'claude-code/testing'
import { claimName } from './claims.mjs'
import { NUDGE } from './run.mjs'
import type { World } from './register.fixture'
import {
  lineAlone, NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, REPORT_TEXT, FINISHED_REPORT, BUILT, CLOSED, UNMARKED, OTHER, D1, NOTE, REPORT, SECOND, HOME, detect, status,
  CLEAN, world, START, TURN, sessionStart, turnEnd, PANE, words, rowsOf, rowText, headline, place, opened, HOUR, DAY, LONG, passes, spawns, ends, leaves,
  shownTitle, CSV, stepNo, mainStep, closedSession, shellText, taskEnds, MINUTE, DONE, shell, ROW, writesNote, ownerTypes, handsOff, turnSays, START_PROMPT,
  MAKE_BRANCH, NEXT_PROMPT, READY, record, prompts, SETTLE, runSession, says, turn, wholeNote, picks, isSentBack, started, answered, asked, WATCH, CI, fullAt,
  changed, DEAD, RUN, paneOf, WORKTREE, recordAt, stands, startedThere, WORK, PIECE, PIECE_PLAN, PIECE_NOTE, PIECE_REPORT, STUDIO, ON, put, listedNotes,
  PICKED_AUTO, OLD_RUN, OLD_REASON, ASIDE, oldRunSession, settles, runsOf, SPELLED, bare, CLAIMS, claims, resumable, resumes, NOTE_AT, REFUSED, REFUSALS, LATE,
  UNLISTED, DESIGN, PLAN_NEXT, VERIFIED, next, panedWith, hasKey, PIECE_QUESTIONS, OTHER_REPORT, SUB_PIECE, SUB_PLAN, DROPPED, STILL_ON, READS, JUDGE_LIMIT,
  JUDGE_STOPPED, judges, changes, GATE, starts, heldTurn, edits, commits, told, set_stepNo, setOptions, optionsSet, setRuns, pickedOf, NO_STEP, listedHandoffs,
  ON_CI, PIECE_ROW, runsBy, FEAT, inFeat, placedFeat, writes,
} from './register.fixture'

test('resume: clears and sends the whole prompt as the owner, once', async ($, on) => {
  const w = await resumable($, on)
  expect(await answered($, 'resume')).toBe(`Clearing, then: ${ROW}`)
  // The engine refuses one command inside another: nothing is cleared before this one is over.
  expect(w.clears).toBe(0)
  await w.clock.advance(SETTLE)
  expect([w.clears, w.prompts, w.logs, w.draft]).toEqual([1, [{ text: ROW, asUser: true }], [], ''])
  expect(claims(w)).toEqual(['n1'])
  await w.clock.advance(MINUTE)
  expect([w.clears, w.prompts.length]).toEqual([1, 1])
})
for (const [name, why, given, act] of REFUSALS) {
  test(`resume: refused, ${name}`, async ($, on) => {
    const w = await resumable($, on, given)
    await act?.($, w)
    await w.clock.advance(0)
    expect(await resumes($, w)).toBe(REFUSED(why))
    expect([w.clears, w.prompts, claims(w)]).toEqual([0, [], []])
  })
}
for (const [name, why, act, given] of LATE) {
  test(`resume: refused, ${name} after the press`, async ($, on) => {
    const w = await resumable($, on, given)
    expect(await answered($, 'resume')).toBe(`Clearing, then: ${ROW}`)
    await act($, w)
    await w.clock.advance(SETTLE + 5000)
    expect([w.logs, w.clears, w.prompts, claims(w)]).toEqual([[`not resumed: ${why}`], 0, [], []])
    // The wish is gone with it.
    await w.clock.advance(MINUTE)
    expect([w.logs.length, w.clears]).toEqual([1, 0])
  })
}

test('resume: a Stop in the second after the press takes it along, and says so', async ($, on) => {
  const STOPPED = 'Resume stopped, and nothing was cleared. Press Resume to start it again.'
  const w = await resumable($, on)
  await answered($, 'resume')
  expect(await answered($, 'stop')).toBe(STOPPED)
  await w.clock.advance(SETTLE + 5000)
  expect([w.clears, w.prompts, claims(w)]).toEqual([0, [], []])
  // What was stopped beside it is said first.
  setRuns(w, { '/repo': { ...OLD_RUN, plan: D1, stampedAt: w.clock.now() } })
  await answered($, 'resume')
  expect(await answered($, 'stop')).toBe(`Auto run dismissed. ${STOPPED}`)
  expect(await resumes($, w)).toBe(`Clearing, then: ${ROW}`)
})

test('resume: refused, a start is on its way: a second press while the first is, and one while a pick waits for the mode', async ($, on) => {
  const w = await resumable($, on, { files: { [D1]: UNMARKED, [NOTE]: NOTE_TEXT } })
  await answered($, 'resume')
  expect(await answered($, 'resume')).toBe(REFUSED('a start is already on its way. Wait for it, or stop it with /dforge:cockpit stop.'))
  await w.clock.advance(SETTLE)
  expect(w.clears).toBe(1)
  w.mode = 'plan'
  await picks($, w, 'Auto run')
  await turn($, w, 'It waits for the mode.')
  expect(await resumes($, w)).toBe(REFUSED('a start is already on its way. Wait for it, or stop it with /dforge:cockpit stop.'))
  expect(w.clears).toBe(1)
})

test('resume: refused, nothing of a turn that ran between the two tries of a clear', async ($, on) => {
  const w = await resumable($, on, { failClears: 1 })
  await answered($, 'resume')
  await w.clock.advance(SETTLE)
  await turn($, w, 'A short answer.')
  await w.clock.advance(5000)
  expect([w.clears, w.logs, claims(w)]).toEqual([0, ['not resumed: this session is still working. Press again once its turn is over.'], []])
})

// The engine runs a /clear it is asked for in a turn once that turn is over: none may be asked for then.
test('resume: refused, a prompt that is on its way to its turn: its first request has not come yet', async ($, on) => {
  const w = await resumable($, on)
  await answered($, 'resume')
  w.doing = { status: 'busy' }
  await ownerTypes($)
  await w.clock.advance(SETTLE + 5000)
  expect([w.clearCalls, w.logs, w.prompts, claims(w)]).toEqual([0, ['not resumed: this session is still working. Press again once its turn is over.'], [], []])
})

test('resume: refused, a prompt on its way between the two tries of a clear', async ($, on) => {
  const w = await resumable($, on, { failClears: 1 })
  await answered($, 'resume')
  await w.clock.advance(SETTLE)
  expect(w.clearCalls).toBe(1)
  w.doing = { status: 'busy' }
  await ownerTypes($)
  await w.clock.advance(5000)
  expect([w.clearCalls, w.logs, w.prompts, claims(w)]).toEqual([1, ['not resumed: this session is still working. Press again once its turn is over.'], [], []])
})

test('resume: goes on from a note of a checkout in another spelling, of one worktree with no Where line, of a stopped run and beside a comment watch', async ($, on) => {
  const w = await resumable($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_AT('d:\\REPO', 'feat/export-csv') }, sessionRoot: 'D:/repo', detect: SPELLED })
  setRuns(w, { '/repo': { ...OLD_RUN, plan: D1 } })
  await leaves($, w, [WATCH])
  await w.clock.advance(MINUTE)
  // The pane is closed: the session's start has named the run that stopped, ahead of the note that waits (F3.321).
  expect(w.logs.splice(0)).toEqual([`the auto run of "Export orders to CSV" stopped: ${OLD_REASON} · go on with /dforge:cockpit run`])
  expect(await resumes($, w)).toBe(`Clearing, then: ${ROW.replace('/repo/', 'D:/repo/')}`)
  expect([w.clears, w.logs, runsOf(w)]).toEqual([1, [], { '/repo': { ...OLD_RUN, plan: D1 } }])
  // The command is answered while the engine says that the session is busy with it, and may still stand in the box, in either form.
  for (const command of ['dforge:cockpit', 'cockpit']) {
    put(w, NOTE, NOTE_TEXT)
    w.doing = { status: 'busy' }
    w.draft = `/${command} resume`
    await answered($, 'resume', command === 'cockpit')
    w.doing = { status: 'idle' }
    await w.clock.advance(SETTLE)
  }
  expect([w.clears, w.logs]).toEqual([3, []])
})

test('resume: taken once: another session is told who and when, its second press goes on; a note written anew is free; your own second Resume asks nothing', async ($, on) => {
  const w = await resumable($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT }, sessionRoot: 'D:/repo', detect: SPELLED })
  const file = `${CLAIMS}/${claimName(`/repo/${NOTE}`, NOTE_TEXT)}`
  await resumes($, w)
  expect([w.clears, claims(w), file in w.files]).toEqual([1, ['n1'], true])
  await resumes($, w)
  expect([w.clears, w.logs, claims(w)]).toEqual([2, [], ['n2']])

  const at = new Date(NOW)
  const when = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  const claimed = (text: string) => {
    w.files[file] = { text, mtimeMs: w.clock.now() }
    w.fileVersions[file] = (w.fileVersions[file] ?? 1) + 1
  }
  claimed(JSON.stringify({ session: '4f2a9c', at: NOW }))
  await resumes($, w)
  const TOLD = `not resumed: session 4f2a… took this note at ${when}. Press again to take it all the same.`
  expect([w.clears, w.logs, claims(w)]).toEqual([2, [TOLD], ['4f2a9c']])
  // A third session took it meanwhile: the owner is told of that one first.
  claimed(JSON.stringify({ session: '77aa00', at: NOW }))
  await resumes($, w)
  expect([w.clears, w.logs.at(-1)]).toEqual([2, TOLD.replace('4f2a', '77aa')])
  await resumes($, w)
  expect([w.clears, w.logs.length, claims(w)]).toEqual([3, 2, ['n3']])

  // Empty, or half written: the first press is told, the second takes it.
  claimed('')
  await resumes($, w)
  expect([w.clears, w.logs.at(-1)]).toEqual([3, 'not resumed: another session is taking this note now. Press again to take it all the same.'])
  await resumes($, w)
  expect([w.clears, claims(w)]).toEqual([4, ['n4']])

  claimed(JSON.stringify({ session: '4f2a9c', at: NOW }))
  put(w, NOTE, `${NOTE_TEXT}\nOne line more.\n`)
  await resumes($, w)
  expect([w.clears, claims(w).sort()]).toEqual([5, ['4f2a9c', 'n5']])
})

test('resume: taken once: a clear that fails gives the claim back, whoever had it; one that cannot be written clears nothing and shows the line', async ($, on) => {
  const w = await resumable($, on)
  const file = `${CLAIMS}/${claimName(`/repo/${NOTE}`, NOTE_TEXT)}`
  const text = JSON.stringify({ session: '4f2a9c', at: NOW })
  w.files[file] = { text, mtimeMs: NOW }
  await resumes($, w)
  w.failClears = 2
  await answered($, 'resume')
  await w.clock.advance(SETTLE + 3000)
  expect([w.clears, w.files[file]?.text, w.logs.at(-1)]).toEqual([0, text, 'not resumed: the conversation could not be cleared. Type /clear, then press again.'])
  delete w.files[file]
  w.failWrite = true
  await resumes($, w)
  // The kit answers a write that throws in its own words.
  expect([w.clears, w.logs.at(-1)?.replace(/\(.+?\)/, '(why)')]).toEqual([0, `not resumed: the claim cannot be written (why). Type /clear, then paste: ${ROW}`])
})

test('resume: taken once: the claims of notes older than thirty days go, and no other file', async ($, on) => {
  const old = { text: '{}', mtimeMs: NOW - 31 * DAY }
  const w = await resumable($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [`${CLAIMS}/note-old.json`]: old, [`${CLAIMS}/note-new.json`]: { ...old, mtimeMs: NOW - DAY }, [`${CLAIMS}/build-old.json`]: old } })
  await resumes($, w)
  expect(Object.keys(w.files).filter(path => path.startsWith(CLAIMS)).map(path => path.slice(CLAIMS.length + 1)).sort()).toEqual(['build-old.json', claimName(`/repo/${NOTE}`, NOTE_TEXT), 'note-new.json'].sort())
})

test('resume: the prompt is kept: in the input after what is typed there, else as a line to copy; for New session too', async ($, on) => {
  const w = await resumable($, on, { dropPrompts: true })
  await answered($, 'resume')
  w.onClear = async () => void (w.draft = 'typed meanwhile')
  await w.clock.advance(SETTLE)
  const KEPT = 'the prompt did not go in. It is in your input: send it.'
  expect([w.clears, w.draft, w.logs]).toEqual([1, `typed meanwhile\n${ROW}`, [KEPT]])
  w.draft = ''
  w.hasBox = false
  await resumes($, w)
  expect([w.clears, w.draft, w.logs.at(-1)]).toEqual([2, '', `the prompt did not go in. Paste this: ${ROW}`])
  const BUILD = `Build ${D1} (dforge:using-dforge).`
  for (const [hasBox, draft, log] of [[true, BUILD, KEPT], [false, '', `the prompt did not go in. Paste this: ${BUILD}`]] as const) {
    w.hasBox = hasBox
    w.draft = ''
    await picks($, w, 'New session')
    await turn($, w, 'The cockpit starts it.')
    expect([w.draft, w.logs.at(-1)]).toEqual([draft, log])
  }
})

test('resume: the command: the only note there is, with the pane closed; several open the list, none says so; only in the terminal', async ($, on) => {
  const w = await resumable($, on, { files: { [D1]: PLAN_TEXT }, options: { collapsed: ['plans'] } })
  expect(await answered($, 'resume')).toBe('No handoff note here. Say what to go on with.')
  put(w, NOTE, NOTE_TEXT)
  put(w, PIECE_NOTE, NOTE_TEXT)
  expect(await answered($, 'resume')).toBe('Cockpit opened.')
  expect([w.isPaneUp, w.clears, optionsSet(w).collapsed]).toEqual([true, 0, []])
  await sessionStart($, { ...START, surface: 'desktop' })
  expect(await answered($, 'resume')).toBe('Only in the terminal. Open this project there.')
})

test('resume: the command: the note this conversation wrote before the only other, and after the owner\'s next prompt too', async ($, on) => {
  const w = await handsOff($, on, { files: { [D1]: PLAN_TEXT, [PIECE_NOTE]: NOTE_TEXT }, status: CLEAN })
  await writesNote($, w)
  await turnSays($, READY)
  await ownerTypes($)
  await mainStep($)
  await turnSays($, 'Yes, it is committed.')
  w.doing = { status: 'idle' }
  expect(await resumes($, w)).toBe(`Clearing, then: ${ROW}`)
  expect([w.clears, prompts(w)]).toEqual([1, [ROW]])
})
for (const [name, path, files, said, sent] of UNLISTED) {
  test(`resume: the command: the note just written though the list leaves it out, ${name}`, async ($, on) => {
    const w = await handsOff($, on, { files: { [D1]: PLAN_TEXT, [PIECE_NOTE]: NOTE_TEXT, ...files }, status: CLEAN })
    await writesNote($, w, path)
    await turnSays($, READY)
    w.doing = { status: 'idle' }
    expect(await resumes($, w)).toBe(said)
    expect([w.clears, prompts(w)]).toEqual([sent.length, sent])
  })
}

test("resume: a note in a folder of plans/ goes on, and not once the plan beside it is closed", async ($, on) => {
  const SUB = `${FOLDER}/2026-12-10-photo-sorting`
  const w = await runSession($, on, { files: { [`${SUB}/plan.md`]: PLAN_TEXT, [`${SUB}/handoff.md`]: NOTE_TEXT } })
  const row = ROW.replace(NOTE, `${SUB}/handoff.md`)
  expect(await answered($, 'resume')).toBe(`Clearing, then: ${row}`)
  put(w, `${SUB}/plan.md`, CLOSED(PLAN_TEXT, '2026-12-15 — done'))
  await w.clock.advance(SETTLE)
  expect([w.clears, w.logs]).toEqual([0, ['not resumed: its plan is closed. Say what you want to build next.']])
  put(w, `${SUB}/plan.md`, PLAN_TEXT)
  await resumes($, w)
  expect(prompts(w)).toEqual([row])
})

test('resume: a note written after a report that is not clean goes on, and not once the report is written again (B3.06)', async ($, on) => {
  const w = await handsOff($, on, { files: { [PIECE_PLAN]: BUILT(STUDIO(PLAN_TEXT)), [PIECE_REPORT]: { text: ON_CI, mtimeMs: NOW - MINUTE } }, status: CLEAN })
  await writesNote($, w, PIECE_NOTE)
  await turnSays($, READY)
  w.doing = { status: 'idle' }
  put(w, PIECE_REPORT, REPORT_TEXT, w.files[`/repo/${PIECE_NOTE}`]!.mtimeMs + 1)
  expect([await resumes($, w), listedNotes(w)]).toEqual([REFUSED(`its plan has a report. Say: Continue ${PIECE_PLAN}.`), []])
  put(w, PIECE_REPORT, REPORT_TEXT, NOW - MINUTE)
  expect(await resumes($, w)).toBe(`Clearing, then: ${PIECE_ROW}`)
  expect([w.clears, prompts(w), listedNotes(w).map(([path]: any) => path)]).toEqual([1, [PIECE_ROW], [PIECE_NOTE]])
})

test('resume: after a finish: the press clears and sends exactly the text in the backticks, with no claim', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: PLAN_TEXT, [REPORT]: REPORT_TEXT, [DESIGN]: '# A list\n' } })
  expect(await next($, w, VERIFIED(PLAN_NEXT, ' Shall I land it?'))).toBe(`Clearing, then: ${PLAN_NEXT}`)
  expect([w.clears, w.prompts, claims(w)]).toEqual([1, [{ text: PLAN_NEXT, asUser: true }], []])
  // The design went in the moment after the press.
  await turn($, w, VERIFIED(PLAN_NEXT))
  await answered($, 'resume')
  delete w.files[`/repo/${DESIGN}`]
  await w.clock.advance(SETTLE)
  expect([w.clears, w.logs]).toEqual([1, ['not resumed: the design it names is gone. Say what you want to build.']])
})

test('resume: only two forms: a line to copy, a file that is not there, more words, a closed plan and another branch give none', async ($, on) => {
  const w = await runSession($, on, { files: { [PIECE_PLAN]: STUDIO(PLAN_TEXT), [DESIGN]: '# A list\n' } })
  const NONE = 'No handoff note here. Say what to go on with.'
  const BUILD = `Continue ${PIECE_PLAN} (dforge:using-dforge)`
  for (const text of [`Close ${D1}: accepted.`, 'cd /repo; claude', 'git push', 'gh pr create', `Plan ${WORK}/none/design.md with dforge:planning.`, 'Plan /etc/design.md with dforge:planning.', `${PLAN_NEXT} And then land it.`, `Build ${WORK}/none/plan.md`]) {
    expect({ text, said: await next($, w, VERIFIED(text)) }).toEqual({ text, said: NONE })
  }
  const plan = (change: (text: string) => string) => put(w, PIECE_PLAN, change(PLAN_TEXT))
  plan(text => CLOSED(text, '2026-12-15 — done'))
  expect(await next($, w, VERIFIED(BUILD))).toBe(NONE)
  plan(text => ON('feat/other', text))
  expect(await next($, w, VERIFIED(BUILD))).toBe(NONE)
  expect(w.clears).toBe(0)
  // Here and open, it goes in; a plain answer after it would have taken it away.
  w.detect = detect()
  plan(text => text)
  await turn($, w, VERIFIED(BUILD))
  expect(await next($, w, 'You are welcome.')).toBe(NONE)
  expect(await next($, w, VERIFIED(BUILD))).toBe(`Clearing, then: ${BUILD}`)
  expect(prompts(w)).toEqual([BUILD])
})

test("resume: a Plan step in a worktree of the owner's goes in there (A3.465)", async ($, on) => {
  const w = await runSession($, on, { files: { [DESIGN]: '# A list\n' }, detect: detect({ mainRoot: '/main' }) })
  expect(await next($, w, VERIFIED(PLAN_NEXT))).toBe(`Clearing, then: ${PLAN_NEXT}`)
  expect([w.clears, prompts(w), w.enters]).toEqual([1, [PLAN_NEXT], []])
})
for (const [name, exitTo, home] of [["the owner's worktree, where its plan was made", FEAT, FEAT], ['the main checkout, where its plan was made', '/repo', '/repo']] as [string, string, string][]) {
  test(`resume: a Plan step in a worktree that was made for one plan goes in at ${name} (A3.465)`, async ($, on) => {
    const w = await runSession($, on, {})
    inFeat(w)
    placedFeat(w, WORKTREE)
    put(w, '/repo/.git/worktrees/feat/gitdir', `${FEAT}/.git\n`)
    // A plan of the worktree's own name: with its Worktree line where it was made, an old copy without one in the other.
    const own = `${FOLDER}/export-csv.md`
    for (const at of [FEAT, '/repo']) put(w, `${at}/${own}`, at === home ? w.files[`${FEAT}/${D1}`]!.text : UNMARKED)
    Object.assign(w, { exitAnswer: { result: {} }, exitTo, onEnter: () => (w.sessionRoot = w.enters.at(-1)!) })
    // The worktree has its copy to read; where the plan was made is what counts.
    put(w, `${WORKTREE}/${DESIGN}`, '# A list\n')
    expect(await next($, w, VERIFIED(PLAN_NEXT))).toBe('No handoff note here. Say what to go on with.')
    put(w, `${home}/${DESIGN}`, '# A list\n')
    expect(await next($, w, VERIFIED(PLAN_NEXT))).toBe(`Clearing, then: ${PLAN_NEXT}`)
    expect([w.clears, prompts(w), w.sessionRoot]).toEqual([1, [PLAN_NEXT], home])
  })
}

test('resume: after a finish: a step on the plan itself goes in with its reason while the report is not clean, and not once it is', async ($, on) => {
  const w = await runSession($, on, { files: { [PIECE_PLAN]: BUILT(STUDIO(PLAN_TEXT)), [PIECE_REPORT]: REPORT_TEXT } })
  const FIX = `Continue ${PIECE_PLAN}: fix F3, the label that is cut`
  put(w, PIECE_REPORT, FINISHED_REPORT)
  expect(await next($, w, VERIFIED(FIX))).toBe('No handoff note here. Say what to go on with.')
  put(w, PIECE_REPORT, REPORT_TEXT, NOW + 1)
  await turn($, w, VERIFIED(FIX))
  await answered($, 'resume')
  // The report was brought up to date in the moment after the press.
  put(w, PIECE_REPORT, FINISHED_REPORT, NOW + 2)
  await w.clock.advance(SETTLE)
  expect([w.clears, w.logs]).toEqual([0, [`not resumed: its plan has a report. Say: Continue ${PIECE_PLAN}.`]])
  put(w, PIECE_REPORT, REPORT_TEXT, NOW + 3)
  expect(await next($, w, VERIFIED(FIX))).toBe(`Clearing, then: ${FIX}`)
  expect([w.clears, prompts(w)]).toEqual([1, [FIX]])
})

test('resume: clears and sends from the pane: the note on show, with its whole next step', async ($, on) => {
  const LONG_STEP = 'Phase 3: write the streaming writer test, then the writer, and drive the download button at both widths'
  const { w, pane } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT.replace('Phase 3: write the streaming writer test', LONG_STEP) } })
  const rows = await rowText(pane, 'plans')
  const at = rows.findIndex(row => row.startsWith('Phase 3: '))
  expect(rows.slice(at, at + 2).join(' ')).toBe(LONG_STEP)
  expect((await pane.find({ key: 'resume' })).props.hotkey).toBe('e')
  // A press that does nothing says why, and draws the note again.
  w.draft = 'and then'
  put(w, NOTE, NOTE_TEXT)
  await pane.press({ key: 'resume' })
  expect([w.clears, w.logs, (await rowText(pane, 'plans')).includes('Phase 3: write the streaming writer test')]).toEqual([0, ['not resumed: the input holds text you have not sent. Send or clear it, then press again.'], true])
  w.draft = ''
  await pane.press({ key: 'resume' })
  await w.clock.advance(SETTLE)
  expect([w.clears, prompts(w), w.logs.length]).toEqual([1, [ROW], 1])
})

test('resume: why a press sent nothing stands under its row until the next press or the end of a turn (B3.422)', async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  const why = async () => (await rowText(pane, 'plans')).map(row => row.trim()).filter(row => row.startsWith('× Not resumed'))
  w.draft = 'and then'
  await pane.press({ key: 'resume' })
  expect(await why()).toEqual(['× Not resumed: the input holds text you have not'])
  w.draft = ''
  await pane.press({ key: 'pane-refresh' })
  expect(await why()).toEqual([])
  w.draft = 'and then'
  await pane.press({ key: 'resume' })
  expect((await why()).length).toBe(1)
  await turn($, w, 'Done.')
  expect(await why()).toEqual([])
})

test('resume: a note written anew since it was drawn is not sent, and is drawn as it is now', async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  put(w, NOTE, NOTE_TEXT.replace('streaming writer', 'other'))
  await pane.press({ key: 'resume' })
  expect([w.clears, w.logs, (await rowText(pane, 'plans')).includes('Phase 3: write the other test')]).toEqual([0, ['not resumed: the note has changed: look again.'], true])
})

test('resume: the list: a new conversation with two notes shows both with a button each; the arrow shows the first plan, Handoffs the list again', async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [PIECE_PLAN]: { text: STUDIO(PLAN_TEXT), mtimeMs: NOW - 90_000 }, [PIECE_NOTE]: { text: NOTE_TEXT.replace('Phase 3: write the streaming writer test', 'Phase 2: draw it'), mtimeMs: NOW - 2 * HOUR } } })
  expect([await headline(pane, 'plans'), await place(pane), await listedHandoffs(pane)]).toEqual(['2 handoffs', '2 plans', [`${CSV}: 1m ago`, 'Search roadmap: 2h ago']])
  await pane.press({ key: 'plan-next' })
  expect([await place(pane), (await rowText(pane, 'plans'))[0], await hasKey(pane, 'resume')]).toEqual(['1 of 2', CSV, true])
  expect((await rowText(pane, 'plans')).at(-1)).toContain('+1 other handoff')
  await pane.press({ key: 'handoffs' })
  expect([await headline(pane, 'plans'), await hasKey(pane, 'resume')]).toEqual(['2 handoffs', false])
  // Each button sends its own note.
  await pane.press({ key: `resume-${PIECE_NOTE}` })
  await w.clock.advance(SETTLE)
  expect(prompts(w)).toEqual([`Continue from /repo/${PIECE_NOTE}: Phase 2: draw it.`])
})

test('the note that a conversation went on from is in use there, by a press or by its line, until it is written anew', async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  const seen = async () => [(await rowText(pane, 'plans')).some(row => row.endsWith('in use here')), await hasKey(pane, 'resume')]
  expect(await seen()).toEqual([false, true])
  await pane.press({ key: 'resume' })
  await w.clock.advance(SETTLE)
  expect([w.clears, await seen()]).toEqual([1, [true, false]])
  put(w, NOTE, NOTE_TEXT, NOW + 5)
  await w.clock.advance(1000)
  expect(await seen()).toEqual([false, true])
  await $.prompt.submit({ text: ROW, origin: { kind: 'composer' } } as any)
  await w.clock.advance(1000)
  expect(await seen()).toEqual([true, false])
})

test('resume: the list: not by itself after a turn, with a run on record or one note; alone with no open plan; five to a page', async ($, on) => {
  const TWO = { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [PIECE_NOTE]: NOTE_TEXT }
  const { w, pane } = await panedWith($, on, { files: TWO })
  // The plan by its first row, the list by its headline.
  const first = async () => ((await listedHandoffs(pane)).length > 0 ? headline(pane, 'plans') : (await rowText(pane, 'plans'))[0])
  expect(await first()).toBe('2 handoffs')
  setRuns(w, { '/repo': { ...RUN, state: 'stopped', kind: 'owner' } })
  await w.clock.advance(1000)
  expect(await first()).toBe(CSV)
  setRuns(w, {})
  await w.clock.advance(1000)
  expect(await first()).toBe('2 handoffs')
  w.usage = { input_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 5 }
  await mainStep($)
  await turnEnd($, TURN)
  expect(await first()).toBe(CSV)
  // No plan: one note alone is on show, and six go over two pages.
  delete w.files[`/repo/${D1}`]
  delete w.files[`/repo/${NOTE}`]
  await w.clock.advance(1000)
  expect([await first(), await hasKey(pane, 'resume'), await place(pane), await hasKey(pane, 'plan-next')]).toEqual(['1 handoff', true, '', false])
  for (const n of [1, 2, 3, 4, 5]) put(w, `${WORK}/2026-12-0${n}-0900-piece-${n}/handoff.md`, NOTE_TEXT)
  await turnEnd($, TURN)
  await w.clock.advance(1000)
  const count = async () => (await listedHandoffs(pane)).length
  expect([await first(), await count()]).toEqual(['6 handoffs', 5])
  await pane.press({ key: 'handoffs-more' })
  expect([await first(), await count()]).toEqual(['6 of 6 handoffs', 1])
  await pane.press({ key: 'handoffs-more' })
  expect([await first(), await count()]).toEqual(['6 handoffs', 5])
})

test('resume: the list: the command opens it, and a press there is the last word', async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [PIECE_NOTE]: NOTE_TEXT } })
  await pane.press({ key: 'plan-next' })
  expect((await rowText(pane, 'plans'))[0]).toBe(CSV)
  expect(await answered($, 'resume')).toBe('Cockpit opened.')
  expect([await headline(pane, 'plans'), w.clears]).toEqual(['2 handoffs', 0])
})

test("notes: a questions note has its own row beside the plan's; one in a folder of plans/ is listed, and is gone once its plan is closed; none has a button on the desktop", async ($, on) => {
  const SUB = `${FOLDER}/2026-12-10-photo-sorting`
  const files = { [PIECE_PLAN]: STUDIO(PLAN_TEXT), [PIECE_NOTE]: NOTE_TEXT, [PIECE_QUESTIONS]: { text: NOTE_TEXT, mtimeMs: NOW - 2 * MINUTE }, [`${SUB}/plan.md`]: PLAN_TEXT.replace(CSV, 'Plant physics'), [`${SUB}/handoff.md`]: { text: NOTE_TEXT, mtimeMs: NOW - HOUR } }
  const { w, pane } = await panedWith($, on, { files })
  expect(await listedHandoffs(pane)).toEqual(['Search roadmap: 1m ago', 'Search roadmap: questions for you, 2m ago', 'Plant physics: 1h ago'])
  const desktop = await $.ui.mount({ ...PANE(), surface: 'desktop' })
  expect([await listedHandoffs(desktop), (await desktop.findAll({ type: 'Button' })).filter((one: any) => one.props.label === 'Resume').length]).toEqual([await listedHandoffs(pane), 0])
  put(w, `${SUB}/plan.md`, CLOSED(PLAN_TEXT, '2026-12-15 — done'))
  await w.clock.advance(1000)
  expect((await listedHandoffs(pane)).length).toBe(2)
})

test('plans: one that another session writes into a folder seen here before is in the pane within half a minute, with no turn and no Refresh (G3.359)', async ($, on) => {
  const other = `${WORK}/2026-12-20-1449-truthful-failures`
  const { w, pane } = await panedWith($, on, { files: { [PIECE_PLAN]: STUDIO(PLAN_TEXT) } })
  // The folder comes first, with nothing of a plan, and the plan minutes later.
  put(w, `${other}/evidence.txt`, 'tried')
  await w.clock.advance(3 * MINUTE)
  expect(await hasKey(pane, 'plan-next')).toBe(false)
  put(w, `${other}/plan.md`, PLAN_TEXT.replace(CSV, 'Truthful failures'))
  await w.clock.advance(35_000)
  expect(await hasKey(pane, 'plan-next')).toBe(true)
})

test('notes: one beside a design is offered no more once a part of that design is planned; written anew, it is (B3.358)', async ($, on) => {
  const [SUB, status] = [`${WORK}/2026-12-10-0900-release`, (said: string) => `# Release\n**Status:** ${said}\n\n## Asked\n\n1. Export\n`]
  const files = { [PIECE_PLAN]: STUDIO(PLAN_TEXT), [PIECE_NOTE]: NOTE_TEXT, [`${SUB}/design.md`]: status('not planned'), [`${SUB}/handoff.md`]: { text: NOTE_TEXT, mtimeMs: NOW - HOUR } }
  const { w, pane } = await panedWith($, on, { files })
  expect(await listedHandoffs(pane)).toEqual(['Search roadmap: 1m ago', 'release: no plan yet, 1h ago'])
  put(w, `${SUB}/design.md`, status('partly planned — 1 of 2 parts'))
  await w.clock.advance(1000)
  const isOffered = async () => (await rowText(pane, 'plans')).some(row => row.includes('no plan yet') || row.includes('+1 other handoff'))
  expect(await isOffered()).toBe(false)
  await w.clock.advance(MINUTE)
  put(w, `${SUB}/handoff.md`, NOTE_TEXT)
  // A folder that is not on show is looked into every few seconds.
  await w.clock.advance(5000)
  expect(await isOffered()).toBe(true)
})

test("notes: in use by the run while that plan's run is on, waits or goes on by itself; its Resume again once it has stopped", async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [PIECE_NOTE]: NOTE_TEXT } })
  const isUsed = async () => (await rowText(pane, 'plans')).some(row => row.includes('in use by the run'))
  const USED: [Record<string, unknown>, boolean][] = [[{}, true], [{ owner: 'else' }, true], [{ state: 'waiting', waitingFor: 'you' }, true], [{ state: 'stopped', kind: 'limit', limit: 'five_hour', resetsAt: NOW + HOUR, auto: true, waitsIn: 's1' }, true], [{ state: 'stopped', kind: 'owner' }, false]]
  for (const [over, used] of USED) {
    setRuns(w, { '/repo': { ...RUN, ...over, stampedAt: w.clock.now() } })
    await w.clock.advance(1000)
    expect({ over, used: await isUsed(), button: await hasKey(pane, 'resume') }).toEqual({ over, used, button: !used })
  }
  setRuns(w, { '/repo': { ...RUN, stampedAt: w.clock.now() } })
  await w.clock.advance(1000)
  // The list says the same of that note, and the other keeps its button.
  await pane.press({ key: 'handoffs' })
  expect([await isUsed(), await hasKey(pane, `resume-${NOTE}`), await hasKey(pane, `resume-${PIECE_NOTE}`)]).toEqual([true, false, true])
})

test('resume: after a finish: Plans shows the next step with its Resume, the open question under it, and a line to copy with none', async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [D1]: BUILT(PLAN_TEXT), [REPORT]: REPORT_TEXT, [DESIGN]: '# A list\n' } })
  const tail = async () => {
    const rows = (await rowText(pane, 'plans')).map(row => row.trim())
    const at = rows.findIndex(row => row.startsWith('📝 next step'))
    return at < 0 ? null : rows.slice(at + 1, rows.findIndex((row, i) => i > at && row.startsWith('──')))
  }
  await turn($, w, VERIFIED(PLAN_NEXT, ' Shall I land it?'))
  expect([(await tail())!.slice(0, -1).join(' ').replace(/([-/]) /g, '$1'), (await tail())!.at(-1), await hasKey(pane, 'resume')]).toEqual([PLAN_NEXT, '▲ A question above is still open.', true])
  await turn($, w, VERIFIED(`Close ${D1}: accepted.`))
  expect([(await tail())!.join(' ').includes('Close'), await hasKey(pane, 'resume')]).toEqual([true, false])
  await turn($, w, VERIFIED(PLAN_NEXT))
  expect((await tail())!.some(row => row.includes('still open'))).toBe(false)
  // A run that is on goes its own way.
  setRuns(w, { '/repo': { ...RUN, owner: 'else', stampedAt: w.clock.now() } })
  await w.clock.advance(1000)
  expect(await tail()).toBe(null)
  setRuns(w, {})
  await w.clock.advance(1000)
  // Beside another plan's note each has its own button, and the key is the next step's.
  put(w, NOTE, NOTE_TEXT)
  delete w.files[`/repo/${REPORT}`]
  await w.clock.advance(1000)
  expect([await hasKey(pane, `resume-${NOTE}`), (await pane.find({ key: `resume-${NOTE}` })).props.hotkey]).toEqual([true, undefined])
  await pane.press({ key: 'resume' })
  await w.clock.advance(SETTLE)
  expect(prompts(w)).toEqual([PLAN_NEXT])
})

test("resume: an answer that ends with going on with the plan on show is its note's own Resume, and no second row (G3.429)", async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [PIECE_PLAN]: PLAN_TEXT, [PIECE_NOTE]: NOTE_TEXT } })
  const heads = async () => (await rowText(pane, 'plans')).map(row => row.trim()).filter(row => /^📝/.test(row)).map(row => row.replace(/\s{2,}.*/, ''))
  await turn($, w, VERIFIED(`Build ${PIECE_PLAN} (dforge:using-dforge).`))
  expect([await heads(), await hasKey(pane, 'resume'), await hasKey(pane, `resume-${PIECE_NOTE}`)]).toEqual([['📝 handoff note 2'], true, false])
  // One that says why it goes on tells more than the note.
  await turn($, w, VERIFIED(`Continue ${PIECE_PLAN}: mend the header row.`))
  expect(await heads()).toEqual(['📝 handoff note 2', '📝 next step'])
  // Without a note the step stands alone.
  delete w.files[`/repo/${PIECE_NOTE}`]
  await w.clock.advance(5000)
  expect([await heads(), await hasKey(pane, 'resume')]).toEqual([['📝 next step'], true])
})

test('watch: what only watches stands in Shells, dim and not counted, in a turn too and past a clear, until the watch ends', async ($, on) => {
  const { w, pane } = await panedWith($, on)
  const shells = async () => [await headline(pane, 'shells'), await shellText(pane)]
  expect(await pane.find({ key: 'shells' })).toBeUndefined()
  await leaves($, w, [WATCH, CI])
  await w.clock.advance(1000)
  expect(await shells()).toEqual(['1 running', ['● the CI run 0s', '1 monitor', '👀 comments on an artifact · only watching']])
  await leaves($, w, [WATCH])
  await mainStep($)
  await w.clock.advance(1000)
  const ALONE = ['only watching', ['👀 comments on an artifact']]
  expect([await shells(), (await rowsOf(pane, 'shells'))[0]]).toEqual([ALONE, [['👀 comments on an artifact', 'd']]])
  await turnEnd($, TURN)
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: { id: 's1' } })
  w.sessionId = 's2'
  await w.clock.advance(1000)
  expect(await shells()).toEqual(ALONE)
  await taskEnds($, WATCH.id)
  await w.clock.advance(1000)
  expect(await pane.find({ key: 'shells' })).toBeUndefined()
})

test('folder plan: a plan.md in a folder of plans/ shows, starts, hands off from its note and finishes on its report', async ($, on) => {
  const w = await runSession($, on, { files: { [SUB_PLAN]: STUDIO(UNMARKED), [`${SUB_PIECE}/notes.md`]: PLAN_TEXT } })
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(1000)
  expect([await place(pane), await shownTitle(pane), w.snapshot.plans]).toEqual(['', 'Search roadmap', [SUB_PLAN]])
  expect(await answered($, 'run')).toBe('Cockpit opened.')
  await pane.press({ key: 'run-start' })
  await w.clock.advance(SETTLE)
  expect([record(w)?.plan, prompts(w)]).toEqual([SUB_PLAN, [`${START_PROMPT.replace(D1, SUB_PLAN)}\n${MAKE_BRANCH(SUB_PIECE.split('/').at(-1))}\n${NO_STEP}`]])
  await turn($, w, READY.replace(NOTE, `${SUB_PIECE}/handoff.md`), 'answer', () => {
    put(w, SUB_PLAN, STUDIO(PLAN_TEXT))
    commits(w)
    put(w, `${SUB_PIECE}/handoff.md`, wholeNote(w, SUB_PLAN), w.clock.now() + 1)
  })
  expect([w.clears, prompts(w).at(-1)]).toEqual([2, NEXT_PROMPT.replace(NOTE, `${SUB_PIECE}/handoff.md`)])
  await turn($, w, 'Verified.', 'answer', () => put(w, `${SUB_PIECE}/verify.md`, REPORT_TEXT))
  expect([record(w)?.state, w.snapshot.shown?.reportPath]).toEqual(['finished', `${SUB_PIECE}/verify.md`])
})

test('folder plan: one with an Approved line and no asks shows, and Plans says what is not read', async ($, on) => {
  world(on, { files: { [SUB_PLAN]: '# The UI\n\n**Approved:** 2026-12-18\n\n## Phases\n\n### Phase 1: Only\n' } })
  const pane = await opened($)
  const rows = await rowText(pane, 'plans')
  expect([rows[0], rows.some(row => row.startsWith('× No asks read'))]).toEqual(['The UI', true])
})

test('check: after a Write or an Edit the model is told once what is not read of a plan, a design or a report, by line', async ($, on) => {
  // Its owner said how it lands: what they have not answered is told too.
  const ANSWERED = STUDIO(PLAN_TEXT).replace('**Approved:** 2026-12-17', '**Approved:** 2026-12-17\n**Lands by:** keep')
  const w = await runSession($, on, { files: { [PIECE_PLAN]: ANSWERED } })
  const writes = async (path: string, text: string, over: Record<string, unknown> = {}) => {
    w.onRun = () => put(w, path, text)
    const called: any = await $.tool.call({ tool: 'Write', tool_use_id: `c${(set_stepNo(stepNo + 1))}`, file_path: path.startsWith('/') ? path : `/repo/${path}`, content: text, ...over })
    return (called.context ?? []).join('\n')
  }
  const LABELLED = ANSWERED.replace('**Asked:**', '**Asked**:')
  expect(await writes(PIECE_PLAN, ANSWERED)).toBe('')
  const said = await writes(PIECE_PLAN, LABELLED)
  expect(said).toContain(`dforge: the cockpit does not read these lines of ${PIECE_PLAN} as they stand.`)
  expect(said).toContain('- line 3: a label in another form: write "**Asked:**" at the start of the line')
  // Once, until they change: another edit, and one that puts a line right, say nothing; a new one is told with the rest.
  expect(await writes(PIECE_PLAN, `${LABELLED}\n- one more line\n`)).toBe('')
  const twice = LABELLED.replace('**Approved:** 2026-12-17', '**Approved:** yes')
  const more = await writes(PIECE_PLAN, twice, { tool: 'Edit', old_string: 'a', new_string: 'b' })
  expect([more.includes('"**Asked:**"'), more.includes('"**Approved:** 2026-12-20"')]).toEqual([true, true])
  expect(await writes(PIECE_PLAN, LABELLED)).toBe('')
  expect(await writes(PIECE_PLAN, ANSWERED)).toBe('')
  expect(await writes(PIECE_PLAN, LABELLED)).toBe(said)
  // A report is held against the asks of the plan beside it.
  expect(await writes(PIECE_REPORT, FINISHED_REPORT.replace(/\| 6 \|.*\n/, ''))).toContain('No row for ask 6')
  expect(await writes(`${WORK}/${PIECE}/design.md`, '# Studio\n')).toContain('No "**Status:**" line')
  // Another checkout's file is told of as well; a file that is none of the three is not, nor one that was not written.
  expect(await writes(`/elsewhere/${PIECE_PLAN}`, LABELLED)).toContain('- line 3: ')
  expect(await writes(`${WORK}/${PIECE}/notes.md`, LABELLED)).toBe('')
  put(w, PIECE_PLAN, ANSWERED)
  await writes(PIECE_PLAN, ANSWERED)
  w.writeAnswer = { deny: 'no' }
  expect(await writes(PIECE_PLAN, LABELLED)).toBe('')
})

test('check: what a shell writes is told as what a Write does, in each file of the piece, after an error too, and once (C3.47)', async ($, on) => {
  const ANSWERED = STUDIO(PLAN_TEXT).replace('**Approved:** 2026-12-17', '**Approved:** 2026-12-17\n**Lands by:** keep')
  const LIST = `${WORK}/${PIECE}/deferred.md`
  const w = await runSession($, on, { shellAnswer: DONE, files: { [PIECE_PLAN]: ANSWERED, [LIST]: '# Deferred\n\n### 1. An old one\n' } })
  const shells = async (path: string, text: string, over: Record<string, unknown> = {}) => ((await edits($, w, path, text, { tool: 'Bash', command: `cat > ${path} <<'EOF'`, timeout: 1000, ...over })).context ?? []).join('\n')
  const LABELLED = ANSWERED.replace('**Asked:**', '**Asked**:')
  const said = await shells(PIECE_PLAN, LABELLED)
  expect(said).toContain(`dforge: the cockpit does not read these lines of ${PIECE_PLAN} as they stand.`)
  expect(said).toContain('- line 3: a label in another form: write "**Asked:**" at the start of the line')
  // What it left as it was is not looked at.
  expect(said).not.toContain('deferred.md')
  // Told once, whichever tool the next change comes by; a command that only names the file changes nothing.
  expect(await shells(PIECE_PLAN, `${LABELLED}\n- one more line\n`, { tool: 'PowerShell', command: `Add-Content docs\\dforge\\work\\${PIECE}\\plan.md $line` })).toBe('')
  expect(((await edits($, w, PIECE_PLAN, LABELLED, { tool: 'Write', file_path: `/repo/${PIECE_PLAN}`, content: LABELLED })).context ?? []).length).toBe(0)
  w.onRun = () => {}
  expect((await shell($, { command: `cat ${PIECE_PLAN}`, timeout: 1000 })).context ?? []).toEqual([])
  // A mark in another form counts as none: a run would build the phase again.
  expect(await shells(PIECE_PLAN, ANSWERED.replace(' (done)', ' (Done)'), { tool: 'PowerShell', command: `$plan -replace '\\(done\\)', '(Done)' | Set-Content ${PIECE_PLAN}` })).toContain('phase 1 counts as not begun')
  // From the piece's folder, by the name alone, and by a command that ends in an error.
  const faulty = FINISHED_REPORT.replace(/\| 6 \|.*\n/, '')
  w.shellAnswer = { ...DONE, isError: true }
  expect(await shells(PIECE_REPORT, faulty, { command: "cat > verify.md <<'EOF'" })).toContain('No row for ask 6')
  w.shellAnswer = DONE
  expect(await shells(LIST, '# Deferred\n\n### 3. Delete them\n', { command: "cat >> deferred.md <<'EOF'" })).toContain('- line 3: an item that is not read: write "## 3. <what>"')
  // An agent's own files are its caller's to look at, as before.
  expect(await shells(PIECE_REPORT, faulty.replace('| 5 |', '| 55 |'), { agentId: 'a' })).toBe('')
})

test('check: a file is told of once, however its path is spelled (C3.47)', async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE, files: { [PIECE_PLAN]: STUDIO(PLAN_TEXT) }, sessionRoot: 'D:/repo', detect: SPELLED })
  const LABELLED = STUDIO(PLAN_TEXT).replace('**Asked:**', '**Asked**:')
  const said = async (call: Record<string, unknown>) => ((await edits($, w, PIECE_PLAN, LABELLED, call)).context ?? []).length
  expect(await said({ tool: 'Write', file_path: `d:\\repo\\${PIECE_PLAN.replaceAll('/', '\\')}`, content: LABELLED })).toBe(1)
  expect(await said({ tool: 'Bash', command: `cat > ${PIECE_PLAN} <<'EOF'`, timeout: 1000 })).toBe(0)
})

test('check: what a shell writes into a folder that it made is told too (C3.47)', async ($, on) => {
  const design = `${WORK}/2026-12-20-2353-bag-discount/design.md`
  const w = await runSession($, on, { shellAnswer: DONE, files: {} })
  const called: any = await edits($, w, design, '# Discount\n', { tool: 'Bash', command: `d=${WORK}/$(date +%Y-%m-%d-%H%M)-bag-discount; mkdir -p "$d" && cat > "$d/design.md" <<'EOF'`, timeout: 1000 })
  expect((called.context ?? []).join('\n')).toContain('No "**Status:**" line')
})

test('leftover: a report that a shell wrote ends its turn as a report too, with what it leaves running (C3.47)', async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: DONE })
  await mainStep($)
  await edits($, w, PIECE_REPORT, FINISHED_REPORT, { tool: 'Bash', command: `cat > ${PIECE_REPORT} <<'EOF'`, timeout: 1000 })
  await starts($, w, GATE)
  const [list] = await heldTurn($, w, [GATE], VERIFIED(PLAN_NEXT), 'Nothing has to run on.')
  expect([list === undefined, w.killed]).toEqual([false, ['b1']])
})

test('path: a whole path keeps its folder: another checkout\'s plan is refused with that folder\'s name, and this one\'s starts', async ($, on) => {
  const w = await runSession($, on)
  for (const [path, folder] of [[`/work/other/${D1}`, '/work/other'], [`${WORKTREE}/${D1}`, WORKTREE], [`\\work\\other\\${D1.replaceAll('/', '\\')}`, '/work/other']]) {
    expect(bare(await answered($, `run ${path}`))).toBe(`Auto run not started: ${path!.replaceAll('\\', '/')} belongs to ${folder}: start it there.`)
  }
  await w.clock.advance(SETTLE)
  expect([w.clears, runsOf(w)]).toEqual([0, {}])
  await runsBy($, w, `/repo/${D1}`)
  await w.clock.advance(SETTLE)
  expect([w.clears, record(w)?.plan]).toEqual([1, D1])
})

test('path: a folder that really is this checkout, by a link, is this one', async ($, on) => {
  const w = await runSession($, on, { real: { '/link': '/repo' } })
  w.dirs.add('/link')
  await runsBy($, w, `/link/${D1}`)
})

test("path: a start dialog that names another checkout's plan goes back, and a pick in it starts nothing here", async ($, on) => {
  const w = await runSession($, on)
  const path = `/work/other/${D1}`
  const why = `${path} belongs to /work/other: start it there.`
  for (const _ of [1, 2]) expect(isSentBack(await picks($, w, 'Auto run', {}, 'Build', `How should ${path} be built?`), `Auto run cannot start: ${why}`)).toBe(true)
  const third = await picks($, w, 'Auto run', {}, 'Build', `How should ${path} be built?`)
  expect([third.deny, third.context?.length]).toEqual([undefined, 1])
  await turn($, w, 'It belongs elsewhere.')
  expect([w.clears, runsOf(w), w.logs]).toEqual([0, {}, [`Auto run not started: ${why}`]])
  // This checkout's own, by its whole path, is the plan here.
  const own = await picks($, w, 'Auto run', {}, 'Build', `How should /repo/${D1} be built?`)
  expect([own.deny, own.context]).toEqual([undefined, [PICKED_AUTO]])
})

for (const [what, why, leaves] of [
  ['Stop', 'you stopped it', ($: any) => answered($, 'stop')],
  ['/clear', 'its conversation was left', ($: any) => $.command.run({ command: 'clear' })],
  ['/resume', 'its conversation was left', ($: any, w: World) => $.session.end({ reason: 'resume', sessionId: w.sessionId, resume: { id: w.sessionId } })],
] as [string, string, ($: any, w: World) => Promise<unknown>][]) {
  test(`${what} drops a start that waits for plan mode`, async ($, on) => {
    const w = await runSession($, on)
    w.mode = 'plan'
    await picks($, w, 'Auto run')
    await turn($, w, 'The cockpit starts it once plan mode is off.')
    expect(w.line).toBe('dforge auto run starts once plan mode is off · type to cancel')
    const said = await leaves($, w)
    if (what === 'Stop') expect(said).toBe('Auto run stopped.')
    expect([w.line, w.logs.at(-1)]).toEqual([undefined, DROPPED(why)])
    const { clears } = w
    w.mode = 'default'
    await w.clock.advance(MINUTE)
    expect([w.clears, record(w), prompts(w)]).toEqual([clears, null, []])
  })
}

test('Stop drops a start that waits for plan mode, and leaves the stopped run beside it; a Dismiss of that run leaves the start', async ($, on) => {
  const w = await oldRunSession($, on)
  w.mode = 'plan'
  const waits = async () => {
    await picks($, w, 'Auto run')
    await turn($, w, 'The cockpit starts it once plan mode is off.')
  }
  await waits()
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  expect([runsOf(w), w.logs.at(-1)]).toEqual([{ '/repo': OLD_RUN }, DROPPED('you stopped it')])
  await waits()
  // The plan shown is the one changed last.
  put(w, SECOND, OTHER('Other plan'), NOW + DAY)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(1000)
  await pane.press({ key: 'run-dismiss' })
  await w.clock.advance(0)
  expect([runsOf(w), await lineAlone($, w)]).toEqual([{}, 'dforge auto run starts once plan mode is off · type to cancel'])
  w.mode = 'default'
  await w.clock.advance(5000 + SETTLE)
  expect([w.clears, record(w)?.plan, record(w)?.state]).toEqual([1, D1, 'running'])
})

test("an answer to Go on is for the run that was asked about, not for another one in the record's place", async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED, [SECOND]: OTHER('Other plan') } })
  const asking = { ...DEAD, state: 'stopped', kind: 'owner', leftFiles: [] }
  const others = [
    { ...asking, plan: SECOND },
    { ...asking, sessions: [{ id: 'g0' }, { id: 'gone' }] },
    { ...asking, owner: 'else', sessions: [{ id: 'else' }] },
  ]
  for (const other of others) {
    setRuns(w, { '/repo': asking })
    const pane = await asked($, w)
    setRuns(w, { '/repo': other })
    await pane.press({ key: 'run-fresh' })
    await w.clock.advance(SETTLE)
    expect([w.logs.at(-1), w.clears, record(w)]).toEqual(['Auto run not started: the run is no longer the one you were asked about. Ask again.', 0, other])
    await pane.unmount()
  }
})

test('Go on: a turn that the last session began after the press had looked keeps the run its own: nothing is claimed or cleared (A3.02)', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED } })
  const stopped = { ...DEAD, state: 'stopped', kind: 'owner', leftFiles: [] }
  setRuns(w, { '/repo': stopped })
  const pane = await asked($, w)
  const before = w.status
  // Git is asked once nothing has kept the press from going.
  w.status = (() => {
    setRuns(w, { '/repo': { ...stopped, isTurnOn: true, stampedAt: w.clock.now() } })
    return before
  }) as any
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.logs.at(-1), w.clears, record(w).state, record(w).owner]).toEqual(['Auto run not started: Its last session still finishes its turn: go on once that ends.', 0, 'stopped', 'gone'])
})

test('Go on: a run that stopped as it wrote its report goes on beside what it left of it', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: BUILT(PLAN_TEXT), [REPORT]: '# cut off' } })
  setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'owner', leftFiles: [] } })
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.clears, record(w).state, record(w).owner === 'gone']).toEqual([1, 'running', false])
})

for (const [why, ends] of [
  ['its plan is closed', w => put(w, D1, CLOSED(PLAN_TEXT, '2026-12-15 — given up'))],
  ['it has its report', w => put(w, REPORT, REPORT_TEXT)],
] as [string, (w: World) => void][]) {
  test(`Go on starts no session once the plan is over: ${why}`, async ($, on) => {
    const w = await started($, on)
    fullAt(w, 'five_hour', 4 * MINUTE)
    await turn($, w, '', 'error')
    expect([record(w).state, record(w).auto]).toEqual(['stopped', true])
    ends(w)
    // The pane is closed: the cockpit's own Go on, at the limit's reset, is the first to look.
    await passes(w, 6 * MINUTE)
    expect([w.clears, prompts(w).length, record(w), w.line, w.logs]).toEqual([1, 1, null, undefined, [`the auto run of "${CSV}" is over: ${why}.`]])
  })
}

test('Go on starts no session once the plan is gone, pressed, asked for or by itself', async ($, on) => {
  const w = await runSession($, on)
  const stopped = { ...DEAD, state: 'stopped', kind: 'owner', leftFiles: [] }
  setRuns(w, { '/repo': stopped })
  const pane = await asked($, w)
  delete w.files[`/repo/${D1}`]
  await pane.press({ key: 'run-fresh' })
  await passes(w, SETTLE)
  expect([w.clears, w.logs.at(-1), record(w)]).toEqual([0, `Auto run not started: ${D1} cannot be read. Look whether it is there and whole, then press again.`, stopped])
  expect(await answered($, 'run')).toBe(`Auto run not started: ${D1} cannot be read. Look whether it is there and whole, then press again.`)

  // The cockpit's own Go on at a limit's reset says it once, and leaves a plain stop.
  put(w, D1, UNMARKED)
  setRuns(w, {})
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  fullAt(w, 'five_hour', 4 * MINUTE)
  await turn($, w, '', 'error')
  expect(record(w).auto).toBe(true)
  delete w.files[`/repo/${D1}`]
  await passes(w, 6 * MINUTE)
  expect([w.clears, record(w).state, record(w).auto, w.logs.at(-1)]).toEqual([1, 'stopped', undefined, `the auto run did not go on by itself: ${D1} cannot be read. Look whether it is there and whole, then press Go on.`])
})

test('your Stop, pressed elsewhere while the conversation is cleared for a Go on, is not overwritten by the older stop', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED, [SECOND]: OTHER('Other plan') }, status: changed('src/half.ts') })
  const before = { ...DEAD, state: 'stopped', kind: 'session', reason: 'it needs the key', leftFiles: ['src/half.ts'], then: SECOND }
  // What Stop in another terminal makes of the record: that session cannot tell whether a turn runs here.
  const stopsElsewhere = () => {
    const { reason, then, ...live } = record(w)
    setRuns(w, { '/repo': { ...live, state: 'stopped', kind: 'owner', isTurnOn: true, stampedAt: w.clock.now() } })
  }
  for (const failClears of [0, 2]) {
    setRuns(w, { '/repo': before })
    w.failClears = failClears
    const pane = await asked($, w)
    if (failClears === 0) w.onClear = async () => stopsElsewhere()
    await pane.press({ key: 'run-fresh' })
    await w.clock.advance(SETTLE)
    // Between the two tries of a clear that is refused.
    if (failClears > 0) stopsElsewhere()
    await w.clock.advance(5000)
    const kept = record(w)
    expect([failClears, kept.state, kept.kind, kept.reason, kept.then, kept.isTurnOn, kept.leftFiles, kept.sessions]).toEqual([failClears, 'stopped', 'owner', undefined, undefined, undefined, ['src/half.ts'], before.sessions])
    expect(prompts(w)).toEqual([])
    await pane.unmount()
  }
})

test('a plan kept to follow a run goes on with its own run set aside', async ($, on) => {
  const w = await oldRunSession($, on)
  const mine = { ...OLD_RUN, plan: D1, leftFiles: [], sessions: [{ id: 'm1', startedAt: 1 }] }
  setRuns(w, { '/repo': OLD_RUN, [`/repo#aside:${D1}`]: mine })
  w.cockpitSays = 'Go on with it first'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect([record(w)?.plan, record(w)?.then]).toEqual([SECOND, D1])
  // Half built: a first run would be refused for it, its own goes on.
  put(w, D1, UNMARKED.replace('Streaming writer', 'Streaming writer (building from 1a2b3c4)'))
  put(w, OTHER_REPORT, REPORT_TEXT.replace(D1, SECOND))
  await settles($, w, 'Verified.')
  expect([w.clears, Object.keys(runsOf(w)), record(w)?.plan, record(w)?.state, record(w)?.sessions.map((one: any) => one.id)]).toEqual([2, ['/repo'], D1, 'running', ['m1', 'n2']])
})

test('a stopped run picked here drops no live run that this session holds in another checkout', async ($, on) => {
  const w = await startedThere($, on)
  const live = recordAt(w, WORKTREE)
  stands(w, '/repo')
  put(w, SECOND, OTHER('Other plan'))
  const on1 = 'Auto run not started: The auto run is on: session 1 of 3. Let it end, or stop it with /dforge:cockpit stop.'
  for (const runs of [{ '/repo': OLD_RUN }, { [ASIDE]: OLD_RUN }]) {
    setRuns(w, { [WORKTREE]: live, ...runs })
    await picks($, w, 'Auto run', {}, 'Build', `How should ${SECOND} be built?`)
    await says($, w, 'idle')
    await turnEnd($, { ...TURN, answer: '', reason: 'answer' })
    await w.clock.advance(0)
    expect([w.clears, runsOf(w)]).toEqual([1, { [WORKTREE]: runsOf(w)[WORKTREE], ...runs }])
    await w.clock.advance(SETTLE)
    expect([w.clears, w.logs.at(-1), recordAt(w, WORKTREE)?.owner, Object.keys(runsOf(w))]).toEqual([1, on1, live.owner, [WORKTREE, ...Object.keys(runs)]])
  }
})

test('a second Stop, or a Dismiss, leaves a run whose last turn still writes in another session', async ($, on) => {
  const w = await runSession($, on)
  const stopsIt = async () => {
    setRuns(w, { '/repo': { ...DEAD, owner: 'else', stampedAt: w.clock.now(), state: 'running', kind: undefined, sessions: [{ id: 'else' }] } })
    expect(await answered($, 'stop')).toBe('Auto run stopped.')
    expect([record(w).state, record(w).isTurnOn]).toEqual(['stopped', true])
  }
  await stopsIt()
  expect([await answered($, 'stop'), record(w)?.state]).toEqual([STILL_ON, 'stopped'])
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(1000)
  await pane.press({ key: 'run-dismiss' })
  await w.clock.advance(0)
  expect([w.logs.at(-1), record(w)?.state]).toEqual([STILL_ON, 'stopped'])
  // Its session says that the turn is over.
  const { isTurnOn: _, ...over } = record(w)
  setRuns(w, { '/repo': over })
  expect([await answered($, 'stop'), record(w)]).toEqual(['Auto run dismissed.', null])
  // One that is dead says nothing: three minutes after its last word the run can go.
  await stopsIt()
  await w.clock.advance(3 * MINUTE)
  expect(await answered($, 'stop')).toBe(STILL_ON)
  await w.clock.advance(1000)
  expect([await answered($, 'stop'), record(w)]).toEqual(['Auto run dismissed.', null])
})

test('go on, typed where a run waits for you, takes the run on', async ($, on) => {
  const w = await started($, on)
  for (const words of ['go on', 'Go on, please.']) {
    await ownerTypes($, 'How far are you?')
    await turn($, w, 'Half way.')
    expect([record(w).state, record(w).waitingFor]).toEqual(['waiting', 'you'])
    const { length } = w.prompts
    await ownerTypes($, words)
    await turn($, w, 'The writer is built.')
    expect([record(w).state, record(w).waitingFor, prompts(w).slice(length)]).toEqual(['running', undefined, [NUDGE]])
  }
})

test("a list of a stopped session's files that came too late for the stop is kept when it comes", async ($, on) => {
  const w = await started($, on)
  let comes = (_: unknown) => {}
  w.status = new Promise(resolve => (comes = resolve))
  const stopping = answered($, 'stop')
  await w.clock.advance(5000)
  expect([await stopping, record(w).state, record(w).leftFiles]).toEqual(['Auto run stopped.', 'stopped', undefined])
  await w.clock.advance(2 * MINUTE)
  expect(record(w).leftFiles).toBe(undefined)
  comes(changed('src/half.ts'))
  await w.clock.advance(MINUTE)
  expect(record(w).leftFiles).toEqual(['src/half.ts'])
})

test("that list is no more the session's once another turn has begun in it: whose the files are is asked", async ($, on) => {
  const w = await started($, on)
  let comes = (_: unknown) => {}
  w.status = new Promise(resolve => (comes = resolve))
  const stopping = answered($, 'stop')
  await w.clock.advance(5000)
  await stopping
  await ownerTypes($, 'Rename it.')
  await says($, w, 'busy')
  await mainStep($)
  comes(changed('src/half.ts'))
  w.status = changed('src/half.ts', 'src/renamed.ts')
  await turnEnd($, { ...TURN, answer: 'Renamed.' })
  await says($, w, 'idle')
  await w.clock.advance(2 * MINUTE)
  expect([record(w).state, record(w).leftFiles]).toEqual(['stopped', undefined])
})

test('Stop and Dismiss say that nothing was done when the run moved since it was drawn', async ($, on) => {
  const w = await started($, on)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(1000)
  const live = record(w)
  for (const [state, why] of [['stopped', 'it has stopped already. Press Dismiss to take it away, or Go on.'], ['finished', 'it has finished. There is nothing left to stop.']] as const) {
    const over = { ...live, state, ...(state === 'stopped' ? { kind: 'session', reason: 'it needs the key', leftFiles: [] } : {}) }
    setRuns(w, { '/repo': over })
    await pane.press({ key: 'run-stop' })
    await w.clock.advance(0)
    expect([w.logs.at(-1), record(w)]).toEqual([`Not stopped: ${why}`, over])
    setRuns(w, { '/repo': live })
    await w.clock.advance(1000)
  }
  setRuns(w, { '/repo': { ...live, state: 'stopped', kind: 'session', reason: 'it needs the key', leftFiles: [] } })
  await w.clock.advance(1000)
  setRuns(w, { '/repo': live })
  await pane.press({ key: 'run-dismiss' })
  await w.clock.advance(0)
  expect([w.logs.at(-1), record(w).state]).toEqual(['Not dismissed: the auto run is on. Press Stop first.', 'running'])
})

test('Stop holds a fresh session that a full context is about to get, and keeps the run', async ($, on) => {
  const w = await started($, on)
  // What you type keeps the cockpit from going on by itself.
  w.draft = 'wait'
  w.stopReason = 'model_context_window_exceeded'
  await turn($, w, 'Half of it.')
  expect([record(w).state, record(w).kind, record(w).auto]).toEqual(['stopped', 'context', true])
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  w.draft = ''
  await w.clock.advance(2 * MINUTE)
  expect([record(w)?.state, record(w)?.kind, record(w)?.auto, w.clears]).toEqual(['stopped', 'owner', undefined, 1])
})

test('run <plan> starts nothing outside the terminal, with the run of that plan stopped or set aside too', async ($, on) => {
  const w = world(on, { files: { [D1]: UNMARKED }, status: CLEAN })
  setOptions(w, { openAtStart: 'never' })
  w.engine = $
  await sessionStart($, { ...START, surface: 'desktop' })
  const stopped = { ...DEAD, state: 'stopped', kind: 'owner', leftFiles: [] }
  for (const runs of [{ '/repo': stopped }, { [`/repo#aside:${D1}`]: stopped }]) {
    setRuns(w, runs)
    expect(await answered($, `run ${D1}`)).toBe('Auto run not started: Only in the terminal. Open this project there.')
    await w.clock.advance(SETTLE)
    expect([w.clears, runsOf(w)]).toEqual([0, runs])
  }
})

test('the line under the prompt says the stop at once, whatever was still being read for the line before', async ($, on) => {
  const w = await started($, on)
  let reads = () => {}
  const gate = new Promise<void>(resolve => (reads = resolve))
  // The plan has changed, so the line of the run that goes on waits for it to be read.
  put(w, D1, UNMARKED, NOW + DAY)
  w.holdRead = path => (path.endsWith(D1) ? gate : undefined)
  await says($, w, 'waiting', 'input needed')
  await says($, w, 'busy')
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  expect(w.line).toBe('dforge auto run stopped by you')
  reads()
  w.holdRead = null
  await w.clock.advance(1000)
  expect(w.line).toBe('dforge auto run stopped by you')
})

test('after a Resume from the list Plans shows the plan that goes on', async ($, on) => {
  const { w, pane } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [PIECE_PLAN]: { text: STUDIO(PLAN_TEXT), mtimeMs: NOW - 90_000 }, [PIECE_NOTE]: { text: NOTE_TEXT, mtimeMs: NOW - 2 * HOUR } } })
  const first = async () => (await rowText(pane, 'plans'))[0]
  for (const at of [CSV, 'Search roadmap', CSV]) {
    await pane.press({ key: 'plan-next' })
    expect(await first()).toBe(at)
  }
  await pane.press({ key: 'handoffs' })
  await pane.press({ key: `resume-${PIECE_NOTE}` })
  await w.clock.advance(SETTLE)
  expect([w.clears, await first()]).toEqual([1, 'Search roadmap'])
  // Kept for the checkout, as a plan that you pick is.
  expect(pickedOf(w)).toEqual({ '/repo': PIECE_PLAN })
})

test('judge: the files stay while one reads, in the whole checkout but for evidence/', async ($, on) => {
  const w = await closedSession($, on)
  expect(await changes($, `/repo/${D1}`)).toBe(undefined)
  await judges($, w)
  await passes(w, 1000)
  for (const path of [`/repo/${D1}`, '/repo/src/a.ts', 'src/a.ts', '/repo/evidence/a.md', '/repo/docs/dforge/work/x/evidence/../plan.md']) expect([path, await changes($, path)]).toEqual([path, READS])
  expect(await changes($, '/repo/src/a.ts', { tool: 'Write', content: 'x' })).toBe(READS)
  expect(await changes($, '/repo/src/a.ipynb', { tool: 'NotebookEdit' })).toBe(READS)
  // These it does not read, and another agent's work is its own.
  for (const path of ['/repo/docs/dforge/work/x/evidence/panel.md', '/repo/docs/dforge/work/x/evidence/drive/a.mjs', '/tmp/notes.md', '/repository/a.ts']) expect([path, await changes($, path)]).toEqual([path, undefined])
  expect(await changes($, '/repo/src/a.ts', { agentId: 'b' })).toBe(undefined)
})

test('judge: the files stay until the last one has answered; another agent holds nothing', async ($, on) => {
  const w = await closedSession($, on)
  await spawns($, w, 'a', 'Build phase 3', 'general-purpose')
  await judges($, w, 'n', 'judge-fable')
  await passes(w, 1000)
  expect(await changes($, '/repo/a.ts')).toBe(undefined)
  await judges($, w, 'j')
  await judges($, w, 'k', 'dforge:judge-opus')
  await passes(w, 1000)
  expect(await changes($, '/repo/a.ts')).toBe(READS)
  await ends($, w, 'j')
  expect(await changes($, '/repo/a.ts')).toBe(READS.replace('fable', 'opus'))
  await ends($, w, 'k', 'aborted')
  expect(await changes($, '/repo/a.ts')).toBe(undefined)
  // Asked again, it reads again.
  await spawns($, w, 'j', 'Review the plan', 'dforge:judge-fable', { resume: { agentId: 'j' } })
  expect(await changes($, '/repo/a.ts')).toBe(READS)
})

test('judge: the files stay no longer than it lives, whatever was heard of its end', async ($, on) => {
  const w = await closedSession($, on)
  await judges($, w)
  await passes(w, 1000)
  expect(await changes($, '/repo/a.ts')).toBe(READS)
  w.agents = []
  expect(await changes($, '/repo/a.ts')).toBe(undefined)
})

test('judge: the files stay for 45 minutes at most', LONG, async ($, on) => {
  const w = await closedSession($, on)
  await judges($, w)
  await passes(w, 45 * MINUTE - 1000)
  expect(await changes($, '/repo/a.ts')).toBe(READS)
  await passes(w, 1000)
  expect(await changes($, '/repo/a.ts')).toBe(undefined)
})

test("judge: its command in the background, or for more than two minutes, is refused; another agent's is not", async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: DONE })
  await judges($, w)
  await spawns($, w, 'a', 'Build phase 3', 'general-purpose')
  for (const tool of ['Bash', 'PowerShell']) {
    expect((await shell($, { tool, agentId: 'j', command: 'sleep 300', run_in_background: true, timeout: undefined })).deny).toBe(JUDGE_LIMIT)
    expect((await shell($, { tool, agentId: 'j', timeout: 120_001 })).deny).toBe(JUDGE_LIMIT)
  }
  expect(w.ran).toEqual([])
  await shell($, { agentId: 'j', timeout: 120_000 })
  await shell($, { agentId: 'j', timeout: undefined })
  await shell($, { agentId: 'a' })
  await shell($, { agentId: 'a', run_in_background: true })
  expect(w.ran.map(one => one.timeout)).toEqual([120_000, undefined, 600_000, 600_000])
})

test("judge: a command that names no limit is refused where the host's own is longer", async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: DONE, env: { HOME, CLAUDE_CONFIG_DIR: '', BASH_DEFAULT_TIMEOUT_MS: '600000' } })
  await judges($, w)
  expect((await shell($, { agentId: 'j', timeout: undefined })).deny).toBe(JUDGE_LIMIT)
  expect((await shell($, { agentId: 'j', timeout: 60_000 })).deny).toBe(undefined)
})

test("judge: a command that reaches its limit is stopped at once and it is told; another agent's goes on", async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: { result: { backgroundTaskId: 'b7' } } })
  await judges($, w)
  await spawns($, w, 'a', 'Build phase 3', 'general-purpose')
  // What a hook here adds is in no `$.tool.call` of the kit's, so the run itself is asked.
  const told = async (over: Record<string, unknown>) => ((await $.tool.run({ tool: 'Bash', tool_use_id: `c${(set_stepNo(stepNo + 1))}`, command: 'find / -name x', timeout: 60_000, ...over })) as any).context ?? []
  expect([await told({ agentId: 'j' }), w.killed]).toEqual([[JUDGE_STOPPED], ['b7']])
  expect([await told({ agentId: 'j', tool: 'PowerShell' }), w.killed]).toEqual([[JUDGE_STOPPED], ['b7', 'b7']])
  expect([await told({ agentId: 'a' }), await told({}), w.killed.length]).toEqual([[], [], 2])
  // It ended by itself meanwhile: its own word of that comes.
  w.failKill = true
  expect(await told({ agentId: 'j' })).toEqual([])
})
