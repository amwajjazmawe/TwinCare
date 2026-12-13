import { supabase } from './supabaseClient'

export const twinDefinitions = [
  { slug: 'elias', name: 'אליאס' },
  { slug: 'elian', name: 'אליאן' },
]

const feedingsStorageKey = (slug) => `twincare:feedings:${slug}`
const intervalStorageKey = (slug) => `twincare:interval:${slug}`
const migrationStorageKey = (userId) => `twincare:supabase-migration:v1:${userId}`
const localOwnerStorageKey = 'twincare:supabase-local-owner'
const INTERVALS = new Set([2, 3, 4])

function ensureClient() {
  if (!supabase) throw new Error('Supabase לא הוגדר. בדקו את משתני הסביבה.')
  return supabase
}

function readInterval(slug) {
  try {
    const value = JSON.parse(localStorage.getItem(intervalStorageKey(slug)) ?? '3')
    const interval = Number(value)
    return INTERVALS.has(interval) ? interval : 3
  } catch {
    return 3
  }
}

function readLocalFeedings(slug) {
  const raw = localStorage.getItem(feedingsStorageKey(slug))
  if (raw === null) return []

  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed)) {
    throw new Error(`היסטוריית ההאכלות המקומית של ${slug} אינה בפורמט צפוי; הנתונים המקומיים נשמרו ללא שינוי.`)
  }

  const seenIds = new Set()
  return parsed.map((row, index) => {
    const legacyId = String(row?.id ?? '')
    const timestamp = new Date(row?.at)
    if (!legacyId || Number.isNaN(timestamp.getTime())) {
      throw new Error(`רשומת האכלה ${index + 1} של ${slug} אינה תקינה; הנתונים המקומיים נשמרו ללא שינוי.`)
    }
    if (seenIds.has(legacyId)) {
      throw new Error(`נמצא מזהה כפול בהיסטוריית ${slug}; ההעברה נעצרה כדי למנוע אובדן נתונים.`)
    }
    seenIds.add(legacyId)
    return { legacyId, fedAt: timestamp.toISOString() }
  })
}

function toClientFeeding(row) {
  return {
    id: row.id,
    legacyId: row.legacy_id,
    at: row.fed_at,
  }
}

function writeLocalFeeding(slug, feeding, { replace = false } = {}) {
  try {
    const key = feedingsStorageKey(slug)
    const localRows = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(localRows)) return

    const existingIndex = localRows.findIndex((row) => String(row.id) === feeding.legacyId)
    if (existingIndex >= 0) {
      localRows[existingIndex] = { ...localRows[existingIndex], id: feeding.legacyId, at: feeding.at }
    } else if (!replace) {
      localRows.push({ id: feeding.legacyId, at: feeding.at })
    }
    localStorage.setItem(key, JSON.stringify(localRows))
  } catch {
    // A failed local backup must not undo a successful cloud write.
  }
}

async function getChildren(userId) {
  const client = ensureClient()
  const { data, error } = await client
    .from('children')
    .select('id,user_id,slug,display_name,reminder_interval_hours')
    .eq('user_id', userId)
  if (error) throw error
  return data ?? []
}

async function ensureChildren(userId) {
  const client = ensureClient()
  let children = await getChildren(userId)
  for (const definition of twinDefinitions) {
    if (children.some((child) => child.slug === definition.slug)) continue
    const { error } = await client.from('children').upsert({
      user_id: userId,
      slug: definition.slug,
      display_name: definition.name,
      reminder_interval_hours: readInterval(definition.slug),
    }, { onConflict: 'user_id,slug', ignoreDuplicates: true })
    if (error) throw error
  }
  children = await getChildren(userId)
  for (const definition of twinDefinitions) {
    if (!children.some((child) => child.slug === definition.slug)) {
      throw new Error(`לא ניתן ליצור את רשומת ${definition.name} בענן.`)
    }
  }
  return children
}

