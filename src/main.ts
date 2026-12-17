import './style.css'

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
  assets: ReleaseAsset[]
}

interface ParsedBuild {
  mcVersion: string
  tag: string
  publishedAt: string
  isDev: boolean
  jar: ReleaseAsset
}

const RELEASES_API = 'https://api.github.com/repos/HaybaleMC/Haybale/releases?per_page=30'
const RELEASES_PAGE = 'https://github.com/HaybaleMC/Haybale/releases'

const ICON_DOWNLOAD =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" fill-rule="evenodd" clip-rule="evenodd"><path d="M3 14.25C3.41421 14.25 3.75 14.5858 3.75 15C3.75 16.4354 3.75159 17.4365 3.85315 18.1919C3.9518 18.9257 4.13225 19.3142 4.40901 19.591C4.68577 19.8678 5.07435 20.0482 5.80812 20.1469C6.56347 20.2484 7.56459 20.25 9 20.25H15C16.4354 20.25 17.4365 20.2484 18.1919 20.1469C18.9257 20.0482 19.3142 19.8678 19.591 19.591C19.8678 19.3142 20.0482 18.9257 20.1469 18.1919C20.2484 17.4365 20.25 16.4354 20.25 15C20.25 14.5858 20.5858 14.25 21 14.25C21.4142 14.25 21.75 14.5858 21.75 15V15.0549C21.75 16.4225 21.75 17.5248 21.6335 18.3918C21.5125 19.2919 21.2536 20.0497 20.6517 20.6516C20.0497 21.2536 19.2919 21.5125 18.3918 21.6335C17.5248 21.75 16.4225 21.75 15.0549 21.75H8.94513C7.57754 21.75 6.47522 21.75 5.60825 21.6335C4.70814 21.5125 3.95027 21.2536 3.34835 20.6517C2.74643 20.0497 2.48754 19.2919 2.36652 18.3918C2.24996 17.5248 2.24998 16.4225 2.25 15.0549C2.25 15.0366 2.25 15.0183 2.25 15C2.25 14.5858 2.58579 14.25 3 14.25Z" opacity=".5"/><path d="M12 16.75C12.2106 16.75 12.4114 16.6615 12.5535 16.5061L16.5535 12.1311C16.833 11.8254 16.8118 11.351 16.5061 11.0715C16.2004 10.792 15.726 10.8132 15.4465 11.1189L12.75 14.0682V3C12.75 2.58579 12.4142 2.25 12 2.25C11.5858 2.25 11.25 2.58579 11.25 3V14.0682L8.55353 11.1189C8.27403 10.8132 7.79963 10.792 7.49393 11.0715C7.18823 11.351 7.16698 11.8254 7.44648 12.1311L11.4465 16.5061C11.5886 16.6615 11.7894 16.75 12 16.75Z"/></g></svg>'

let stableBuilds: ParsedBuild[] = []
let devBuilds: ParsedBuild[] = []
let activeChannel: 'stable' | 'dev' = 'stable'
let selectedVersion = ''
let showAllBuilds = false

function formatBytes(bytes: number): string {
  if (bytes <= 0) return ''
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function findJarAsset(assets: ReleaseAsset[]): ReleaseAsset | undefined {
  return assets.find((a) => a.name.startsWith('haybale-') && a.name.endsWith('.jar'))
}

function parseRelease(release: GitHubRelease): ParsedBuild | null {
  if (release.draft) return null
  const jar = findJarAsset(release.assets)
  if (!jar) return null
  const match = /^v?([0-9.]+)-/.exec(release.tag_name)
  const isDev =
    release.prerelease || /-(alpha|beta|rc|dev)\b/i.test(release.tag_name)
  return {
    mcVersion: match ? match[1] : '26.3',
    tag: release.tag_name,
    publishedAt: release.published_at,
    isDev,
    jar,
  }
}

function createBuildRow(build: ParsedBuild): HTMLDivElement {
  const row = document.createElement('div')
  row.className = 'build-row'

  const tag = document.createElement('span')
  tag.className = 'build-tag'
  tag.textContent = build.tag

  const meta = document.createElement('span')
  meta.className = 'build-meta'
  meta.textContent = `${formatDate(build.publishedAt)} · ${formatBytes(build.jar.size)}`

  const dl = document.createElement('a')
  dl.className = 'build-dl'
  dl.href = build.jar.browser_download_url
  dl.innerHTML = ICON_DOWNLOAD
  dl.title = `Download ${build.jar.name}`
  dl.setAttribute('aria-label', `Download ${build.jar.name}`)

  row.append(tag, meta, dl)
  return row
}

function setupThemeToggle(): void {
  const button = document.getElementById('theme-toggle')
  if (!button) return

  const updateLabel = (): void => {
    const isDark = document.documentElement.dataset.theme === 'dark'
    button.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode')
  }

  updateLabel()
  button.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem('haybale-theme', next)
    updateLabel()
  })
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
      btn.textContent = 'Copied'
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        btn.textContent = 'Copy'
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
}

