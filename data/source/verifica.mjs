import assert from 'node:assert/strict'
import {arricchisci as f} from './soci.mjs'
const e={uuid:'demo',comune:'Stresa',links:['https://example.org','javascript:alert(1)']}
const r={uuid:'demo',socioId:187,ruolo:'proposta',confermato:true,evidenza:true,dal:'2026-12-01',al:'2026-12-28'}
const g='2026-12-28'
assert.equal(f(e,[],g).priorita,1)
assert.equal(f(e,[],g).attribuzioni.length,0)
assert.equal(f(e,[r],g).priorita,3)
assert.equal(f(e,[r],'2026-12-29').priorita,2)
assert.equal(f(e,[{...r,confermato:false}],g).priorita,1)
assert.equal(f({...e,comune:'Reggio'},[],g).priorita,0)
assert.equal(f({...e,comune:'Re'},[],g).priorita,1)
assert.deepEqual(f({...e,comune:''},[],g).links,['https://example.org/'])
console.log('8 test superati')
