// What a press of Resume, Hand off, Leave, Plan, Plan them, Merge, Pull request and It is merged reads, held to reads.fixture.mjs.
import { test } from 'claude-code/testing'
import { HANDS, LANDINGS, LEAVES, PLANS, RESUMES, holds } from './register.reads.fixture'

for (const one of RESUMES) {
  test(`reads: ${one.name}`, holds(one))
}
for (const one of HANDS) {
  test(`reads: ${one.name}`, holds(one))
}
for (const one of LEAVES) {
  test(`reads: ${one.name}`, holds(one))
}
for (const one of PLANS) {
  test(`reads: ${one.name}`, holds(one))
}
for (const one of LANDINGS) {
  test(`reads: ${one.name}`, holds(one))
}
