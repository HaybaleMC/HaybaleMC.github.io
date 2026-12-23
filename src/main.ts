import './style.css'
import {
  LANGUAGES,
  applyTranslations,
  getSavedLang,
  saveLang,
  t,
  type LangCode,
} from './i18n'

interface ReleaseAsset {
  name: string
  browser_download_url: string
  size: number
}

interface GitHubRelease {
  tag_name: string
  published_at: string
  draft: boolean
  prerelease: boolean
  body: string | null
  assets: ReleaseAsset[]
}

interface GitHubTag {
  name: string
  commit: { sha: string }
}

interface GitHubCommit {
  sha: string
  commit: { message: string }
}

interface CommitInfo {
  sha: string
  shortSha: string
  message: string
}

interface ParsedBuild {
  mcVersion: string
  tag: string
  publishedAt: string
  isDev: boolean
  jar: ReleaseAsset
  commits: CommitInfo[]
  totalCommits: number
  compareUrl?: string
}

interface CachedPayload {
  fetchedAt: number
  releases: GitHubRelease[]
  tags: GitHubTag[]
  mainCommits: GitHubCommit[]
  devCommits: GitHubCommit[]
}

const REPO = 'HaybaleMC/Haybale'
const REPO_URL = `https://github.com/${REPO}`
const RELEASES_API = `https://api.github.com/repos/${REPO}/releases?per_page=30`
const TAGS_API = `https://api.github.com/repos/${REPO}/tags?per_page=30`
const MAIN_COMMITS_API = `https://api.github.com/repos/${REPO}/commits?sha=main&per_page=100`
const DEV_COMMITS_API = `https://api.github.com/repos/${REPO}/commits?sha=dev/26.4&per_page=40`
const RELEASES_PAGE = `${REPO_URL}/releases`
const CACHE_KEY = 'haybale-downloads-cache-v2'
const CACHE_TTL_MS = 5 * 60 * 1000
const INITIAL_VISIBLE_BUILDS = 8
const MAX_COMMITS_PER_BUILD = 3

const ICON_DOWNLOAD =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" fill-rule="evenodd" clip-rule="evenodd"><path d="M3 14.25C3.41421 14.25 3.75 14.5858 3.75 15C3.75 16.4354 3.75159 17.4365 3.85315 18.1919C3.9518 18.9257 4.13225 19.3142 4.40901 19.591C4.68577 19.8678 5.07435 20.0482 5.80812 20.1469C6.56347 20.2484 7.56459 20.25 9 20.25H15C16.4354 20.25 17.4365 20.2484 18.1919 20.1469C18.9257 20.0482 19.3142 19.8678 19.591 19.591C19.8678 19.3142 20.0482 18.9257 20.1469 18.1919C20.2484 17.4365 20.25 16.4354 20.25 15C20.25 14.5858 20.5858 14.25 21 14.25C21.4142 14.25 21.75 14.5858 21.75 15V15.0549C21.75 16.4225 21.75 17.5248 21.6335 18.3918C21.5125 19.2919 21.2536 20.0497 20.6517 20.6516C20.0497 21.2536 19.2919 21.5125 18.3918 21.6335C17.5248 21.75 16.4225 21.75 15.0549 21.75H8.94513C7.57754 21.75 6.47522 21.75 5.60825 21.6335C4.70814 21.5125 3.95027 21.2536 3.34835 20.6517C2.74643 20.0497 2.48754 19.2919 2.36652 18.3918C2.24996 17.5248 2.24998 16.4225 2.25 15.0549C2.25 15.0366 2.25 15.0183 2.25 15C2.25 14.5858 2.58579 14.25 3 14.25Z" opacity=".5"/><path d="M12 16.75C12.2106 16.75 12.4114 16.6615 12.5535 16.5061L16.5535 12.1311C16.833 11.8254 16.8118 11.351 16.5061 11.0715C16.2004 10.792 15.726 10.8132 15.4465 11.1189L12.75 14.0682V3C12.75 2.58579 12.4142 2.25 12 2.25C11.5858 2.25 11.25 2.58579 11.25 3V14.0682L8.55353 11.1189C8.27403 10.8132 7.79963 10.792 7.49393 11.0715C7.18823 11.351 7.16698 11.8254 7.44648 12.1311L11.4465 16.5061C11.5886 16.6615 11.7894 16.75 12 16.75Z"/></g></svg>'

