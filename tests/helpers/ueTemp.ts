// SPDX-License-Identifier: AGPL-3.0-only
// Canlı testler için geçici, boş bir Unreal 5.8 Blueprint projesi: Python Remote Execution açık, Editor Toolset ve
// UMG Toolset eklentileri etkin, arka planda kısılmayan editör. Kullanıcının projelerine ve ayarlarına dokunmaz;
// her şey verilen klasörde kalır. Editör, kendi projesinin adıyla (FORGE_UE_PROJECT) hedeflenir.
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export const UE_ENGINE = process.env.AF_UE_ENGINE || 'C:\\Program Files\\Epic Games\\UE_5.8\\Engine'

// Yeni UE 5.8 projelerinin varsayılan görüntü ayarları. Shader anahtarları bunlara bağlıdır: aynı ayarlar, editörün
// paylaşılan önbelleğindeki (DDC) derlenmiş shader'ları yeniden kullanır, ilk açılış dakikalarca kısalır.
const RENDERER = [
  'r.GenerateMeshDistanceFields=True',
  'r.DynamicGlobalIlluminationMethod=1',
  'r.ReflectionMethod=1',
  'r.Shadow.Virtual.Enable=1',
  'r.Lumen.TraceMeshSDFs=1',
  'r.GPUSkin.Support16BitBoneIndex=True',
  'r.GPUSkin.UnlimitedBoneInfluences=True',
  'r.SkinCache.CompileShaders=True',
  'r.SkinCache.DefaultBehavior=0',
  'r.DefaultFeature.AutoExposure.ExtendDefaultLuminanceRange=True',
  'r.AntiAliasingMethod=4',
  'r.MSAACount=8',
  'r.Nanite.ProjectEnabled=True',
  'r.AllowStaticLighting=0',
  'r.Mobile.ShadingPath=1',
  'r.Lumen.ScreenTracingSource=0',
  'r.Lumen.TranslucencyReflections.FrontLayer.EnableForProject=False',
  'r.LegacyLuminanceFactors=False',
  'r.AllowGlobalClipPlane=True',
  'r.SupportLocalFogVolumes=True',
  'r.VolumetricFog.LightFunction=True',
  'r.VertexFoggingForOpaque=True',
  'r.LocalFogVolume.ApplyOnTranslucent=False',
  'r.SupportSkyAtmosphereAffectsHeightFog=True',
  'r.SupportExpFogMatchesVolumetricFog=False',
  'r.Lumen.HeightFog=0',
  'r.Nanite.Foliage=True',
  'r.VirtualTexturedLightmaps=True',
  'r.VirtualTextures=True',
  'r.Mobile.AntiAliasing=4',
  'r.ReflectionCaptureResolution=128'
]

export interface TempProjectOptions {
  /** Paketli oyunun açılış haritası, ör. /Game/Slice/Maps/L_AF_Slice */
  gameDefaultMap?: string
  /** Ek eklentiler (ör. ModelContextProtocol, NiagaraToolsets) */
  plugins?: string[]
}

/** dir/<name>/<name>.uproject yazar ve yolunu döndürür */
export function writeTempProject(dir: string, name: string, o: TempProjectOptions = {}): string {
  const pdir = path.join(dir, name)
  for (const d of ['Config', 'Content']) fs.mkdirSync(path.join(pdir, d), { recursive: true })
  const uproject = path.join(pdir, `${name}.uproject`)
  const plugins = [...new Set(['PythonScriptPlugin', 'EditorToolset', 'UMGToolSet', ...(o.plugins ?? [])])].map((Name) => ({ Name, Enabled: true }))
  fs.writeFileSync(uproject, JSON.stringify({ FileVersion: 3, EngineAssociation: '5.8', Category: '', Description: 'AssetForge live test (temporary)', Plugins: plugins }, null, '\t'))
  const map = (p: string) => `${p}.${p.split('/').pop()}`
  const engine = [
    '[/Script/PythonScriptPlugin.PythonScriptPluginSettings]',
    'bRemoteExecution=True',
    '',
    '[/Script/EngineSettings.GameMapsSettings]',
    // Hafif bir şablon harita: açılışta kaydedilmemiş "Untitled" seviye olmasın
    'EditorStartupMap=/Engine/Maps/Templates/Template_Default.Template_Default',
    ...(o.gameDefaultMap ? [`GameDefaultMap=${map(o.gameDefaultMap)}`] : []),
    '',
    '[/Script/Engine.RendererSettings]',
    ...RENDERER,
    '',
    '[/Script/WindowsTargetPlatform.WindowsTargetSettings]',
    'DefaultGraphicsRHI=DefaultGraphicsRHI_DX12',
    '-D3D12TargetedShaderFormats=PCD3D_SM5',
    '+D3D12TargetedShaderFormats=PCD3D_SM5',
    '+D3D12TargetedShaderFormats=PCD3D_SM6',
    '',
    '[/Script/HardwareTargeting.HardwareTargetingSettings]',
    'TargetedHardwareClass=Desktop',
    'AppliedTargetedHardwareClass=Desktop',
    'DefaultGraphicsPerformance=Maximum',
    'AppliedDefaultGraphicsPerformance=Maximum',
    ''
  ]
  fs.writeFileSync(path.join(pdir, 'Config', 'DefaultEngine.ini'), engine.join('\r\n'))
  fs.writeFileSync(
    path.join(pdir, 'Config', 'DefaultGame.ini'),
    ['[/Script/EngineSettings.GeneralProjectSettings]', 'ProjectID=7A3F0E2B4C8D11EFA1B20800200C9A66', `ProjectName=${name}`, 'ProjectVersion=0.0.1', ''].join('\r\n')
  )
  // Editör arka plandayken de tam hızda çalışsın (PIE, gezinme ağı, derleme)
  fs.writeFileSync(
    path.join(pdir, 'Config', 'DefaultEditorPerProjectUserSettings.ini'),
    ['[/Script/UnrealEd.EditorPerformanceSettings]', 'bThrottleCPUWhenNotForeground=False', 'bMonitorEditorPerformance=False', ''].join('\r\n')
  )
  return uproject
}

export const editorLog = (uproject: string): string => path.join(path.dirname(uproject), 'Saved', 'Logs', `${path.basename(uproject, '.uproject')}.log`)

/** Editörü açar (iletişim kutusu sormadan). Remote Execution'da görünmesini çağıran bekler */
export function launchEditor(uproject: string, engineDir = UE_ENGINE, extraArgs: string[] = []): ChildProcess {
  const exe = path.join(engineDir, 'Binaries', 'Win64', 'UnrealEditor.exe')
  const proc = spawn(exe, [uproject, '-unattended', '-nosplash', '-NoLiveCoding', '-NoSound', ...extraArgs], { detached: false, stdio: 'ignore' })
  proc.unref()
  return proc
}

/** Günlükteki yeni satırlar (önceki okumadan sonrası) */
export function logReader(file: string): () => string {
  let pos = 0
  return () => {
    try {
      const buf = fs.readFileSync(file)
      if (buf.length < pos) pos = 0
      const s = buf.subarray(pos).toString('utf8')
      pos = buf.length
      return s
    } catch {
      return ''
    }
  }
}
