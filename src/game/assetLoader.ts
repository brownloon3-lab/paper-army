export type LoadingProgress = {
  progress: number
  message: string
}

export async function loadEssentialAssets(
  onProgress: (value: LoadingProgress) => void,
): Promise<void> {
  onProgress({ progress: 35, message: 'Preparing the battlefield...' })
  await document.fonts.ready
  onProgress({ progress: 75, message: 'Initializing the battlefield...' })
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )
  onProgress({ progress: 100, message: 'Battlefield ready' })
}
