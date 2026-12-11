

type LoadingScreenProps = {
  progress: number
  error: string | null
  onRetry: () => void
}

export function LoadingScreen({
  progress,
  error,
  onRetry,
}: LoadingScreenProps) {
  return (
    <section className="loading-screen" aria-live="polite">
   <div className="loading-mark" aria-hidden="true">
  <img src="/webicon.jpg" alt="" className="loading-logo" />
</div>
      <h1>PAPER ARMY</h1>
      <p>{error ?? 'Preparing the battlefield...'}</p>

      {error ? (
        <button type="button" className="loading-retry" onClick={onRetry}>
          Retry loading
        </button>
      ) : (
        <div
          className="loading-progress"
          role="progressbar"
          aria-label="Loading game"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
      )}
    </section>
  )
}
