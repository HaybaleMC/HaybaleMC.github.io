import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const PLUGIN_ID = 36031
const PLUGIN_URL = `https://bstats.org/api/v1/plugins/${PLUGIN_ID}`
const BASE = `${PLUGIN_URL}/charts`
const OUT_PATH = resolve('public/bstats.json')
const HEADERS = { 'User-Agent': 'HaybaleMC-Website/1.0 (+https://haybalemc.github.io)' }

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res.json()
}

async function fetchChart(chartId, query = '') {
  return fetchJson(`${BASE}/${chartId}/data${query}`)
}

function downsampleSeries(points, maxPoints = 56) {
  if (!Array.isArray(points)) return []
  const cleaned = points.filter(
    (p) => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number',
  )
  if (cleaned.length <= maxPoints) return cleaned
  const step = (cleaned.length - 1) / (maxPoints - 1)
  const out = []
  for (let i = 0; i < maxPoints; i++) {
    out.push(cleaned[Math.round(i * step)])
  }
  return out
}

function cleanPie(data, limit = 4) {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.seriesData)
      ? data.seriesData
      : []
  return list
    .filter((item) => item && typeof item.name === 'string' && typeof item.y === 'number' && item.y > 0)
    .sort((a, b) => b.y - a.y)
    .slice(0, limit)
    .map((item) => ({ name: item.name, y: item.y }))
}

async function fetchFirstPie(availableIds, candidates) {
  for (const id of candidates) {
    if (availableIds && !availableIds.has(id)) continue
    try {
      const data = await fetchChart(id)
      const cleaned = cleanPie(data, 4)
      if (cleaned.length > 0) return cleaned
    } catch {
      // Try next candidate
    }
  }
  return []
}

async function main() {
  try {
    let availableIds = null
    try {
      const meta = await fetchJson(PLUGIN_URL)
      if (meta && meta.charts && typeof meta.charts === 'object') {
        availableIds = new Set(Object.keys(meta.charts))
        console.log(`[bstats] Discovered charts: ${Array.from(availableIds).join(', ')}`)
      }
    } catch {
      // Proceed with direct chart fetches
    }

    const [serversRaw, playersRaw, minecraftVersions, compatibilityModes, javaVersions, operatingSystems] =
      await Promise.all([
        fetchChart('servers', '/?maxElements=336'),
        fetchChart('players', '/?maxElements=336').catch(() => []),
        fetchFirstPie(availableIds, ['minecraft_version', 'minecraftVersion']),
        fetchFirstPie(availableIds, ['compatibility_mode', 'haybale_version', 'scheduler_type']),
        fetchFirstPie(availableIds, ['java_version', 'javaVersion']),
        fetchFirstPie(availableIds, ['os', 'osName']),
      ])

    const servers = downsampleSeries(serversRaw)
    const players = downsampleSeries(playersRaw)
    const currentServers = servers.length ? servers[servers.length - 1][1] : 0
    const currentPlayers = players.length ? players[players.length - 1][1] : 0
    const peakServers = servers.reduce((m, p) => Math.max(m, p[1]), 0)
    const peakPlayers = players.reduce((m, p) => Math.max(m, p[1]), 0)

    const payload = {
      pluginId: PLUGIN_ID,
      updatedAt: new Date().toISOString(),
      currentServers,
      currentPlayers,
      peakServers,
      peakPlayers,
      servers,
      players,
      minecraftVersions,
      compatibilityModes,
      javaVersions,
      operatingSystems,
    }

    await mkdir(dirname(OUT_PATH), { recursive: true })
    await writeFile(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    console.log(
      `[bstats] Updated ${OUT_PATH} (servers=${currentServers}, players=${currentPlayers}, mc=${minecraftVersions.length}, compat=${compatibilityModes.length}, java=${javaVersions.length}, os=${operatingSystems.length})`,
    )
  } catch (err) {
    console.warn(`[bstats] Fetch skipped (${err?.message ?? err}); keeping existing public/bstats.json`)
    try {
      await readFile(OUT_PATH, 'utf8')
    } catch {
      await mkdir(dirname(OUT_PATH), { recursive: true })
      await writeFile(
        OUT_PATH,
        `${JSON.stringify({ pluginId: PLUGIN_ID, updatedAt: null, currentServers: 0, currentPlayers: 0, peakServers: 0, peakPlayers: 0, servers: [], players: [], minecraftVersions: [], compatibilityModes: [], javaVersions: [], operatingSystems: [] }, null, 2)}\n`,
        'utf8',
      )
    }
  }
}

main()
