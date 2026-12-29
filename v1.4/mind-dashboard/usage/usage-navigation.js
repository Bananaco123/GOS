// 系统数据只有一个滚动容器。分区导航和指标快捷入口沿用看板已有的切换逻辑。
(() => {
  const dashboard = document.querySelector('#dashboard')
  const toolbar = dashboard.querySelector('.usage-toolbar')
  const nav = toolbar.querySelector('.usage-nav')
  const sections = Array.from(dashboard.querySelectorAll('.module-section'))
  const sectionLinks = sections.map(section => {
    const link = document.createElement('button')
    link.type = 'button'
    link.textContent = section.querySelector('.section-title').textContent
    link.setAttribute('aria-controls', section.id)
    link.addEventListener('click', () => {
      const delta = section.getBoundingClientRect().top - dashboard.getBoundingClientRect().top
      dashboard.scrollBy({
        top: delta - toolbar.offsetHeight - 16,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    })
    nav.append(link)
    return link
  })

  let current = -1
  function trackSection() {
    const threshold = dashboard.getBoundingClientRect().top + toolbar.offsetHeight + 30
    const bottom = dashboard.scrollTop + dashboard.clientHeight >= dashboard.scrollHeight - 1
    const index = bottom ? sections.length - 1 : Math.max(0,
      sections.findLastIndex(section => section.getBoundingClientRect().top <= threshold))
    if (current === index) return
    sectionLinks[current]?.removeAttribute('aria-current')
    sectionLinks[index].setAttribute('aria-current', 'location')
    current = index
  }
  dashboard.addEventListener('scroll', trackSection, { passive: true })
  new ResizeObserver(trackSection).observe(toolbar)
  trackSection()

  const pairs = []
  for (const tab of dashboard.querySelectorAll('.chart-tabs[data-chart] button')) {
    const section = tab.closest('.module-section')
    // 会话来源、线索推送率为组合趋势，保留同一图中的全部系列。
    const metrics = (tab.dataset.metricKeys || tab.dataset.metricKey).split(',')
    for (const name of metrics) {
      const card = section.querySelector('.metric-value[data-metric="' + name + '"]')?.closest('.metric-card')
      if (!card) continue
      const action = document.createElement('button')
      action.type = 'button'
      action.className = 'usage-trend'
      action.title = '查看' + tab.textContent + '趋势'
      action.setAttribute('aria-label', card.querySelector('.metric-name').textContent + ' · ' + action.title)
      action.setAttribute('aria-controls', tab.parentElement.dataset.chart)
      action.addEventListener('click', () => tab.click())
      card.append(action)
      pairs.push({ tab, card, action })
    }
  }
  function syncTrends() {
    for (const { tab, card, action } of pairs) {
      const selected = tab.classList.contains('active')
      card.classList.toggle('is-selected', selected)
      action.setAttribute('aria-pressed', String(selected))
      tab.setAttribute('aria-pressed', String(selected))
    }
  }
  dashboard.querySelectorAll('.chart-tabs[data-chart], #resetBtn').forEach(el => el.addEventListener('click', syncTrends))
  syncTrends()
})()