async function migrateLocalFeedings(userId, children) {
  const marker = migrationStorageKey(userId)
  if (localStorage.getItem(marker) === 'complete') return
  const localOwner = localStorage.getItem(localOwnerStorageKey)
  if (localOwner && localOwner !== userId) return
  if (!localOwner) localStorage.setItem(localOwnerStorageKey, userId)

  const client = ensureClient()
  for (const definition of twinDefinitions) {
    const child = children.find((row) => row.slug === definition.slug)
    const localFeedings = readLocalFeedings(definition.slug)

    for (let start = 0; start < localFeedings.length; start += 100) {
      const rows = localFeedings.slice(start, start + 100).map((feeding) => ({
        user_id: userId,
        child_id: child.id,
        legacy_id: feeding.legacyId,
        fed_at: feeding.fedAt,
      }))
      const { data, error } = await client
        .from('feedings')
        .upsert(rows, { onConflict: 'user_id,child_id,legacy_id' })
        .select('legacy_id')
      if (error) throw error

      const migratedIds = new Set((data ?? []).map((row) => row.legacy_id))
      if (rows.some((row) => !migratedIds.has(row.legacy_id))) {
        throw new Error(`לא ניתן היה לאמת את כל רשומות ההאכלה של ${definition.name}; אפשר לנסות שוב ללא כפילויות.`)
      }
    }
  }
  localStorage.setItem(marker, 'complete')
}

export async function loadTwinCareCloud(userId) {
  const client = ensureClient()
  let children = await ensureChildren(userId)
  await migrateLocalFeedings(userId, children)
  children = await getChildren(userId)

  const { data, error } = await client
    .from('feedings')
    .select('id,user_id,child_id,legacy_id,fed_at,deleted_at')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('fed_at', { ascending: false })
  if (error) throw error

  const childBySlug = Object.fromEntries(children.map((child) => [child.slug, child]))
  const childById = Object.fromEntries(children.map((child) => [child.id, child]))
  const twinData = Object.fromEntries(twinDefinitions.map((definition) => {
    const child = childBySlug[definition.slug]
    return [definition.slug, {
      interval: Number(child.reminder_interval_hours),
      feedings: (data ?? [])
        .filter((row) => row.child_id === child.id)
        .map(toClientFeeding),
    }]
  }))
  return { children: childBySlug, childById, twinData }
}

export async function addCloudFeeding(userId, child, at) {
  const client = ensureClient()
  const legacyId = crypto.randomUUID()
  const { data, error } = await client
    .from('feedings')
    .upsert({
      user_id: userId,
      child_id: child.id,
      legacy_id: legacyId,
      fed_at: new Date(at).toISOString(),
    }, { onConflict: 'user_id,child_id,legacy_id' })
    .select('id,legacy_id,fed_at')
    .single()
  if (error) throw error
  const feeding = toClientFeeding(data)
  writeLocalFeeding(child.slug, feeding)
  return feeding
}

export async function updateCloudFeeding(userId, child, feeding, at) {
  const client = ensureClient()
  const { data, error } = await client
    .from('feedings')
    .update({ fed_at: new Date(at).toISOString(), updated_at: new Date().toISOString() })
    .eq('id', feeding.id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select('id,legacy_id,fed_at')
    .single()
  if (error) throw error
  const updated = toClientFeeding(data)
  writeLocalFeeding(child.slug, updated, { replace: true })
  return updated
}

export async function deleteCloudFeeding(userId, feedingId) {
  const client = ensureClient()
  const { data, error } = await client
    .from('feedings')
    .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', feedingId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select('id')
    .single()
  if (error) throw error
  if (!data) throw new Error('רשומת ההאכלה לא נמצאה בחשבון הנוכחי.')
}

export async function updateCloudInterval(userId, child, interval) {
  if (!INTERVALS.has(Number(interval))) throw new Error('מרווח התזכורת אינו תקין.')
  const client = ensureClient()
  const { data, error } = await client
    .from('children')
    .update({
      reminder_interval_hours: Number(interval),
      updated_at: new Date().toISOString(),
    })
    .eq('id', child.id)
    .eq('user_id', userId)
    .select('id')
    .single()
  if (error) throw error
  if (!data) throw new Error('הגדרת הילד לא נמצאה בחשבון הנוכחי.')

  try {
    localStorage.setItem(intervalStorageKey(child.slug), JSON.stringify(Number(interval)))
  } catch {
    // The cloud remains the source of truth if local backup storage is unavailable.
  }
}

export function subscribeToTwinCareChanges(userId, onChange) {
  const client = ensureClient()
  const channel = client
    .channel(`twincare-${userId}`)
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'children',
      filter: `user_id=eq.${userId}`,
    }, onChange)
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'children',
      filter: `user_id=eq.${userId}`,
    }, onChange)
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'feedings',
      filter: `user_id=eq.${userId}`,
    }, onChange)
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'feedings',
      filter: `user_id=eq.${userId}`,
    }, onChange)
    .subscribe()
  return () => client.removeChannel(channel)
}
