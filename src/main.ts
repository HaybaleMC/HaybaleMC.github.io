import './style.css'

interface ReleaseAsset {
  name: string
  browser_download_url: string
  size: number
}

interface GitHubRelease {
  tag_name: string
  name: string | null
  body: string | null
  html_url: string
  published_at: string
  draft: boolean
  assets: ReleaseAsset[]
}

interface ParsedBuild {
  mcVersion: string
  buildNumber: string
  tag: string
  summary: string
  publishedAt: string
  htmlUrl: string
  jar: ReleaseAsset
  sha?: ReleaseAsset
}

const RELEASES_API = 'https://api.github.com/repos/HaybaleMC/Haybale/releases?per_page=30'
const RELEASES_PAGE = 'https://github.com/HaybaleMC/Haybale/releases'

const ICON_DOWNLOAD =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" fill-rule="evenodd" clip-rule="evenodd"><path d="M3 14.25C3.41421 14.25 3.75 14.5858 3.75 15C3.75 16.4354 3.75159 17.4365 3.85315 18.1919C3.9518 18.9257 4.13225 19.3142 4.40901 19.591C4.68577 19.8678 5.07435 20.0482 5.80812 20.1469C6.56347 20.2484 7.56459 20.25 9 20.25H15C16.4354 20.25 17.4365 20.2484 18.1919 20.1469C18.9257 20.0482 19.3142 19.8678 19.591 19.591C19.8678 19.3142 20.0482 18.9257 20.1469 18.1919C20.2484 17.4365 20.25 16.4354 20.25 15C20.25 14.5858 20.5858 14.25 21 14.25C21.4142 14.25 21.75 14.5858 21.75 15V15.0549C21.75 16.4225 21.75 17.5248 21.6335 18.3918C21.5125 19.2919 21.2536 20.0497 20.6517 20.6516C20.0497 21.2536 19.2919 21.5125 18.3918 21.6335C17.5248 21.75 16.4225 21.75 15.0549 21.75H8.94513C7.57754 21.75 6.47522 21.75 5.60825 21.6335C4.70814 21.5125 3.95027 21.2536 3.34835 20.6517C2.74643 20.0497 2.48754 19.2919 2.36652 18.3918C2.24996 17.5248 2.24998 16.4225 2.25 15.0549C2.25 15.0366 2.25 15.0183 2.25 15C2.25 14.5858 2.58579 14.25 3 14.25Z" opacity=".5"/><path d="M12 16.75C12.2106 16.75 12.4114 16.6615 12.5535 16.5061L16.5535 12.1311C16.833 11.8254 16.8118 11.351 16.5061 11.0715C16.2004 10.792 15.726 10.8132 15.4465 11.1189L12.75 14.0682V3C12.75 2.58579 12.4142 2.25 12 2.25C11.5858 2.25 11.25 2.58579 11.25 3V14.0682L8.55353 11.1189C8.27403 10.8132 7.79963 10.792 7.49393 11.0715C7.18823 11.351 7.16698 11.8254 7.44648 12.1311L11.4465 16.5061C11.5886 16.6615 11.7894 16.75 12 16.75Z"/></g></svg>'

const ICON_COPY =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.59961 11.3974C6.59961 8.67119 6.59961 7.3081 7.44314 6.46118C8.28667 5.61426 9.64432 5.61426 12.3596 5.61426H15.2396C17.9549 5.61426 19.3125 5.61426 20.1561 6.46118C20.9996 7.3081 20.9996 8.6712 20.9996 11.3974V16.2167C20.9996 18.9429 20.9996 20.306 20.1561 21.1529C19.3125 21.9998 17.9549 21.9998 15.2396 21.9998H12.3596C9.64432 21.9998 8.28667 21.9998 7.44314 21.1529C6.59961 20.306 6.59961 18.9429 6.59961 16.2167V11.3974Z"/><path fill="currentColor" d="M4.17157 3.17157C3 4.34315 3 6.22876 3 10V12C3 15.7712 3 17.6569 4.17157 18.8284C4.78913 19.446 5.6051 19.738 6.79105 19.8761C6.59961 19.0353 6.59961 17.8796 6.59961 16.2167V11.3974C6.59961 8.6712 6.59961 7.3081 7.44314 6.46118C8.28667 5.61426 9.64432 5.61426 12.3596 5.61426H15.2396C16.8915 5.61426 18.0409 5.61426 18.8777 5.80494C18.7403 4.61146 18.4484 3.79154 17.8284 3.17157C16.6569 2 14.7712 2 11 2C7.22876 2 5.34315 2 4.17157 3.17157Z" opacity=".5"/></svg>'

