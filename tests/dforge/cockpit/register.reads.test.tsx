// What a press of Auto run, Go on, Run in background, Stop, Dismiss and Remove reads, held to reads.fixture.mjs.
import { test } from 'claude-code/testing'
import { BACKGROUND, REMOVALS, STARTS, STOPS, holds } from './register.reads.fixture'

for (const one of STARTS) {
  test(`reads: ${one.name}`, holds(one))
}
for (const one of BACKGROUND) {
  test(`reads: ${one.name}`, holds(one))
}
for (const one of STOPS) {
  test(`reads: ${one.name}`, holds(one))
}
for (const one of REMOVALS) {
  test(`reads: ${one.name}`, holds(one))
}
