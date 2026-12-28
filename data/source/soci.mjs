import {readFileSync} from 'node:fs'
const soci=JSON.parse(readFileSync(new URL('./soci.json',import.meta.url)))
const norm=s=>(s||'').toLowerCase().replace(/[’']/g,"'").replace(/\s+/g,' ').replace(/' /g,"'").trim()
const url=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}}
export function arricchisci(c,regole,giorno){
 const comune=soci.find(s=>s.comune&&norm(s.comune)===norm(c.comune))
 const ruoli=regole.filter(r=>r.uuid===c.uuid&&r.uuid&&r.confermato===true&&['proposta','promozione'].includes(r.ruolo))
 .map(r=>({...r,socio:soci.find(s=>s.id===r.socioId)})).filter(r=>r.socio)
 const evidenza=ruoli.some(r=>r.evidenza===true&&r.dal<=giorno&&giorno<=r.al)
 const links=[...(c.links||[]),...ruoli.map(r=>r.socio.sito),comune?.sito]
 return {...c,territorioSocio:comune?.nome??null,attribuzioni:ruoli.map(r=>[r.ruolo,r.socio.nome]),links:[...new Set(links.map(url).filter(Boolean))],priorita:evidenza?3:ruoli.length?2:comune?1:0}
}
