import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { GameCanvas } from './components/GameCanvas'
import { GameHUD } from './components/GameHUD'
import { GameToolbar } from './components/GameToolbar'
import { DeveloperPanel } from './components/DeveloperPanel'
import { LoadingScreen } from './components/LoadingScreen'
import { SoldierSelectionToolbar } from './components/SoldierSelectionToolbar'
import { Tutorial } from './components/Tutorial'
import { GameEngine } from './game/GameEngine'
import type { DeveloperSnapshot } from './game/GameEngine'
import { loadEssentialAssets } from './game/assetLoader'
import { loadPlayerSave, savePlayerProgress } from './game/playerSave'
import type { PlayerSave } from './game/playerSave'

import type {
  DrawingFeedback,
  CoinReward,
  InkReward,
  SoldierType,
  WarSnapshot,
} from './game/types'
import './App.css'

const SoldierEncyclopedia = lazy(() =>
  import('./components/SoldierEncyclopedia').then((module) => ({
    default: module.SoldierEncyclopedia,
  })),
)

function playCue(
  frequencies: number[],
  duration = 0.14,
  volume = 0.05,
): void {
  const AudioContextClass =
    window.AudioContext ??
    (
      window as typeof window & {
        webkitAudioContext?: typeof AudioContext
      }
    ).webkitAudioContext
  if (!AudioContextClass) return

  const context = new AudioContextClass()
  frequencies.forEach((frequency, index) => {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const start = context.currentTime + index * duration
    oscillator.type = index % 2 === 0 ? 'triangle' : 'sine'
    oscillator.frequency.setValueAtTime(frequency, start)
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + duration)
  })
  window.setTimeout(() => void context.close(), frequencies.length * duration * 1000)
}

