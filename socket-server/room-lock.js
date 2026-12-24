// Runs tasks with the same key one after another. A room is stored as one JSON blob,
// so every read-modify-write of a room has to go through this.
// shortcut: in-process only, use a Redis lock before running more than one socket server.
export function createKeyedLock() {
  const tails = new Map()
  return (key, work) => {
    const task = (tails.get(key) || Promise.resolve()).catch(() => undefined).then(work)
    tails.set(key, task)
    void task.finally(() => { if (tails.get(key) === task) tails.delete(key) }).catch(() => undefined)
    return task
  }
}
