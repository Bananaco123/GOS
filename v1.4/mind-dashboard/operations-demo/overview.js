import { operationsTrendSeries } from '../operations-1106/trend-chart.js'

const trend = document.querySelector('#overviewTrend')
const toggle = document.querySelector('#trendToggle')
const team = document.querySelector('#teamLayout')
const comparison = document.querySelector('#periodComparison')

const compare = document.querySelector('#comparisonToggle')
compare.addEventListener('click', () => {
  comparison.hidden = !comparison.hidden
  compare.setAttribute('aria-expanded', String(!comparison.hidden))
  trend.classList.toggle('is-comparing', !comparison.hidden)
})

toggle.addEventListener('click', () => {
  trend.hidden = !trend.hidden
  compare.hidden = trend.hidden
  toggle.setAttribute('aria-expanded', String(!trend.hidden))
  toggle.querySelector('span').textContent = trend.hidden ? '展开趋势' : '收起趋势'
})
// Both layouts share the same member buttons, drill-downs and ranking order.
team.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button) return
  for (const tab of team.children) tab.setAttribute('aria-pressed', String(tab === button))
  document.querySelector('#opsTeamGrid').classList.toggle('compare-rows', button.dataset.layout === 'compare')
})

const whole = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 })
const cost = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const format = (n, unit) => unit === 'cost' ? '¥' + cost.format(n) : (unit === 'money' ? '¥' : '') + whole.format(n)

export function updateComparison(metric, { current, previous }, options, count) {
  if (!count) {
    comparison.innerHTML = '<p class="period-empty">当前筛选范围没有可对比的数据<br>请尝试切换部门或小组</p>'
    return
  }
  // Trends are sampled, so label the extremes as chart points, not daily totals.
  const { labels, series: [line] } = operationsTrendSeries(options)
  const { key, unit, values } = line
  const now = current[key], then = previous[key]
  const max = Math.max(now, then) || 1
  const value = n => format(n, unit)
  const delta = Number((now - then).toFixed(unit === 'cost' ? 2 : 0))
  const bar = (name, n) => `<div class="period-bar">
    <span>${name}</span><b>${value(n)}</b>
    <div aria-hidden="true"><i style="width:${n/max*100}%"></i></div>
  </div>`
  const extreme = (label, n) => {
    const i = values.indexOf(n)
    return `<button type="button" data-extreme="${i}" title="定位到 ${labels[i]}">
      <span>${label}</span><b>${value(n)}</b><time>${labels[i]}</time></button>`
  }
  const peak = Math.max(...values), trough = Math.min(...values)
  const annotation = peak === trough
    ? '<p class="flat-trend">图中各点数值相同</p>'
    : extreme('图中最高', peak) + extreme('图中最低', trough)
  const change = (delta > 0 ? '+' : delta < 0 ? '−' : '') + value(Math.abs(delta))
  comparison.innerHTML = `<div class="period-head"><strong></strong><span>周期对比</span></div>
    ${bar('本期', now)}${bar('上期', then)}
    <div class="period-difference">较上期差额<span>${change}</span></div>
    <div class="period-extremes">${annotation}</div>`
  comparison.querySelector('strong').textContent = metric.label
}

function focusPoint(index) {
  trend.querySelector('[data-point="' + index + '"]')?.focus({ preventScroll: true })
}
comparison.addEventListener('click', event => {
  const button = event.target.closest('[data-extreme]')
  if (button) focusPoint(button.dataset.extreme)
})
trend.addEventListener('keydown', event => {
  const hit = event.target.closest('[data-point]')
  if (!hit || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  focusPoint(Number(hit.dataset.point) + (event.key === 'ArrowLeft' ? -1 : 1))
})
