import type {
  AppSettingDto,
  CreatePresetRequest,
  CreateVideoRequest,
  HealthResponse,
  LayoutPresetDto,
  ShortClipDto,
  SourceVideoDetailDto,
  SourceVideoListItemDto,
  UpdateClipRequest,
  UpdatePresetRequest,
  UpdateSettingsRequest,
} from '@clip-batch/shared';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string>) ?? {}),
  };

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as { error?: string; message?: string };
      errorMessage = payload.error || payload.message || errorMessage;
    } catch {
      // Ignore parse error
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as T;
}

export const api = {
  // Health
  getHealth: () => requestJson<HealthResponse>('/api/health'),

  // Videos
  getVideos: () => requestJson<SourceVideoListItemDto[]>('/api/videos'),

  getVideoById: (id: string) =>
    requestJson<SourceVideoDetailDto>(`/api/videos/${encodeURIComponent(id)}`),

  createVideo: (data: CreateVideoRequest) =>
    requestJson<SourceVideoListItemDto>('/api/videos', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteVideo: (id: string, deleteFiles = true) =>
    requestJson<{ ok: boolean }>(
      `/api/videos/${encodeURIComponent(id)}?deleteFiles=${deleteFiles ? 'true' : 'false'}`,
      {
        method: 'DELETE',
      }
    ),

  openVideoExportFolder: (id: string) =>
    requestJson<{ ok: boolean; path: string }>(
      `/api/videos/${encodeURIComponent(id)}/open-folder`,
      {
        method: 'POST',
      }
    ),

  getVideoZipDownloadUrl: (id: string) =>
    `/api/videos/${encodeURIComponent(id)}/download-zip`,

  // Clips
  updateClip: (clipId: string, data: UpdateClipRequest) =>
    requestJson<ShortClipDto>(`/api/clips/${encodeURIComponent(clipId)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  rerenderClip: (clipId: string) =>
    requestJson<ShortClipDto>(`/api/clips/${encodeURIComponent(clipId)}/rerender`, {
      method: 'POST',
    }),

  toggleClipUploaded: (clipId: string) =>
    requestJson<ShortClipDto>(`/api/clips/${encodeURIComponent(clipId)}/toggle-uploaded`, {
      method: 'POST',
    }),

  deleteClip: (clipId: string) =>
    requestJson<{ ok: boolean }>(`/api/clips/${encodeURIComponent(clipId)}`, {
      method: 'DELETE',
    }),

  // Layout Presets
  getPresets: () => requestJson<LayoutPresetDto[]>('/api/presets'),

  createPreset: (data: CreatePresetRequest) =>
    requestJson<LayoutPresetDto>('/api/presets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updatePreset: (id: string, data: UpdatePresetRequest) =>
    requestJson<LayoutPresetDto>(`/api/presets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deletePreset: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Settings
  getSettings: () => requestJson<AppSettingDto>('/api/settings'),

  updateSettings: (data: UpdateSettingsRequest) =>
    requestJson<AppSettingDto>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
};

export function formatSecondsToMmSs(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '0:00';
  }
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