function App() {
  const [initialSave] = useState(loadPlayerSave)
  const savedProgressRef = useRef(initialSave)
  const engineRef = useRef<GameEngine | null>(null)
  const [developerEngine, setDeveloperEngine] = useState<GameEngine | null>(null)
  const [selectedSoldier, setSelectedSoldier] =
    useState<SoldierType>(initialSave.selectedSoldier)
  const [isPaused, setIsPaused] = useState(false)
  const [isMuted, setIsMuted] = useState(initialSave.isMuted)
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [saveWarning, setSaveWarning] = useState(false)
  const [isPageVisible, setIsPageVisible] = useState(
  !document.hidden
)
  const [isWarStarted, setIsWarStarted] = useState(false)
  const [hasDrawings, setHasDrawings] = useState(false)
  const [audioError, setAudioError] = useState('')
  const [drawingMessage, setDrawingMessage] = useState('')
  const [recognizedSoldier, setRecognizedSoldier] =
    useState<SoldierType | null>(null)
  const [coinRewards, setCoinRewards] = useState<CoinReward[]>([])
  const [inkRewards, setInkRewards] = useState<InkReward[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isEncyclopediaOpen, setIsEncyclopediaOpen] = useState(false)
  const [isTutorialOpen, setIsTutorialOpen] = useState(false)
  const [isDeveloperMode, setIsDeveloperMode] = useState(false)
  const [isDeveloperPanelOpen, setIsDeveloperPanelOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [developerSnapshot, setDeveloperSnapshot] =
    useState<DeveloperSnapshot | null>(null)
  const [loadingProgress, setLoadingProgress] = useState(0)
  const [loadingError, setLoadingError] = useState<string | null>(null)
  const [loadingAttempt, setLoadingAttempt] = useState(0)
  const musicRef = useRef<HTMLAudioElement | null>(null)
  const warStartRef = useRef<HTMLAudioElement | null>(null)
  const audioSourcesRef = useRef(new Map<string, string>())
  const audioLoadsRef = useRef(new Map<string, Promise<string>>())
  const audioControllersRef = useRef(new Map<string, AbortController>())
  const audioRequestIdsRef = useRef(new WeakMap<HTMLAudioElement, number>())
  const audioRequestedRef = useRef(false)
  const isMutedRef = useRef(isMuted)
  const warStartedRef = useRef(false)
  const [war, setWar] = useState<WarSnapshot>({
    status: 'menu',
    wave: 1,
    baseHealth: 500,
    coins: 0,
    soldiers: 0,
    ink: 100,
    maxInk: 200,
    remainingEnemies: 0,
    enemiesDefeated: 0,
    preparationSeconds: 0,
    cooldownSeconds: 0,
    bossHealth: 0,
    bossMaxHealth: 0,
    coinsEarned: 0,
    unlockedSoldiers: initialSave.unlockedSoldiers,
    archerTowerStatus: 'not-purchased',
  })

  const loadOptionalAudio = useCallback((url: string): Promise<string> => {
    const cachedUrl = audioSourcesRef.current.get(url)
    if (cachedUrl) return Promise.resolve(cachedUrl)

    const currentLoad = audioLoadsRef.current.get(url)
    if (currentLoad) return currentLoad

    const controller = new AbortController()
    audioControllersRef.current.set(url, controller)
    const load = (async () => {
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) {
          throw new Error(`Audio request failed (${response.status})`)
        }
        const source = URL.createObjectURL(await response.blob())
        audioSourcesRef.current.set(url, source)
        return source
      } finally {
        audioLoadsRef.current.delete(url)
        audioControllersRef.current.delete(url)
      }
    })()
    audioLoadsRef.current.set(url, load)
    void load.catch(() => audioLoadsRef.current.delete(url))
    return load
  }, [])

  const playOptionalAudio = useCallback(
    (audio: HTMLAudioElement, url: string) => {
      audioRequestedRef.current = true
      const requestId = (audioRequestIdsRef.current.get(audio) ?? 0) + 1
      audioRequestIdsRef.current.set(audio, requestId)
      void loadOptionalAudio(url)
        .then((source) => {
          if (audioRequestIdsRef.current.get(audio) !== requestId) return
          if (audio.src !== source) audio.src = source
          return audio.play()
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') {
            return
          }
          if (!navigator.onLine && error instanceof TypeError) return
          if (
            error instanceof DOMException &&
            error.name === 'NotAllowedError'
          ) {
            return
          }
          setAudioError(
            error instanceof Error
              ? `Optional audio could not load: ${error.message}`
              : 'Optional audio could not load. Gameplay is still available.',
          )
        })
    },
    [loadOptionalAudio],
  )

  const pauseOptionalAudio = useCallback((audio: HTMLAudioElement) => {
    audioRequestIdsRef.current.set(
      audio,
      (audioRequestIdsRef.current.get(audio) ?? 0) + 1,
    )
    audio.pause()
  }, [])

useEffect(() => {
  const handleVisibilityChange = () => {
    setIsPageVisible(!document.hidden)
  }

  document.addEventListener(
    'visibilitychange',
    handleVisibilityChange
  )

  return () => {
    document.removeEventListener(
      'visibilitychange',
      handleVisibilityChange
    )
  }
}, [])

useEffect(() => {
  const updateConnection = () => setIsOnline(navigator.onLine)
  window.addEventListener('online', updateConnection)
  window.addEventListener('offline', updateConnection)
  return () => {
    window.removeEventListener('online', updateConnection)
    window.removeEventListener('offline', updateConnection)
  }
}, [])

const persistSave = useCallback((nextSave: PlayerSave) => {
  savedProgressRef.current = nextSave
  setSaveWarning(!savePlayerProgress(nextSave))
}, [])

useEffect(() => {
  const savePreferences = () => {
    persistSave({
      ...savedProgressRef.current,
      selectedSoldier,
      isMuted,
    })
  }
  savePreferences()
  window.addEventListener('pagehide', savePreferences)
  return () => window.removeEventListener('pagehide', savePreferences)
}, [isMuted, persistSave, selectedSoldier])

