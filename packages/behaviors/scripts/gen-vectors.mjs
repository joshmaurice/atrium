// Generator for tests/fixtures/behavior-vectors.json (scripting-4b-2 F1).
// Run from packages/behaviors: node scripts/gen-vectors.mjs
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { templateGraph } from '../src/templates.js'
import { behaviorCheck, listensForSelect, withinActivateDistance, withinActivateReach } from '../src/behavior-spec.js'
import { validateInteractivityGraph } from '@khronosgroup/gltf-interactivity-engine'

const OWN = '11111111-1111-4111-8111-111111111111'
const TGT = '22222222-2222-4222-8222-222222222222'
const clone = (v) => JSON.parse(JSON.stringify(v))
const to = (node, socket = 'in') => ({ node, socket })

const tpl = (id, params) => templateGraph(id, params, { ownId: OWN })

const accepted = []
const refused = []
const addOk = (name, value) => accepted.push({ name, value })
const addBad = (name, code, value) => refused.push({ name, code, value })

// --- the five templates' canonical outputs (nine variants) -------------------
const visHide = tpl('select-visibility', { target: TGT, action: 'hide' })
const visShow = tpl('select-visibility', { target: TGT, action: 'show' })
const visToggle = tpl('select-visibility', { target: TGT, action: 'toggle' })
const animPlay = tpl('select-animation', { target: TGT, clip: 'Idle', action: 'play', loop: true })
const animStop = tpl('select-animation', { target: TGT, clip: 'Idle', action: 'stop', loop: false })
const animSelf = tpl('select-animation', { target: OWN, clip: 'Idle', action: 'play', loop: true })
const prox = tpl('proximity-animation', { target: TGT, clip: 'Walk', loop: true, radius: 3 })
const light = tpl('select-light', { target: TGT, intensity: 2.5 })
const interval = tpl('interval-animation', { target: TGT, clip: 'Idle', loop: true, seconds: 30 })
// The degenerate self-target: nodeMap is [own] and the pointer's `[n]` literal
// is 0. A hard-coded 1 would be out of range here and F1 would refuse the
// template's own output.
const visSelf = tpl('select-visibility', { target: OWN, action: 'toggle' })

addOk('template: select-visibility hide', visHide)
addOk('template: select-visibility show', visShow)
addOk('template: select-visibility toggle', visToggle)
addOk('template: select-animation play', animPlay)
addOk('template: select-animation stop', animStop)
addOk('template: select-animation on its own node', animSelf)
addOk('template: proximity-animation', prox)
addOk('template: select-light', light)
addOk('template: interval-animation', interval)
addOk('template: select-visibility on its own node', visSelf)

// --- boundaries that are legal ----------------------------------------------
{
  const v = clone(animPlay); v.animations[0].clip = 'c'.repeat(300)
  addOk('boundary: clip 300 characters', v)
}
{
  const v = clone(animPlay); v.graph.nodes[1].values.speed = { type: 2, value: [0.1] }
  addOk('boundary: speed 0.1', v)
}
{
  const v = clone(animPlay); v.graph.nodes[1].values.speed = { type: 2, value: [10] }
  addOk('boundary: speed 10', v)
}
{
  const v = clone(prox); v.proximity.radius = 0.5
  addOk('boundary: radius 0.5', v)
}
{
  const v = clone(prox); v.proximity.radius = 50
  addOk('boundary: radius 50', v)
}
{
  const v = clone(interval); v.interval.seconds = 1
  addOk('boundary: seconds 1', v)
}
{
  const v = clone(interval); v.interval.seconds = 3600
  addOk('boundary: seconds 3600', v)
}
{
  const v = clone(animPlay)
  v.targets = Array.from({ length: 16 }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`)
  addOk('boundary: targets 16', v)
}
{
  const v = clone(animPlay)
  v.nodeMap = [OWN, ...Array.from({ length: 15 }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`)]
  addOk('boundary: nodeMap 16', v)
}
{
  const v = clone(animPlay)
  v.animations = Array.from({ length: 8 }, () => ({ object: TGT, clip: 'Idle', loop: true }))
  addOk('boundary: animations 8', v)
}
// The operator's note (2026-10-25), item 3: the two accepted boundaries that ARE
// reachable. 64 graph nodes must pass the validator with a forward-only DAG.
{
  const v = clone(visHide)
  v.graph.declarations = [
    { op: 'event/onSelect', extension: 'KHR_node_selectability' },
    { op: 'debug/log' },
  ]
  const nodes = [{ ...clone(v.graph.nodes[0]), declaration: 0, flows: { out: to(1) } }]
  for (let i = 1; i <= 63; i++) {
    nodes.push({
      declaration: 1,
      configuration: { message: { value: ['hi'] }, severity: { value: [0] } },
      ...(i < 63 ? { flows: { out: to(i + 1) } } : {}),
    })
  }
  v.graph.nodes = nodes
  addOk('boundary: 64 graph nodes', v)
}
{
  // 16 types: the four the templates use keep their indices, and the rest are
  // `custom` signatures — the validator refuses DUPLICATE builtin signatures,
  // but repeated `custom` ones are allowed (operator's note, item 3).
  const v = clone(animPlay)
  v.graph.types = [...v.graph.types, ...Array.from({ length: 12 }, () => ({ signature: 'custom' }))]
  addOk('boundary: 16 types', v)
}

// --- refusals ----------------------------------------------------------------
addBad('kind: js', 'behavior-kind', { ...clone(animPlay), kind: 'js' })
addBad('origin: import', 'behavior-origin', { ...clone(animPlay), origin: 'https://example.invalid/g.json' })
addBad('enabled: a string', 'behavior-enabled', { ...clone(animPlay), enabled: 'yes' })
addBad('an unknown top-level key', 'behavior-type', { ...clone(animPlay), extra: 1 })
addBad('the value is not an object', 'behavior-type', 42)

