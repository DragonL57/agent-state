export const meta = {
  name: 'build-review',
  description: 'Run wait-ordered build waves: implement each unit, review it, and consolidate multi-report reviews',
  phases: [
    { title: 'Implement', detail: 'one implementer per unit' },
    { title: 'Review', detail: 'one reviewer per routed role' },
    { title: 'Consolidate', detail: 'one review-coordinator when a unit has two or more reports' },
  ],
}

const MAX_WAVES = 8
const MAX_WAVE_UNITS = 8
const MAX_REVIEWERS = 8
const MAX_FILES = 64
const MAX_TEXT = 8000
const MAX_PLAN = 100000
const MAX_CHECK = 2000
const MAX_ID = 64
const MAX_PATH = 500
const MAX_OUTPUT_TEXT = 4000
const MAX_OUTPUT_ITEMS = 50
const MAX_FINDINGS = 50
const MAX_CHANGED_FILES = 64
const MAX_EMBED_TEXT = 1200
const MAX_EMBED_LIST = 2000
const MAX_REPORT_EMBED = 2500
const MAX_REPORTS_EMBED = 6000
const TASK_ID = /^TASK-\d+$/

const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]*$/
const REVIEW_ROLES = [
  'implementer',
  'spec-reviewer',
  'taste-reviewer',
  'test-reviewer',
  'docs-reviewer',
  'uiux-reviewer',
  'security-reviewer',
  'performance-reviewer',
]

const FINDING_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    path: { type: 'string', maxLength: MAX_PATH },
    line: { type: 'integer', minimum: 0 },
    check: { type: 'string', maxLength: MAX_CHECK },
    defect: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    evidence: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    fix: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    role: { type: 'string', maxLength: MAX_CHECK },
  },
  required: ['path', 'line', 'check', 'defect', 'evidence', 'fix', 'role'],
}

const IMPLEMENT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    unit: { type: 'string', maxLength: MAX_ID },
    summary: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    files_changed: {
      type: 'array',
      maxItems: MAX_CHANGED_FILES,
      items: { type: 'string', maxLength: MAX_PATH },
    },
    first_failing_test: {
      type: 'object',
      properties: {
        command: { type: 'string', maxLength: MAX_CHECK },
        output: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
      },
      required: ['command', 'output'],
    },
    check: {
      type: 'object',
      properties: {
        command: { type: 'string', maxLength: MAX_CHECK },
        exit: { type: 'integer' },
        result: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
      },
      required: ['command', 'exit', 'result'],
    },
    criteria_met: {
      type: 'array',
      maxItems: MAX_OUTPUT_ITEMS,
      items: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    },
    risks: {
      type: 'array',
      maxItems: MAX_OUTPUT_ITEMS,
      items: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    },
  },
  required: [
    'unit',
    'summary',
    'files_changed',
    'first_failing_test',
    'check',
    'criteria_met',
    'risks',
  ],
}

const REVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    verdict: { type: 'string', maxLength: MAX_ID, enum: ['clean', 'changes needed', 'do not merge'] },
    provisional: { type: 'boolean' },
    must_fix: { type: 'array', maxItems: MAX_FINDINGS, items: FINDING_SCHEMA },
    minor: { type: 'array', maxItems: MAX_FINDINGS, items: FINDING_SCHEMA },
    user_decisions: {
      type: 'array',
      maxItems: MAX_OUTPUT_ITEMS,
      items: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    },
    good: {
      type: 'array',
      maxItems: MAX_OUTPUT_ITEMS,
      items: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    },
    coverage: {
      type: 'object',
      properties: {
        checked: {
          type: 'array',
          maxItems: MAX_CHANGED_FILES,
          items: { type: 'string', maxLength: MAX_PATH },
        },
        unverified: {
          type: 'array',
          maxItems: MAX_CHANGED_FILES,
          items: { type: 'string', maxLength: MAX_PATH },
        },
      },
      required: ['checked', 'unverified'],
    },
  },
  required: [
    'verdict',
    'provisional',
    'must_fix',
    'minor',
    'user_decisions',
    'good',
    'coverage',
  ],
}