useEffect(() => {
  isMutedRef.current = isMuted
}, [isMuted])
  useEffect(() => {
    let cancelled = false

    void loadEssentialAssets(({ progress, message }) => {
      if (cancelled) return
      setLoadingProgress(Math.round(progress))
      void message
    })
      .then(() => {
        if (!cancelled) setIsLoading(false)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadingError(
          error instanceof Error
            ? `Unable to load the game: ${error.message}`
            : 'Unable to load the game.',
        )
      })

    return () => {
      cancelled = true
    }
  }, [loadingAttempt])

  const handleLoadingRetry = () => {
    setIsLoading(true)
    setLoadingError(null)
    setLoadingProgress(0)
    setLoadingAttempt((attempt) => attempt + 1)
  }



  const handleEngineReady = useCallback((engine: GameEngine) => {
    engineRef.current = engine
    engine.restoreProgress(savedProgressRef.current)
    engine.setSelectedSoldier(savedProgressRef.current.selectedSoldier)
    setDeveloperEngine(engine)
    setDeveloperSnapshot(engine.getDeveloperSnapshot())
  }, [])

  const handleSoldierSelect = (type: SoldierType) => {
    setSelectedSoldier(type)
    engineRef.current?.setSelectedSoldier(type)
  }

  const handleWarUpdate = useCallback((snapshot: WarSnapshot) => {
    setWar(snapshot)
    setIsPaused(snapshot.status === 'paused')
    setIsWarStarted(snapshot.status !== 'menu')
    warStartedRef.current = snapshot.status !== 'menu'
    setDeveloperSnapshot(engineRef.current?.getDeveloperSnapshot() ?? null)
    persistSave({
      ...savedProgressRef.current,
      coins: snapshot.coins,
      unlockedSoldiers: snapshot.unlockedSoldiers,
      highestWave:
        snapshot.status === 'menu'
          ? savedProgressRef.current.highestWave
          : Math.max(savedProgressRef.current.highestWave, snapshot.wave),
    })
  }, [persistSave])

  const handleDeveloperModeToggle = (enabled: boolean) => {
    engineRef.current?.setDeveloperMode(enabled)
    setIsDeveloperMode(enabled)
    setDeveloperSnapshot(engineRef.current?.getDeveloperSnapshot() ?? null)
    setIsDeveloperPanelOpen(false)
  }

  useEffect(() => {
    if (!isDeveloperMode) return

    const refresh = () => {
      setDeveloperSnapshot(engineRef.current?.getDeveloperSnapshot() ?? null)
    }
    const intervalId = window.setInterval(refresh, 300)
    return () => window.clearInterval(intervalId)
  }, [isDeveloperMode])

  useEffect(() => {
    if (!isDeveloperMode) return

    const handleDeveloperShortcut = (event: KeyboardEvent) => {
      if (event.key !== 'F2') return
      event.preventDefault()
      setIsDeveloperPanelOpen((open) => !open)
      setIsSettingsOpen(false)
    }

    window.addEventListener('keydown', handleDeveloperShortcut)
    return () => window.removeEventListener('keydown', handleDeveloperShortcut)
  }, [isDeveloperMode])

  const handleCoinReward = useCallback((reward: CoinReward) => {
    setCoinRewards((rewards) => [...rewards, reward])
    window.setTimeout(() => {
      setCoinRewards((rewards) =>
        rewards.filter((item) => item.id !== reward.id),
      )
    }, 900)
  }, [])

  const handleInkReward = useCallback((reward: InkReward) => {
  setInkRewards((rewards) => [...rewards, reward])

  if (!isMutedRef.current) {
    playCue([520, 660], 0.07, 0.025)
  }

  window.setTimeout(() => {
    setInkRewards((rewards) =>
      rewards.filter((item) => item.id !== reward.id),
    )
  }, 850)
}, [])

  const handlePurchase = (type: SoldierType) => {
    if (engineRef.current?.purchaseSoldier(type)) {
      setSelectedSoldier(type)
    }
  }

  const handlePurchaseTower = () => {
    engineRef.current?.purchaseArcherTower()
  }

  const handleDrawingFeedback = useCallback(
    (feedback: DrawingFeedback) => {
      if (feedback.status === 'recognized') {
        const { drawing } = feedback
        setDrawingMessage(
          drawing.kind === 'fence'
            ? 'Fence placed'
            : `${drawing.type.replace('-', ' ')} summoned`,
        )
        if (drawing.kind === 'soldier') {
          setRecognizedSoldier(drawing.type)
        }
      } else {
        setDrawingMessage(feedback.message)
        setRecognizedSoldier(null)
      }
      window.setTimeout(() => setDrawingMessage(''), 1400)
    },
    [],
  )

  useEffect(() => {
    const audioSources = audioSourcesRef.current
    const audioLoads = audioLoadsRef.current
    const audioControllers = audioControllersRef.current
    const music = new Audio('/audio/background-music.mp3')
    const warStart = new Audio('/audio/war-start.mp3')
    music.preload = 'none'
    warStart.preload = 'none'
    music.loop = true
    warStart.loop = true
    music.volume = 0.35
    warStart.volume = 0.7
    musicRef.current = music
    warStartRef.current = warStart

    const handleAudioError = () => {
      setAudioError('Optional audio could not play. Gameplay remains available.')
    }
    music.addEventListener('error', handleAudioError)
    warStart.addEventListener('error', handleAudioError)

    const startMusicOnInteraction = () => {
      audioRequestedRef.current = true
      if (!warStartedRef.current && music.paused && !music.muted) {
        playOptionalAudio(music, '/audio/background-music.mp3')
      }
    }
    const retryAudioWhenOnline = () => {
      if (!audioRequestedRef.current || isMutedRef.current) return
      if (warStartedRef.current) {
        playOptionalAudio(warStart, '/audio/war-start.mp3')
      } else {
        playOptionalAudio(music, '/audio/background-music.mp3')
      }
    }

    window.addEventListener('pointerdown', startMusicOnInteraction, {
      once: true,
    })
    window.addEventListener('keydown', startMusicOnInteraction, {
      once: true,
    })
    window.addEventListener('online', retryAudioWhenOnline)

    return () => {
      music.removeEventListener('error', handleAudioError)
      warStart.removeEventListener('error', handleAudioError)
      window.removeEventListener('pointerdown', startMusicOnInteraction)
      window.removeEventListener('keydown', startMusicOnInteraction)
      window.removeEventListener('online', retryAudioWhenOnline)
      pauseOptionalAudio(music)
      pauseOptionalAudio(warStart)
      for (const controller of audioControllers.values()) {
        controller.abort()
      }
      for (const source of audioSources.values()) {
        URL.revokeObjectURL(source)
      }
      audioSources.clear()
      audioLoads.clear()
      audioControllers.clear()
      musicRef.current = null
      warStartRef.current = null
    }
  }, [pauseOptionalAudio, playOptionalAudio])
  useEffect(() => {
  console.log('Mute state:', isMuted)
}, [isMuted])

  useEffect(() => {
    if (musicRef.current) musicRef.current.muted = isMuted
    if (warStartRef.current) warStartRef.current.muted = isMuted
  }, [isMuted])

