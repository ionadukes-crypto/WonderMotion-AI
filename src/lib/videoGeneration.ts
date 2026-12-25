import type {
  SupportedVideoResolution,
  VideoMakerSettings,
} from '../features/video-maker/videoTypes'

export type VideoGenerationCapabilities = {
  nativeResolutions: readonly SupportedVideoResolution[]
  upscaledResolutions: readonly SupportedVideoResolution[]
}

export type VideoGenerationRequest = {
  projectId: string
  settings: VideoMakerSettings
}

export type VideoGenerationJob = {
  jobId: string
}

export interface VideoGenerationProvider {
  id: string
  name: string
  capabilities: VideoGenerationCapabilities
  // Implementations must call a trusted backend; provider credentials never belong in this client.
  submit(request: VideoGenerationRequest): Promise<VideoGenerationJob>
}

export const videoGenerationProviders: readonly VideoGenerationProvider[] = []

export function getVideoGenerationProvider(providerId: string | null) {
  if (!providerId) return null
  return videoGenerationProviders.find((provider) => provider.id === providerId) ?? null
}