{
  // The size rule runs before the template rule, so an over-long clip in
  // template.params is the cheapest legal-keyed value past the byte cap.
  const v = clone(animPlay)
  v.template.params.clip = 'x'.repeat(66000)
  addBad('bytes past 65,536', 'behavior-bytes', v)
}
{
  // G1/N1 — the size boundary is UTF-16 code units of `JSON.stringify`, so a
  // multi-byte character counts once: exactly 65,536 units is accepted.
  // scripting-4d-1 round 3, R9 / R-L3 (a) — the pad rides an extra GRAPH key
  // (the Khronos JSON schema allows additional properties, and the validator
  // accepts them) rather than one giant `debug/log` literal, because a string
  // literal is now prose and bounded at 256 characters.
  const v = clone(animPlay)
  v.graph.pad = ''
  const empty = JSON.stringify(v).length
  v.graph.pad = 'é'.repeat(65536 - empty)
  if (JSON.stringify(v).length === 65536) addOk('boundary: exactly 65,536 code units, multi-byte text', v)
  else addBad('boundary: 65,536 code units (built wrong)', 'behavior-bytes', v)
}
{
  // ... and one unit past it is refused.
  const v = clone(animPlay)
  v.graph.pad = ''
  const empty = JSON.stringify(v).length
  v.graph.pad = 'é'.repeat(65536 - empty + 1)
  addBad('65,537 code units, multi-byte text', 'behavior-bytes', v)
}
{
  const v = clone(animPlay); v.graph.variables = Array.from({ length: 32 }, () => ({ type: 2, value: [1] }))
  addOk('boundary: 32 variables', v)
}
{
  // 256 nodes is G7's boundary. debug/log needs no flow and its configuration
  // is two literals, so 256 of them validate.
  const v = clone(animPlay)
  v.graph.types = [{ signature: 'bool' }, { signature: 'int' }, { signature: 'float' }, { signature: 'ref' }]
  v.graph.declarations = [{ op: 'debug/log' }]
  v.graph.nodes = Array.from({ length: 256 }, () => ({
    declaration: 0,
    configuration: { message: { value: ['x'] }, severity: { value: [0] } },
  }))
  addOk('boundary: 256 graph nodes', v)
}
{
  const v = clone(animPlay)
  v.graph.types = [{ signature: 'bool' }, { signature: 'int' }, { signature: 'float' }, { signature: 'ref' }]
  v.graph.declarations = Array.from({ length: 64 }, (_, i) => ({ op: 'debug/log', extension: `EXT_${i}` }))
  v.graph.nodes = [{ declaration: 0, configuration: { message: { value: ['x'] }, severity: { value: [0] } } }]
  addOk('boundary: 64 declarations', v)
}
{
  const v = clone(prox)
  v.graph.events = [
    { id: 'atrium/enter' }, { id: 'atrium/exit' },
    ...Array.from({ length: 14 }, (_, i) => ({ id: `toolkit/e${i}` })),
  ]
  addOk('boundary: 16 declared events', v)
}
{
  const v = clone(animPlay); v.graph.variables = Array.from({ length: 33 }, () => ({ type: 2, value: [1] }))
  addBad('33 variables', 'behavior-size', v)
}
{
  // The forbidden-key walk reaches inside a variable's value too.
  const v = clone(animPlay)
  v.graph.variables = [{ type: 2, value: [1], ['__proto__']: { x: 1 } }]
  addBad('a __proto__ key inside a variable\'s value', 'behavior-type', v)
}
{
  const v = clone(prox); v.graph.events = [{ id: 'a'.repeat(65) }, { id: 'atrium/exit' }]
  addBad('an event id of 65 characters', 'behavior-event', v)
}
{
  const v = clone(prox); v.graph.events = [{ id: 'has space' }, { id: 'atrium/exit' }]
  addBad('an event id with a space', 'behavior-event', v)
}
{
  // A custom (non-Atrium) event id is allowed (G1: only `atrium/` is reserved).
  const v = clone(prox); v.graph.events = [{ id: 'atrium/enter' }, { id: 'atrium/exit' }, { id: 'toolkit/step' }]
  addOk('a custom event id outside the atrium/ prefix', v)
}
{
  // G1 — an event/send may not target an atrium/* event.
  const v = clone(animPlay)
  v.graph = {
    types: [{ signature: 'bool' }, { signature: 'int' }, { signature: 'float' }, { signature: 'ref' }],
    declarations: [{ op: 'event/send' }],
    nodes: [{ declaration: 0, configuration: { event: { value: [0] } } }],
    events: [{ id: 'atrium/enter' }],
  }
  addBad('an event/send that targets atrium/enter', 'behavior-event', v)
}
// ---------------------------------------------------------------------------
// R2 / R-L1 (a) — one event-entry rule and one variable-entry rule, in BOTH
// copies (round-2 revision §2). An event entry's keys are `id` (required) and
// `values` (optional), and nothing else; an `atrium/*` entry is exactly
// `{ id }`. A variable entry's keys are `type` (required) and `value`
// (optional), and nothing else. The Khronos graphs name their events and
// variables, but a label never runs: the importer drops `name` and the rule
// refuses it.
// ---------------------------------------------------------------------------
{
  const v = clone(prox)
  v.graph.events = [
    { id: 'atrium/enter' }, { id: 'atrium/exit' },
    { id: 'toolkit/step', values: { a: { type: 2, value: [1] } } },
  ]
  addOk('R2: a custom event entry that carries values is accepted', v)
}
{
  const v = clone(prox)
  v.graph.events = [
    { id: 'atrium/enter' }, { id: 'atrium/exit' },
    { id: 'toolkit/step', name: 'toolkit/step' },
  ]
  addBad('R2/R-L1: a custom event entry that carries name', 'behavior-event', v)
}
{
  const v = clone(prox)
  v.graph.events = [
    { id: 'atrium/enter' }, { id: 'atrium/exit' },
    { id: 'toolkit/step', extras: { x: 1 } },
  ]
  addBad('R2: a custom event entry with an extras key', 'behavior-event', v)
}
{
  const v = clone(interval)
  v.graph.events = [{ id: 'atrium/interval', values: { a: { type: 2, value: [1] } } }]
  addBad('R2: an atrium/interval entry that carries values', 'behavior-event', v)
}
{
  const v = clone(animPlay)
  v.graph.variables = [{ type: 2, value: [1], name: 'a test description' }]
  addBad('R-L1: a variable entry that carries name', 'behavior-size', v)
}
{
  // R-L1 (a) — `value` is optional: `type` alone is accepted when the
  // validator accepts it (it does: `variable`'s schema requires only `type`).
  const v = clone(animPlay)
  v.graph.variables = [{ type: 2 }]
  addOk('R-L1: a variable entry with type only is accepted', v)
}
{
  // R3 — an event/send whose `event` configuration is `{ value: [null] }`. The
  // rule refuses and checks nothing (the literal is not an integer), so the
  // verdict is the VALIDATOR's — and both copies must return the same code.
  const v = clone(animPlay)
  v.graph = {
    types: [{ signature: 'bool' }, { signature: 'int' }, { signature: 'float' }, { signature: 'ref' }],
    declarations: [{ op: 'event/send' }],
    nodes: [{ declaration: 0, configuration: { event: { value: [null] } } }],
    events: [{ id: 'toolkit/step' }],
  }
  addBad('R3: an event/send whose event literal is null (left to the validator, both copies)',
    'behavior-graph', v)
}
// ---------------------------------------------------------------------------
// R9 / R-L3 (a) — every stored graph string has a bound and a character set
// (round-3 revision §2). Identifiers (the socket maps' keys and a
// `{ node, socket }` reference's name) are 1–64 characters of `[A-Za-z0-9_]`;
// a pointer is 1–256 characters of the pointer set; every other string LITERAL
// is prose — at most 256 characters, no control character but `\n` and `\t`,
// no U+2028/U+2029. Each boundary below is paired with the case one past it, and
// the prose ones carry multi-byte text.
// ---------------------------------------------------------------------------

