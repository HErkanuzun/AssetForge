// SPDX-License-Identifier: AGPL-3.0-only
// Dış araçlar: projedeki bir dosyayı kurulu bir uygulamada açmak (Blender, Krita, GIMP, Aseprite, Inkscape, Audacity)

export type ToolKind = 'model' | 'image' | 'audio' | 'vector'

/** Bu bilgisayarda bulunan bir uygulama (yolu arayüze gönderilmez) */
export interface ExternalTool {
  id: string
  name: string
  kinds: ToolKind[]
}

/** Dosya bir araçta değişti (kaydedildi): arayüz önizlemeleri tazeler */
export interface ExternalChange {
  files: string[]
  at: number
  tool: string
  jobId?: string
  /** Blender köprüsü: düzenlenmiş model iş kaydına işlendi */
  applied?: boolean
  error?: string
}

export const TOOL_EXTS: Record<ToolKind, string[]> = {
  model: ['.glb', '.gltf', '.fbx', '.obj'],
  image: ['.png', '.jpg', '.jpeg', '.webp', '.tga', '.bmp', '.tif', '.tiff', '.exr', '.psd', '.kra', '.ase', '.aseprite'],
  audio: ['.wav', '.mp3', '.ogg', '.flac', '.m4a', '.aac', '.webm'],
  vector: ['.svg']
}

export function fileKind(file: string): ToolKind | null {
  const m = /\.[a-z0-9]+$/i.exec(file)
  if (!m) return null
  const ext = m[0].toLowerCase()
  for (const k of Object.keys(TOOL_EXTS) as ToolKind[]) if (TOOL_EXTS[k].includes(ext)) return k
  return null
}

/** Dosyayı açabilen araçlar (Blender önce) */
export function toolsFor(tools: ExternalTool[], file: string): ExternalTool[] {
  const k = fileKind(file)
  return k ? tools.filter((t) => t.kinds.includes(k)) : []
}
