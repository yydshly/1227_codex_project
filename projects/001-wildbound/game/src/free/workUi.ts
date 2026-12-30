import { child, dist, type Animal, type Savanna } from './model'
import { species } from '../data'
import { mark, safe, who, type Portrait } from './panelKit'
import { portrait } from './prideUi'
import { away, lionPost, lionOptions, teamHint } from './prideWork'
import { herdPost, herdOptions } from './herdWork'
import { characterLink } from './lineageUi'

const icons: Record<string, string> = {
  auto: 'signal',
  flank: 'trail',
  solo: 'paw',
  drive: 'focus',
  nurse: 'care',
  guard: 'shield',
  rest: 'den',
  follow: 'herd',
  watch: 'shield',
  graze: 'leaf',
  recall: 'signal',
  share: 'meat',
}
export function duty(s: Savanna, a: Animal, img: Portrait, ability: string) {
  const options = s.pride ? lionOptions(s, a) : herdOptions(s, a)
  const post = s.pride ? lionPost(s, a) : herdPost(s, a)
  const isCub = a.role === 'young'
  const role = isCub ? (s.pride ? '幼狮' : '幼崽') : a.role === 'elder' ? '长辈' : species[a.kind].name
  const hp = Math.ceil(a.hp)
  const extra = isCub
    ? (s.pride ? '成长 ' + Math.floor(a.age * 100) + '% · ' : '') + '亲密 ' + Math.floor(a.bond)
    : Math.round(dist(s.animals[0], a)) + ' 米'
  return `<article class="f-duty" data-member="${a.id}">
    <div class="f-worker">
      <img alt="" src="${img(portrait(s, a))}">
      <div><h4>${who(a)} <small>${role}</small></h4>
        <p class="f-worker-life">${extra} · <span class="${hp < 40 ? 'f-weak' : ''}">生命 ${hp}</span></p>
      </div>
      ${post ? `<p class="f-working">${mark(icons[options.find((o) => o.active)?.id ?? ''] ?? 'paw')}${safe(post)}</p>` : ''}
      <button type="button" class="f-watch" data-free="observe:${a.id}" aria-label="跟拍${who(a)}">${mark('eye')}跟拍</button>
    </div>
    ${characterLink(s, a)}
    ${a.role === 'herd' ? `<p class="f-worker-note">${safe(ability)}${a.rescued ? ' · 护卫能挡下一扑' : ''}</p>` : ''}
    ${
      options.length
        ? `<div class="f-duties" role="group" aria-label="${who(a)}的分工">${options
            .map(
              (
                o
              ) => `<button type="button" data-free="family:${a.id}:${safe(o.id)}" aria-pressed="${o.active}" ${o.blocked || (o.active && o.id !== 'auto') ? 'disabled' : ''}>
       <b>${mark(icons[o.id] ?? 'herd')}${safe(o.label)}${o.active ? mark('check') : o.blocked ? mark('lock') : ''}</b>
       <small>${safe(o.detail)}</small>${o.blocked ? `<small class="f-missing">${safe(o.blocked)}</small>` : ''}
     </button>`
            )
            .join('')}</div>`
        : ''
    }
   ${isCub && s.pride?.team?.auto && !s.pride.trial && !s.pride.team.passed ? '<p class="f-worker-note">自主觅食中 · 随行时停在安全处，幼狮会自行寻找近处猎物。出猎中按 T 召回会关闭。</p>' : ''}
  </article>`
}

// The sample opens on a normal assignment panel, with one quick way to start the hunt.
export function huntIntro(s: Savanna) {
  const k = child(s),
    t = s.pride?.team
  if (!k || !s.pride || s.pride.trial || t?.proof || away(s)) return ''
  const title = teamHint(s)
  if (title !== '幼狮出猎') return ''
  const elder = s.animals.find((a) => a.role === 'elder' && a.hp > 0)
  const line = elder
    ? t?.role === 'drive'
      ? `${who(elder)}已准备合围。`
      : `可以先给长辈${who(elder)}安排「合围」，再让${who(k)}出猎。`
    : `让${who(k)}出猎。`
  return `<div class="f-hunt-intro"><div><h3>${mark('paw')}让${who(k)}自己试一次</h3><p>${line}等「助攻」亮起，按 R 短吼拦住猎物，消耗 12 体力。途中可按 T 召回。</p></div>
 <button type="button" class="f-button primary" data-free="team">${mark('play')}${safe(title)} <kbd>T</kbd></button></div>`
}
