import { species } from '../data'
import { type Animal, dist, member, type Savanna } from './model'
import { type Kin, type MemoryKind, ensureLineage, kin, kinAid, kinPerk, paths, traits } from './lineage'
import { book, type RecordOfPath } from './sagaBook'
import { mark, type Portrait, safe } from './panelKit'
import { portrait } from './prideUi'
import { stopAt } from './territory'

const emblems = {
  bold: 'charge',
  gentle: 'care',
  keen: 'eye',
  patient: 'grove',
  swift: 'paw',
  steady: 'shield',
}
const signs: Record<MemoryKind, string> = {
  hunt: 'paw',
  care: 'care',
  guard: 'shield',
  water: 'drop',
  fire: 'campfire',
  gather: 'leaf',
  journey: 'trail',
  loss: 'heart',
  kin: 'herd',
}
const nameOf = (k: Kin) => safe(k.name || species[k.kind].name)
const roleOf = (s: Savanna, k: Kin) => {
  const role = s.animals.find((a) => a.id === k.id && member(a))?.role
  if (k.leader) return '第 ' + k.leader + ' 代领队'
  if (role === 'young') return s.pride ? '幼狮' : '幼崽'
  if (role === 'elder') return '长辈'
  return species[k.kind].name + (k.left ? ' · 旧友' : ' · 同伴')
}
const disposition = (k: Kin) =>
  `<b class="f-nature ${k.trait}">${mark(emblems[k.trait])}${traits[k.trait]}</b>`

// Keep assignments on the roster. Open a page in the journal only on request.
export function characterLink(s: Savanna, a: Animal) {
  const k = kin(s, a)
  return `<button type="button" class="f-bio" data-free="bio:${k.id}" aria-label="查看${nameOf(k)}的家族志">
    ${disposition(k)}<span>${safe(kinPerk(s, a))}</span><small>家族志 ${mark('right')}</small></button>`
}

export function journalNav(s: Savanna, reading: boolean) {
  const n = ensureLineage(s).members.length
  return `<nav class="f-volumes" aria-label="手记分卷">
    <button data-free="current" aria-pressed="${!reading}" ${!reading ? 'disabled' : ''}>${mark('trail')}本代旅程</button>
    <button data-free="bio:${s.animals[0].id}" aria-pressed="${reading}" ${reading ? 'disabled' : ''}>${mark('herd')}家族志 <small>${n} 位</small></button>
  </nav>`
}

export function actorLink(s: Savanna, id?: number) {
  const k = ensureLineage(s).members.find((m) => m.id === id)
  if (!k) return ''
  return `<button type="button" class="f-witness" data-free="bio:${k.id}">${mark('atlas')}${nameOf(k)}的往事 ${mark('right')}</button>`
}

export function aidNotes(s: Savanna, relatives = ensureLineage(s).members) {
  return relatives
    .map((k) => {
      const place = k.aid && s.sites[k.aid.site]
      if (!place) return ''
      const detail = kinAid(s, k)
      if (!detail) return ''
      const distance = Math.ceil(dist(s.animals[0], place))
      const busy = s.eco?.saga && (s.eco.saga.phase !== 'idle' || s.eco.saga.left > 0 || s.eco.saga.mentor)
      return `<div class="f-kin-offer">
      <div><b>${mark('pin')}${nameOf(k)}留下的补给</b><p>${safe(detail)}</p></div>
      <button data-free="visit:${k.id}" ${busy ? 'disabled' : ''}>${busy ? '挑战结束后前往' : '前往 · ' + distance + ' m ' + mark('right')}</button>
    </div>`
    })
    .join('')
}

function storyOf(s: Savanna, t: RecordOfPath) {
  const tale = book[t.tale],
    plan = tale.plans[t.side]
  const source = t.source && s.lineage?.members.find((m) => m.leader === t.source)
  return `<section class="f-kin-tale">
    <h4>${mark('atlas')}${safe(t.title ?? tale.title)}<small>${safe(t.places?.join(' → ') ?? s.sites[t.place].name)} · 第 ${t.gen} 代</small></h4>
    <p>${safe(t.leader)}与${safe(t.kid)}选择「${safe(t.label ?? plan.label)}」。${t.helper ? safe(t.helper) + '接手了第二站。' : ''}${safe(t.ending ?? plan.ending)}</p>
    ${t.den !== undefined ? `<p class="f-planned">${mark('den')}迁居 · ${safe(s.sites[t.den].name)}</p>` : ''}
    ${source ? `<button type="button" class="f-origin" data-free="bio:${source.id}">${mark('trail')}缘起 · 第 ${t.source} 代的${nameOf(source)}${mark('right')}</button>` : ''}
  </section>`
}

