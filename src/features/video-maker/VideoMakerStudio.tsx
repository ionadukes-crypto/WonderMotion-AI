import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import {
  getVideoGenerationProvider,
  videoGenerationProviders,
} from '../../lib/videoGeneration'
import { projectFields, type CreativeProject } from '../../types/project'
import {
  createVideoScene,
  isVideoProject,
  mergeVideoMakerSettings,
  readVideoMakerSettings,
  type VideoAspectRatio,
  type VideoCharacter,
  type VideoMakerSettings,
  type VideoOutputMode,
  type VideoResolution,
} from './videoTypes'

type VideoMakerStudioProps = {
  userId: string
  project: CreativeProject | null
  projects: CreativeProject[]
  projectsLoading: boolean
  projectsError: string
  onRetryProjects: () => void
  onProjectSaved: (project: CreativeProject) => void
  onSelectProject: (project: CreativeProject | null) => void
}

type FeedbackKind = 'error' | 'success' | 'info'

const videoStyles = [
  'Cinematic',
  'Photorealistic',
  'Anime',
  '3D animated',
  'Watercolor',
  'Documentary',
]

const animationStyles = [
  'Natural movement',
  'Cinematic motion',
  'Stylized 2D',
  'Expressive 3D',
  'Stop motion',
  'Motion graphics',
]

const aspectRatios: { value: VideoAspectRatio; label: string; css: string }[] = [
  { value: '16:9', label: '16:9 Landscape', css: '16 / 9' },
  { value: '9:16', label: '9:16 Portrait', css: '9 / 16' },
  { value: '1:1', label: '1:1 Square', css: '1 / 1' },
]

const durations = [15, 30, 60, 120]

const resolutionLabels: Record<VideoResolution, string> = {
  '1080p': '1080p HD',
  '4K': '4K UHD · 3840 × 2160',
  '8K': '8K UHD · 7680 × 4320',
  '16K': '16K · 15360 × 8640',
}

function createCharacterId() {
  return crypto.randomUUID()
}