useEffect(() => {
  const music = musicRef.current
  if (!music) return

  if (
    !isPageVisible ||
    war.status !== 'menu' ||
    isPaused ||
    isMuted
  ) {
    pauseOptionalAudio(music)
  } else if (!warStartedRef.current && audioRequestedRef.current) {
    playOptionalAudio(music, '/audio/background-music.mp3')
  }
}, [isPageVisible, isMuted, isPaused, war.status, pauseOptionalAudio, playOptionalAudio])

  useEffect(() => {
    const warStart = warStartRef.current
    if (!warStart) return

    const battleActive =
      war.status === 'preparation' ||
      war.status === 'wave-active' ||
      war.status === 'wave-completed' ||
      war.status === 'boss-battle'

    if (battleActive && !isPaused && !isMuted && isPageVisible) {
      if (audioRequestedRef.current) {
        playOptionalAudio(warStart, '/audio/war-start.mp3')
      }
    } else {
      pauseOptionalAudio(warStart)
    }
  }, [isMuted, isPaused, war.status, isPageVisible, pauseOptionalAudio, playOptionalAudio])

  useEffect(() => { 
     if (isMuted || !isPageVisible) return
    if (war.status === 'boss-battle') {
      playCue([110, 146, 110, 196, 146], 0.22, 0.04)
    } else if (war.status === 'victory') {
      playCue([392, 523, 659, 784], 0.18, 0.06)
    } else if (war.status === 'defeat') {
      playCue([220, 196, 164, 110], 0.28, 0.05)
    } else if (war.status === 'wave-completed') {
      playCue([330, 440], 0.16, 0.04)
    } else if (war.status === 'preparation') {
      playCue([260, 330], 0.14, 0.04)
    }
  }, [isMuted, war.status , isPageVisible])

  const handleStartWar = () => {
    if (war.status !== 'menu') return
    warStartedRef.current = true
    setIsWarStarted(true)
    if (musicRef.current) pauseOptionalAudio(musicRef.current)
    const warStart = warStartRef.current
    if (warStart) {
      warStart.currentTime = 0
      audioRequestedRef.current = true
      playOptionalAudio(warStart, '/audio/war-start.mp3')
    }
    engineRef.current?.startWar()
  }

  const handlePauseToggle = () => {
    setIsPaused((paused) => {
      const nextPaused = !paused
      engineRef.current?.setPaused(nextPaused)
      return nextPaused
    })
  }
