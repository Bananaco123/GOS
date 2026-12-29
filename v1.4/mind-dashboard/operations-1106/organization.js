import { OPERATIONS_PEOPLE, buildOperationsOrganization, resolveOperationsOrganization } from '../operations-organization-data.js'
import { summarizeOperations, displayOperatorName } from './workspace-data.js'
import { compareOperations, rankOperationsPeople, formatOperationsChange } from './comparison-data.js'
import { renderOperationsTrend } from './trend-chart.js'

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]))
const number = value => new Intl.NumberFormat('zh-CN', { maximumFractionDigits:0 }).format(value)
const money = value => '¥' + number(value)
const cost = value => value > 0 ? '¥' + value.toFixed(2) : '—'
const icon = paths => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>'
const icons = {
  spend: icon('<path d="M4 10h5l10-5v14L9 14H4zM7 14l2 6h3l-2-6M22 9v6"/>'),
  inquiries: icon('<path d="M4 4h16v12h-9l-5 4v-4H4zM8 9h8M8 12h5"/>'),
  amount: icon('<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>'),
  rank: icon('<path d="M5 3h14v7a7 7 0 0 1-14 0zM5 5H2v3a4 4 0 0 0 4 4m13-7h3v3a4 4 0 0 1-4 4M12 17v4M8 21h8"/>'),
}
const delta = value => {
  const change = formatOperationsChange(value)
  return '<span class="ops-change '+change.className+'">'+change.label+'</span>'
}

function mountOrganizationControls(api, people, $) {
  const { state } = api
  const tree = buildOperationsOrganization(people.map(person => person.name))
  const departmentSelect = $('#opsDepartment'), groupSelect = $('#opsGroup')
  departmentSelect.innerHTML = '<option value="" data-placeholder="true">全部部门</option>'+tree.map(item=>'<option value="'+esc(item.value)+'">'+esc(item.label)+'</option>').join('')
  function refreshGroups() {
    const department = tree.find(item => item.value === state.department)
    groupSelect.innerHTML = '<option value="" data-placeholder="true">请选择小组</option>'+(department?.children || []).map(item=>'<option value="'+esc(item.value)+'">'+esc(item.label)+'</option>').join('')
    groupSelect.disabled = !department
  }
  function applyOrganization() {
    Object.assign(state, resolveOperationsOrganization(tree, [departmentSelect.value, groupSelect.value].filter(Boolean)), {department:departmentSelect.value,adsPage:1,pmPage:1})
    api.render()
  }
  departmentSelect.addEventListener('change', () => {
    state.department = departmentSelect.value; state.organizationTeam = null
    refreshGroups(); applyOrganization()
  })
  groupSelect.addEventListener('change', applyOrganization)
  function refreshOrganization() {
    departmentSelect.value = state.department || ''
    groupSelect.value = state.organizationTeam || ''
    window.GOSDashboardSelect?.sync(departmentSelect)
    window.GOSDashboardSelect?.sync(groupSelect)
  }
  Object.assign(state, resolveOperationsOrganization(tree, []))
  refreshGroups()
  return refreshOrganization
}