/** A `debug/log` node appended to a copy of `value`, carrying `message` as its literal. */
function withLogLiteral(value, message) {
  const v = clone(value)
  v.graph.declarations.push({ op: 'debug/log' })
  v.graph.nodes.push({
    declaration: v.graph.declarations.length - 1,
    configuration: { message: { value: [message] }, severity: { value: [0] } },
  })
  return v
}

{
  // The identifier boundary, at exactly 64 characters. A declared event's
  // `values` is a socket map the validator does not bound, so the boundary is
  // reachable through a graph that still validates.
  const v = clone(prox)
  v.graph.events = [
    { id: 'atrium/enter' }, { id: 'atrium/exit' },
    { id: 'toolkit/step', values: { ['a'.repeat(64)]: { type: 2, value: [1] } } },
  ]
  addOk('R9: a socket-map key of exactly 64 characters', v)
}
{
  const v = clone(prox)
  v.graph.events = [
    { id: 'atrium/enter' }, { id: 'atrium/exit' },
    { id: 'toolkit/step', values: { ['a'.repeat(65)]: { type: 2, value: [1] } } },
  ]
  addBad('R9: a socket-map key of 65 characters', 'behavior-type', v)
}
{
  // The outside review's S1 case, exactly: a node `values` key of 1,000 `Z`s.
  // The bogus key rides BESIDE the two the declaration really has, so the only
  // rule that can refuse it is the string rule — the code proves which one did.
  const v = clone(animPlay)
  v.graph.nodes[1].values = {
    animation: { type: 3, value: ['/animations/0'] },
    speed: { type: 2, value: [1] },
    ['Z'.repeat(1000)]: { type: 1, value: [0] },
  }
  addBad('R9: a node `values` key of 1,000 Zs', 'behavior-type', v)
}
{
  // S1's other case: a key with a C0 control character (and an HTML tag).
  const v = clone(animPlay)
  v.graph.nodes[1].values = {
    animation: { type: 3, value: ['/animations/0'] },
    speed: { type: 2, value: [1] },
    ['\u0007\n<b>']: { type: 1, value: [0] },
  }
  addBad('R9: a socket-map key with a control character', 'behavior-type', v)
}
{
  // A `{ node, socket }` reference's NAME is an identifier too.
  const v = clone(visHide)
  v.graph.nodes[1].values.n = { node: 0, socket: 'b'.repeat(65) }
  addBad('R9: a `{ node, socket }` name of 65 characters', 'behavior-type', v)
}
{
  // Prose at its boundary: exactly 256 characters, multi-byte...
  addOk('R9: a prose literal of exactly 256 characters, multi-byte', withLogLiteral(animPlay, 'é'.repeat(256)))
}
{
  // ... with a newline and a tab, the two control characters prose may carry...
  addOk('R9: a prose literal with a newline and a tab', withLogLiteral(animPlay, 'line one\ntwo\tthree'))
}
{
  // ... and one character past it is refused.
  addBad('R9: a prose literal of 257 characters', 'behavior-literal', withLogLiteral(animPlay, 'é'.repeat(257)))
}
{
  addBad('R9: a prose literal with a C0 control character', 'behavior-literal', withLogLiteral(animPlay, '\u0007\n<b>'))
}
{
  addBad('R9: a prose literal with U+2028', 'behavior-literal', withLogLiteral(animPlay, 'a\u2028b'))
}
{
  // A variable's initial value is a string literal too.
  const v = clone(animPlay)
  v.graph.variables = [{ type: 3, value: ['é'.repeat(257)] }]
  addBad('R9: a variable value literal of 257 characters', 'behavior-literal', v)
}
{
  // A pointer at its boundary, outside G-L4's families (stored and inert)...
  const v = clone(visHide)
  const head = '/materials/0/'
  v.graph.nodes[1].configuration.pointer = { value: [head + 'a'.repeat(256 - head.length)] }
  addOk('R9: a pointer of exactly 256 characters outside the families', v)
}
{
  const v = clone(visHide)
  const head = '/materials/0/'
  v.graph.nodes[1].configuration.pointer = { value: [head + 'a'.repeat(257 - head.length)] }
  addBad('R9: a pointer of 257 characters', 'behavior-pointer', v)
}
{
  const v = clone(visHide)
  v.graph.nodes[1].configuration.pointer = { value: ['/materials/0/not a pointer'] }
  addBad('R9: a pointer with a character outside the pointer set', 'behavior-pointer', v)
}
// ---------------------------------------------------------------------------
// R23 / the outside review's S1 — a declaration's two socket maps are socket
// maps too (round-4 revision §2). Every key of `inputValueSockets` and
// `outputValueSockets` is an identifier (1-64 of `[A-Za-z0-9_]`), the same rule
// and the same reason code the node maps use. R9's walk covered the node maps,
// the pointer and a declared event's `values`, but not these two, so an
// extension declaration's key of 65 characters (or 1,000, or `"a\n<b>"`) was
// stored by both copies.
//
// The declaration is an EXTENSION one (`flow/sequence` + `EXT_probe`, stored
// and inert): a CORE declaration's socket maps are the validator's own schema,
// so a stray key there is refused by the validator rather than by this rule.
// Each map is carried at the boundary (a 64-character key accepted), one past
// it (65 refused), with punctuation refused, and with a C0 control character and
// with `\n<b>` refused.
// ---------------------------------------------------------------------------

/** A copy of `value` with an extension declaration whose `which` map is `keys`. */
function withDeclarationMap(value, which, keys) {
  const v = clone(value)
  const decl = { op: 'flow/sequence', extension: 'EXT_probe' }
  decl[which] = keys
  v.graph.declarations.push(decl)
  return v
}

