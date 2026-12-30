import { realm, species } from '../data'
import { modeOf } from '../data/types'
import { objective, BONUS, parseRoute, routeCode, type Trial } from '../core/challenge'
import { fmt } from '../core/math'
import type { Profile } from '../platform/save'
import { art } from '../platform/assets'
import { panel } from './panels'
import { primary, title } from './menu'

export function challengePanel(p: Profile, trial: Trial) {
  const w = realm(trial.world)
  const score = p.challenges.find((d) => d.day === trial.challenge)
  return panel(
    title('DAILY JOURNEY', '每日同行') +
      `
    <section class="daily-card" style="background-image:linear-gradient(90deg,#201512df,#20151214),url('${art(w.id)}')">
      <small>${trial.challenge} · 短途</small><b>${w.title}</b>
      <span>${species[trial.starter].name}领队</span>
    </section>
    <p class="goal">${objective(trial.seed)} · ${score?.earned ? '奖励已领取' : '达标奖励 ' + BONUS + ' 琥珀'}</p>
    <p class="rule">${score ? '本机最高 ' + fmt(score.score) + ' 分 · ' : ''}每日零点更新（北京时间）</p>
    ${primary('daily', '开始今日挑战', 'sun')}
    <div class="invite"><b>和朋友走同一条路</b><p class="rule">输入纪念卡上的路线码。两种挑战都使用固定领队，不带入后代与进化特性。</p>
      <div class="join-code"><input id="route-code" aria-label="路线码" placeholder="${routeCode(trial)}" maxlength="24" autocomplete="off" spellcheck="false"><button data-action="join-route">出发</button></div>
      <p role="status" id="route-status"></p>
    </div>`,
    true,
    'challenge'
  )
}
export function typedRoute(showEmpty = false) {
  const input = document.querySelector<HTMLInputElement>('#route-code')!
  const status = document.getElementById('route-status')!
  const trial = parseRoute(input.value)
  status.textContent = trial
    ? [realm(trial.world).title, species[trial.starter].name, modeOf(trial.mode).name].join(' · ')
    : showEmpty || input.value
      ? '请输入完整的 WD1 路线码'
      : ''
  return trial
}