function getActivePool(): ParsedBuild[] {
  return activeChannel === 'dev' ? devBuilds : stableBuilds
}

function syncVersionSelect(): void {
  const pool = getActivePool()
  const versions = Array.from(new Set(pool.map((b) => b.mcVersion)))
  const selectEl = document.getElementById('mc-version-select') as HTMLSelectElement | null
  if (!selectEl) return

  selectEl.innerHTML = ''
  if (versions.length === 0) {
    const opt = document.createElement('option')
    opt.value = ''
    opt.textContent = '—'
    selectEl.appendChild(opt)
    selectedVersion = ''
    return
  }

  for (const v of versions) {
    const opt = document.createElement('option')
    opt.value = v
    opt.textContent = v
    selectEl.appendChild(opt)
  }

  if (!versions.includes(selectedVersion)) {
    selectedVersion = versions[0]
  }
  selectEl.value = selectedVersion
}

function renderActiveChannel(): void {
  const pool = getActivePool()
  const noticeEl = document.getElementById('channel-notice')
  const toggleBtn = document.getElementById('toggle-channel') as HTMLButtonElement | null
  const toggleLabel = document.getElementById('channel-toggle-label')

  const isDev = activeChannel === 'dev'
  if (noticeEl) noticeEl.hidden = !isDev
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-pressed', String(isDev))
    toggleBtn.classList.toggle('is-active', isDev)
  }
  if (toggleLabel) {
    if (isDev) {
      const stableVer = stableBuilds[0]?.mcVersion
      toggleLabel.textContent = stableVer
        ? `Back to stable builds (${stableVer})`
        : 'Back to stable builds'
    } else {
      const devVer = devBuilds[0]?.mcVersion
      toggleLabel.textContent = devVer
        ? `Toggle experimental builds (${devVer})`
        : 'Toggle experimental builds'
    }
  }

  syncVersionSelect()

  const titleEl = document.getElementById('latest-title')
  const detailsEl = document.getElementById('latest-details')
  const jarLink = document.getElementById('latest-jar-link') as HTMLAnchorElement | null
  const startCmd = document.getElementById('start-command')
  const headingEl = document.getElementById('builds-heading')
  const countEl = document.getElementById('builds-count')
  const listEl = document.getElementById('releases-list')
  const olderBtn = document.getElementById('toggle-older-builds') as HTMLButtonElement | null

  const filtered = pool.filter((b) => b.mcVersion === selectedVersion)

  if (filtered.length === 0) {
    if (titleEl) titleEl.textContent = isDev ? 'No dev builds yet' : 'No stable builds'
    if (detailsEl) {
      detailsEl.textContent = isDev
        ? 'Development builds appear here once published.'
        : 'Check GitHub Releases.'
    }
    if (jarLink) {
      jarLink.href = RELEASES_PAGE
      jarLink.classList.add('is-disabled')
    }
    if (headingEl) headingEl.textContent = isDev ? 'Experimental Builds' : 'Builds'
    if (countEl) countEl.textContent = '0 builds'
    if (listEl) {
      listEl.innerHTML = ''
      const msg = document.createElement('p')
      msg.className = 'download-meta'
      msg.textContent = isDev
        ? 'No experimental builds are published yet.'
        : 'No builds available.'
      listEl.appendChild(msg)
    }
    if (olderBtn) olderBtn.hidden = true
    return
  }

  const latest = filtered[0]
  if (titleEl) {
    titleEl.textContent = `Download Haybale ${latest.tag}`
  }
  if (detailsEl) {
    detailsEl.textContent = `${formatBytes(latest.jar.size)} · ${formatDate(latest.publishedAt)}`
  }
  if (jarLink) {
    jarLink.href = latest.jar.browser_download_url
    jarLink.classList.remove('is-disabled')
  }
  if (startCmd) {
    startCmd.textContent = `java -Xms2G -Xmx4G -XX:+UseG1GC -jar ${latest.jar.name} --nogui`
  }

  if (headingEl) {
    headingEl.textContent = isDev
      ? `Experimental ${selectedVersion}`
      : `Builds for ${selectedVersion}`
  }
  if (countEl) {
    countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'build' : 'builds'}`
  }

  if (!listEl) return
  const visible = showAllBuilds ? filtered : filtered.slice(0, 5)
  listEl.innerHTML = ''
  for (const build of visible) {
    listEl.appendChild(createBuildRow(build))
  }

  if (olderBtn) {
    if (filtered.length > 5) {
      olderBtn.hidden = false
      olderBtn.textContent = showAllBuilds
        ? 'Show fewer'
        : `Show all ${filtered.length} builds`
    } else {
      olderBtn.hidden = true
    }
  }
}

function setupChannelToggle(): void {
  const btn = document.getElementById('toggle-channel')
  if (!btn) return
  btn.addEventListener('click', () => {
    activeChannel = activeChannel === 'stable' ? 'dev' : 'stable'
    showAllBuilds = false
    renderActiveChannel()
  })
}

function renderFallback(): void {
  const heroMeta = document.getElementById('hero-meta')
  const latestDetails = document.getElementById('latest-details')
  const listEl = document.getElementById('releases-list')
  if (heroMeta) heroMeta.textContent = 'Paperclip builds are published on GitHub Releases.'
  if (latestDetails) latestDetails.textContent = 'Open GitHub Releases to download the latest JAR.'
  if (listEl) {
    listEl.innerHTML = ''
    const link = document.createElement('a')
    link.href = RELEASES_PAGE
    link.target = '_blank'
    link.rel = 'noreferrer'
    link.textContent = 'View all releases on GitHub →'
    listEl.appendChild(link)
  }
}

async function loadReleases(): Promise<void> {
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!response.ok) {
      renderFallback()
      return
    }
    const raw = (await response.json()) as GitHubRelease[]
    const parsed = raw.map(parseRelease).filter((b): b is ParsedBuild => b !== null)
    if (parsed.length === 0) {
      renderFallback()
      return
    }

    stableBuilds = parsed.filter((b) => !b.isDev)
    devBuilds = parsed.filter((b) => b.isDev)

    const primaryBuild = stableBuilds[0] ?? parsed[0]
    const heroDownload = document.getElementById('hero-download') as HTMLAnchorElement | null
    const heroMeta = document.getElementById('hero-meta')
    if (heroDownload) {
      heroDownload.href = '/downloads/'
      heroDownload.textContent = `Download ${primaryBuild.tag}`
    }
    if (heroMeta) {
      heroMeta.textContent = `${primaryBuild.jar.name} · ${formatBytes(primaryBuild.jar.size)} · Released ${formatDate(primaryBuild.publishedAt)}`
    }

    const selectEl = document.getElementById('mc-version-select') as HTMLSelectElement | null
    selectEl?.addEventListener('change', () => {
      selectedVersion = selectEl.value
      showAllBuilds = false
      renderActiveChannel()
    })

    const olderBtn = document.getElementById('toggle-older-builds')
    olderBtn?.addEventListener('click', () => {
      showAllBuilds = !showAllBuilds
      renderActiveChannel()
    })

    if (stableBuilds.length === 0 && devBuilds.length > 0) {
      activeChannel = 'dev'
    }
    renderActiveChannel()
  } catch {
    renderFallback()
  }
}

setupThemeToggle()
setupTabs()
setupChannelToggle()
bindCopyButton('copy-cmd', 'start-command')
bindCopyButton('copy-egg', 'egg-url')
void loadReleases()
