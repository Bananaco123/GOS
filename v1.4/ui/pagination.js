// DOM adapter for the standalone dashboards. Each board still owns its data and sorting.
(() => {
  const sizes = [10, 15, 20, 50, 100]

  function parseJump(value, last) {
    const page = Number(value)
    return /^\d+$/.test(value) && page >= 1 && page <= last
      ? { page }
      : { error: `请输入 1-${last} 之间的页码` }
  }

  function pageItems(current, last) {
    if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1)
    const start = Math.max(2, Math.min(current - 1, last - 3))
    const end = Math.min(last - 1, Math.max(current + 1, 4))
    const items = [1]
    if (start > 2) items.push('…')
    for (let n = start; n <= end; n++) items.push(n)
    if (end < last - 1) items.push('…')
    return [...items, last]
  }

  function markup(current, total, size, last) {
    const arrow = (direction, label, target) =>
      `<button type="button" class="gos-page-button" data-page-target="${target}" aria-label="${label}" ${target < 1 || target > last ? 'disabled' : ''}>
        <i aria-hidden="true" class="gos-chevron gos-page-${direction}"></i>
      </button>`
    const buttons = pageItems(current, last).map(n => n === '…' ? '<span aria-hidden="true">•••</span>'
      : `<button type="button" class="gos-page-button" data-page-target="${n}" aria-label="第 ${n} 页" ${current === n ? 'aria-current="page"' : ''}>${n}</button>`).join('')
    const options = sizes.map(n => `<option value="${n}" ${n === size ? 'selected' : ''}>${n} 条/页</option>`).join('')
    return `<span class="gos-page-total">共 ${total.toLocaleString('zh-CN')} 条</span>
      ${arrow('prev', '上一页', current - 1)}${buttons}${arrow('next', '下一页', current + 1)}
      <select data-page-size aria-label="每页展示条数">${options}</select>
      ${last > 1 ? `<form class="gos-page-jump" novalidate>跳至
        <input type="number" min="1" max="${last}" inputmode="numeric" aria-label="输入页码">页
        <button type="submit">确定</button></form>` : ''}`
  }

  function create(state, renders, notify) {
    return function renderPagination(id, total, type) {
      const container = document.getElementById(id)
      const pageKey = type + 'Page'
      const sizeKey = type + 'PageSize'
      const last = Math.max(1, Math.ceil(total / state[sizeKey]))
      const current = state[pageKey] = Math.max(1, Math.min(state[pageKey], last))
      container.hidden = total === 0
      container.innerHTML = total ? markup(current, total, state[sizeKey], last) : ''
      if (!total) return

      function go(page) {
        state[pageKey] = page
        renders[type]()
        container.querySelector('[aria-current="page"]')?.focus({ preventScroll: true })
      }
      container.onclick = event => {
        const button = event.target.closest('button[data-page-target]:not(:disabled)')
        if (button) go(Number(button.dataset.pageTarget))
      }
      container.onchange = event => {
        if (!event.target.matches('[data-page-size]')) return
        state[sizeKey] = Number(event.target.value)
        go(1)
      }
      container.onsubmit = event => {
        event.preventDefault()
        const input = event.target.querySelector('input')
        const { page, error } = parseJump(input.value, last)
        if (error) {
          notify(error)
          input.focus()
          input.select?.()
          return
        }
        go(page)
      }
    }
  }
  window.GOSPagination = { create }
})()
