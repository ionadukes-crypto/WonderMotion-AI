import type { CreativeProject } from '../../types/project'

export type VideoAspectRatio = '16:9' | '9:16' | '1:1'
export type VideoResolution = '1080p' | '4K' | '8K' | '16K'
export type SupportedVideoResolution = Exclude<VideoResolution, '1080p'>
export type VideoOutputMode = 'native' | 'upscaled'

export type VideoCharacter = {
  id: string
  name: string
  visualDescription: string
}

export type VideoScene = {
  id: string
  title: string
  description: string
  durationSeconds: number
  transition: string
  characterIds: string[]
}

export type VideoMakerSettings = {
  prompt: string
  videoStyle: string
  animationStyle: string
  aspectRatio: VideoAspectRatio
  providerId: string | null
  resolution: VideoResolution | null
  outputMode: VideoOutputMode
  durationSeconds: number
  voiceEnabled: boolean
  voicePreset: string
  narration: string
  musicStyle: string
  soundEffectsEnabled: boolean
  scenes: VideoScene[]
  characters: VideoCharacter[]
}

export function createVideoScene(index: number): VideoScene {
  return {
    id: crypto.randomUUID(),
    title: `Scene ${index + 1}`,
    description: '',
    durationSeconds: 5,
    transition: 'Cut',
    characterIds: [],
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isVideoResolution(value: unknown): value is VideoResolution {
  return value === '1080p' || value === '4K' || value === '8K' || value === '16K'
}

function parseCharacters(value: unknown): VideoCharacter[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item, index) => {
    if (!isRecord(item)) return []
    const { id, name, visualDescription } = item
    if (typeof name !== 'string') return []

    return [{
      id: typeof id === 'string' ? id : `character-${index}`,
      name,
      visualDescription: typeof visualDescription === 'string' ? visualDescription : '',
    }]
  })
}

function parseScenes(value: unknown): VideoScene[] {
  if (!Array.isArray(value)) return [createVideoScene(0)]

  return value.flatMap((item, index) => {
    if (!isRecord(item)) return []
    const { id, title, description, durationSeconds, transition, characterIds } = item
    if (typeof title !== 'string' || typeof description !== 'string') return []

    return [{
      id: typeof id === 'string' ? id : `scene-${index}`,
      title,
      description,
      durationSeconds:
        typeof durationSeconds === 'number' && Number.isFinite(durationSeconds)
          ? durationSeconds
          : 5,
      transition: typeof transition === 'string' ? transition : 'Cut',
      characterIds: isStringArray(characterIds) ? characterIds : [],
    }]
  })
}

export function readVideoMakerSettings(value: unknown): VideoMakerSettings {
  const root = isRecord(value) ? value : {}
  const stored = isRecord(root.videoMaker) ? root.videoMaker : {}
  const aspectRatio = stored.aspectRatio
  const resolution = stored.resolution
  const durationSeconds = stored.durationSeconds
  return {
    prompt: typeof stored.prompt === 'string' ? stored.prompt : '',
    videoStyle: typeof stored.videoStyle === 'string' ? stored.videoStyle : 'Cinematic',
    animationStyle:
      typeof stored.animationStyle === 'string' ? stored.animationStyle : 'Natural movement',
    aspectRatio:
      aspectRatio === '9:16' || aspectRatio === '1:1' ? aspectRatio : '16:9',
    providerId: typeof stored.providerId === 'string' ? stored.providerId : null,
    resolution: isVideoResolution(resolution) ? resolution : null,
    outputMode: stored.outputMode === 'upscaled' ? 'upscaled' : 'native',
    durationSeconds:
      typeof durationSeconds === 'number' && [15, 30, 60, 120].includes(durationSeconds)
        ? durationSeconds
        : 30,
    voiceEnabled: stored.voiceEnabled === true,
    voicePreset: typeof stored.voicePreset === 'string' ? stored.voicePreset : 'Warm narrator',
    narration: typeof stored.narration === 'string' ? stored.narration : '',
    musicStyle: typeof stored.musicStyle === 'string' ? stored.musicStyle : 'None',
    soundEffectsEnabled: stored.soundEffectsEnabled === true,
    scenes: parseScenes(stored.scenes),
    characters: parseCharacters(stored.characters),
  }
}

export function mergeVideoMakerSettings(
  existingSettings: unknown,
  videoMaker: VideoMakerSettings,
): Record<string, unknown> {
  return {
    ...(isRecord(existingSettings) ? existingSettings : {}),
    videoMaker,
  }
}

export function isVideoProject(project: CreativeProject): boolean {
  if (project.project_type === 'AI Video') return true
  if (!isRecord(project.settings)) return false
  return isRecord(project.settings.videoMaker)
}