export function VideoMakerStudio({
  userId,
  project,
  projects,
  projectsLoading,
  projectsError,
  onRetryProjects,
  onProjectSaved,
  onSelectProject,
}: VideoMakerStudioProps) {
  const [projectTitle, setProjectTitle] = useState(project?.title ?? '')
  const [projectDescription, setProjectDescription] = useState(project?.description ?? '')
  const [settings, setSettings] = useState<VideoMakerSettings>(() =>
    readVideoMakerSettings(project?.settings)
  )
  const [newCharacterName, setNewCharacterName] = useState('')
  const [newCharacterDescription, setNewCharacterDescription] = useState('')
  const [feedback, setFeedback] = useState('')
  const [feedbackKind, setFeedbackKind] = useState<FeedbackKind>('info')
  const [isSaving, setIsSaving] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)

  const savedVideoProjects = projects.filter(isVideoProject)
  const selectedRatio = aspectRatios.find((ratio) => ratio.value === settings.aspectRatio)
  const selectedProvider = getVideoGenerationProvider(settings.providerId)
  const nativeResolutions = selectedProvider?.capabilities.nativeResolutions ?? []
  const upscaledResolutions = selectedProvider?.capabilities.upscaledResolutions ?? []
  const availableOutputModes: VideoOutputMode[] = [
    ...(nativeResolutions.length > 0 ? ['native' as const] : []),
    ...(upscaledResolutions.length > 0 ? ['upscaled' as const] : []),
  ]
  const availableResolutions =
    settings.outputMode === 'native' ? nativeResolutions : upscaledResolutions
  const verifiedResolution =
    availableResolutions.find((resolution) => resolution === settings.resolution) ?? null

  const updateSettings = <K extends keyof VideoMakerSettings>(
    key: K,
    value: VideoMakerSettings[K],
  ) => {
    setSettings((current) => ({ ...current, [key]: value }))
  }

  const selectProvider = (providerId: string) => {
    const provider = getVideoGenerationProvider(providerId || null)
    const nextMode: VideoOutputMode =
      provider?.capabilities.nativeResolutions.length
        ? 'native'
        : provider?.capabilities.upscaledResolutions.length
          ? 'upscaled'
          : 'native'
    const nextResolutions =
      nextMode === 'native'
        ? provider?.capabilities.nativeResolutions ?? []
        : provider?.capabilities.upscaledResolutions ?? []

    setSettings((current) => ({
      ...current,
      providerId: provider?.id ?? null,
      outputMode: nextMode,
      resolution: nextResolutions[0] ?? null,
    }))
  }

  const selectOutputMode = (mode: VideoOutputMode) => {
    const resolutions = mode === 'native' ? nativeResolutions : upscaledResolutions
    setSettings((current) => ({
      ...current,
      outputMode: mode,
      resolution:
        resolutions.find((resolution) => resolution === current.resolution) ??
        resolutions[0] ??
        null,
    }))
  }

  const updateScene = (
    sceneId: string,
    updates: Partial<VideoMakerSettings['scenes'][number]>,
  ) => {
    setSettings((current) => ({
      ...current,
      scenes: current.scenes.map((scene) =>
        scene.id === sceneId ? { ...scene, ...updates } : scene
      ),
    }))
  }

  const addScene = () => {
    setSettings((current) => ({
      ...current,
      scenes: [...current.scenes, createVideoScene(current.scenes.length)],
    }))
  }

  const removeScene = (sceneId: string) => {
    setSettings((current) => ({
      ...current,
      scenes: current.scenes.filter((scene) => scene.id !== sceneId),
    }))
  }

  const moveScene = (index: number, offset: number) => {
    setSettings((current) => {
      const destination = index + offset
      if (destination < 0 || destination >= current.scenes.length) return current

      const scenes = [...current.scenes]
      const [scene] = scenes.splice(index, 1)
      scenes.splice(destination, 0, scene)
      return { ...current, scenes }
    })
  }

  const addCharacter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = newCharacterName.trim()
    if (!name) return

    const character: VideoCharacter = {
      id: createCharacterId(),
      name,
      visualDescription: newCharacterDescription.trim(),
    }
    setSettings((current) => ({
      ...current,
      characters: [...current.characters, character],
    }))
    setNewCharacterName('')
    setNewCharacterDescription('')
  }

  const removeCharacter = (characterId: string) => {
    setSettings((current) => ({
      ...current,
      characters: current.characters.filter((character) => character.id !== characterId),
      scenes: current.scenes.map((scene) => ({
        ...scene,
        characterIds: scene.characterIds.filter((id) => id !== characterId),
      })),
    }))
  }

  const saveVideoProject = async (): Promise<CreativeProject | null> => {
    setFeedback('')
    const title = projectTitle.trim()
    if (!title) {
      setFeedbackKind('error')
      setFeedback('Add a video title before saving.')
      return null
    }

    setIsSaving(true)

    try {
      const projectValues = {
        title,
        description: projectDescription.trim() || null,
        settings: mergeVideoMakerSettings(project?.settings, settings),
      }

      const result = project
        ? await supabase
            .from('projects')
            .update(projectValues)
            .eq('id', project.id)
            .eq('user_id', userId)
            .select(projectFields)
            .single()
        : await supabase
            .from('projects')
            .insert({
              ...projectValues,
              user_id: userId,
              project_type: 'AI Video',
              status: 'draft',
            })
            .select(projectFields)
            .single()

      if (result.error) {
        setFeedbackKind('error')
        setFeedback(`Couldn't save this video project: ${result.error.message}`)
        return null
      }

      onProjectSaved(result.data)
      setFeedbackKind('success')
      setFeedback('Project and video settings saved.')
      return result.data
    } catch (error: unknown) {
      const details = error instanceof Error ? error.message : 'Unknown error'
      setFeedbackKind('error')
      setFeedback(`Couldn't save this video project: ${details}`)
      return null
    } finally {
      setIsSaving(false)
    }
  }

  const handleGenerate = async () => {
    if (!selectedProvider) {
      setFeedbackKind('info')
      setFeedback('No generation provider is configured. Your project can still be saved.')
      return
    }

    if (!verifiedResolution) {
      setFeedbackKind('error')
      setFeedback('Choose an output resolution supported by the selected provider.')
      return
    }

    const savedProject = await saveVideoProject()
    if (!savedProject) return

    setIsGenerating(true)
    try {
      const result = await selectedProvider.submit({
        projectId: savedProject.id,
        settings,
      })
      setFeedbackKind('success')
      setFeedback(`Generation request submitted. Job ID: ${result.jobId}`)
    } catch (error: unknown) {
      const details = error instanceof Error ? error.message : 'Unknown error'
      setFeedbackKind('error')
      setFeedback(`Generation request failed: ${details}`)
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <section className="video-studio">
      <header className="video-studio-header">
        <div>
          <span className="eyebrow">WONDERMOTION CREATIVE STUDIO</span>
          <h1>AI Video Maker</h1>
          <p>Shape your story, scene by scene. Your settings save to your project.</p>
        </div>
        <label className="video-project-picker">
          <span>Video project</span>
          <select
            value={project?.id ?? ''}
            onChange={(event) => {
              const selectedProject =
                savedVideoProjects.find((item) => item.id === event.currentTarget.value) ?? null
              onSelectProject(selectedProject)
            }}
          >
            <option value="">New video project</option>
            {savedVideoProjects.map((savedProject) => (
              <option key={savedProject.id} value={savedProject.id}>
                {savedProject.title}
              </option>
            ))}
          </select>
          {projectsLoading && <small role="status">Loading saved projects…</small>}
        </label>
      </header>

      {projectsError && (
        <div className="studio-project-error" role="alert">
          <span>Saved projects could not be loaded: {projectsError}</span>
          <button className="studio-secondary-button" type="button" onClick={onRetryProjects}>
            Retry
          </button>
        </div>
      )}

      <div className="video-studio-layout">
        <div className="video-studio-editor">
          <section className="studio-panel video-project-info">
            <div className="studio-panel-heading">
              <div>
                <span className="studio-step">01</span>
                <h2>Project brief</h2>
              </div>
              {project && <span className="studio-save-state">Saved project</span>}
            </div>
            <div className="studio-fields two-columns">
              <label>
                Video title
                <input
                  value={projectTitle}
                  onChange={(event) => setProjectTitle(event.target.value)}
                  placeholder="Give your video a title"
                  required
                />
              </label>
              <label>
                Project description <span className="optional-label">Optional</span>
                <input
                  value={projectDescription}
                  onChange={(event) => setProjectDescription(event.target.value)}
                  placeholder="What is this video for?"
                />
              </label>
            </div>
          </section>

          <section className="studio-panel prompt-panel">
            <div className="studio-panel-heading">
              <div>
                <span className="studio-step">02</span>
                <h2>Tell your story</h2>
              </div>
              <span className="studio-hint">Natural language prompt</span>
            </div>
            <label className="visually-hidden" htmlFor="video-prompt">
              Video description prompt
            </label>
            <textarea
              id="video-prompt"
              className="video-prompt"
              value={settings.prompt}
              onChange={(event) => updateSettings('prompt', event.target.value)}
              placeholder="Describe the complete video you imagine: the setting and atmosphere, what each character does, camera angles and movement, lighting, visual references, dialogue or narration, music and sound effects, and how scenes transition."
              rows={8}
            />
            <div className="prompt-guidance">
              <span>Consider including</span>
              <span>Characters & action</span>
              <span>Camera movement</span>
              <span>Environment & lighting</span>
              <span>Dialogue & sound</span>
              <span>Transitions</span>
            </div>
          </section>

          <section className="studio-panel">
            <div className="studio-panel-heading">
              <div>
                <span className="studio-step">03</span>
                <h2>Look & format</h2>
              </div>
            </div>
            <div className="studio-fields three-columns">
              <label>
                Video style
                <select
                  value={settings.videoStyle}
                  onChange={(event) => updateSettings('videoStyle', event.currentTarget.value)}
                >
                  {videoStyles.map((style) => <option key={style}>{style}</option>)}
                </select>
              </label>
              <label>
                Animation style
                <select
                  value={settings.animationStyle}
                  onChange={(event) => updateSettings('animationStyle', event.currentTarget.value)}
                >
                  {animationStyles.map((style) => <option key={style}>{style}</option>)}
                </select>
              </label>
              <label>
                Aspect ratio
                <select
                  value={settings.aspectRatio}
                  onChange={(event) => {
                    const ratio = aspectRatios.find(
                      (option) => option.value === event.currentTarget.value
                    )
                    if (ratio) updateSettings('aspectRatio', ratio.value)
                  }}
                >
                  {aspectRatios.map((ratio) => (
                    <option key={ratio.value} value={ratio.value}>{ratio.label}</option>
                  ))}
                </select>
              </label>
              <label>
                Generation provider
                <select
                  value={settings.providerId ?? ''}
                  onChange={(event) => selectProvider(event.currentTarget.value)}
                  disabled={videoGenerationProviders.length === 0}
                >
                  <option value="">
                    {videoGenerationProviders.length === 0
                      ? 'No provider configured'
                      : 'Select a provider'}
                  </option>
                  {videoGenerationProviders.map((provider) => (
                    <option key={provider.id} value={provider.id}>{provider.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Output path
                <select
                  value={settings.outputMode}
                  disabled={!selectedProvider || availableOutputModes.length === 0}
                  onChange={(event) => {
                    const mode = availableOutputModes.find(
                      (option) => option === event.currentTarget.value
                    )
                    if (mode) selectOutputMode(mode)
                  }}
                >
                  {availableOutputModes.length === 0 ? (
                    <option value={settings.outputMode}>No provider capabilities verified</option>
                  ) : (
                    availableOutputModes.map((mode) => (
                      <option key={mode} value={mode}>
                        {mode === 'native' ? 'Native generation' : 'AI upscaled output'}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <label>
                Verified output resolution
                <select
                  value={verifiedResolution ?? ''}
                  disabled={!selectedProvider || availableResolutions.length === 0}
                  onChange={(event) => {
                    const resolution = availableResolutions.find(
                      (option) => option === event.currentTarget.value
                    )
                    if (resolution) updateSettings('resolution', resolution)
                  }}
                >
                  {!selectedProvider ? (
                    <option value="">
                      {settings.resolution
                        ? `Saved preference ${resolutionLabels[settings.resolution]} · unverified`
                        : 'No provider selected'}
                    </option>
                  ) : availableResolutions.length === 0 ? (
                    <option value="">Provider does not support this output path</option>
                  ) : (
                    availableResolutions.map((resolution) => (
                      <option key={resolution} value={resolution}>
                        {resolutionLabels[resolution]}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <label>
                Target duration
                <select
                  value={settings.durationSeconds}
                  onChange={(event) => updateSettings('durationSeconds', Number(event.currentTarget.value))}
                >
                  {durations.map((duration) => (
                    <option key={duration} value={duration}>{duration} seconds</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="studio-note">
              Only resolutions declared by the selected provider are selectable. Native generation creates frames at that resolution; AI upscaling enlarges a lower-resolution source and does not guarantee native detail.
            </p>
          </section>

          <section className="studio-panel scene-panel">
            <div className="studio-panel-heading">
              <div>
                <span className="studio-step">04</span>
                <h2>Scenes</h2>
                <span className="scene-count">{settings.scenes.length} scenes</span>
              </div>
              <button className="studio-secondary-button" type="button" onClick={addScene}>
                + Add scene
              </button>
            </div>
            {settings.scenes.length === 0 ? (
              <div className="scene-empty">
                <p>No scenes yet. Add a scene to storyboard your video.</p>
                <button className="studio-secondary-button" type="button" onClick={addScene}>
                  Add your first scene
                </button>
              </div>
            ) : (
              <div className="scene-list">
                {settings.scenes.map((scene, index) => (
                  <article className="scene-card" key={scene.id}>
                    <div className="scene-card-heading">
                      <span className="scene-number">{String(index + 1).padStart(2, '0')}</span>
                      <input
                        aria-label={`Scene ${index + 1} title`}
                        value={scene.title}
                        onChange={(event) => updateScene(scene.id, { title: event.target.value })}
                      />
                      <div className="scene-order-actions">
                        <button
                          type="button"
                          aria-label={`Move ${scene.title} up`}
                          disabled={index === 0}
                          onClick={() => moveScene(index, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${scene.title} down`}
                          disabled={index === settings.scenes.length - 1}
                          onClick={() => moveScene(index, 1)}
                        >
                          ↓
                        </button>
                        <button
                          className="scene-remove"
                          type="button"
                          aria-label={`Remove ${scene.title}`}
                          onClick={() => removeScene(scene.id)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    <label className="visually-hidden" htmlFor={`scene-description-${scene.id}`}>
                      Description for {scene.title}
                    </label>
                    <textarea
                      id={`scene-description-${scene.id}`}
                      value={scene.description}
                      onChange={(event) =>
                        updateScene(scene.id, { description: event.target.value })
                      }
                      placeholder="Describe the action, character movement, camera angle, environment, lighting, dialogue, sound and transition for this scene."
                      rows={4}
                    />
                    <div className="scene-fields">
                      <label>
                        Duration
                        <select
                          value={scene.durationSeconds}
                          onChange={(event) =>
                            updateScene(scene.id, { durationSeconds: Number(event.currentTarget.value) })
                          }
                        >
                          {[3, 5, 8, 10, 15, 30].map((seconds) => (
                            <option key={seconds} value={seconds}>{seconds}s</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Transition
                        <select
                          value={scene.transition}
                          onChange={(event) =>
                            updateScene(scene.id, { transition: event.currentTarget.value })
                          }
                        >
                          {['Cut', 'Fade', 'Dissolve', 'Wipe', 'Match cut'].map((transition) => (
                            <option key={transition}>{transition}</option>
                          ))}
                        </select>
                      </label>
                      <fieldset className="scene-character-select">
                        <legend>Characters</legend>
                        {settings.characters.length === 0 ? (
                          <span className="scene-character-empty">Add a character below first.</span>
                        ) : (
                          <div className="scene-character-options">
                            {settings.characters.map((character) => (
                              <label key={character.id}>
                                <input
                                  type="checkbox"
                                  checked={scene.characterIds.includes(character.id)}
                                  onChange={(event) => updateScene(scene.id, {
                                    characterIds: event.currentTarget.checked
                                      ? [...scene.characterIds, character.id]
                                      : scene.characterIds.filter((id) => id !== character.id),
                                  })}
                                />
                                <span>{character.name}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </fieldset>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="studio-panel characters-panel">
            <div className="studio-panel-heading">
              <div>
                <span className="studio-step">05</span>
                <h2>Character continuity</h2>
              </div>
              <span className="studio-hint">Reusable within this project</span>
            </div>
            <p className="studio-note">
              Save character names and visual notes here, then assign them to scenes to keep descriptions consistent.
            </p>
            {settings.characters.map((character) => (
              <div className="video-character" key={character.id}>
                <div>
                  <strong>{character.name}</strong>
                  <p>{character.visualDescription || 'No visual notes added.'}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${character.name}`}
                  onClick={() => removeCharacter(character.id)}
                >
                  Remove
                </button>
              </div>
            ))}
            <form className="character-form" onSubmit={addCharacter}>
              <label>
                Character name
                <input
                  value={newCharacterName}
                  onChange={(event) => setNewCharacterName(event.target.value)}
                  placeholder="e.g. Mira"
                  required
                />
              </label>
              <label>
                Consistent visual details
                <input
                  value={newCharacterDescription}
                  onChange={(event) => setNewCharacterDescription(event.target.value)}
                  placeholder="Appearance, clothing, distinguishing features"
                />
              </label>
              <button className="studio-secondary-button" type="submit">Add character</button>
            </form>
          </section>

          <section className="studio-panel audio-panel">
            <div className="studio-panel-heading">
              <div>
                <span className="studio-step">06</span>
                <h2>Voice & audio</h2>
              </div>
            </div>
            <div className="audio-options">
              <label className="studio-checkbox">
                <input
                  type="checkbox"
                  checked={settings.voiceEnabled}
                  onChange={(event) => updateSettings('voiceEnabled', event.currentTarget.checked)}
                />
                Include voice / narration
              </label>
              <label>
                Voice style
                <select
                  value={settings.voicePreset}
                  onChange={(event) => updateSettings('voicePreset', event.currentTarget.value)}
                  disabled={!settings.voiceEnabled}
                >
                  {['Warm narrator', 'Bright storyteller', 'Calm documentary', 'Dramatic'].map((voice) => (
                    <option key={voice}>{voice}</option>
                  ))}
                </select>
              </label>
              <label>
                Narration or dialogue
                <textarea
                  value={settings.narration}
                  onChange={(event) => updateSettings('narration', event.currentTarget.value)}
                  placeholder="Add narration, dialogue, or timing notes."
                  rows={3}
                  disabled={!settings.voiceEnabled}
                />
              </label>
              <label>
                Music direction
                <select
                  value={settings.musicStyle}
                  onChange={(event) => updateSettings('musicStyle', event.currentTarget.value)}
                >
                  {['None', 'Cinematic', 'Ambient', 'Upbeat', 'Tense'].map((music) => (
                    <option key={music}>{music}</option>
                  ))}
                </select>
              </label>
              <label className="studio-checkbox">
                <input
                  type="checkbox"
                  checked={settings.soundEffectsEnabled}
                  onChange={(event) =>
                    updateSettings('soundEffectsEnabled', event.currentTarget.checked)
                  }
                />
                Include sound-effect direction
              </label>
            </div>
            <p className="studio-note">Audio choices are saved as instructions; voice and audio rendering require a connected provider.</p>
          </section>
        </div>

        <aside className="video-studio-sidebar">
          <section className="studio-preview-panel">
            <div className="preview-label"><span className="preview-live-dot"></span> STORYBOARD PREVIEW</div>
            <div
              className="video-preview-frame"
              style={{ aspectRatio: selectedRatio?.css ?? '16 / 9' }}
            >
              <div className="preview-symbol">✦</div>
              <strong>{projectTitle || 'Your video title'}</strong>
              <span>Visual preview appears when a generation service is connected.</span>
            </div>
            <div className="preview-summary">
              <span>{settings.aspectRatio}</span>
              <span>
                {selectedProvider && verifiedResolution
                  ? `${settings.outputMode === 'native' ? 'Native' : 'Upscaled'} ${resolutionLabels[verifiedResolution]}`
                  : 'No verified output resolution'}
              </span>
              <span>{settings.durationSeconds}s target</span>
            </div>
          </section>

          <section className="studio-readiness-panel">
            {selectedProvider ? (
              <>
                <span className="readiness-indicator configured">PROVIDER CAPABILITIES DECLARED</span>
                <h3>{selectedProvider.name}</h3>
                <p>Output options reflect this provider's declared capabilities.</p>
                <ul>
                  <li>
                    Native: {nativeResolutions.map((resolution) => resolutionLabels[resolution]).join(', ') || 'Not declared'}
                  </li>
                  <li>
                    AI upscaled: {upscaledResolutions.map((resolution) => resolutionLabels[resolution]).join(', ') || 'Not declared'}
                  </li>
                </ul>
              </>
            ) : (
              <>
                <span className="readiness-indicator">NO PROVIDER CONFIGURED</span>
                <h3>Quality targets, not current capabilities</h3>
                <p>Saving is available. Generation, previews, audio rendering and export are not connected.</p>
                <ul>
                  <li>4K UHD · 3840 × 2160 — baseline target</li>
                  <li>8K UHD · 7680 × 4320 — premium target</li>
                  <li>16K · 15360 × 8640 — aspirational future target</li>
                </ul>
                <p className="studio-note">
                  Native generation and AI upscaling are separate provider capabilities. No output resolution is currently verified.
                </p>
              </>
            )}
          </section>
        </aside>
      </div>

      {feedback && (
        <div className={`studio-feedback ${feedbackKind}`} role={feedbackKind === 'error' ? 'alert' : 'status'}>
          {feedback}
        </div>
      )}

      <footer className="video-studio-footer">
        <span>{project ? `Editing ${project.title}` : 'Unsaved video project'}</span>
        <div>
          <button
            className="studio-secondary-button"
            type="button"
            onClick={() => void saveVideoProject()}
            disabled={isSaving || isGenerating}
          >
            {isSaving ? 'Saving...' : 'Save project'}
          </button>
          <button
            className="studio-generate-button"
            type="button"
            onClick={() => void handleGenerate()}
            disabled={isSaving || isGenerating || !selectedProvider || !verifiedResolution}
          >
            {isGenerating
              ? 'Submitting...'
              : selectedProvider
                ? '✦ Generate video'
                : 'Generation unavailable'}
          </button>
        </div>
      </footer>
    </section>
  )
}
