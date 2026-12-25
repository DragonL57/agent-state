export const meta = {
  name: 'plan-swarm',
  description: 'Scout plan areas, draft each unit, synthesize the plan, and critique it by lens',
  phases: [
    { title: 'Scout', detail: 'scout each plan area' },
    { title: 'Draft', detail: 'one planner per unit' },
    { title: 'Synthesize', detail: 'combine recon and drafts into one plan' },
    { title: 'Critique', detail: 'one plan-critic per lens' },
  ],
}

const MAX_AREAS = 4
const MAX_UNITS = 8
const MAX_LENSES = 4
const MAX_FILES = 64
const MAX_WAITS = 16
const MAX_TEXT = 8000
const MAX_ID = 64
const MAX_PATH = 500
const TASK_ID = /^TASK-\d+$/
const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]*$/
const LENS_NAME = /^[A-Za-z][A-Za-z0-9 _-]*$/

const FACT_SCHEMA = {
  type: 'object',
  properties: {
    ref: { type: 'string' },
    fact: { type: 'string' },
  },
  required: ['ref', 'fact'],
}

const RECON_SCHEMA = {
  type: 'object',
  properties: {
    area: { type: 'string' },
    facts: { type: 'array', items: FACT_SCHEMA },
    risks: { type: 'array', items: { type: 'string' } },
    open: { type: 'array', items: { type: 'string' } },
  },
  required: ['area', 'facts', 'risks', 'open'],
}

const DRAFT_SCHEMA = {
  type: 'object',
  properties: {
    unit: { type: 'string' },
    steps: { type: 'array', items: { type: 'string' } },
    files: { type: 'array', items: { type: 'string' } },
    checks: { type: 'array', items: { type: 'string' } },
    risks: { type: 'array', items: { type: 'string' } },
    decisions: { type: 'array', items: { type: 'string' } },
  },
  required: ['unit', 'steps', 'files', 'checks', 'risks', 'decisions'],
}

const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    plan_markdown: { type: 'string' },
    card: {
      type: 'object',
      properties: {
        goal: { type: 'string' },
        scope: { type: 'string' },
        units: { type: 'array', items: { type: 'string' } },
        risks: { type: 'array', items: { type: 'string' } },
      },
      required: ['goal', 'scope', 'units', 'risks'],
    },
    open_decisions: { type: 'array', items: { type: 'string' } },
  },
  required: ['plan_markdown', 'card', 'open_decisions'],
}

const CRITIQUE_SCHEMA = {
  type: 'object',
  properties: {
    lens: { type: 'string' },
    must_fix: {
      type: 'array',
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          claim: { type: 'string' },
          evidence: { type: 'string' },
          fix: { type: 'string' },
        },
        required: ['claim', 'evidence', 'fix'],
      },
    },
    minor: { type: 'array', items: { type: 'string' } },
  },
  required: ['lens', 'must_fix', 'minor'],
}