const handleMuteToggle = () => {
  setIsMuted((prev) => !prev)
}

  const handleRestart = () => {
    setIsPaused(false)
    setIsWarStarted(true)
    engineRef.current?.restart()
  }

  const handleMainMenu = () => {
    setIsPaused(false)
    setIsWarStarted(false)
    engineRef.current?.mainMenu()
  }

  const handleUndo = () => {
    if (engineRef.current?.undo()) {
      setHasDrawings(engineRef.current.canUndo)
    }
  }

  const handleClear = () => {
    if (engineRef.current?.clear()) {
      setHasDrawings(false)
    }
  }
  //   if (isEncyclopediaOpen) {
  //   return (
  //     <SoldierEncyclopedia
  //       onBack={() => setIsEncyclopediaOpen(false)}
  //     />
  //   )
  // }
  

  return (
    <>
      {isLoading && (
        <LoadingScreen
          progress={loadingProgress}
          error={loadingError}
          onRetry={handleLoadingRetry}
        />
      )}
  
      <main
        className={`game-app${isLoading ? ' is-loading' : ''}`}
        aria-hidden={isLoading}
      >
      <div
        className={`network-status${isOnline ? ' is-online' : ' is-offline'}`}
        role="status"
        aria-live="polite"
      >
        <span aria-hidden="true" />
        {isOnline ? 'Online' : saveWarning ? 'Offline · save unavailable' : 'Offline · saved locally'}
      </div>
      <GameHUD
        baseHealth={war.baseHealth}
        coins={war.coins}
        wave={war.wave}
        soldiers={war.soldiers}
        ink={war.ink}
        maxInk={war.maxInk}
        remainingEnemies={war.remainingEnemies}
        enemiesDefeated={war.enemiesDefeated}
      />
      <SoldierSelectionToolbar
        selected={selectedSoldier}
        ink={war.ink}
        coins={war.coins}
        cooldownSeconds={war.cooldownSeconds}
        unlockedSoldiers={war.unlockedSoldiers}
        towerStatus={war.archerTowerStatus}
        onSelect={handleSoldierSelect}
        onPurchase={handlePurchase}
        onPurchaseTower={handlePurchaseTower}
        // onOpenArmy={() => setIsEncyclopediaOpen(true)}
      />
 

      <GameCanvas
        tool="pencil"
        isPaused={isPaused}
        isWarStarted={isWarStarted}
        warStatus={war.status}
        onEngineReady={handleEngineReady}
        onWarUpdate={handleWarUpdate}
        onDrawingFeedback={handleDrawingFeedback}
        onCoinReward={handleCoinReward}
        onInkReward={handleInkReward}
        onDrawingChange={setHasDrawings}
      />
      {war.status === 'preparation' && (
        <div className="wave-announcement" role="status">
          <span>Prepare your army</span>
          <strong>Wave {war.wave}</strong>
          <small>Battle starts in {war.preparationSeconds}</small>
        </div>
      )}
      {war.status === 'wave-completed' && (
        <div className="wave-announcement" role="status">
          <span>Wave cleared</span>
          <strong>Prepare for Wave {war.wave}</strong>
        </div>
      )}
      {war.status === 'boss-battle' && war.bossMaxHealth > 0 && (
        <div className="boss-health" role="status">
          <span>The Ink Tyrant</span>
          <div>
            <i
              style={{
                width: `${Math.max(0, (war.bossHealth / war.bossMaxHealth) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}
      {(war.status === 'victory' || war.status === 'defeat') && (
        <section className={`end-screen ${war.status}`} role="dialog">
          <span className="end-kicker">
            {war.status === 'victory' ? 'The battlefield is yours' : 'The base has fallen'}
          </span>
          <h1>{war.status === 'victory' ? 'Victory' : 'Defeat'}</h1>
          <div className="end-stats">
            <span>Wave <strong>{war.wave} / 10</strong></span>
            <span>Enemies <strong>{war.enemiesDefeated}</strong></span>
            <span>Base <strong>{war.baseHealth} HP</strong></span>
            <span>Coins <strong>{war.coinsEarned}</strong></span>
          </div>
          <div className="end-actions">
            <button type="button" onClick={handleRestart}>
              {war.status === 'victory' ? 'Play Again' : 'Retry'}
            </button>
            <button type="button" onClick={handleMainMenu}>
              Go to Base
            </button>
          </div>
        </section>
      )}
      <GameToolbar
        isPaused={isPaused}
        isMuted={isMuted}
        isWarStarted={isWarStarted}
        warStatus={war.status}
        canUndo={hasDrawings}
        canClear={hasDrawings}
        onUndo={handleUndo}
        onClear={handleClear}
        onPauseToggle={handlePauseToggle}
       onMuteToggle={handleMuteToggle}
        onStartWar={handleStartWar}
        onOpenArmy={() => setIsEncyclopediaOpen(true)}
        onOpenTutorial={() => setIsTutorialOpen(true)}
        onOpenSettings={() => setIsSettingsOpen((open) => !open)}
      />
      {isDeveloperMode && (
        <div className="developer-mode-indicator" role="status">
          <span aria-hidden="true" />
          DEV MODE · F2
          <button type="button" onClick={() => setIsDeveloperPanelOpen(true)}>
            Open panel
          </button>
        </div>
      )}
      {isSettingsOpen && (
        <section className="game-settings-popover" aria-label="Game settings">
          <header>
            <strong>Setting</strong>
            <button type="button" onClick={() => setIsSettingsOpen(false)} aria-label="Close settings">×</button>
          </header>
          <label>
            <span>Developer Mode</span>
            <input
              type="checkbox"
              checked={isDeveloperMode}
              onChange={(event) => handleDeveloperModeToggle(event.currentTarget.checked)}
            />
          </label>
          <small>Enables the testing panel and game controls. Press F2 to open it.</small>
        </section>
      )}
      {audioError && (
        <p className="audio-error" role="status">
          {audioError}
        </p>
      )}
      {drawingMessage && (
        <div className="drawing-message" role="status" aria-live="polite">
          {recognizedSoldier && (
            <span className="recognized-preview" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
          <span>{drawingMessage}</span>
        </div>
      )}
      {coinRewards.map((reward) => (
        <span
          key={reward.id}
          className="coin-reward"
          style={{ left: reward.x, top: reward.y }}
          aria-hidden="true"
        >
          +{reward.amount} ●
        </span>
      ))}
      {inkRewards.map((reward) => (
        <span
          key={reward.id}
          className="ink-reward"
          style={{ left: reward.x, top: reward.y }}
          aria-hidden="true"
        >
          +{reward.amount} ink
        </span>
      ))}
      </main>

      {isDeveloperMode && isDeveloperPanelOpen && developerSnapshot && developerEngine && (
        <div
          className="developer-panel-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setIsDeveloperPanelOpen(false)
            }
          }}
        >
          <DeveloperPanel
            engine={developerEngine}
            snapshot={developerSnapshot}
            onClose={() => setIsDeveloperPanelOpen(false)}
          />
        </div>
      )}

          {isEncyclopediaOpen && (
  <div className="encyclopedia-modal-backdrop">
    <div className="encyclopedia-modal">
      <Suspense fallback={<p className="encyclopedia-loading">Loading soldier guide…</p>}>
        <SoldierEncyclopedia
    onBack={() => setIsEncyclopediaOpen(false)}
        />
      </Suspense>
    </div>
  </div>
)}
      {isTutorialOpen && (
        <Tutorial onClose={() => setIsTutorialOpen(false)} />
      )}
    </>
    
  )
}

export default App