let allBuilds: ParsedBuild[] = []
let versionOrder: string[] = []
let selectedVersion = ''
let showAllBuilds = false
let currentLang: LangCode = getSavedLang()

function formatDate(iso: string, includeYear = true): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', {
    ...(includeYear ? { year: 'numeric' } : {}),
    month: 'short',
    day: 'numeric',
  })
}

function cleanCommitTitle(raw: string): string {
  return raw
    .split(/\r?\n/)[0]
    .replace(/\s*\[(?:skip ci|ci skip)\]\s*/gi, ' ')
    .trim()
}

function isReleaseBumpMessage(msg: string): boolean {
  return /^(?:release\s+v?[0-9.]+-\d+|v?[0-9.]+-\d+)$/i.test(msg.trim())
}

function findJarAsset(assets: ReleaseAsset[]): ReleaseAsset | undefined {
  return assets.find((a) => a.name.startsWith('haybale-') && a.name.endsWith('.jar'))
}

function toCommitInfo(c: GitHubCommit): CommitInfo {
  return {
    sha: c.sha,
    shortSha: c.sha.slice(0, 7),
    message: cleanCommitTitle(c.commit.message),
  }
}

function compareVersionsAsc(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

function attachCommits(
  builds: ParsedBuild[],
  tags: GitHubTag[],
  mainCommits: GitHubCommit[],
  devCommits: GitHubCommit[],
): void {
  const tagShaMap = new Map<string, string>()
  for (const t of tags) {
    tagShaMap.set(t.name, t.commit.sha)
  }

  const mainIndex = new Map<string, number>()
  mainCommits.forEach((c, idx) => mainIndex.set(c.sha, idx))

  const devIndex = new Map<string, number>()
  devCommits.forEach((c, idx) => devIndex.set(c.sha, idx))

  // Group builds by version to find each build's previous tag on the same track
  const byVersion = new Map<string, ParsedBuild[]>()
  for (const b of builds) {
    const arr = byVersion.get(b.mcVersion) ?? []
    arr.push(b)
    byVersion.set(b.mcVersion, arr)
  }

  for (const group of byVersion.values()) {
    for (let i = 0; i < group.length; i++) {
      const build = group[i]
      const prev = group[i + 1]
      const sha = tagShaMap.get(build.tag)
      const prevSha = prev ? tagShaMap.get(prev.tag) : undefined

      if (prev) {
        build.compareUrl = `${REPO_URL}/compare/${prev.tag}...${build.tag}`
      }

      if (!sha) continue

      const commitsList = build.isDev ? devCommits : mainCommits
      const indexMap = build.isDev ? devIndex : mainIndex
      const startIdx = indexMap.get(sha)

      if (startIdx !== undefined) {
        let endIdx =
          prevSha !== undefined && indexMap.has(prevSha)
            ? indexMap.get(prevSha)!
            : Math.min(startIdx + (build.isDev ? 3 : 4), commitsList.length)

        if (endIdx <= startIdx) {
          endIdx = Math.min(startIdx + 1, commitsList.length)
        }

        const slice = commitsList.slice(startIdx, endIdx).map(toCommitInfo)
        const meaningful = slice.filter((c) => !isReleaseBumpMessage(c.message))
        const chosen = meaningful.length > 0 ? meaningful : slice

        build.totalCommits = chosen.length
        build.commits = chosen.slice(0, MAX_COMMITS_PER_BUILD)
      } else {
        // Fallback: try matching in the other branch list before emitting short SHA only
        const altList = build.isDev ? mainCommits : devCommits
        const altMap = build.isDev ? mainIndex : devIndex
        const altIdx = altMap.get(sha)
        if (altIdx !== undefined) {
          build.commits = [toCommitInfo(altList[altIdx])]
          build.totalCommits = 1
        }
      }
    }
  }
}

function parseReleases(payload: CachedPayload): ParsedBuild[] {
  const parsed: ParsedBuild[] = []
  for (const release of payload.releases) {
    if (release.draft) continue
    const jar = findJarAsset(release.assets)
    if (!jar) continue
    const match = /^v?([0-9.]+)-/.exec(release.tag_name)
    const isDev =
      release.prerelease || /-(alpha|beta|rc|dev)\b/i.test(release.tag_name)
    parsed.push({
      mcVersion: match ? match[1] : '26.3',
      tag: release.tag_name,
      publishedAt: release.published_at,
      isDev,
      jar,
      commits: [],
      totalCommits: 0,
    })
  }
  attachCommits(parsed, payload.tags, payload.mainCommits, payload.devCommits)
  return parsed
}

function createCommitEntry(commit: CommitInfo): HTMLLIElement {
  const li = document.createElement('li')
  li.className = 'commit-entry'

  const msg = document.createElement('span')
  msg.className = 'commit-msg'
  msg.textContent = commit.message

  const sha = document.createElement('a')
  sha.className = 'commit-sha'
  sha.href = `${REPO_URL}/commit/${commit.sha}`
  sha.target = '_blank'
  sha.rel = 'noreferrer'
  sha.textContent = commit.shortSha
  sha.title = `View commit ${commit.shortSha} on GitHub`

  li.append(msg, sha)
  return li
}

function createTimelineRow(build: ParsedBuild): HTMLLIElement {
  const li = document.createElement('li')
  li.className = 'timeline-item'

  const body = document.createElement('div')
  body.className = 'timeline-body'

  const meta = document.createElement('div')
  meta.className = 'timeline-meta'

  const tag = document.createElement('span')
  tag.className = 'build-tag'
  tag.textContent = build.tag

  const badge = document.createElement('span')
  badge.className = `row-badge ${build.isDev ? 'is-dev' : 'is-stable'}`
  badge.textContent = build.isDev ? t(currentLang, 'dl.experimental') : t(currentLang, 'dl.stable')

  const date = document.createElement('span')
  date.className = 'build-date'
  date.textContent = formatDate(build.publishedAt, false)

  meta.append(tag, badge, date)
  body.appendChild(meta)

  if (build.commits.length > 0) {
    const ul = document.createElement('ul')
    ul.className = 'commit-list'
    for (const c of build.commits) {
      ul.appendChild(createCommitEntry(c))
    }
    body.appendChild(ul)

    const remaining = build.totalCommits - build.commits.length
    if (remaining > 0 && build.compareUrl) {
      const more = document.createElement('a')
      more.className = 'commit-more'
      more.href = build.compareUrl
      more.target = '_blank'
      more.rel = 'noreferrer'
      more.textContent =
        remaining === 1
          ? t(currentLang, 'dl.moreOne')
          : t(currentLang, 'dl.moreMany', { n: remaining })
      body.appendChild(more)
    }
  }

  const dl = document.createElement('a')
  dl.className = 'build-dl'
  dl.href = build.jar.browser_download_url
  dl.innerHTML = ICON_DOWNLOAD
  dl.title = `Download ${build.jar.name}`
  dl.setAttribute('aria-label', `Download ${build.jar.name}`)

  li.append(body, dl)
  return li
}

function renderVersionPills(): void {
  const container = document.getElementById('version-pills')
  if (!container) return
  container.innerHTML = ''

  for (const version of versionOrder) {
    const versionBuilds = allBuilds.filter((b) => b.mcVersion === version)
    const devOnly = versionBuilds.length > 0 && versionBuilds.every((b) => b.isDev)

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.role = 'tab'
    const isActive = version === selectedVersion
    btn.className = `version-pill${isActive ? ' is-active' : ''}`
    btn.setAttribute('aria-selected', String(isActive))

    const label = document.createElement('span')
    label.textContent = version
    btn.appendChild(label)

    if (devOnly) {
      const tag = document.createElement('span')
      tag.className = 'version-pill-tag'
      tag.textContent = 'Dev'
      btn.appendChild(tag)
    }

    btn.addEventListener('click', () => {
      if (selectedVersion === version) return
      selectedVersion = version
      showAllBuilds = false
      renderVersionPills()
      renderSelectedVersion()
    })

    container.appendChild(btn)
  }
}

function renderSelectedVersion(): void {
  const filtered = allBuilds.filter((b) => b.mcVersion === selectedVersion)
  const noticeEl = document.getElementById('channel-notice')
  const badgeEl = document.getElementById('latest-badge')
  const titleEl = document.getElementById('latest-title')
  const detailsEl = document.getElementById('latest-details')
  const commitEl = document.getElementById('latest-commit')
  const jarLink = document.getElementById('latest-jar-link') as HTMLAnchorElement | null
  const startCmd = document.getElementById('start-command')
  const countEl = document.getElementById('builds-count')
  const listEl = document.getElementById('releases-list')
  const olderBtn = document.getElementById('toggle-older-builds') as HTMLButtonElement | null

  if (filtered.length === 0) {
    if (noticeEl) noticeEl.hidden = true
    if (titleEl) titleEl.textContent = 'No builds available'
    if (detailsEl) detailsEl.textContent = 'Check GitHub Releases.'
    if (commitEl) commitEl.hidden = true
    if (jarLink) {
      jarLink.href = RELEASES_PAGE
      jarLink.classList.add('is-disabled')
    }
    if (listEl) {
      listEl.innerHTML = '<li class="timeline-empty">No builds published for this version.</li>'
    }
    if (olderBtn) olderBtn.hidden = true
    return
  }

  const latest = filtered[0]
  const isDev = latest.isDev

  if (noticeEl) noticeEl.hidden = !isDev

  if (badgeEl) {
    badgeEl.classList.toggle('is-dev', isDev)
    badgeEl.classList.toggle('is-stable', !isDev)
    badgeEl.textContent = isDev ? t(currentLang, 'dl.latestExp') : t(currentLang, 'dl.latestStable')
  }
  if (titleEl) {
    titleEl.textContent = `Haybale ${latest.mcVersion} · ${latest.tag}`
  }
  if (detailsEl) {
    detailsEl.textContent = `${t(currentLang, 'dl.released')} ${formatDate(latest.publishedAt)}`
  }
  if (commitEl) {
    const headCommit = latest.commits[0]
    if (headCommit) {
      commitEl.hidden = false
      commitEl.innerHTML = ''
      const msg = document.createElement('span')
      msg.textContent = headCommit.message
      const sha = document.createElement('a')
      sha.className = 'commit-sha'
      sha.href = `${REPO_URL}/commit/${headCommit.sha}`
      sha.target = '_blank'
      sha.rel = 'noreferrer'
      sha.textContent = headCommit.shortSha
      commitEl.append(msg, sha)
    } else {
      commitEl.hidden = true
    }
  }
  if (jarLink) {
    jarLink.href = latest.jar.browser_download_url
    jarLink.classList.remove('is-disabled')
  }
  if (startCmd) {
    startCmd.textContent = `java -Xms2G -Xmx4G -XX:+UseG1GC --add-modules=jdk.incubator.vector -jar ${latest.jar.name} --nogui`
  }

  const visible = showAllBuilds ? filtered : filtered.slice(0, INITIAL_VISIBLE_BUILDS)
  if (countEl) {
    if (visible.length < filtered.length) {
      countEl.textContent = t(currentLang, 'dl.showing', {
        v: selectedVersion,
        shown: visible.length,
        total: filtered.length,
      })
    } else {
      countEl.textContent =
        filtered.length === 1
          ? t(currentLang, 'dl.countOne', { v: selectedVersion })
          : t(currentLang, 'dl.countMany', { v: selectedVersion, n: filtered.length })
    }
  }

  if (listEl) {
    listEl.innerHTML = ''
    for (const build of visible) {
      listEl.appendChild(createTimelineRow(build))
    }
  }

  if (olderBtn) {
    if (filtered.length > INITIAL_VISIBLE_BUILDS) {
      olderBtn.hidden = false
      olderBtn.textContent = showAllBuilds
        ? t(currentLang, 'dl.showFewer')
        : t(currentLang, 'dl.viewAll', { n: filtered.length, v: selectedVersion })
    } else {
      olderBtn.hidden = true
    }
  }
}

function updateHeroDownloadLabel(): void {
  const heroDownload = document.getElementById('hero-download') as HTMLAnchorElement | null
  if (!heroDownload) return
  const stableBuilds = allBuilds.filter((b) => !b.isDev)
  const primaryBuild = stableBuilds[0] ?? allBuilds[0]
  heroDownload.href = '/downloads/'
  heroDownload.textContent = primaryBuild
    ? `${t(currentLang, 'hero.download')} ${primaryBuild.tag}`
    : t(currentLang, 'hero.download')
}

function setupThemeToggle(): void {
  const button = document.getElementById('theme-toggle')
  if (!button) return

  const updateState = (): void => {
    const isDark = document.documentElement.dataset.theme === 'dark'
    button.setAttribute('aria-checked', String(isDark))
    button.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode')
  }

  updateState()
  button.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem('haybale-theme', next)
    updateState()
  })
}

