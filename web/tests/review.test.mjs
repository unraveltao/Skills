import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {reviewMarkdown,readReview,attachProposal,correctReview,effectiveRules} from '../src/compose/review.ts'
import {canonical} from '../src/compose/data.ts'

const metadata={locator:'incoming/SKILL.md',version:'v1.0',license:'MIT'}
const original=['---','name: checklist','description: Read the release notes','unrecognized: keep-me','---','',
  '## Review','','Check visible focus.','','Keep manual changes.','','[Follow-up](docs/details.md)',''].join('\r\n')
const proposal=sourceSHA256=>({schema:'unravel-rule-proposal/1',sourceSHA256,author:'Example external AI',
  rules:[{id:'focus',title:'Focus review',body:'Inspect keyboard focus.',parts:['p9']}]})

test('preserve exact source and unknown text, bind external suggestions, retain revision history',async()=>{
  const base=await reviewMarkdown(original,metadata)
  assert.equal(base.source.sha256,createHash('sha256').update(original).digest('hex'))
  assert.equal(base.metadata.name,'checklist')
  assert(base.uncovered.includes('p4') && base.uncovered.includes('p11'))
  assert.deepEqual(base.parts.map(p=>[p.id,original.split('\r\n')[p.start-1]]),[
    ['p4','unrecognized: keep-me'],['p7','## Review'],['p9','Check visible focus.'],
    ['p11','Keep manual changes.'],['p13','[Follow-up](docs/details.md)']])
  assert.deepEqual(base.references,['docs/details.md'])
  assert.deepEqual(base.explicit,[])
  assert.equal(base.authorized,false)
  const draft=attachProposal(base,proposal(base.source.sha256))
  assert(!draft.uncovered.includes('p9') && draft.uncovered.includes('p11'))
  const edit={id:'focus',title:'Focus review',body:'Verify focus is visible. Retain manual changes.',parts:['p9','p11']}
  const updated=correctReview(draft,edit)
  assert(!updated.uncovered.includes('p11'))
  assert.throws(()=>correctReview(draft,{...edit,parts:['p8']}),/unknown/i)
  assert(updated.uncovered.includes('p4'))
  assert.equal(effectiveRules(updated)[0].origin,'human')
  assert.equal(updated.proposal.rules[0].body,'Inspect keyboard focus.')
  assert.equal(base.proposal,null)
  assert.equal(updated.source.text,original)
  assert.deepEqual(await readReview(canonical(updated)),updated)
  assert.throws(()=>attachProposal(draft,proposal(base.source.sha256)),/already/i)
  assert.throws(()=>attachProposal(base,proposal('0'.repeat(64))),/source/i)
  assert.throws(()=>correctReview(draft,{...edit,parts:['p200']}),/unknown/i)
  await assert.rejects(readReview(canonical({...updated,uncovered:[]})),/modified|inconsistent/i)
  await assert.rejects(readReview(canonical({...updated,authorized:true})),/modified|inconsistent/i)
})

test('explicit structure precedes suggested rules and executable content stays inert',async()=>{
  const rule={id:'required-check',title:'Review language',body:'Run no scripts.'}
  const section=['\x60\x60\x60unravel-rules',JSON.stringify({schema:'unravel-rules/1',rules:[rule]}),'\x60\x60\x60'].join('\n')
  const text=section+'\n\n\x60\x60\x60sh\necho DO_NOT_RUN\n\x60\x60\x60\n\n<script>never()</script>'
  const review=await reviewMarkdown(text,metadata)
  assert.deepEqual(review.explicit,[{...rule,parts:['p1']}])
  assert.deepEqual(review.uncovered,['p5','p9'])
  assert.equal(effectiveRules(review)[0].origin,'explicit')
  assert(review.warnings.length>0)
  assert.throws(()=>attachProposal(review,{...proposal(review.source.sha256),rules:[{...rule,parts:['p1']}]}),/duplicate/i)
  await assert.rejects(reviewMarkdown(section.replace('/1','/2'),metadata),/unsupported/i)
  await assert.rejects(reviewMarkdown(section.slice(0,-3),metadata),/unclosed/i)
})

test('reject escaping references, unknown actions and unsigned coverage claims',async()=>{
  for(const unsafe of ['../keys','D:/private/file','/etc/file','docs/../run','javascript:run','docs/%2e%2e/path','//example.invalid/script']){
    await assert.rejects(reviewMarkdown('[file]('+unsafe+')',metadata))
  }
  await assert.rejects(reviewMarkdown(original,{...metadata,locator:'../SKILL.md'}))
  const w=await reviewMarkdown(original,metadata)
  assert.throws(()=>attachProposal(w,{...proposal(w.source.sha256),run:'script'}),/unexpected/i)
  assert.throws(()=>correctReview(w,{...proposal(w.source.sha256).rules[0],parts:[]}),/source part/i)
  await assert.rejects(reviewMarkdown('x'.repeat(512*1024+1),metadata))
})
