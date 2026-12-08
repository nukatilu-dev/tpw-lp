import assert from "node:assert/strict"
import test from "node:test"
import { collectLatestQAResults, collectLatestRequiredResults, createTemplateQACases, isTemplateQAApproved } from "./qa-catalog"
import { TEMPLATE_MASTERS } from "./master"

const keys = Object.keys(TEMPLATE_MASTERS) as Array<keyof typeof TEMPLATE_MASTERS>

test("each active Master has a unique A-L test suite", () => {
  const allCases = keys.flatMap((key) => createTemplateQACases(key))
  const ids = allCases.map((testCase) => testCase.id)

  assert.equal(new Set(ids).size, ids.length)
  for (const key of keys) {
    const suite = createTemplateQACases(key)
    const suitePrefix = suite[0].id.split("-")[0]
    assert.deepEqual(new Set(suite.map((testCase) => testCase.stage)), new Set("ABCDEFGHIJKL"))
    assert.ok(suite.every((testCase) => testCase.id.startsWith(`${suitePrefix}-`)))
  }
})

test("integration suites remain visible but deferred until their stages are approved", () => {
  for (const key of keys) {
    const suite = createTemplateQACases(key)
    assert.equal(suite.find((testCase) => testCase.stage === "J")?.deferredUntil, "stage-2")
    assert.equal(suite.find((testCase) => testCase.stage === "K")?.deferredUntil, "stage-3")
    assert.equal(suite.find((testCase) => testCase.stage === "L")?.deferredUntil, "stage-4")
    assert.equal(suite.find((testCase) => testCase.stage === "J")?.required, false)
  }
})

test("approval is blocked by any required status other than PASS", () => {
  const suite = createTemplateQACases("business-profile")
  const blockedRun = suite.map((testCase) => ({ ...testCase, status: testCase.required ? "PASS" as const : "BLOCKED" as const }))
  assert.equal(isTemplateQAApproved(blockedRun), true)

  const failedRun = blockedRun.map((testCase) => testCase.id === "BP-A-001" ? { ...testCase, status: "FAIL" as const } : testCase)
  assert.equal(isTemplateQAApproved(failedRun), false)

  const notApplicableRun = blockedRun.map((testCase) => testCase.id === "BP-A-001" ? { ...testCase, status: "N/A" as const } : testCase)
  assert.equal(isTemplateQAApproved(notApplicableRun), false)
})

test("per-element reruns aggregate only against the same Master and example versions", () => {
  const cases = createTemplateQACases("business-profile")
  const required = cases.filter((testCase) => testCase.required)
  const runs = required.map((testCase, index) => ({
    id: `run-${index}`,
    templateKey: "business-profile" as const,
    masterVersion: "1-master",
    exampleVersion: "1-example",
    runnerVersion: "1.0.0",
    startedAt: `2026-12-02T00:00:${String(index).padStart(2, "0")}Z`,
    finishedAt: `2026-12-02T00:00:${String(index).padStart(2, "0")}Z`,
    status: "PASS" as const,
    approvalEligible: false,
    results: [{ ...testCase, status: "PASS" as const, startedAt: "", finishedAt: "", evidence: {} }],
  }))

  const collected = collectLatestRequiredResults(cases, runs, "1-master", "1-example")
  assert.equal(isTemplateQAApproved(collected), true)
  const updatedRuns = collectLatestQAResults(cases, runs, "1-master", "1-example")
  assert.equal(updatedRuns.filter((testCase) => testCase.status === "PASS").length, required.length)
  assert.equal(isTemplateQAApproved(collectLatestRequiredResults(cases, runs, "2-master", "1-example")), false)

  const failingRerun = { ...runs[0], id: "run-fail", finishedAt: "2026-12-02T00:01:00Z", results: [{ ...runs[0].results[0], status: "FAIL" as const }] }
  const rerunResults = collectLatestRequiredResults(cases, [...runs, failingRerun], "1-master", "1-example")
  assert.equal(rerunResults.find((result) => result.id === cases[0].id)?.status, "FAIL")
  assert.equal(isTemplateQAApproved(rerunResults), false)
})