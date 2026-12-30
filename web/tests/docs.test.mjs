import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pages, readDoc } from '../src/lib/docs.ts'
import { renderMarkdown } from '../src/lib/markdown.ts'

test('the Docs directory exposes user guides and the workflow references', () => {
  const files = new Set(pages.map(page => page.file))
  assert.equal(files.size, pages.length)
  assert.equal(new Set(pages.map(page => page.slug)).size, pages.length)
  for (const page of pages) assert.match(readDoc(page), /^# /, page.file)
  for (const file of ['guides/library.md', 'guides/compose.md', 'compose/cli.md', 'compose/review.md', 'compose/protocol.md']) {
    assert.ok(files.has(file), file)
  }
})

test('Markdown links follow the reading page on GitHub Pages and on a root preview', () => {
  const sample = '[CLI](../compose/cli.md#round-trip) [Home](../introduction.md) [Here](#files) [Outside](https://example.org/read)'
  for (const base of ['/Skills/', '/']) {
    const html = renderMarkdown(sample, undefined, 'guides/compose.md', base)
    assert.ok(html.includes('href="' + base + 'docs/compose/cli/#round-trip"'))
    assert.ok(html.includes('href="' + base + 'docs/"'))
    assert.ok(html.includes('href="#files"'))
    assert.ok(html.includes('href="https://example.org/read"'))
    const links = renderMarkdown('[Review](review.md) [Policy](../../CONTRIBUTING.md)', undefined, 'compose/cli.md', base)
    assert.ok(links.includes('href="' + base + 'docs/compose/review/"'))
    assert.match(links, /github\.com\/unraveltao\/Skills\/blob\/(main|[0-9a-f]{40})\/CONTRIBUTING\.md/)
  }
})