function setupLanguagePicker(): void {
  const toggleBtn = document.getElementById('lang-toggle')
  const codeEl = document.getElementById('lang-code')
  const menuEl = document.getElementById('lang-menu')

  const refreshUI = (): void => {
    applyTranslations(currentLang)
    const active = LANGUAGES.find((l) => l.code === currentLang) ?? LANGUAGES[0]
    if (codeEl) codeEl.textContent = active.short
    updateHeroDownloadLabel()
    if (allBuilds.length > 0) {
      renderSelectedVersion()
    }
    if (menuEl) {
      menuEl.querySelectorAll<HTMLButtonElement>('.lang-option').forEach((opt) => {
        opt.classList.toggle('is-active', opt.dataset.lang === currentLang)
      })
    }
  }

  if (menuEl && toggleBtn) {
    menuEl.innerHTML = ''
    for (const lang of LANGUAGES) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.role = 'menuitem'
      btn.className = `lang-option${lang.code === currentLang ? ' is-active' : ''}`
      btn.dataset.lang = lang.code

      const name = document.createElement('span')
      name.textContent = lang.label
      const code = document.createElement('span')
      code.className = 'lang-option-code'
      code.textContent = lang.short

      btn.append(name, code)
      btn.addEventListener('click', () => {
        currentLang = lang.code
        saveLang(lang.code)
        menuEl.hidden = true
        toggleBtn.setAttribute('aria-expanded', 'false')
        refreshUI()
      })
      menuEl.appendChild(btn)
    }

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation()
      const open = menuEl.hidden
      menuEl.hidden = !open
      toggleBtn.setAttribute('aria-expanded', String(open))
    })

    document.addEventListener('click', (e) => {
      if (!menuEl.hidden && !menuEl.contains(e.target as Node) && e.target !== toggleBtn) {
        menuEl.hidden = true
        toggleBtn.setAttribute('aria-expanded', 'false')
      }
    })

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menuEl.hidden) {
        menuEl.hidden = true
        toggleBtn.setAttribute('aria-expanded', 'false')
      }
    })
  }

  refreshUI()
}