const CONSOLIDATE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    duplicates_removed: { type: 'integer', minimum: 0 },
    conflicts: {
      type: 'array',
      maxItems: MAX_OUTPUT_ITEMS,
      items: {
        type: 'object',
        properties: {
          finding: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
          reports: {
            type: 'array',
            maxItems: MAX_REVIEWERS,
            items: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
          },
          resolution: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
        },
        required: ['finding', 'reports', 'resolution'],
      },
    },
    must_fix: { type: 'array', maxItems: MAX_FINDINGS, items: FINDING_SCHEMA },
    minor: { type: 'array', maxItems: MAX_FINDINGS, items: FINDING_SCHEMA },
    user_decisions: {
      type: 'array',
      maxItems: MAX_OUTPUT_ITEMS,
      items: { type: 'string', maxLength: MAX_OUTPUT_TEXT },
    },
    coverage: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          maxItems: MAX_CHANGED_FILES,
          items: { type: 'string', maxLength: MAX_PATH },
        },
        uncovered: {
          type: 'array',
          maxItems: MAX_CHANGED_FILES,
          items: { type: 'string', maxLength: MAX_PATH },
        },
      },
      required: ['files', 'uncovered'],
    },
  },
  required: [
    'duplicates_removed',
    'conflicts',
    'must_fix',
    'minor',
    'user_decisions',
    'coverage',
  ],
}

function fail(field, reason) {
  const where = field ? `args.${field}` : 'args'
  throw new Error(`build-review: ${where} ${reason}`)
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireField(object, key, field) {
  if (!(key in object)) fail(field, 'is required')
  return object[key]
}

function checkObject(value, field) {
  if (!isObject(value)) fail(field, 'must be a JSON object')
  return value
}

function checkKeys(object, allowed, field) {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) fail(field ? `${field}.${key}` : key, 'is an unknown field')
  }
}

function checkArray(value, field, min, max) {
  if (!Array.isArray(value)) fail(field, 'must be an array')
  if (value.length < min || value.length > max) {
    fail(field, `must contain between ${min} and ${max} entries`)
  }
  return value
}

function checkText(value, field, max) {
  if (typeof value !== 'string') fail(field, 'must be a string')
  if (value.trim().length === 0) fail(field, 'must be a non-empty string')
  if (value.length > max) fail(field, `is ${value.length} characters; keep it at ${max} or fewer`)
  return value
}

function checkId(value, field, pattern, label) {
  checkText(value, field, MAX_ID)
  if (!pattern.test(value)) fail(field, `is not ${label}`)
  return value
}

function checkPath(value, field) {
  if (typeof value !== 'string') fail(field, 'must be a string')
  if (value.trim().length === 0) fail(field, 'must be a non-empty path')
  if (value.length > MAX_PATH) fail(field, `is ${value.length} characters; keep it at ${MAX_PATH} or fewer`)
  if (value.includes('\0')) fail(field, 'must not contain a NUL byte')
  if (value.startsWith('/')) fail(field, 'must be a relative path without a leading "/"')
  if (/^[A-Za-z]:[\\/]/.test(value)) fail(field, 'must be a relative path, not an absolute path')
  if (value.includes('\\')) fail(field, 'must use "/" separators')
  if (value.split('/').some((part) => part === '..')) fail(field, 'must not contain ".."')
  return value
}

function validateArgs(input) {
  checkObject(input, '')
  checkKeys(input, ['task', 'plan', 'waves'], '')
  checkId(requireField(input, 'task', 'task'), 'task', TASK_ID, 'a task id of the form TASK-N')
  checkText(requireField(input, 'plan', 'plan'), 'plan', MAX_PLAN)

  const waves = checkArray(requireField(input, 'waves', 'waves'), 'waves', 0, MAX_WAVES)
  const seen = new Set()
  waves.forEach((value, waveIndex) => {
    const waveField = `waves[${waveIndex}]`
    const wave = checkArray(value, waveField, 0, MAX_WAVE_UNITS)
    wave.forEach((entry, unitIndex) => {
      const field = `${waveField}[${unitIndex}]`
      const unit = checkObject(entry, field)
      checkKeys(unit, ['id', 'files', 'check', 'reviewers', 'brief'], field)
      const id = checkId(requireField(unit, 'id', `${field}.id`), `${field}.id`, SAFE_ID, 'a valid id string')
      if (seen.has(id)) fail(`${field}.id`, 'duplicates an earlier unit id')
      seen.add(id)
      const files = checkArray(requireField(unit, 'files', `${field}.files`), `${field}.files`, 1, MAX_FILES)
      files.forEach((path, pathIndex) => checkPath(path, `${field}.files[${pathIndex}]`))
      checkText(requireField(unit, 'check', `${field}.check`), `${field}.check`, MAX_CHECK)
      const reviewers = checkArray(
        requireField(unit, 'reviewers', `${field}.reviewers`),
        `${field}.reviewers`,
        1,
        MAX_REVIEWERS,
      )
      const roles = new Set()
      reviewers.forEach((role, roleIndex) => {
        const roleField = `${field}.reviewers[${roleIndex}]`
        if (typeof role !== 'string') fail(roleField, 'must be a role id string')
        if (!REVIEW_ROLES.includes(role)) {
          fail(roleField, `must be one of ${REVIEW_ROLES.join(', ')}`)
        }
        if (roles.has(role)) fail(roleField, 'lists a role twice')
        roles.add(role)
      })
      checkText(requireField(unit, 'brief', `${field}.brief`), `${field}.brief`, MAX_TEXT)
    })
  })
}

