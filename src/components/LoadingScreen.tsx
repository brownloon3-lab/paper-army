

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
      <img
        className="loading-artwork"
        src="/loading-battlefield.jpeg"
        alt=""
        aria-hidden="true"
      />
      <div className="loading-content">
        <h1>Draw to Defnese</h1>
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
      </div>
    </section>
  )
}
