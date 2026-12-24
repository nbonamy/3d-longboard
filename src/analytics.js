// Queue transitions while the shared client loads. A missing or broken
// analytics service must never delay a ride.
const url = '/api/analytics.js'
const tracking = import(/* @vite-ignore */ url)
  .then(({ analytics }) => analytics('sundive'))
  .catch(() => null)

export function track(action, multiplayer = false) {
  tracking.then(client => action === 'start'
    ? client?.start({ mode: 'downhill', multiplayer })
    : client?.[action]()).catch(() => {})
}