const ICON_NOTES =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.3116 12.6473L20.8293 10.7154C21.4335 8.46034 21.7356 7.3328 21.5081 6.35703C21.3285 5.58657 20.9244 4.88668 20.347 4.34587C19.6157 3.66095 18.4881 3.35883 16.2331 2.75458C13.978 2.15033 12.8504 1.84821 11.8747 2.07573C11.1042 2.25537 10.4043 2.65945 9.86351 3.23687C9.27709 3.86298 8.97128 4.77957 8.51621 6.44561C8.43979 6.7254 8.35915 7.02633 8.27227 7.35057L8.27222 7.35077L7.75458 9.28263C7.15033 11.5377 6.84821 12.6652 7.07573 13.641C7.25537 14.4115 7.65945 15.1114 8.23687 15.6522C8.96815 16.3371 10.0957 16.6392 12.3508 17.2435L12.3508 17.2435C14.3834 17.7881 15.4999 18.0873 16.415 17.9744C16.5152 17.9621 16.6129 17.9448 16.7092 17.9223C17.4796 17.7427 18.1795 17.3386 18.7203 16.7612C19.4052 16.0299 19.7074 14.9024 20.3116 12.6473Z"/><path fill="currentColor" d="M16.4149 17.9745C16.2064 18.6128 15.8398 19.1903 15.347 19.6519C14.6157 20.3368 13.4881 20.6389 11.2331 21.2432C8.97798 21.8474 7.85044 22.1496 6.87466 21.922C6.10421 21.7424 5.40432 21.3383 4.86351 20.7609C4.17859 20.0296 3.87647 18.9021 3.27222 16.647L2.75458 14.7152C2.15033 12.4601 1.84821 11.3325 2.07573 10.3568C2.25537 9.5863 2.65945 8.88641 3.23687 8.3456C3.96815 7.66068 5.09569 7.35856 7.35077 6.75431C7.7774 6.64 8.16369 6.53649 8.51621 6.44534C8.51624 6.44524 8.51618 6.44545 8.51621 6.44534C8.43979 6.72513 8.3591 7.02657 8.27222 7.35081L7.75458 9.28266C7.15033 11.5377 6.84821 12.6653 7.07573 13.6411C7.25537 14.4115 7.65945 15.1114 8.23687 15.6522C8.96815 16.3371 10.0957 16.6393 12.3508 17.2435C14.3833 17.7881 15.4999 18.0873 16.4149 17.9745Z" opacity=".5"/></svg>'

let allBuilds: ParsedBuild[] = []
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

function findShaAsset(assets: ReleaseAsset[], jarName: string): ReleaseAsset | undefined {
  return assets.find((a) => a.name === `${jarName}.sha256`)
}

