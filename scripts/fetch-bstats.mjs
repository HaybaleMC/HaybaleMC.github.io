import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const PLUGIN_ID = 36031
const BASE = `https://bstats.org/api/v1/plugins/${PLUGIN_ID}/charts`
const OUT_PATH = resolve('public/bstats.json')

async function fetchChart(chartId, query = '') {
  const res = await fetch(`${BASE}/${chartId}/data${query}`, {
    headers: { 'User-Agent': 'HaybaleMC-Website/1.0 (+https://haybalemc.github.io)' },
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw new Error(`${chartId}: HTTP ${res.status}`)
  return res.json()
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

function cleanPie(data, limit = 5) {
  if (!Array.isArray(data)) return []
  return data
    .filter((item) => item && typeof item.name === 'string' && typeof item.y === 'number' && item.y > 0)
    .sort((a, b) => b.y - a.y)
    .slice(0, limit)
    .map((item) => ({ name: item.name, y: item.y }))
}

async function main() {
  try {
    const [serversRaw, playersRaw, mcRes, compatRes] = await Promise.all([
      fetchChart('servers', '/?maxElements=336'),
      fetchChart('players', '/?maxElements=336'),
      fetchChart('minecraft_version').catch(() => []),
      fetchChart('compatibility_mode').catch(() => []),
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
      minecraftVersions: cleanPie(mcRes, 4),
      compatibilityModes: cleanPie(compatRes, 4),
    }

    await mkdir(dirname(OUT_PATH), { recursive: true })
    await writeFile(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    console.log(`[bstats] Updated ${OUT_PATH} (servers=${currentServers}, players=${currentPlayers})`)
  } catch (err) {
    console.warn(`[bstats] Fetch skipped (${err?.message ?? err}); keeping existing public/bstats.json`)
    try {
      await readFile(OUT_PATH, 'utf8')
    } catch {
      await mkdir(dirname(OUT_PATH), { recursive: true })
      await writeFile(
        OUT_PATH,
        `${JSON.stringify({ pluginId: PLUGIN_ID, updatedAt: null, currentServers: 0, currentPlayers: 0, peakServers: 0, peakPlayers: 0, servers: [], players: [], minecraftVersions: [], compatibilityModes: [] }, null, 2)}\n`,
        'utf8',
      )
    }
  }
}

main()