export function mountOperationsTeam(api, { keepGlobalOrganization = false, roster = OPERATIONS_PEOPLE } = {}) {
  const { state, plans, ownerOf, rangeFactor } = api
  const globalRows = api.overviewRows || api.globalRows
  const $ = selector => document.querySelector(selector)
  const people = roster.filter(person => plans.some(plan => ownerOf(plan) === person.name))
  const local = { member:null, trend:'spend', primary:null }
  const drawer = $('#opsMemberDrawer')
  const analysisSection = $('#opsAnalysisSection'), analysisHome = document.createComment('运营分析原位置')
  let returnFocus = null, previousOverflow = '', previousScroll = 0, closeTimer = null
  const closeDrawer = () => {
    if (!drawer.open || drawer.classList.contains('is-closing')) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { drawer.close(); return }
    drawer.classList.add('is-closing')
    // 超时兜底保障后台标签页或动画被中断时也能完成关闭。
    closeTimer = window.setTimeout(() => drawer.close(), 260)
  }
  const periodLabel = () => state.start.replaceAll('-', '/') + ' — ' + state.end.replaceAll('-', '/')
  const initials = person => person.name.split(' ').slice(1).map(word => word[0]).join('').slice(0, 2)
  const comparison = rows => compareOperations(rows, rangeFactor(), state.start+'|'+state.end)
  const memberPlans = name => globalRows().filter(plan => ownerOf(plan) === name)
  const rankMap = () => rankOperationsPeople(api.rankRows?.() || plans, people, ownerOf, rangeFactor())
  const ranksFor = person => rankMap().get(person.name)
  const scopedPeople = () => people.filter(person => globalRows().some(plan => ownerOf(plan) === person.name))

  const refreshOrganization = keepGlobalOrganization ? () => {} : mountOrganizationControls(api, people, $)

  const memberSearch = $('#opsMemberSearch')
  const memberClear = $('#opsMemberClear')
  memberSearch?.addEventListener('input', renderTeam)
  memberClear?.addEventListener('click', () => {
    memberSearch.value = ''
    renderTeam()
    memberSearch.focus({ preventScroll: true })
  })
  function renderTeam() {
    const ranks = rankMap()
    const rankOf = person => ranks.get(person.name).amount[state.department || state.departments?.length ? 'departmentRank' : 'companyRank']
    // Scope and ranks stay global to the selected department while finding a member.
    const keyword = memberSearch?.value.trim().toLowerCase()
    if (memberClear) memberClear.hidden = !memberSearch.value
    const members = scopedPeople().filter(person => !keyword ||
      [person.name, displayOperatorName(person.name), person.team].some(text => text?.toLowerCase().includes(keyword))
    ).sort((a,b) => rankOf(a) - rankOf(b))
    $('#opsDetailPerson').title = '第一行为本部门排名，第二行为公司排名；CPA由低到高，其他指标由高到低'
    $('#opsTeamGrid').innerHTML = members.length ? members.map(person => {
      const source = memberPlans(person.name), { current:m, changes } = comparison(source), rank = rankOf(person)
      const cpaChange = formatOperationsChange(changes.cpa)
      return '<button type="button" class="ops-member-card rank-'+Math.min(rank,4)+'" data-ops-member="'+esc(person.name)+'" aria-label="查看'+esc(displayOperatorName(person.name))+'的运营详情">'+
        '<span class="ops-member-top"><span class="ops-member-avatar">'+initials(person)+'</span><span class="ops-member-identity"><strong class="ops-member-name" title="'+esc(displayOperatorName(person.name))+'">'+esc(displayOperatorName(person.name))+'</strong><span class="ops-member-org" title="'+esc(person.department+' · '+person.team)+'">'+esc(person.department)+' · '+esc(person.team)+'</span></span><span class="ops-rank-badge">'+(rank >= 1 && rank <= 3 ? icons.rank : '')+'第 '+rank+' 名</span></span>'+
        '<span class="ops-member-metrics">'+[['spend','投放消耗',money(m.spend)],['inquiries','询盘进线',number(m.inquiries)],['amount','业绩金额',money(m.amount)]].map(([key,label,value])=>'<span class="ops-core-metric is-'+key+'"><span class="ops-metric-label">'+icons[key]+label+'</span><strong>'+value+'</strong>'+delta(changes[key])+'</span>').join('')+'<span class="ops-card-arrow" title="展开运营详情" aria-hidden="true">'+icon('<path d="m9 5 7 7-7 7"/>')+'</span></span>'+
        '<span class="ops-member-footer"><span>CPA <b>'+cost(m.cpa)+'</b> <i class="ops-change '+cpaChange.className+'">'+cpaChange.compact+'</i></span><span>'+m.channels+' 个广告渠道</span></span></button>'
    }).join('') : '<div class="ops-detail-empty" role="status">' + (keyword ? '没有匹配的成员或小组，请调整搜索内容' : '当前筛选条件下暂无团队数据') + '</div>'
  }

  function renderMemberTrend() {
    if (!local.member) return
    renderOperationsTrend($('#opsDetailChart'), { summary:summarizeOperations(memberPlans(local.member),rangeFactor()), metric:local.trend, primary:local.primary, leadLabel:state.leadLabel, start:state.start, end:state.end })
    $('#opsDetailMetrics').querySelectorAll('[data-detail-trend]').forEach(card => { const active=card.dataset.detailPrimary===(local.primary||({spend:'spend',delivery:'exposure',inquiries:'inquiries',leads:'valid',crm:'crmCustomers',visits:'visits',performance:'amount'})[local.trend]); card.classList.toggle('is-active',active); card.setAttribute('aria-pressed',String(active)) })
  }

  function renderMember() {
    if (!local.member) return
    const person = scopedPeople().find(item => item.name === local.member)
    if (!person) { closeDrawer(); return }
    const source = memberPlans(person.name), {current:m,changes} = comparison(source), ranks = ranksFor(person)
    $('#opsDetailPerson').innerHTML = '<div class="ops-person-main"><span class="ops-member-avatar">'+initials(person)+'</span><div class="ops-person-copy"><strong>'+esc(displayOperatorName(person.name))+'</strong><p>'+esc(person.department)+' · '+esc(person.team)+'</p></div></div><div class="ops-person-ranks">'+
      [['部门','departmentRank'],['公司','companyRank']].map(([scope,rankKey]) =>
        [['spend','投放消耗',0],['inquiries','询盘',3],['cpa','CPA',1],['amount','业绩',2]].map(([key,label,tone]) => {
          const value = ranks[key][rankKey]
          return '<span class="rank-type-'+tone+'" data-rank-scope="'+rankKey+'">'+(value >= 1 && value <= 3 ? icons.rank : '')+'<span>'+scope+label+'</span><b>'+(value===null?'暂无排名':'第 '+value+' 名')+'</b></span>'
        }).join('')
      ).join('')+'</div>'
    $('#opsDetailPeriod').textContent = periodLabel()
    const cards = [
      ['spend','投放消耗',money(m.spend),'spend','blue'], ['exposure','曝光',number(m.exposure),'delivery','blue'], ['cpm','CPM',cost(m.cpm),'delivery','blue'],
      ['inquiries','询盘进线',number(m.inquiries),'inquiries','teal'], ['cpa','CPA',cost(m.cpa),'inquiries','teal'], ['valid',state.leadLabel || '有效询盘',number(m.valid),'leads','teal'],
      ['crmCustomers','CRM客户',number(m.crmCustomers),'crm','violet'], ['projects','CRM立项',number(m.projects),'crm','violet'], ['visits','客户到店',number(m.visits),'visits','amber'], ['amount','业绩金额',money(m.amount),'performance','violet'],
    ]
    $('#opsDetailMetrics').innerHTML = cards.map(([key,label,value,trend,tone])=>'<button type="button" class="ops-detail-metric tone-'+tone+'" data-detail-trend="'+trend+'" data-detail-primary="'+key+'" aria-pressed="false"><span>'+label+'</span><strong>'+value+'</strong>'+delta(changes[key])+'</button>').join('')
    renderMemberTrend()
  }

  function render() { refreshOrganization(); renderTeam(); if (local.member) renderMember() }
  $('#opsTeamGrid').addEventListener('click', event => {
    const card = event.target.closest('[data-ops-member]'); if (!card) return
    returnFocus = card; local.member = card.dataset.opsMember; local.trend = 'spend'; local.primary = null
    previousOverflow = document.documentElement.style.overflow
    previousScroll = window.scrollY
    document.documentElement.style.overflow = 'hidden'
    window.GOSDashboardSelect?.close()
    analysisSection.before(analysisHome)
    $('#opsMemberAnalysis').appendChild(analysisSection)
    drawer.showModal(); api.openMemberAnalysis(local.member); renderMember()
    $('.ops-drawer-body').scrollTop = 0
    $('#opsMemberClose').focus()
  })
  drawer.addEventListener('click', event => {
    const trend = event.target.closest('[data-detail-trend]')
    if (trend) { local.trend = trend.dataset.detailTrend; local.primary = trend.dataset.detailPrimary || null; renderMemberTrend() }
    if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) closeDrawer()
  })
  $('#opsMemberClose').addEventListener('click', closeDrawer)
  drawer.addEventListener('cancel', event => { event.preventDefault(); closeDrawer() })
  drawer.addEventListener('animationend', event => { if (event.target===drawer && event.animationName==='opsDrawerSlideOut') drawer.close() })
  drawer.addEventListener('close', () => {
    window.clearTimeout(closeTimer); closeTimer = null; drawer.classList.remove('is-closing')
    window.GOSDashboardSelect?.close()
    analysisHome.replaceWith(analysisSection)
    local.member = null; document.documentElement.style.overflow = previousOverflow
    api.closeMemberAnalysis()
    const target = returnFocus?.isConnected ? returnFocus :
      Array.from($('#opsTeamGrid').querySelectorAll('[data-ops-member]')).find(card => card.dataset.opsMember === returnFocus?.dataset.opsMember)
    target?.focus({preventScroll:true})
    window.scrollTo(0, previousScroll)
  })
  api.onRender = render
  api.render()
}

if (window.ops1106) mountOperationsTeam(window.ops1106)
else window.addEventListener('ops1106-ready', () => mountOperationsTeam(window.ops1106), { once:true })