function extractSummary(release: GitHubRelease): string {
  const body = release.body ?? ''
  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#') || line.startsWith('**Full Changelog**')) continue
    const cleaned = line
      .replace(/^[-*]\s+/, '')
      .replace(/\s+by\s+@\S+\s+in\s+https?:\/\/\S+$/i, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/`/g, '')
      .trim()
    if (cleaned.length > 0) return cleaned
  }
  return release.name || `Haybale ${release.tag_name}`
}

function parseRelease(release: GitHubRelease): ParsedBuild | null {
  if (release.draft) return null
  const jar = findJarAsset(release.assets)
  if (!jar) return null
  const match = /^v?([0-9.]+)-(\d+)$/.exec(release.tag_name)
  const mcVersion = match ? match[1] : '26.3'
  const buildNumber = match ? match[2] : release.tag_name
  return {
    mcVersion,
    buildNumber,
    tag: release.tag_name,
    summary: extractSummary(release),
    publishedAt: release.published_at,
    htmlUrl: release.html_url,
    jar,
    sha: findShaAsset(release.assets, jar.name),
  }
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

function renderBuildsForVersion(): void {
  const filtered = allBuilds.filter((b) => b.mcVersion === selectedVersion)
  if (filtered.length === 0) return

  const latest = filtered[0]
  const published = formatDate(latest.publishedAt)
  const size = formatBytes(latest.jar.size)

  const badgeEl = document.getElementById('latest-build-badge')
  const titleEl = document.getElementById('latest-title')
  const detailsEl = document.getElementById('latest-details')
  const jarLink = document.getElementById('latest-jar-link') as HTMLAnchorElement | null
  const jarLabel = document.getElementById('latest-jar-label')
  const shaLink = document.getElementById('latest-sha-link') as HTMLAnchorElement | null
  const notesLink = document.getElementById('latest-notes-link') as HTMLAnchorElement | null
  const startCmd = document.getElementById('start-command')

  if (badgeEl) badgeEl.textContent = `#${latest.buildNumber}`
  if (titleEl) titleEl.textContent = `Haybale ${latest.mcVersion} #${latest.buildNumber}`
  if (detailsEl) detailsEl.textContent = `${latest.jar.name} · ${size} · ${published}`
  if (jarLink) jarLink.href = latest.jar.browser_download_url
  if (jarLabel) jarLabel.textContent = `Download #${latest.buildNumber}`
  if (shaLink) {
    if (latest.sha) {
      shaLink.href = latest.sha.browser_download_url
      shaLink.hidden = false
    } else {
      shaLink.hidden = true
    }
  }
  if (notesLink) notesLink.href = latest.htmlUrl
  if (startCmd) {
    startCmd.textContent = `java -Xms2G -Xmx4G -XX:+UseG1GC -jar ${latest.jar.name} --nogui`
  }

  const headingEl = document.getElementById('builds-heading')
  const countEl = document.getElementById('builds-count')
  if (headingEl) headingEl.textContent = `Minecraft ${selectedVersion} Builds`
  if (countEl) countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'build' : 'builds'}`

  const listEl = document.getElementById('releases-list')
  const toggleBtn = document.getElementById('toggle-older-builds') as HTMLButtonElement | null
  if (!listEl) return

  const visible = showAllBuilds ? filtered : filtered.slice(0, 5)
  listEl.innerHTML = ''

  for (const build of visible) {
    const row = document.createElement('div')
    row.className = 'build-row'

    const num = document.createElement('span')
    num.className = 'build-num build-num-sm'
    num.textContent = `#${build.buildNumber}`

    const info = document.createElement('div')
    info.className = 'build-info'

    const headline = document.createElement('p')
    headline.className = 'build-headline'
    headline.textContent = build.summary

    const sub = document.createElement('p')
    sub.className = 'build-sub'
    sub.textContent = `${build.jar.name} · ${formatBytes(build.jar.size)}`

    info.append(headline, sub)

    const actions = document.createElement('div')
    actions.className = 'build-actions'

    const dateSpan = document.createElement('span')
    dateSpan.className = 'build-date'
    dateSpan.textContent = formatDate(build.publishedAt)
    actions.appendChild(dateSpan)

    const dl = document.createElement('a')
    dl.className = 'action-icon action-icon-primary'
    dl.href = build.jar.browser_download_url
    dl.title = `Download ${build.jar.name}`
    dl.setAttribute('aria-label', `Download ${build.jar.name}`)
    dl.innerHTML = ICON_DOWNLOAD
    actions.appendChild(dl)

    if (build.sha) {
      const sha = document.createElement('a')
      sha.className = 'action-icon'
      sha.href = build.sha.browser_download_url
      sha.title = `Download ${build.sha.name}`
      sha.setAttribute('aria-label', `SHA-256 for ${build.tag}`)
      sha.innerHTML = ICON_COPY
      actions.appendChild(sha)
    }

    const notes = document.createElement('a')
    notes.className = 'action-icon'
    notes.href = build.htmlUrl
    notes.target = '_blank'
    notes.rel = 'noreferrer'
    notes.title = `Release notes for ${build.tag}`
    notes.setAttribute('aria-label', `Release notes for ${build.tag}`)
    notes.innerHTML = ICON_NOTES
    actions.appendChild(notes)

    row.append(num, info, actions)
    listEl.appendChild(row)
  }

  if (toggleBtn) {
    if (filtered.length > 5) {
      toggleBtn.hidden = false
      toggleBtn.textContent = showAllBuilds
        ? 'Show fewer builds'
        : `Show all ${filtered.length} builds`
    } else {
      toggleBtn.hidden = true
    }
  }
}

function renderFallback(): void {
  const heroMeta = document.getElementById('hero-meta')
  const latestDetails = document.getElementById('latest-details')
  const listEl = document.getElementById('releases-list')
  if (heroMeta) heroMeta.textContent = 'Paperclip builds are published on GitHub Releases.'
  if (latestDetails) latestDetails.textContent = 'Open GitHub Releases to download the latest build.'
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
    allBuilds = raw.map(parseRelease).filter((b): b is ParsedBuild => b !== null)
    if (allBuilds.length === 0) {
      renderFallback()
      return
    }

    const newest = allBuilds[0]
    const heroDownload = document.getElementById('hero-download') as HTMLAnchorElement | null
    const heroMeta = document.getElementById('hero-meta')
    if (heroDownload) {
      heroDownload.href = newest.jar.browser_download_url
      heroDownload.textContent = `Download ${newest.tag}`
    }
    if (heroMeta) {
      heroMeta.textContent = `${newest.jar.name} · ${formatBytes(newest.jar.size)} · Released ${formatDate(newest.publishedAt)}`
    }

    const versions = Array.from(new Set(allBuilds.map((b) => b.mcVersion)))
    selectedVersion = versions[0]

    const selectEl = document.getElementById('mc-version-select') as HTMLSelectElement | null
    if (selectEl) {
      selectEl.innerHTML = ''
      for (const v of versions) {
        const opt = document.createElement('option')
        opt.value = v
        opt.textContent = v
        selectEl.appendChild(opt)
      }
      selectEl.value = selectedVersion
      selectEl.addEventListener('change', () => {
        selectedVersion = selectEl.value
        showAllBuilds = false
        renderBuildsForVersion()
      })
    }

    const toggleBtn = document.getElementById('toggle-older-builds')
    toggleBtn?.addEventListener('click', () => {
      showAllBuilds = !showAllBuilds
      renderBuildsForVersion()
    })

    renderBuildsForVersion()
  } catch {
    renderFallback()
  }
}

setupThemeToggle()
setupTabs()
bindCopyButton('copy-cmd', 'start-command')
bindCopyButton('copy-egg', 'egg-url')
void loadReleases()
