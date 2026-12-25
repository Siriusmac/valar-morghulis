const panels = [
  '.home-balance', '.home-private', '.dashboard-notifications', '.home-chart',
  '.home-latest', '.home-accounts', '.settings-profile', '.settings-card',
  '.movement-list', '.management-list', '.directory-grid', '.budget-list',
  '.donut-section', '.transfer-summary', '.scheduled-plan', '.recurring-card',
  '.loan-card', '.reimbursement-review', '.contact-invitation', '.search-report-filters',
  '.search-report-preview', '.saved-search-report-grid article', '.report-picker',
  '.guide-intro', '.guide-index', '.guide-chapter', '.empty-state',
].join(',')
const charts = '.donut, .budget-alert-donut, .home-bars, .search-report-chart, .member-spending-chart, .budget-gauge'
const rows = [
  '.movement-list > .movement-row', '.directory-grid > article', '.management-list > .management-row',
  '.budget-list > .budget-row', '.home-list > article', '.scheduled-installments > article',
  '.donut-legend > div', '.guide-index li', '.family-choice', '.family-member-list > span',
  '.dashboard-notifications__grid > .dashboard-notification', '.platform-admin-table tbody > tr',
].join(',')
const targets = [panels, charts, rows].join(',')

// React ref on the content area. Suspense and on-demand reports can mount after navigation.
export function observePageMotion(root: HTMLDivElement | null) {
  if (!root || !window.IntersectionObserver || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return

  const seen = new WeakSet<Element>()
  const viewport = new IntersectionObserver(entries => {
    let order = 0
    // Cells on the same visual line enter together, even in a multi-column grid.
    const lists = new Map<Element, { top: number; index: number }>()
    const visible = entries.filter(entry => entry.isIntersecting && root.contains(entry.target))
    visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
    for (const { target, boundingClientRect } of visible) {
      viewport.unobserve(target)
      if (seen.has(target)) continue
      seen.add(target)
      const kind = target.getAttribute('data-enter')
      let delay: number
      if (kind === 'row' && target.parentElement) {
        const top = Math.round(boundingClientRect.top)
        const previous = lists.get(target.parentElement)
        const index = previous ? previous.index + Number(top !== previous.top) : 0
        lists.set(target.parentElement, { top, index })
        delay = Math.min(index * 38, 304)
      } else {
        delay = kind === 'chart' ? 90 : Math.min(order++, 3) * 45
      }
      target.removeAttribute('data-waiting')
      if (target instanceof HTMLElement) target.style.setProperty('--enter-delay', delay + 'ms')
    }
  })

  function visit(node: Node, added: boolean) {
    if (!(node instanceof Element)) return
    const update = (element: Element) => {
      if (seen.has(element)) return
      if (added) {
        element.setAttribute('data-enter', element.matches(charts) ? 'chart' : element.matches(rows) ? 'row' : 'panel')
        element.setAttribute('data-waiting', '')
        viewport.observe(element)
      } else {
        viewport.unobserve(element)
        element.removeAttribute('data-waiting')
        element.removeAttribute('data-enter')
      }
    }
    if (node.matches(targets)) update(node)
    node.querySelectorAll(targets).forEach(update)
  }
  visit(root, true)
  const changes = new MutationObserver(records => {
    for (const record of records) {
      record.removedNodes.forEach(node => visit(node, false))
      record.addedNodes.forEach(node => visit(node, true))
    }
  })
  changes.observe(root, { childList: true, subtree: true })
  return () => {
    changes.disconnect()
    viewport.disconnect()
    root.querySelectorAll('[data-enter]').forEach(element => {
      element.removeAttribute('data-waiting')
      element.removeAttribute('data-enter')
    })
  }
}
