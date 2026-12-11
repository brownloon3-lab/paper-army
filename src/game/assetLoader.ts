const ESSENTIAL_AUDIO = [
  '/audio/background-music.mp3',
  '/audio/war-start.mp3',
] as const

export type LoadingProgress = {
  progress: number
  message: string
}

function loadAudio(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio()
    audio.preload = 'auto'

    const cleanup = () => {
      audio.removeEventListener('canplaythrough', handleReady)
      audio.removeEventListener('error', handleError)
    }
    const handleReady = () => {
      cleanup()
      resolve()
    }
    const handleError = () => {
      cleanup()
      reject(new Error(`Could not load ${url}`))
    }

    audio.addEventListener('canplaythrough', handleReady, { once: true })
    audio.addEventListener('error', handleError, { once: true })
    audio.src = url
    audio.load()
  })
}

export async function loadEssentialAssets(
  onProgress: (value: LoadingProgress) => void,
): Promise<void> {
  onProgress({ progress: 10, message: 'Preparing the battlefield...' })

  await Promise.all(
    ESSENTIAL_AUDIO.map(async (url, index) => {
      await loadAudio(url)
      onProgress({
        progress: 30 + ((index + 1) / ESSENTIAL_AUDIO.length) * 50,
        message: 'Loading battlefield audio...',
      })
    }),
  )

  onProgress({ progress: 90, message: 'Initializing the battlefield...' })
  await document.fonts.ready
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )
  onProgress({ progress: 100, message: 'Battlefield ready' })
}
