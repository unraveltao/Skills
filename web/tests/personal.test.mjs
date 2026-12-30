import { test } from 'node:test'
import assert from 'node:assert/strict'
import { repositoryLink,snapshot } from '../src/visual/personal.ts'
import { createWorkflow } from '../src/compose/profiles.ts'

test('GitHub clone and nested URLs resolve to the same owner and repository',()=>{
  for(const url of ['  https://github.com/Org/Skills.git  ','github.com/Org/Skills/',
    'https://www.github.com/Org/Skills/tree/main/skill-name/?tab=readme#install',
    'https://github.com/Org/Skills/blob/main/SKILL.md','https://github.com/Org/Skills?extra=ignored']) {
    assert.deepEqual(repositoryLink(url),{title:'Org/Skills',key:'repo:org/skills',url:'https://github.com/Org/Skills'})
  }
  assert.notEqual(repositoryLink('github.com/a/skills').key,repositoryLink('github.com/b/skills').key)
})
test('Reject ambiguous URLs, invalid destinations, credentials and non-repositories',()=>{
  for(const url of ['github.com/account','https://github.com.evil.test/org/repo','https://user@github.com/org/repo',
    'http://github.com/org/repo','https://github.com/a/%2e%2e','https://github.com/a/..',
    'https://github.com/settings/profile','https://github.com/a/b@c','javascript:alert(1)','github.com/a/abc\\evil',
    'github.com/orgs/some-org/repositories','github.com/org/.git','github.com/a/b\nc','github.com/a/.'])
    assert.throws(()=>repositoryLink(url))
})
test('Saving a template detaches the graph and validates approvals before copying',()=>{
  const original=createWorkflow('ui-design')
  original.revision=5
  const {entry,copy}=snapshot(original,' My design ','local-draft')
  assert.equal(entry.title,'My design')
  assert.equal(entry.key,'template:my design')
  assert.equal(copy.revision,0)
  assert.deepEqual(copy.graph,original.graph)
  assert.notEqual(copy.graph,original.graph)
  assert.equal(original.revision,5)
  assert.throws(()=>snapshot(original,'  ','local-draft'))
  assert.throws(()=>snapshot({...original,approvalPolicy:[]},'Test','local-draft'))
})
