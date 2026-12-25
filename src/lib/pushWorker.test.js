import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'

const script = readFileSync('public/push-sw.js', 'utf8')
const id = '12345678-0000-4000-8000-012345678900'

function browser() {
  const showNotification = vi.fn()
  const openWindow = vi.fn()
  const saved = new Map()
  const cache = {
    match: async key => saved.get(key)?.clone(),
    put: async (key, response) => saved.set(key, response),
  }
  function start() {
    const listeners = {}
    runInNewContext(script, { Response, self: {
      addEventListener: (type, listener) => { listeners[type] = listener },
      caches: { open: async () => cache }, registration: { showNotification }, clients: { openWindow },
    } })
    function dispatch(type, data) {
      let pending
      listeners[type]({ ...data, waitUntil: promise => { pending = promise } })
      return pending
    }
    return {
      push: eventId => dispatch('push', { data: { text: () => JSON.stringify({ kind: 'reimbursement', eventId }) } }),
      click: data => dispatch('notificationclick', { notification: { close() {}, data } }),
    }
  }
  return { start, showNotification, openWindow }
}

it('deduplicates retries after a lost sent_at even across restarts and keeps distinct reimbursements', async () => {
  const { start, showNotification, openWindow } = browser()
  const worker = start()
  await Promise.all([worker.push(id), worker.push(id)])
  const restarted = start()
  await restarted.push(id)
  await restarted.push(id.slice(0, -1) + '1')
  expect(showNotification).toHaveBeenCalledTimes(2)
  const options = showNotification.mock.calls[0][1]
  expect(options.tag).toBe(id)
  await restarted.click(options.data)
  expect(openWindow).toHaveBeenCalledWith('/?push=' + id)
})

it('allows retry after a failed display', async () => {
  const { start, showNotification } = browser()
  const worker = start()
  showNotification.mockRejectedValueOnce(new Error('display'))
  await expect(worker.push(id)).rejects.toThrow('display')
  await worker.push(id)
  expect(showNotification).toHaveBeenCalledTimes(2)
})