const relation = (label: string, k: Kin) =>
  `<button type="button" data-free="bio:${k.id}"><small>${label}</small>${nameOf(k)}${mark('right')}</button>`

function pageOf(s: Savanna, img: Portrait, k: Kin, members: Kin[]) {
  const a = !k.left && s.animals.find((v) => v.id === k.id && member(v))
  const image = a ? portrait(s, a) : s.pride && k.kind === 'lion' ? 'lioness' : k.kind
  const parent = members.find((m) => k.parent && m.id === k.parent)
  const children = members.filter((m) => m.parent && m.parent === k.id)
  const record = s.eco?.saga?.records.find((t) => t.gen === k.leader)
  const lost = k.left && k.id < 0
  const events = k.memories.map((m) => {
    const who = m.peer && members.find((v) => v.id === m.peer && v.id !== k.id)
    const chapter = s.eco?.saga?.records.find((t) => t.gen === m.gen)
    const route = m.gen === s.generation ? s.eco?.route : chapter?.stops
    const step = route?.indexOf(m.site) ?? -1
    const stop =
      step < 0 ? undefined : m.gen === s.generation ? stopAt(s, step)?.name : chapter?.places?.[step]
    const where = stop && (m.kind === 'journey' || m.text.includes(stop)) ? stop : s.sites[m.site]?.name
    return `<li><i>${mark(signs[m.kind])}</i><div>
      <small>第 ${m.gen} 代${where ? ' · ' + safe(where) : ''}</small>
      <p>${safe(m.text)}</p>
    </div>${who ? relation('同行', who) : ''}</li>`
  })
  return `<article class="f-kin-page" data-kin="${k.id}">
    <header>
      <img alt="" src="${img(image)}">
      <div><small>${roleOf(s, k)}${lost ? ' · 旧录' : k.left ? ' · 第 ' + k.left + ' 代离队' : ' · 正同行'}</small>
        <h3>${nameOf(k)}${lost ? '' : disposition(k)}</h3>
        <p>${lost ? '' : (k.pledged ? '约定' : '志向') + ' · ' + paths[k.path]}</p>
      </div>
      <div class="f-kin-links">${parent ? relation(s.pride ? '母亲' : '亲代', parent) : ''}${children.map((c) => relation('孩子', c)).join('')}</div>
    </header>
    ${a ? `<p class="f-kin-skill">${mark('paw')}${safe(kinPerk(s, a))}</p>` : ''}
    ${k.fate ? `<p class="f-kin-fate">${mark('trail')}${safe(k.fate)}</p>` : ''}
    ${aidNotes(s, [k])}
    ${record ? storyOf(s, record) : ''}
    ${events.length ? `<ol class="f-moment-list" aria-label="亲历">${events.join('')}</ol>` : ''}
  </article>`
}

// IDs, not names, connect relatives. Repeated names and renamed cubs can share an archive.
export function familyAtlas(s: Savanna, img: Portrait, id: number) {
  const { members } = ensureLineage(s)
  const chosen = members.find((k) => k.id === id) ?? kin(s, s.animals[0])
  const index = (title: string, list: Kin[]) =>
    !list.length
      ? ''
      : `<h3 class="f-divider">${title} · ${list.length} 位</h3><div class="f-kin-index">${list
          .map((k) => {
            const selected = chosen.id === k.id
            return `<button type="button" data-free="bio:${k.id}" aria-pressed="${selected}" ${selected ? 'disabled' : ''}>
        <small>${roleOf(s, k)}</small><b>${nameOf(k)}</b>${mark(selected ? 'check' : k.aid && kinAid(s, k) ? 'pin' : 'right')}
      </button>`
          })
          .join('')}</div>`
  return (
    pageOf(s, img, chosen, members) +
    index(
      '同行的家人',
      members
        .filter((k) => !k.left)
        .sort((a, b) => Number(b.id === s.animals[0].id) - Number(a.id === s.animals[0].id))
    ) +
    index(
      '历代领队',
      members.filter((k) => k.left && k.leader).sort((a, b) => b.leader! - a.leader!)
    ) +
    index(
      '离队的亲友',
      members.filter((k) => k.left && !k.leader).sort((a, b) => b.left - a.left)
    )
  )
}