function bindCopyButton(btnId: string, sourceId: string): void {
  const btn = document.getElementById(btnId)
  const src = document.getElementById(sourceId)
  if (!btn || !src) return

  let timer: number | undefined
  btn.addEventListener('click', async () => {
    const text = src.textContent?.trim() ?? ''
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      btn.textContent = t(currentLang, 'dl.copied')
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        btn.textContent = t(currentLang, 'dl.copy')
      }, 1500)
    } catch {
      btn.textContent = 'Failed'
    }
  })
}

function setupTabs(): void {
  const tabs = document.querySelectorAll<HTMLButtonElement>('.setup-tab')
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab
      tabs.forEach((t) => {
        const active = t === tab
        t.classList.toggle('is-active', active)
        t.setAttribute('aria-selected', String(active))
      })
      const javaPane = document.getElementById('tab-java')
      const pteroPane = document.getElementById('tab-pterodactyl')
      if (javaPane) javaPane.hidden = target !== 'java'
      if (pteroPane) pteroPane.hidden = target !== 'pterodactyl'
    })
  })

  const previewTabs = document.querySelectorAll<HTMLButtonElement>('.preview-tab')
  previewTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.preview
      previewTabs.forEach((t) => {
        const active = t === tab
        t.classList.toggle('is-active', active)
        t.setAttribute('aria-selected', String(active))
      })
      const cfgPane = document.getElementById('preview-config')
      const conPane = document.getElementById('preview-console')
      if (cfgPane) cfgPane.hidden = target !== 'config'
      if (conPane) conPane.hidden = target !== 'console'
    })
  })
}