{
  // An ordinary extension declaration that carries BOTH maps, every key a legal
  // identifier: accepted by the rule and by the validator.
  const v = clone(animPlay)
  v.graph.declarations.push({
    op: 'flow/sequence', extension: 'EXT_probe',
    inputValueSockets: { a: { type: 1 } }, outputValueSockets: { result: { type: 2 } },
  })
  addOk('R23: an ordinary extension declaration with both socket maps', v)
}
{
  addOk('R23: an inputValueSockets key of exactly 64 characters',
    withDeclarationMap(animPlay, 'inputValueSockets', { ['a'.repeat(64)]: { type: 1 } }))
}
{
  addBad('R23: an inputValueSockets key of 65 characters', 'behavior-type',
    withDeclarationMap(animPlay, 'inputValueSockets', { ['a'.repeat(65)]: { type: 1 } }))
}
{
  addBad('R23: an inputValueSockets key with punctuation', 'behavior-type',
    withDeclarationMap(animPlay, 'inputValueSockets', { 'a-b': { type: 1 } }))
}
{
  addBad('R23: an inputValueSockets key with a control character', 'behavior-type',
    withDeclarationMap(animPlay, 'inputValueSockets', { ['\u0007']: { type: 1 } }))
}
{
  addBad('R23: an inputValueSockets key of `\\n<b>`', 'behavior-type',
    withDeclarationMap(animPlay, 'inputValueSockets', { ['\n<b>']: { type: 1 } }))
}
{
  addOk('R23: an outputValueSockets key of exactly 64 characters',
    withDeclarationMap(animPlay, 'outputValueSockets', { ['b'.repeat(64)]: { type: 2 } }))
}
{
  addBad('R23: an outputValueSockets key of 65 characters', 'behavior-type',
    withDeclarationMap(animPlay, 'outputValueSockets', { ['b'.repeat(65)]: { type: 2 } }))
}
{
  addBad('R23: an outputValueSockets key with punctuation', 'behavior-type',
    withDeclarationMap(animPlay, 'outputValueSockets', { 'a.b': { type: 2 } }))
}
{
  addBad('R23: an outputValueSockets key with a control character', 'behavior-type',
    withDeclarationMap(animPlay, 'outputValueSockets', { ['\u0007']: { type: 2 } }))
}
{
  addBad('R23: an outputValueSockets key of `\\n<b>`', 'behavior-type',
    withDeclarationMap(animPlay, 'outputValueSockets', { ['\n<b>']: { type: 2 } }))
}

