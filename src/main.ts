import './style.css'

interface ReleaseAsset {
  name: string
  browser_download_url: string
  size: number
}

interface GitHubRelease {
  tag_name: string
  name: string | null
  html_url: string
  published_at: string
  draft: boolean
  assets: ReleaseAsset[]
}

const RELEASES_API = 'https://api.github.com/repos/HaybaleMC/Haybale/releases?per_page=10'
const RELEASES_PAGE = 'https://github.com/HaybaleMC/Haybale/releases'

function formatBytes(bytes: number): string {
  if (bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return `${mb.toFixed(1)} MB`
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

function setupThemeToggle(): void {
  const button = document.getElementById('theme-toggle')
  const icon = document.getElementById('theme-icon')
  if (!button || !icon) return

  const render = (): void => {
    const isDark = document.documentElement.dataset.theme === 'dark'
    icon.textContent = isDark ? '☀' : '☾'
    button.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode')
  }

  render()

  button.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    localStorage.setItem('haybale-theme', next)
    render()
  })
}

function setupCopyCommand(): void {
  const copyBtn = document.getElementById('copy-cmd')
  const cmdEl = document.getElementById('start-command')
  if (!copyBtn || !cmdEl) return

  let resetTimer: number | undefined
  copyBtn.addEventListener('click', async () => {
    const text = cmdEl.textContent?.trim() ?? ''
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      copyBtn.textContent = 'Copied'
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        copyBtn.textContent = 'Copy'
      }, 1600)
    } catch {
      copyBtn.textContent = 'Failed'
    }
  })
}

function renderFallback(): void {
  const heroMeta = document.getElementById('hero-meta')
  const latestDetails = document.getElementById('latest-details')
  const listEl = document.getElementById('releases-list')
  if (heroMeta) {
    heroMeta.textContent = 'Latest Paperclip builds are published on GitHub Releases.'
  }
  if (latestDetails) {
    latestDetails.textContent = 'Open GitHub Releases to download the latest Paperclip JAR.'
  }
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
    const releases = raw.filter((r) => !r.draft && findJarAsset(r.assets) !== undefined)
    if (releases.length === 0) {
      renderFallback()
      return
    }

    const latest = releases[0]
    const latestJar = findJarAsset(latest.assets)
    if (!latestJar) {
      renderFallback()
      return
    }
    const latestSha = findShaAsset(latest.assets, latestJar.name)
    const published = formatDate(latest.published_at)
    const size = formatBytes(latestJar.size)

    const heroDownload = document.getElementById('hero-download') as HTMLAnchorElement | null
    const heroMeta = document.getElementById('hero-meta')
    const latestTitle = document.getElementById('latest-title')
    const latestDetails = document.getElementById('latest-details')
    const latestJarLink = document.getElementById('latest-jar-link') as HTMLAnchorElement | null
    const latestShaLink = document.getElementById('latest-sha-link') as HTMLAnchorElement | null
    const startCommand = document.getElementById('start-command')

    if (heroDownload) {
      heroDownload.href = latestJar.browser_download_url
      heroDownload.textContent = `Download ${latest.tag_name}`
    }
    if (heroMeta) {
      heroMeta.textContent = `${latestJar.name} · ${size} · Released ${published}`
    }
    if (latestTitle) {
      latestTitle.textContent = `Haybale ${latest.tag_name}`
    }
    if (latestDetails) {
      latestDetails.textContent = `${latestJar.name} · ${size} · Released ${published}`
    }
    if (latestJarLink) {
      latestJarLink.href = latestJar.browser_download_url
      latestJarLink.textContent = `Download ${latestJar.name}`
    }
    if (latestShaLink && latestSha) {
      latestShaLink.href = latestSha.browser_download_url
      latestShaLink.hidden = false
    }
    if (startCommand) {
      startCommand.textContent = `java -Xms2G -Xmx4G -XX:+UseG1GC -jar ${latestJar.name} --nogui`
    }

    const listEl = document.getElementById('releases-list')
    if (listEl) {
      listEl.innerHTML = ''
      for (const release of releases.slice(0, 5)) {
        const jar = findJarAsset(release.assets)
        if (!jar) continue

        const row = document.createElement('div')
        row.className = 'release-row'

        const left = document.createElement('div')
        left.className = 'release-left'

        const tagLink = document.createElement('a')
        tagLink.className = 'release-tag'
        tagLink.href = release.html_url
        tagLink.target = '_blank'
        tagLink.rel = 'noreferrer'
        tagLink.textContent = release.tag_name

        const dateSpan = document.createElement('span')
        dateSpan.className = 'release-date'
        dateSpan.textContent = formatDate(release.published_at)

        left.append(tagLink, dateSpan)

        const right = document.createElement('div')
        right.className = 'release-right'

        const sizeSpan = document.createElement('span')
        sizeSpan.className = 'release-size'
        sizeSpan.textContent = formatBytes(jar.size)

        const dlLink = document.createElement('a')
        dlLink.href = jar.browser_download_url
        dlLink.textContent = jar.name

        right.append(sizeSpan, dlLink)
        row.append(left, right)
        listEl.appendChild(row)
      }
    }
  } catch {
    renderFallback()
  }
}

setupThemeToggle()
setupCopyCommand()
void loadReleases()