function fail(field, reason) {
  const where = field ? `args.${field}` : 'args'
  throw new Error(`plan-swarm: ${where} ${reason}`)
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
  checkKeys(input, ['task', 'context', 'areas', 'units', 'lenses'], '')
  checkId(requireField(input, 'task', 'task'), 'task', TASK_ID, 'a task id of the form TASK-N')
  checkText(requireField(input, 'context', 'context'), 'context', MAX_TEXT)

  const areas = checkArray(requireField(input, 'areas', 'areas'), 'areas', 0, MAX_AREAS)
  const areaIds = new Set()
  areas.forEach((value, index) => {
    const field = `areas[${index}]`
    const area = checkObject(value, field)
    checkKeys(area, ['id', 'question', 'paths'], field)
    const id = checkId(
      requireField(area, 'id', `${field}.id`),
      `${field}.id`,
      SAFE_ID,
      'a valid id string',
    )
    if (areaIds.has(id)) fail(`${field}.id`, `duplicates area id ${id}`)
    areaIds.add(id)
    checkText(requireField(area, 'question', `${field}.question`), `${field}.question`, MAX_TEXT)
    const paths = checkArray(requireField(area, 'paths', `${field}.paths`), `${field}.paths`, 0, MAX_FILES)
    paths.forEach((path, pathIndex) => checkPath(path, `${field}.paths[${pathIndex}]`))
  })

  const units = checkArray(requireField(input, 'units', 'units'), 'units', 0, MAX_UNITS)
  const unitIds = new Set()
  const waitRefs = []
  units.forEach((value, index) => {
    const field = `units[${index}]`
    const unit = checkObject(value, field)
    checkKeys(unit, ['id', 'files', 'waits', 'focus'], field)
    const id = checkId(
      requireField(unit, 'id', `${field}.id`),
      `${field}.id`,
      SAFE_ID,
      'a valid id string',
    )
    if (unitIds.has(id)) fail(`${field}.id`, `duplicates unit id ${id}`)
    unitIds.add(id)
    const files = checkArray(requireField(unit, 'files', `${field}.files`), `${field}.files`, 1, MAX_FILES)
    files.forEach((path, pathIndex) => checkPath(path, `${field}.files[${pathIndex}]`))
    const waits = checkArray(requireField(unit, 'waits', `${field}.waits`), `${field}.waits`, 0, MAX_WAITS)
    waits.forEach((wait, waitIndex) => {
      const waitField = `${field}.waits[${waitIndex}]`
      waitRefs.push([checkId(wait, waitField, SAFE_ID, 'a valid unit id string'), waitField])
    })
    checkText(requireField(unit, 'focus', `${field}.focus`), `${field}.focus`, MAX_TEXT)
  })
  for (const [wait, waitField] of waitRefs) {
    if (!unitIds.has(wait)) fail(waitField, `names no unit; use an id from units`)
  }

  const lenses = checkArray(requireField(input, 'lenses', 'lenses'), 'lenses', 0, MAX_LENSES)
  const lensNames = new Set()
  lenses.forEach((lens, index) => {
    const field = `lenses[${index}]`
    const name = checkId(lens, field, LENS_NAME, 'a lens name')
    if (lensNames.has(name)) fail(field, `duplicates lens name ${name}`)
    lensNames.add(name)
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

validateArgs(args)

const { task, context, areas, units, lenses } = args

phase('Scout')
const recon = await runList(areas, 'Scout', (area) => ({
  label: `scout:${area.id}`,
  agentType: 'scout',
  schema: RECON_SCHEMA,
  prompt: [
    `Scout plan area ${area.id} for ${task}.`,
    `Question: ${area.question}`,
    `Paths: ${area.paths.length > 0 ? area.paths.join(', ') : '(none named; inspect the repository)'}`,
    `Repository context:\n${context}`,
    'Read the named paths in this repository and report only facts, risks, and open questions. Do not write files. Return only the schema fields.',
  ].join('\n\n'),
}))

if (recon.some((entry) => entry === null || entry === undefined)) {
  return { recon, drafts: [], plan: null, critics: [] }
}

phase('Draft')
const drafts = await runList(units, 'Draft', (unit) => ({
  label: `draft:${unit.id}`,
  agentType: 'planner',
  schema: DRAFT_SCHEMA,
  prompt: [
    `Draft the implementation plan for unit ${unit.id} of ${task}.`,
    `Files: ${unit.files.join(', ')}`,
    `Waits: ${unit.waits.length > 0 ? unit.waits.join(', ') : 'none'}`,
    `Focus:\n${unit.focus}`,
    `Repository context:\n${context}`,
    'Return only the schema fields: unit, steps, files, checks, risks, and decisions.',
  ]
    .filter(Boolean)
    .join('\n\n'),
}))

if (drafts.some((entry) => entry === null || entry === undefined)) {
  return { recon, drafts, plan: null, critics: [] }
}

phase('Synthesize')
const plan = await agent(
  [
    `Synthesize the implementation plan for ${task}.`,
    `Repository context:\n${context}`,
    `Scout results:\n${JSON.stringify(recon)}`,
    `Unit drafts:\n${JSON.stringify(drafts)}`,
    'Return plan_markdown, card, and open_decisions. List a decision in open_decisions only when the user must decide it; do not invent user decisions and never mark the plan approved.',
  ].join('\n\n'),
  { label: 'synthesize', phase: 'Synthesize', agentType: 'planner', schema: PLAN_SCHEMA },
)

if (plan === null || plan === undefined) {
  return { recon, drafts, plan: null, critics: [] }
}

phase('Critique')
const critics = await runList(lenses, 'Critique', (lens, index) => {
  const slug = lens.replace(/[^A-Za-z0-9_-]+/g, '-')
  return {
    label: `critic:${index}:${slug}`,
    agentType: 'plan-critic',
    schema: CRITIQUE_SCHEMA,
    prompt: [
      `Critique the plan for ${task} through the lens of ${lens}.`,
      `Plan:\n${plan.plan_markdown}`,
      `Repository context:\n${context}`,
      `Critique lens: ${lens}`,
      'Report at most five must_fix items, each with claim, evidence, and fix, plus minor notes. Return only the schema fields.',
    ].join('\n\n'),
  }
})

return { recon, drafts, plan, critics }