{
  // G-L3 (a) — a BARE unknown core op is refused, by the VALIDATOR (the rule
  // stores it): "the validator is the gate, not the loader".
  const v = clone(animPlay)
  v.graph.declarations[0] = { op: 'atrium/notreal' }
  v.graph.nodes[0].declaration = 0
  addBad('a bare unknown core op (the validator refuses it)', 'behavior-graph', v)
}
{
  const v = clone(animPlay); v.graph.declarations[0] = { op: 'x'.repeat(65) }
  addBad('an op of 65 characters', 'behavior-op', v)
}
{
  const v = clone(animPlay); v.graph.declarations[0] = { op: 'flow/sequence', extension: 'E'.repeat(65) }
  addBad('an extension of 65 characters', 'behavior-op', v)
}
{
  const v = clone(animPlay); v.graph.variables = []
  addBad('variables: []', 'behavior-size', v)
}
{
  const v = clone(animPlay); v.graph.events = []
  addBad('events: []', 'behavior-size', v)
}
{
  const v = clone(animPlay)
  v.graph.nodes = Array.from({ length: 257 }, () => ({ declaration: 0 }))
  addBad('257 graph nodes', 'behavior-size', v)
}
{
  const v = clone(animPlay)
  v.graph.declarations = Array.from({ length: 65 }, (_, i) => ({ op: 'debug/log', extension: `EXT_${i}` }))
  addBad('65 declarations', 'behavior-size', v)
}
{
  const v = clone(animPlay)
  v.graph.types = Array.from({ length: 17 }, () => ({ signature: 'float' }))
  addBad('17 types', 'behavior-size', v)
}
{
  const v = clone(prox)
  v.graph.events = Array.from({ length: 17 }, (_, i) => ({ id: i === 0 ? 'atrium/enter' : `atrium/e${i}` }))
  addBad('17 declared events', 'behavior-size', v)
}
{
  const v = clone(animPlay)
  v.nodeMap = [OWN, ...Array.from({ length: 16 }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`)]
  addBad('nodeMap 17', 'behavior-map', v)
}
{
  const v = clone(animPlay); v.nodeMap = []
  addBad('nodeMap empty', 'behavior-map', v)
}
{
  const v = clone(animPlay)
  v.nodeMap = [TGT, OWN]
  addBad('nodeMap[0] is not the own id', 'behavior-map', v)
}
{
  const v = clone(animPlay); v.nodeMap = [OWN, OWN]
  addBad('nodeMap repeats an id', 'behavior-map', v)
}
{
  const v = clone(animPlay)
  v.targets = Array.from({ length: 17 }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`)
  addBad('targets 17', 'behavior-map', v)
}
{
  const v = clone(animPlay); v.targets = [TGT, TGT]
  addBad('targets repeats an id', 'behavior-map', v)
}
{
  const v = clone(animPlay); v.targets = ['not-a-uuid']
  addBad('targets entry is not an object id', 'behavior-map', v)
}
{
  const v = clone(animPlay)
  v.animations = Array.from({ length: 9 }, () => ({ object: TGT, clip: 'Idle', loop: true }))
  addBad('animations 9', 'behavior-animations', v)
}
{
  const v = clone(animPlay); v.animations = []
  addBad('an animation op with an empty table', 'behavior-animations', v)
}
{
  const v = clone(animPlay); v.animations[0].clip = 'c'.repeat(301)
  addBad('clip 301 characters', 'behavior-animations', v)
}
{
  const v = clone(animPlay); v.animations[0].loop = 'yes'
  addBad('animations loop is not a boolean', 'behavior-animations', v)
}
{
  const v = clone(prox); v.proximity.radius = 0.49
  addBad('radius 0.49', 'behavior-proximity', v)
}
{
  const v = clone(prox); v.proximity.radius = 50.1
  addBad('radius 50.1', 'behavior-proximity', v)
}
{
  const v = clone(prox); delete v.proximity
  addBad('atrium/enter declared without proximity', 'behavior-proximity', v)
}
{
  const v = clone(animPlay); v.proximity = { radius: 3 }
  addBad('proximity without an atrium/enter event', 'behavior-proximity', v)
}
{
  const v = clone(interval); v.interval.seconds = 0
  addBad('interval seconds 0', 'behavior-interval', v)
}
{
  const v = clone(interval); v.interval.seconds = 3601
  addBad('interval seconds 3601', 'behavior-interval', v)
}
{
  const v = clone(interval); delete v.interval
  addBad('atrium/interval declared without interval', 'behavior-interval', v)
}
{
  const v = clone(animPlay); v.interval = { seconds: 30 }
  addBad('interval without an atrium/interval event', 'behavior-interval', v)
}
{
  const v = clone(animPlay); v.graph.nodes[1].values.speed = { type: 2, value: [0.09] }
  addBad('speed 0.09', 'behavior-literal', v)
}
{
  const v = clone(animPlay); v.graph.nodes[1].values.speed = { type: 2, value: [10.1] }
  addBad('speed 10.1', 'behavior-literal', v)
}
{
  const v = clone(animPlay)
  v.graph.nodes[1].values.animation = { type: 3, value: ['/animations/1'] }
  addBad('an animation index past the table', 'behavior-literal', v)
}
{
  const v = clone(animPlay)
  v.graph.nodes[1].values.animation = { node: 0, socket: 'value' }
  addBad('an animation reference that is not a literal', 'behavior-literal', v)
}
{
  // MOVED (4d): 4b-2 refused every `{…}` spelling; 4d accepts a LITERAL ref that
  // is exactly `/nodes/<i>` within `nodeMap`.
  const v = clone(visHide)
  v.graph.nodes[1].configuration.pointer = { value: ['/nodes/{r}/extensions/KHR_node_visibility/visible'] }
  delete v.graph.nodes[1].values.n
  v.graph.nodes[1].values.r = { type: 3, value: ['/nodes/1'] }
  addOk('moved: a {r} ref literal "/nodes/1" is accepted (4b-2 refused every {…} spelling)', v)
}
{
  // A literal ref that is NOT `/nodes/<i>` is refused (behavior-pointer).
  const v = clone(visHide)
  v.graph.nodes[1].configuration.pointer = { value: ['/nodes/{r}/extensions/KHR_node_visibility/visible'] }
  delete v.graph.nodes[1].values.n
  v.graph.nodes[1].values.r = { type: 3, value: ['/nodes/1/translation'] }
  addBad('a {r} ref literal that is not "/nodes/<i>"', 'behavior-pointer', v)
}
{
  // G1 — a `{r}` ref `/nodes/16` with a 16-entry nodeMap: out of bound.
  const v = clone(visHide)
  v.nodeMap = [OWN, ...Array.from({ length: 15 }, (_, i) => `${String(i + 20).padStart(8, '0')}-0000-4000-8000-000000000000`)]
  v.targets = []
  v.graph.nodes[1].configuration.pointer = { value: ['/nodes/{r}/extensions/KHR_node_visibility/visible'] }
  delete v.graph.nodes[1].values.n
  v.graph.nodes[1].values.r = { type: 3, value: ['/nodes/16'] }
  addBad('a {r} ref "/nodes/16" with a 16-entry nodeMap', 'behavior-pointer', v)
}
{
  // MOVED (4d): a WIRED index is allowed (the registry bounds it at run time).
  const v = clone(visHide)
  v.graph.types = [{ signature: 'bool' }, { signature: 'int' }, { signature: 'float' }, { signature: 'ref' }]
  v.graph.declarations = [{ op: 'event/onStart' }, { op: 'math/add' }, { op: 'pointer/set' }]
  v.graph.nodes = [
    { declaration: 0, flows: { out: { node: 2, socket: 'in' } } },
    { declaration: 1, values: { a: { type: 1, value: [0] }, b: { type: 1, value: [1] } } },
    {
      declaration: 2,
      configuration: { pointer: { value: ['/nodes/[n]/extensions/KHR_node_visibility/visible'] }, type: { value: [0] } },
      values: { n: { node: 1, socket: 'value' }, value: { type: 0, value: [false] } },
    },
  ]
  addOk('moved: a wired [n] index is accepted (the registry bounds it at run time)', v)
}
{
  const v = clone(visHide)
  v.graph.nodes[1].values.n = { type: 1, value: [2] }
  addBad('a pointer index at nodeMap.length', 'behavior-pointer', v)
}
{
  // MOVED (4d): `/nodes/<i>/matrix` is one of G-L4's read-only families now.
  const v = clone(visHide)
  v.graph.types = [{ signature: 'bool' }, { signature: 'int' }, { signature: 'float' }, { signature: 'ref' }, { signature: 'float4x4' }]
  v.graph.nodes[1].configuration.pointer = { value: ['/nodes/[n]/matrix'] }
  v.graph.nodes[1].configuration.type = { value: [4] }
  v.graph.nodes[1].values.value = { type: 4, value: Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? 1 : 0)) }
  addOk('moved: /nodes/<i>/matrix is a read-only family (G-L4)', v)
}
{
  // A pointer OUTSIDE the families is not checked here (G-L3 (a): inert).
  const v = clone(visHide)
  v.graph.nodes[1].configuration.pointer = { value: ['/materials/0/pbrMetallicRoughness/baseColorFactor'] }
  addOk('a pointer outside G-L4\'s families is stored and inert', v)
}
{
  // MOVED (4d): the four op-name refusals are stored and inert now, but this
  // one is refused for a NEW reason — a bare `event/onSelect` is the exception.
  const v = clone(visHide)
  v.graph.declarations[0] = { op: 'flow/while' }
  v.graph.nodes[0] = {
    declaration: 0,
    values: { condition: { type: 0, value: [false] } },
    flows: { completed: { node: 1, socket: 'in' } },
  }
  addOk('moved: flow/while is executable (G-L2 (a))', v)
}
{
  const v = clone(animPlay)
  v.graph.declarations[0] = { op: 'event/onStart' }
  v.graph.nodes[0].declaration = 0
  addOk('moved: event/onStart is executable (G-L2 (a))', v)
}
{
  const v = clone(animPlay)
  v.graph.declarations[0] = { op: 'event/onTick' }
  v.graph.nodes[0].declaration = 0
  addOk('moved: event/onTick is executable (G-L2 (a))', v)
}
{
  const v = clone(visHide)
  v.graph.declarations[0] = { op: 'flow/setDelay' }
  v.graph.nodes[0] = {
    declaration: 0,
    values: { duration: { type: 2, value: [1] } },
    flows: { out: { node: 1, socket: 'in' } },
  }
  addOk('moved: flow/setDelay is executable (G-L2 (a))', v)
}
{
  const v = clone(visHide)
  v.graph.types = [{ signature: 'bool' }, { signature: 'int' }, { signature: 'float' }, { signature: 'ref' }, { signature: 'float3' }, { signature: 'float2' }]
  v.graph.declarations[0] = { op: 'pointer/interpolate' }
  v.graph.nodes[0] = {
    declaration: 0,
    configuration: { pointer: { value: ['/nodes/1/translation'] }, type: { value: [4] } },
    values: {
      value: { type: 4, value: [1, 0, 0] },
      duration: { type: 2, value: [1] },
      p1: { type: 5, value: [0, 0] },
      p2: { type: 5, value: [1, 1] },
    },
    flows: { done: { node: 1, socket: 'in' } },
  }
  addOk('moved: pointer/interpolate is executable (G-L2 (a))', v)
}
{
  // G1 / P19 — an allowlisted op name with ANY other extension is not
  // executable: it is stored, renamed in the loaded copy, and inert.
  const v = clone(animPlay)
  v.graph.declarations[0] = { op: 'flow/sequence', extension: 'EXT_probe' }
  v.graph.nodes[0].declaration = 0
  addOk('flow/sequence with extension EXT_probe is stored as unsupported', v)
}
{
  // ... and a node 4d RUNS may not read a value from it (P9).
  const v = clone(animPlay)
  v.graph.types = [{ signature: 'bool' }, { signature: 'int' }, { signature: 'float' }, { signature: 'float3' }, { signature: 'ref' }]
  v.graph.declarations = [
    { op: 'flow/sequence', extension: 'EXT_probe' },
    { op: 'math/combine3' },
    { op: 'pointer/set' },
  ]
  v.graph.nodes = [
    { declaration: 0 },
    { declaration: 1, values: { a: { node: 0, socket: 'value' }, b: { type: 2, value: [0] }, c: { type: 2, value: [0] } } },
    {
      declaration: 2,
      configuration: { pointer: { value: ['/nodes/0/translation'] }, type: { value: [3] } },
      values: { n: { type: 1, value: [0] }, value: { node: 1, socket: 'value' } },
    },
  ]
  addBad('a supported node reading the value of an unsupported extension op', 'behavior-op', v)
}
{
  // G1 — event/onSelect is the ONE exception to "stored and inert": it must be
  // exactly `{ op, extension: KHR_node_selectability }`.
  const v = clone(visHide)
  v.graph.declarations[0] = { op: 'event/onSelect', extension: 'EXT_probe' }
  addBad('event/onSelect with extension EXT_probe', 'behavior-op', v)
}
{
  const v = clone(animPlay)
  v.graph.declarations[0] = { op: 'event/onSelect' }
  addBad('a bare event/onSelect, without its extension', 'behavior-op', v)
}
{
  const v = clone(animPlay)
  v.graph.nodes[0].configuration.nodeIndex = { type: 1, value: [1] }
  addBad('event/onSelect configured on another node index', 'behavior-op', v)
}
{
  const v = clone(animPlay)
  v.graph.declarations = [{ op: 'debug/log' }, { op: 'debug/log' }]
  addBad('two declarations of one (op, extension)', 'behavior-op', v)
}
{
  const v = clone(prox); v.graph.events[0] = { id: 'atrium/hover' }
  addBad('an event id outside the three', 'behavior-event', v)
}
{
  const v = clone(prox); v.graph.events[0] = { id: 'atrium/enter', values: { a: 1 } }
  addBad('an event entry that carries values', 'behavior-event', v)
}
{
  // A graph that passes every F1 rule and is refused by the validator: F1 does
  // not police `node.declaration` indices, the validator does. This is the
  // vector that pins "the validator is the gate, not the loader".
  const v = clone(animPlay)
  v.graph.nodes[1].declaration = 99
  addBad('a node whose declaration index is out of range', 'behavior-graph', v)
}
{
  // The back-edge case, with allowed ops only: a flow from a later node to an
  // earlier one. It passes every F1 rule and is refused by the validator with
  // "output flow must point to a later node". This replaces r1's
  // sequence -> sequence case (flow/sequence is not in F-L4).
  const v = clone(visHide)
  v.graph.declarations = [{ op: 'debug/log' }]
  const logNode = (flows) => ({
    declaration: 0,
    configuration: { message: { value: ['hi'] }, severity: { value: [0] } },
    ...(flows ? { flows } : {}),
  })
  v.graph.nodes = [logNode({ out: to(1) }), logNode({ out: to(2) }), logNode({ out: to(1) })]
  addBad('a back edge (a flow to an earlier node)', 'behavior-graph', v)
}
{
  const v = clone(animPlay); v.graph = 'not an object'
  addBad('the graph is not an object', 'behavior-graph', v)
}
{
  const v = clone(animPlay); v.template = { id: 'no-such-template', params: { target: TGT } }
  addBad('an unknown template id', 'behavior-template', v)
}
{
  const v = clone(animPlay); v.template.params = { target: TGT, bogus: 1 }
  addBad('template params with an extra key', 'behavior-template', v)
}
{
  const v = clone(animPlay); v.template.params = { target: 'not-a-uuid', action: 'play', clip: 'Idle', loop: true }
  addBad('a template target that is not an object id', 'behavior-template', v)
}
{
  const v = clone(animPlay); v.template.params = { target: TGT, action: 'dance', clip: 'Idle', loop: true }
  addBad('a template action outside its enum', 'behavior-template', v)
}
{
  const v = clone(interval); v.template.params = { target: TGT, clip: 'Idle', loop: true, seconds: 1.5 }
  addBad('template params seconds that are not an integer', 'behavior-template', v)
}
{
  const v = clone(animPlay); v.interval = undefined
  void v
}
// The depth vector: three levels of nesting inside a literal's value array.
{
  const v = clone(animPlay)
  v.graph.nodes[1].values.n = { type: 1, value: [{ x: { y: 1 } }] }
  addBad('a value nested past depth 8', 'behavior-type', v)
}

