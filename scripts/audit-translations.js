/* Audit translation coverage: run from repo root: node scripts/audit-translations.js */
const fs = require('fs')

const EN_DARI = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/ // Arabic/Persian/Pashto

function report(name, items) {
  if (!items.length) return
  console.log(`\n===== ${name} (${items.length}) =====`)
  items.forEach((s) => console.log('  ' + s))
}

// ---- backend json files ----
const beDir = 'backend/lang'
const en = JSON.parse(fs.readFileSync(`${beDir}/en.json`, 'utf8'))
const fa = JSON.parse(fs.readFileSync(`${beDir}/fa.json`, 'utf8'))
const ps = JSON.parse(fs.readFileSync(`${beDir}/ps.json`, 'utf8'))

// CJK / garbage characters in fa/ps values
const cjk = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3000-\u303F\uFF00-\uFFEF\u2018\u2019\u201C\u201D]/
const g1 = []
Object.keys(fa).forEach((k) => { if (cjk.test(fa[k])) g1.push(`fa: ${k} => ${fa[k]}`) })
const g2 = []
Object.keys(ps).forEach((k) => { if (cjk.test(ps[k])) g2.push(`ps: ${k} => ${ps[k]}`) })
report('BACKEND fa.json CJK/garbage', g1)
report('BACKEND ps.json CJK/garbage', g2)

// values with embedded ASCII words (exclude placeholder tokens / URLs / file extensions)
const asciiWord = /[A-Za-z]{2,}/
const placeholder = /(:\w+|{\$?[\w>:-]*}|\{\{[\w.]+\}\}|https?:\/\/\S+)/g
function asciiOutsidePlaceholders(v) {
  return v.replace(placeholder, ' ').split(/\s+/).some((w) => asciiWord.test(w))
}
const m1 = [], m2 = []
Object.keys(fa).forEach((k) => { if (EN_DARI.test(fa[k]) && asciiOutsidePlaceholders(fa[k])) m1.push(`fa: ${k} => ${fa[k]}`) })
Object.keys(ps).forEach((k) => { if (EN_DARI.test(ps[k]) && asciiOutsidePlaceholders(ps[k])) m2.push(`ps: ${k} => ${ps[k]}`) })
report('BACKEND fa.json English words inside Dari', m1)
report('BACKEND ps.json English words inside Pashto', m2)

// untranslated: value identical to English key or en value
const u1 = [], u2 = []
Object.keys(en).forEach((k) => {
  if (fa[k] !== undefined && fa[k] === k) u1.push(`fa: ${k} => ${fa[k]}`)
  if (ps[k] !== undefined && ps[k] === k) u2.push(`ps: ${k} => ${ps[k]}`)
})
report('BACKEND fa.json untranslated (value==key)', u1)
report('BACKEND ps.json untranslated (value==key)', u2)

// ---- frontend translations.js ----
const tf = fs.readFileSync('frontend/src/i18n/translations.js', 'utf8')
const M = Function(tf.replace(/export const/g, 'const') + '; return { translations };')()
const E = M.translations.en, F = M.translations.fa, P = M.translations.ps
if (F && P && E) {
  const miss = (a, b) => Object.keys(a).filter((k) => !(k in b))
  report('FRONTEND fa missing keys vs en', miss(E, F))
  report('FRONTEND ps missing keys vs en', miss(E, P))
  const g3 = [], g4 = []
  Object.keys(F).forEach((k) => { if (cjk.test(F[k])) g3.push(`fa: ${k} => ${F[k]}`) })
  Object.keys(P).forEach((k) => { if (cjk.test(P[k])) g4.push(`ps: ${k} => ${P[k]}`) })
  report('FRONTEND fa CJK/garbage', g3)
  report('FRONTEND ps CJK/garbage', g4)
  const same = (obj, lang, list) => Object.keys(E).forEach((k) => {
    if (obj[k] === E[k] && /[A-Za-z]{3,}/.test(E[k])) list.push(`${lang}: ${k} => ${obj[k]}`)
  })
  const w1 = [], w2 = []
  same(F, 'fa', w1); same(P, 'ps', w2)
  report('FRONTEND fa identical to English', w1)
  report('FRONTEND ps identical to English', w2)
  const h1 = [], h2 = []
  Object.keys(F).forEach((k) => { if (EN_DARI.test(F[k]) && asciiOutsidePlaceholders(F[k])) h1.push(`fa: ${k} => ${F[k]}`) })
  Object.keys(P).forEach((k) => { if (EN_DARI.test(P[k]) && asciiOutsidePlaceholders(P[k])) h2.push(`ps: ${k} => ${P[k]}`) })
  report('FRONTEND fa English words inside Dari', h1)
  report('FRONTEND ps English words inside Pashto', h2)
}
console.log('\nDONE')
