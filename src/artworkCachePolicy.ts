export const cacheVersion = 2
export const cacheLifetime = 90 * 24 * 60 * 60 * 1000
export const cacheBudget = (android: boolean) => (android ? 200 : 500) * 1024 * 1024

type CacheRecord = { version?: number; created?: number; saved?: number; blob?: Blob }
export function validCachedCover(value: CacheRecord | undefined, now: number) {
  return !!value && value.version === cacheVersion && typeof value.created === 'number' &&
    value.created <= now && now-value.created <= cacheLifetime &&
    typeof value.saved === 'number' && value.blob instanceof Blob && value.blob.size > 0
}
type Entry<K> = { key: K; value: CacheRecord }
export function evictedCoverKeys<K>(entries: Entry<K>[], limit: number, now: number) {
  const removed: K[] = [], active: Entry<K>[] = []
  let bytes = 0
  for (const entry of entries) {
    if (!validCachedCover(entry.value,now)) removed.push(entry.key)
    else { active.push(entry); bytes += entry.value.blob!.size }
  }
  active.sort((a,b) => a.value.saved!-b.value.saved!)
  for (const entry of active) {
    if (bytes <= limit) break
    removed.push(entry.key)
    bytes -= entry.value.blob!.size
  }
  return removed
}