// --- the __proto__ vector ----------------------------------------------------
// A computed key in an object literal creates an OWN property named __proto__
// (a plain `__proto__:` literal would set the prototype), and JSON.stringify
// emits own enumerable keys, so this vector round-trips through the fixture.
{
  const v = clone(animPlay)
  v.template.params = { ['__proto__']: { x: 1 }, target: TGT, action: 'play', clip: 'Idle', loop: true }
  addBad('a __proto__ key inside template.params', 'behavior-type', v)
}

// ---------------------------------------------------------------------------
// scripting-4c AC2 — listensForSelect
//
// The rule is a pure read of the STORED leaf (4b-2 P10): `enabled === true` and
// a graph node whose declaration's op is `event/onSelect`. Total: it answers
// `false` for anything malformed, and never throws.
// ---------------------------------------------------------------------------
const listenVectors = []
const addListen = (name, value, expected) => listenVectors.push({ name, value, expected })

addListen('template: select-visibility', visHide, true)
addListen('template: select-visibility, toggle', visToggle, true)
addListen('template: select-animation', animPlay, true)
addListen('template: select-light', light, true)
addListen('template: proximity-animation', prox, false)
addListen('template: interval-animation', interval, false)
addListen('a disabled select behaviour', { ...clone(visHide), enabled: false }, false)
{
  // An `event/onSelect` DECLARATION no node indexes: the declaration is there,
  // but no graph node uses it.
  const v = clone(animPlay)
  v.graph.declarations = [
    { op: 'event/onSelect', extension: 'KHR_node_selectability' },
    { op: 'debug/log' },
  ]
  v.graph.nodes = [{ declaration: 1, configuration: { message: { value: ['hi'] }, severity: { value: [0] } } }]
  addListen('a declaration with no node using it', v, false)
}
addListen('null', null, false)
addListen('a string', 'select-visibility', false)
addListen('an array', [], false)
{
  // G1 — an event/onSelect with a different extension is not the one that runs,
  // so a click on it is not something this world listens for.
  const v = clone(visHide)
  v.graph.declarations[0] = { op: 'event/onSelect', extension: 'EXT_probe' }
  addListen('event/onSelect with extension EXT_probe', v, false)
}
addListen('a graph with no nodes', { ...clone(visHide), graph: { ...clone(visHide.graph), nodes: [] } }, false)
addListen('no graph at all', { kind: 'graph', origin: 'local', enabled: true }, false)
addListen('an undefined value', undefined, false)

