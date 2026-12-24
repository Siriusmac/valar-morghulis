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
const targets = panels + ',' + charts

// React ref on the content area. Suspense and on-demand reports can mount after navigation.
export function observePageMotion(root: HTMLDivElement | null) {
  if (!root || !window.IntersectionObserver || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return

  const seen = new WeakSet<Element>()
  const viewport = new IntersectionObserver(entries => {
    let order = 0
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !root.contains(target)) continue
      viewport.unobserve(target)
      if (seen.has(target)) continue
      seen.add(target)
      const chart = target.matches(charts)
      const delay = chart ? 90 : Math.min(order++, 3) * 45
      target.removeAttribute('data-waiting')
      if (target instanceof HTMLElement) target.style.setProperty('--enter-delay', delay + 'ms')
    }
  })

  function visit(node: Node, added: boolean) {
    if (!(node instanceof Element)) return
    const update = (element: Element) => {
      if (seen.has(element)) return
      if (added) {
        element.setAttribute('data-enter', element.matches(charts) ? 'chart' : 'panel')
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