async function runList(items, phaseName, build) {
  if (items.length === 0) return []
  const run = (item, index) => {
    const call = build(item, index)
    return agent(call.prompt, {
      label: call.label,
      phase: phaseName,
      agentType: call.agentType,
      schema: call.schema,
    })
  }
  if (items.length === 1) return [await run(items[0], 0)]
  return parallel(items.map((item, index) => () => run(item, index)))
}

function implementerPrompt(task, plan, unit) {
  return [
    `Implement unit ${unit.id} for ${task}.`,
    `Plan:\n${plan}`,
    `Files owned by this unit: ${unit.files.join(', ')}`,
    `Check command: ${unit.check}`,
    `Brief:\n${unit.brief}`,
    'Work test-first: write the failing test first, then implement, then run the check command.',
    'Return only the schema fields. Report the real exit code and result of the check.',
  ]
    .filter(Boolean)
    .join('\n\n')
}

function clipText(text, cap) {
  const value = typeof text === 'string' ? text : ''
  if (value.length <= cap) return { text: value, truncated: false }
  return { text: `${value.slice(0, cap)} [truncated]`, truncated: true }
}

function clipList(items, itemCap, totalCap) {
  if (!Array.isArray(items) || items.length === 0) return { text: '', truncated: false }
  const parts = []
  let remaining = totalCap
  let truncated = false
  for (const item of items) {
    const value = typeof item === 'string' ? item : JSON.stringify(item)
    const cap = Math.min(itemCap, remaining)
    if (cap <= 0) {
      truncated = true
      break
    }
    if (value.length > cap) {
      parts.push(`${value.slice(0, cap)} [truncated]`)
      truncated = true
      break
    }
    parts.push(value)
    remaining -= value.length + 2
  }
  return { text: parts.join(', '), truncated }
}

function reviewerPrompt(task, plan, unit, implementation, role) {
  const summary = clipText(implementation.summary, MAX_EMBED_TEXT)
  const changed = clipList(implementation.files_changed, MAX_PATH, MAX_EMBED_LIST)
  const clipped = summary.truncated || changed.truncated
  return [
    `Review unit ${unit.id} of ${task} as ${role}.`,
    `Plan:\n${plan}`,
    `Files owned by this unit: ${unit.files.join(', ')}`,
    `Check command: ${unit.check}`,
    `Brief:\n${unit.brief}`,
    `Implementer summary:\n${summary.text}`,
    `Files changed: ${changed.text.length > 0 ? changed.text : '(none reported)'}`,
    clipped
      ? `Embedded implementer output is capped (summary ${MAX_EMBED_TEXT} characters, changed files ${MAX_EMBED_LIST} characters total); clipped text ends with [truncated].`
      : '',
    'Review the current working tree for this unit and return the schema fields, including file coverage.',
  ]
    .filter(Boolean)
    .join('\n\n')
}

const FINDING_FIELDS = ['path', 'line', 'check', 'defect', 'evidence', 'fix', 'role']

function completeFinding(value) {
  if (!isObject(value)) return null
  const finding = {}
  for (const key of FINDING_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(value, key) || value[key] === undefined) return null
    finding[key] = value[key]
  }
  return finding
}

function projectReport(report, cap) {
  if (!isObject(report) || cap <= 0) return null
  const projection = {}
  const omitted = { must_fix: 0, minor: 0, fields: [] }
  const fits = (candidate) => JSON.stringify({ ...candidate, omitted }).length <= cap
  if (!fits(projection)) return null

  for (const [key, value] of Object.entries(report)) {
    if (key === 'must_fix' || key === 'minor') {
      if (!Array.isArray(value)) {
        omitted.fields.push(key)
        if (!fits(projection)) return null
        continue
      }
      const included = []
      if (!fits({ ...projection, [key]: included })) {
        omitted[key] += value.length
        omitted.fields.push(key)
        if (!fits(projection)) return null
        continue
      }
      projection[key] = included
      for (const item of value) {
        const finding = completeFinding(item)
        if (finding === null) {
          omitted[key] += 1
          if (!fits(projection)) return null
          continue
        }
        if (fits({ ...projection, [key]: [...included, finding] })) {
          included.push(finding)
        } else {
          omitted[key] += 1
          if (!fits(projection)) return null
        }
      }
      continue
    }
    if (fits({ ...projection, [key]: value })) {
      projection[key] = value
    } else {
      omitted.fields.push(key)
      if (!fits(projection)) return null
    }
  }
  const serialized = JSON.stringify({ ...projection, omitted })
  return serialized.length <= cap ? serialized : null
}