// ---------------------------------------------------------------------------
// scripting-4c AC2 — withinActivateDistance (AC-L2: one fixed 10 m, INCLUSIVE)
// ---------------------------------------------------------------------------
export const distanceVectors = []
const addDistance = (name, a, b, expected) => distanceVectors.push({ name, a, b, expected })

addDistance('9.999 m apart', [0, 0, 0], [9.999, 0, 0], true)
addDistance('exactly 10 m apart', [0, 0, 0], [10, 0, 0], true)
addDistance('10 m apart on the diagonal', [1, 2, 3], [1, 2, 13], true)
addDistance('10.000001 m apart', [0, 0, 0], [10.000001, 0, 0], false)
addDistance('11 m apart', [0, 0, 0], [11, 0, 0], false)
addDistance('the same point', [3, 1, -6], [3, 1, -6], true)
addDistance('a missing first point', null, [0, 0, 0], false)
addDistance('a missing second point', [0, 0, 0], undefined, false)
// W5 (Rev 2) — the `NaN` and `Infinity` vectors USED to be here, built as
// `[NaN, 0, 0]` and `[Infinity, 0, 0]`. `JSON.stringify` writes both as `null`,
// so the fixture proved nothing about them. They are now DIRECT tests in both
// packages (behavior-activate.test.js and behavior-leaf.test.js), and the
// generator refuses to write any distance vector whose points do not survive the
// round trip (`checkJsonRoundTrip` below).
addDistance('a non-number', [0, 0, 0], ['10', 0, 0], false)
addDistance('two numbers, not three', [0, 0], [0, 0, 0], false)
addDistance('four numbers, not three', [0, 0, 0, 0], [0, 0, 0], false)
addDistance('a vector of strings', ['0', '0', '0'], [0, 0, 0], false)

// ---------------------------------------------------------------------------
// halos-2 R24 — withinActivateReach (reach by apparent size, capped)
// ---------------------------------------------------------------------------
export const reachVectors = []
const addReach = (name, avatar, origin, box, expected) => reachVectors.push({ name, avatar, origin, box, expected })
const cube = (c, half) => ({ min: c.map((v) => v - half), max: c.map((v) => v + half) })
// a small object keeps today's 10 m, from its origin
addReach('a small object at 9.9 m', [0, 0, 0], [9.9, 0, 0], cube([9.9, 0, 0], 0.1), true)
addReach('a small object at 10.1 m', [0, 0, 0], [10.1, 0, 0], cube([10.1, 0, 0], 0.1), false)
addReach('no stored geometry: today\'s rule at 10 m', [0, 0, 0], [10, 0, 0], null, true)
addReach('no stored geometry: today\'s rule at 10.5 m', [0, 0, 0], [10.5, 0, 0], null, false)
// radius 5 m (a cube of half-side 5/sqrt(3)) reaches 50 m from its centre
addReach('a 5 m-radius object at 49 m', [0, 0, 0], [49, 0, 0], cube([49, 0, 0], 5 / Math.sqrt(3)), true)
addReach('a 5 m-radius object at 51 m', [0, 0, 0], [51, 0, 0], cube([51, 0, 0], 5 / Math.sqrt(3)), false)
// the cap: radius 50 m would reach 500 m, capped at 100 m
addReach('a huge object at 99 m (the cap)', [0, 0, 0], [99, 0, 0], cube([99, 0, 0], 50 / Math.sqrt(3)), true)
addReach('a huge object at 101 m (past the cap)', [0, 0, 0], [101, 0, 0], cube([101, 0, 0], 50 / Math.sqrt(3)), false)
// the origin far from the geometry: either measure is enough
addReach('origin within 10 m, geometry far', [0, 0, 0], [5, 0, 0], cube([30, 0, 0], 0.1), true)
addReach('a malformed box: today\'s rule', [0, 0, 0], [12, 0, 0], { min: [0, 0], max: [1, 1, 1] }, false)
addReach('an inverted box: today\'s rule', [0, 0, 0], [12, 0, 0], { min: [1, 1, 1], max: [0, 0, 0] }, false)
addReach('a missing avatar', null, [1, 0, 0], cube([1, 0, 0], 1), false)

