// node src/lib/server/graph.test.js — self-check for note parsing and Supermemory normalisation (run from mycelial-hub/).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseNote, buildVaultGraph, normaliseDocs, smBase } from './graph.js';

// --- parseNote
const p = parseNote('---\ntags: [x]\n---\nSee [[Alpha]], [[Beta|b]], [[Gamma#Intro]], [[Delta#h|d]], ![[pic.png]] and [x](sub/Epsilon.md#top).\n#idea #nested/tag, not a # heading\n```\n[[InCode]] #nope\n```\n`[[Inline]]` [web](https://x.io/a.md)');
assert.deepEqual(p.links.map((l) => l.target), ['Alpha', 'Beta', 'Gamma', 'Delta', 'pic.png', 'sub/Epsilon.md']);
assert.deepEqual(p.tags, ['idea', 'nested/tag']);
assert.deepEqual(parseNote('[[#Only heading]]').links, []);

// --- buildVaultGraph: resolve by basename / relative path, ghosts, tags, attachments skipped
const g = buildVaultGraph({ 'a.md': '[[b]] [[Missing]] [c](dir/c.md) ![[img.png]] #t', 'dir/b.md': '[[A]] [[c|see c]]', 'dir/c.md': '[back](../a.md)' }, 'My Vault');
const ids = new Set(g.nodes.map((n) => n.id));
assert.ok(ids.has('ghost:missing') && ids.has('tag:t') && !ids.has('ghost:img.png'));
const has = (s, t) => g.links.some((l) => l.source === s && l.target === t);
assert.ok(has('note:a.md', 'note:dir/b.md') && has('note:a.md', 'note:dir/c.md') && has('note:dir/b.md', 'note:a.md') && has('note:dir/b.md', 'note:dir/c.md') && has('note:dir/c.md', 'note:a.md'));
assert.equal(g.nodes.find((n) => n.id === 'note:dir/b.md').url, 'obsidian://open?vault=My%20Vault&file=dir%2Fb');

// --- normaliseDocs: defensive, memory→memory via *MemoryId / arrays / records
const s = normaliseDocs([
	{ id: 'd1', title: 'Doc', containerTags: ['uni'], memoryEntries: [{ id: 'm1', content: 'one', isLatest: false }, { id: 'm2', memory: 'two', relation: 'updates', parentMemoryId: 'm1' }] },
	{ id: 'd2', memories: [{ id: 'm3', summary: 'three', relation: 'derives', derivedFromMemoryIds: ['m1', 'm2', 'nope'], spaceContainerTag: 'x' }, { id: 'm4', title: 't4', memoryRelations: { m3: 'extends' } }] },
	{ title: 'no id — skipped' },
	null
]);
const sl = (a, b) => s.links.find((l) => l.source === a && l.target === b);
assert.equal(s.nodes.filter((n) => n.type === 'doc').length, 2);
assert.equal(s.nodes.find((n) => n.id === 'mem:m1').latest, false);
assert.equal(sl('mem:m2', 'mem:m1').kind, 'updates');
assert.equal(sl('mem:m3', 'mem:m2').kind, 'derives');
assert.equal(sl('mem:m4', 'mem:m3').kind, 'extends');
assert.ok(sl('doc:d1', 'tag:uni') && sl('doc:d2', 'tag:x') && sl('doc:d2', 'mem:m4'));
assert.ok(!s.links.some((l) => l.target === 'mem:nope'));
assert.deepEqual(s.relationFields.sort(), ['derivedFromMemoryIds', 'memoryRelations', 'parentMemoryId']);
assert.deepEqual(normaliseDocs(undefined).nodes, []);

// real self-hosted shape: `memory` text, rootMemoryId = itself (no self-loop), empty memoryRelations, flags
const r = normaliseDocs([{ id: 'r1', status: 'failed', containerTags: ['hunter'], memoryEntries: [
	{ id: 'a', memory: 'alpha', isLatest: true, isInference: true, isForgotten: false, rootMemoryId: 'a', parentMemoryId: null, memoryRelations: {}, version: 1 },
	{ id: 'b', memory: 'beta', isForgotten: true, rootMemoryId: 'a', memoryRelations: { a: 'updates' }, version: 2 }
] }]);
const rn = (id) => r.nodes.find((n) => n.id === id);
assert.equal(rn('mem:a').text, 'alpha');
assert.ok(rn('mem:a').inference && !rn('mem:a').forgotten && rn('mem:b').forgotten && rn('doc:r1').failed);
assert.ok(!r.links.some((l) => l.source === l.target));
assert.equal(r.links.find((l) => l.source === 'mem:b' && l.target === 'mem:a').kind, 'updates');

// --- fixture normalises into a sizeable graph
const fx = normaliseDocs(JSON.parse(fs.readFileSync(new URL('../graph/fixture.json', import.meta.url), 'utf8')).documents);
assert.ok(fx.nodes.length > 200 && fx.links.some((l) => l.kind === 'derives'));

assert.equal(smBase('http://h:1/'), 'http://h:1');
console.log('graph ok');