function coordinatorPrompt(task, plan, unit, reports) {
  const blocks = []
  const omittedReports = []
  let remaining = MAX_REPORTS_EMBED
  let projected = false
  for (const entry of reports) {
    const prefix = `Report from ${entry.role}:\n`
    const separator = blocks.length > 0 ? 2 : 0
    const available = remaining - prefix.length - separator
    const serialized = JSON.stringify(entry.report)
    if (serialized.length <= MAX_REPORT_EMBED && serialized.length <= available) {
      blocks.push(`${prefix}${serialized}`)
      remaining -= prefix.length + separator + serialized.length
      continue
    }
    const projection = projectReport(entry.report, Math.min(MAX_REPORT_EMBED, available))
    if (projection === null) {
      omittedReports.push(entry.role)
      continue
    }
    projected = true
    blocks.push(`${prefix}${projection}`)
    remaining -= prefix.length + separator + projection.length
  }
  if (omittedReports.length > 0) {
    blocks.push(`${omittedReports.length} report(s) omitted: ${omittedReports.join(', ')}; no partial JSON emitted.`)
  }
  return [
    `Consolidate ${reports.length} review reports for unit ${unit.id} of ${task}.`,
    `Plan:\n${plan}`,
    `Unit brief:\n${unit.brief}`,
    ...blocks,
    projected || omittedReports.length > 0
      ? `Embedded review reports are capped (each report ${MAX_REPORT_EMBED} characters, ${MAX_REPORTS_EMBED} characters total including Report from prefixes); projections contain complete JSON values and explicit omitted counts.`
      : '',
    'Remove duplicates, record conflicts with their resolutions, merge must_fix and minor findings, merge coverage, and list user decisions separately. Return consolidated findings and coverage only; do not state a verdict and do not choose for the user.',
  ]
    .filter(Boolean)
    .join('\n\n')
}

async function runUnit(task, plan, unit) {
  phase('Implement')
  const implementation = await agent(implementerPrompt(task, plan, unit), {
    label: `implement:${unit.id}`,
    phase: 'Implement',
    agentType: 'implementer',
    schema: IMPLEMENT_SCHEMA,
  })
  if (implementation === null || implementation === undefined) {
    return {
      id: unit.id,
      ok: false,
      implementation,
      reviews: [],
      consolidated: null,
      error: 'implementer returned no report',
    }
  }
  if (!isObject(implementation) || !isObject(implementation.check)) {
    return {
      id: unit.id,
      ok: false,
      implementation,
      reviews: [],
      consolidated: null,
      error: 'implementer report missing check',
    }
  }
  if (implementation.check.exit !== 0) {
    return {
      id: unit.id,
      ok: false,
      implementation,
      reviews: [],
      consolidated: null,
      error: `implementer check exited ${implementation.check.exit}`,
    }
  }

  phase('Review')
  const reviews = await runList(unit.reviewers, 'Review', (role) => ({
    label: `review:${unit.id}:${role}`,
    agentType: role,
    schema: REVIEW_SCHEMA,
    prompt: reviewerPrompt(task, plan, unit, implementation, role),
  }))
  const usable = reviews
    .map((report, index) => ({ role: unit.reviewers[index], report }))
    .filter((entry) => entry.report !== null && entry.report !== undefined)

  let consolidated = null
  if (usable.length >= 2) {
    phase('Consolidate')
    consolidated = await agent(coordinatorPrompt(task, plan, unit, usable), {
      label: `consolidate:${unit.id}`,
      phase: 'Consolidate',
      agentType: 'review-coordinator',
      schema: CONSOLIDATE_SCHEMA,
    })
  }

  const missingRoles = unit.reviewers.filter(
    (_role, index) => reviews[index] === null || reviews[index] === undefined,
  )
  let error = ''
  if (missingRoles.length > 0) {
    error = `${missingRoles.length} reviewer report(s) missing from ${missingRoles.join(', ')}`
  } else if (usable.length >= 2 && (consolidated === null || consolidated === undefined)) {
    error = 'review coordinator returned no report'
  }
  return {
    id: unit.id,
    ok: error === '',
    implementation,
    reviews,
    consolidated,
    error,
  }
}

async function runWave(task, plan, wave) {
  if (wave.length === 0) return []
  const run = (unit) => runUnit(task, plan, unit)
  if (wave.length === 1) return [await run(wave[0])]
  return parallel(wave.map((unit) => () => run(unit)))
}

validateArgs(args)

const { task, plan, waves } = args
const units = []
for (let waveIndex = 0; waveIndex < waves.length; waveIndex += 1) {
  const results = await runWave(task, plan, waves[waveIndex])
  for (const result of results) units.push(result)
}

return { units }