const fixture = {
  description:
    'F1 vectors for extras.atrium.behavior (scripting-4b-2). Read by the client copy ' +
    '(packages/behaviors/src/behavior-spec.js) and by the server copy ' +
    '(packages/server/src/send-policy.js), so the two cannot drift. `ownId` is the ' +
    'behaviour node\'s own object id; every accepted value must pass the rule AND ' +
    'validateInteractivityGraph, and every refused value must return the named code. ' +
    'scripting-4d round-2 R2 and R-L1 (a) add one event-entry rule (keys are `id` and ' +
    'optional `values`; an `atrium/*` entry is exactly `{ id }`) and one variable-entry ' +
    'rule (keys are `type` and optional `value`), and R3 pins `event/send`\'s target ' +
    'check to the same predicate in both copies. ' +
    'scripting-4c AC2 adds `listensForSelect` (a stored leaf, and whether a click on ' +
    'it is something this world listens for) and `withinActivateDistance` (the 10 m ' +
    'rule); both copies of each rule read these two arrays. scripting-4d round-3 R9 / ' +
    'R-L3 (a) adds the string policy: an identifier (a socket map\'s key, or a ' +
    '`{ node, socket }` reference\'s name) is 1-64 characters of [A-Za-z0-9_], a ' +
    'pointer is 1-256 characters of the pointer set, and every other string literal ' +
    'is prose of at most 256 characters with no control character but \\n and \\t and ' +
    'no U+2028/U+2029. scripting-4d round-4 R23 adds the two declaration socket maps ' +
    '(`inputValueSockets` and `outputValueSockets`) to that identifier rule: every key of ' +
    'both maps is 1-64 characters of [A-Za-z0-9_], in both copies. halos-2 R24 adds ' +
    '`activateReach` (`withinActivateReach`: reach by apparent size, capped at 100 m).',
  ownId: OWN,
  targetId: TGT,
  accepted,
  refused,
  listensForSelect: listenVectors,
  withinActivateDistance: distanceVectors,
  activateReach: reachVectors,
}

// ---------------------------------------------------------------------------
// W5 (Rev 2) — a distance vector whose points do not survive JSON
//
// `JSON.stringify` turns `NaN` and `+/-Infinity` into `null`, so a vector built
// from one is written as `null,null,null` and proves nothing about the rule.
// Before writing, the generator checks every distance vector's points against
// their JSON round trip, and REFUSES to write (exit 1) naming the first vector
// that does not survive. The two vectors this exists for (`NaN`, `Infinity`) are
// covered by direct tests in both packages instead.
// ---------------------------------------------------------------------------

/** Structural equality for a point: arrays of primitives, or the same value. */
function samePoint(a, b) {
  if (a === b) return true
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  return a.every((value, index) => value === b[index])
}

/**
 * The name of the first distance vector whose `a` or `b` does not deep-equal its
 * `JSON.parse(JSON.stringify(...))`, or `null` when every vector survives.
 *
 * @param {Array<{name: string, a: *, b: *}>} vectors
 * @returns {string|null}
 */
export function checkJsonRoundTrip(vectors) {
  const roundTrip = (value) => {
    const text = JSON.stringify(value)
    return text === undefined ? undefined : JSON.parse(text)
  }
  for (const vector of vectors) {
    for (const key of ['a', 'b']) {
      if (!samePoint(vector[key], roundTrip(vector[key]))) return vector.name
    }
  }
  return null
}

/** The file the generator writes when it is run on its own. */
export const FIXTURE_PATH = new URL('../../../tests/fixtures/behavior-vectors.json', import.meta.url)

/** The fixture with `withinActivateDistance` replaced (the injected-vector run). */
export function buildFixture({ distanceVectors: vectors = distanceVectors } = {}) {
  return { ...fixture, withinActivateDistance: vectors }
}

/**
 * Serialize and write. The `__proto__` vector must survive the round trip: the
 * written text carries the key, and JSON.parse reads it back as an own property.
 *
 * @returns {{ok: boolean, reason?: string}}
 */
export function writeFixture(value, outPath = FIXTURE_PATH) {
  const text = JSON.stringify(value, null, 2) + '\n'
  if (!text.includes('"__proto__"')) return { ok: false, reason: 'the __proto__ vector did not serialize' }
  writeFileSync(outPath, text)
  return { ok: true }
}

/**
 * The generator's whole run: self-check every vector, refuse a vector that does
 * not survive JSON (W5), then write.
 *
 * @param {{distanceVectors?: Array<object>, outPath?: URL|string}} [options]
 */
export function main({ distanceVectors: vectors = distanceVectors, outPath = FIXTURE_PATH } = {}) {
  // Self-check: every accepted value must pass F1 and the validator, every
  // refused one must return exactly its named code.
  let bad = 0
  for (const { name, value } of accepted) {
    const problem = behaviorCheck(value, { ownId: OWN }).problem
    if (problem) { console.log(`ACCEPTED but refused (${problem}): ${name}`); bad++ }
    try { validateInteractivityGraph(value.graph) } catch (e) {
      console.log(`ACCEPTED but the validator refused it: ${name} — ${e.message}`); bad++
    }
  }
  for (const { name, code, value } of refused) {
    const problem = behaviorCheck(value, { ownId: OWN }).problem
    if (problem !== code) { console.log(`REFUSED ${name}: expected ${code}, got ${problem}`); bad++ }
  }
  for (const { name, value, expected } of listenVectors) {
    const got = listensForSelect(value)
    if (got !== expected) { console.log(`listensForSelect ${name}: expected ${expected}, got ${got}`); bad++ }
  }
  for (const { name, avatar, origin, box, expected } of reachVectors) {
    const got = withinActivateReach(avatar, origin, box)
    if (got !== expected) { console.log(`withinActivateReach ${name}: expected ${expected}, got ${got}`); bad++ }
  }
  for (const { name, a, b, expected } of vectors) {
    const got = withinActivateDistance(a, b)
    if (got !== expected) { console.log(`withinActivateDistance ${name}: expected ${expected}, got ${got}`); bad++ }
  }
  if (bad > 0) { console.log(`${bad} PROBLEMS — fixture NOT written`); process.exit(1) }

  // W5 — nothing is written while a vector's points do not survive JSON.
  const offender = checkJsonRoundTrip(vectors)
  if (offender) {
    console.log(`REFUSED: the distance vector "${offender}" does not survive JSON ` +
      `(its NaN/Infinity points would be written as null) — fixture NOT written`)
    process.exit(1)
  }

  const written = writeFixture(buildFixture({ distanceVectors: vectors }), outPath)
  if (!written.ok) { console.log(written.reason); process.exit(1) }
  const where = outPath === FIXTURE_PATH ? 'tests/fixtures/behavior-vectors.json' : outPath
  console.log(`wrote ${where}: ${accepted.length} accepted, ${refused.length} refused`)
}

// Only when run as a script: importing this module (the injected-vector test and
// its proof) must not write the fixture.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