function readCache(): CachedPayload | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedPayload
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return null
    return parsed
  } catch {
    return null
  }
}

function writeCache(payload: CachedPayload): void {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

async function fetchData(): Promise<CachedPayload | null> {
  const cached = readCache()
  if (cached) return cached

  const [releasesRes, tagsRes, mainRes, devRes] = await Promise.allSettled([
    fetchJson<GitHubRelease[]>(RELEASES_API),
    fetchJson<GitHubTag[]>(TAGS_API),
    fetchJson<GitHubCommit[]>(MAIN_COMMITS_API),
    fetchJson<GitHubCommit[]>(DEV_COMMITS_API),
  ])

  if (releasesRes.status !== 'fulfilled') return null

  const payload: CachedPayload = {
    fetchedAt: Date.now(),
    releases: releasesRes.value,
    tags: tagsRes.status === 'fulfilled' ? tagsRes.value : [],
    mainCommits: mainRes.status === 'fulfilled' ? mainRes.value : [],
    devCommits: devRes.status === 'fulfilled' ? devRes.value : [],
  }
  writeCache(payload)
  return payload
}

function renderFallback(): void {
  const latestDetails = document.getElementById('latest-details')
  const listEl = document.getElementById('releases-list')
  if (latestDetails) latestDetails.textContent = 'Open GitHub Releases to download the latest JAR.'
  if (listEl) {
    listEl.innerHTML = ''
    const li = document.createElement('li')
    li.className = 'timeline-empty'
    const link = document.createElement('a')
    link.href = RELEASES_PAGE
    link.target = '_blank'
    link.rel = 'noreferrer'
    link.textContent = 'View all releases on GitHub →'
    li.appendChild(link)
    listEl.appendChild(li)
  }
}

async function loadReleases(): Promise<void> {
  try {
    const payload = await fetchData()
    if (!payload) {
      renderFallback()
      return
    }

    allBuilds = parseReleases(payload)
    if (allBuilds.length === 0) {
      renderFallback()
      return
    }

    updateHeroDownloadLabel()

    // Sort all Minecraft versions ascending (e.g. 26.3 -> 26.4 -> 26.4.1), defaulting to newest stable
    versionOrder = Array.from(new Set(allBuilds.map((b) => b.mcVersion))).sort(compareVersionsAsc)
    const stableVersions = versionOrder.filter((v) =>
      allBuilds.some((b) => b.mcVersion === v && !b.isDev),
    )
    selectedVersion =
      stableVersions[stableVersions.length - 1] ?? versionOrder[versionOrder.length - 1]

    const olderBtn = document.getElementById('toggle-older-builds')
    olderBtn?.addEventListener('click', () => {
      showAllBuilds = !showAllBuilds
      renderSelectedVersion()
    })

    renderVersionPills()
    renderSelectedVersion()
  } catch {
    renderFallback()
  }
}

function setupHeroSwirls(): void {
  const canvas = document.getElementById('hero-swirls') as HTMLCanvasElement | null
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  interface SwirlRibbon {
    baseY: number
    amp1: number
    amp2: number
    freq1: number
    freq2: number
    speed1: number
    speed2: number
    phase1: number
    phase2: number
    swirlAmp: number
    swirlFreq: number
    accent: boolean
    width: number
    alpha: number
  }

  const rand = (min: number, max: number): number => min + Math.random() * (max - min)

  // Randomized set of continuous connected flowing swirl ribbons
  const ribbons: SwirlRibbon[] = Array.from({ length: 8 }, (_, i) => {
    const accent = i === 1 || i === 4 || i === 6
    return {
      baseY: 0.12 + (i / 7.2) * 0.76 + rand(-0.04, 0.04),
      amp1: rand(34, 72),
      amp2: rand(18, 42),
      freq1: rand(0.0024, 0.0048),
      freq2: rand(0.005, 0.009),
      speed1: rand(1.15, 2.05) * (Math.random() < 0.5 ? 1 : -1),
      speed2: rand(1.55, 2.75) * (Math.random() < 0.5 ? 1 : -1),
      phase1: rand(0, Math.PI * 2),
      phase2: rand(0, Math.PI * 2),
      swirlAmp: rand(24, 52),
      swirlFreq: rand(0.0035, 0.007),
      accent,
      width: accent ? rand(1.6, 2.2) : rand(1.1, 1.6),
      alpha: accent ? rand(0.28, 0.42) : rand(0.32, 0.52),
    }
  })

  let width = 0
  let height = 0
  let visible = true
  let rafId = 0
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const resize = (): void => {
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = Math.max(1, Math.floor(rect.width))
    height = Math.max(1, Math.floor(rect.height))
    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  const drawFrame = (timeMs: number): void => {
    const t = timeMs * 0.001
    const styles = getComputedStyle(document.documentElement)
    const brandColor = styles.getPropertyValue('--brand').trim() || '#e5a94c'
    const neutralColor = styles.getPropertyValue('--border').trim() || '#2e2e32'

    ctx.clearRect(0, 0, width, height)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    const step = 18
    for (const r of ribbons) {
      ctx.beginPath()
      const anchorY = r.baseY * height
      for (let x = -step; x <= width + step; x += step) {
        const swirl = Math.sin(x * r.swirlFreq + t * r.speed2 * 1.3 + r.phase2) * r.swirlAmp
        const y =
          anchorY +
          Math.sin(x * r.freq1 + t * r.speed1 + r.phase1) * r.amp1 +
          Math.cos((x + swirl) * r.freq2 - t * r.speed2 + r.phase2) * r.amp2
        if (x === -step) {
          ctx.moveTo(x, y)
        } else {
          ctx.lineTo(x, y)
        }
      }
      ctx.strokeStyle = r.accent ? brandColor : neutralColor
      ctx.globalAlpha = r.alpha
      ctx.lineWidth = r.width
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  const loop = (now: number): void => {
    if (!visible) {
      rafId = 0
      return
    }
    drawFrame(now)
    rafId = window.requestAnimationFrame(loop)
  }

  resize()
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      resize()
      if (reducedMotion) drawFrame(0)
    })
    ro.observe(canvas)
  } else {
    window.addEventListener('resize', resize)
  }

  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true
        if (visible && !reducedMotion && !rafId) {
          rafId = window.requestAnimationFrame(loop)
        }
      },
      { threshold: 0 },
    )
    io.observe(canvas)
  }

  if (reducedMotion) {
    drawFrame(0)
  } else {
    rafId = window.requestAnimationFrame(loop)
  }
}

setupThemeToggle()
setupLanguagePicker()
setupTabs()
setupHeroSwirls()
bindCopyButton('copy-cmd', 'start-command')
bindCopyButton('copy-egg', 'egg-url')
void loadReleases()
