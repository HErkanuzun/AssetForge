// SPDX-License-Identifier: AGPL-3.0-only
// 2D adımları: VFX flipbook atlası, UI / ikon / sprite / tileset hazırlığı, 3D modelden ikon render (Blender)
import path from 'node:path'
import type { Artifact, FlipbookMeta, ParamValue, UiMeta, VfxBehavior } from '../../shared/types'
import { assetBaseName } from '../../shared/templates'
import { BEHAVIOR_LABEL, isLooping, vfxProfile } from '../../shared/vfx'
import { runBlenderScript } from '../integrations/blender'
import { getSettings } from '../settings'
import type { ExecCtx } from './executors'
import { L } from '../../shared/i18n'

type Params = Record<string, ParamValue>
type ImageArt = Extract<Artifact, { kind: 'image' }>
type ModelArt = Extract<Artifact, { kind: 'model' }>

export const KIT_PIECES = 'wall,wall_half,wall_door,wall_window,floor,pillar,stairs'

/** Izgaraya oturan modüler yapı kiti (Blender); doku seti bağlıysa tüm parçalara aynı materyal */
export async function runModularKit(ctx: ExecCtx, p: Params, img?: ImageArt): Promise<ModelArt> {
  const name = `${ctx.bible.technical.naming.staticMesh}${assetBaseName(ctx.asset)}`
  const r = await runBlenderScript<{ parts: NonNullable<ModelArt['parts']>; module: number; height: number }>({
    blenderPath: getSettings().blenderPath,
    script: 'blender_kit.py',
    args: [
      '--out-dir',
      ctx.dir,
      '--name',
      name,
      '--module',
      String(Math.max(0.5, num(p.module, 4))),
      '--height',
      String(Math.max(1, num(p.height, 3))),
      '--thickness',
      String(Math.max(0.02, num(p.thickness, 0.2))),
      '--pieces',
      str(p.pieces, KIT_PIECES),
      '--tile',
      String(Math.max(0.1, num(p.tile, 2))),
      '--bevel',
      String(Math.max(0, num(p.bevel, 0.01)))
    ],
    stats: path.join(ctx.dir, `${name}_kit.json`),
    what: L('Modüler kit üretilemedi', 'Could not generate the modular kit', '无法生成模块化套件'),
    log: ctx.log,
    signal: ctx.signal
  })
  if (!r.parts.length) throw new Error(L('Modüler kitte parça yok (parça listesini kontrol edin)', 'The modular kit has no pieces (check the piece list)', '模块化套件中没有部件（请检查部件列表）'))
  const textures = img?.maps && Object.keys(img.maps).length ? img.maps : img?.files[0] ? { BaseColor: img.files[0] } : undefined
  ctx.log(
    `Kit: ${r.parts.map((x) => x.key).join(', ')} · ` +
      L(`${r.module} m modül, ${r.height} m yükseklik`, `${r.module} m module, ${r.height} m height`, `${r.module} m 模块，${r.height} m 高度`) +
      (textures ? L(` · doku: `, ` · textures: `, ' · 纹理：') + Object.keys(textures).join(', ') : '')
  )
  ctx.progress(100)
  return { kind: 'model', file: r.parts[0].file, parts: r.parts, grid: { module: r.module, height: r.height }, textures }
}

const str = (v: ParamValue | undefined, d = '') => (v === undefined || v === '' ? d : String(v))
const num = (v: ParamValue | undefined, d = 0) => (v === undefined || v === '' ? d : Number(v))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)))

const assetText = (ctx: ExecCtx) => [ctx.asset.name, ctx.asset.description, ctx.asset.category, ctx.asset.subcategory, ctx.asset.role ?? ''].join(' ')

/** Proje Kitabı (ya da tasarım dili) piksel sanatı diyorsa en yakın komşu ölçekleme */
export function isPixelArt(ctx: ExecCtx, p: Params): boolean {
  const v = str(p.pixel, 'auto')
  if (v === 'yes' || v === 'true') return true
  if (v === 'no' || v === 'false') return false
  return /pixel|piksel|8-bit|16-bit|retro/i.test(`${ctx.bible.artDirection} ${ctx.bible.realism} ${ctx.bible.style?.promptStyle ?? ''}`)
}

export async function runFlipbook(ctx: ExecCtx, p: Params, img: ImageArt): Promise<ImageArt> {
  if (!img.files.length) throw new Error(L('Flipbook için görsel yok', 'No image for the flipbook', '缺少可用于 Flipbook 的图像'))
  const prof = vfxProfile(assetText(ctx))
  const behavior = (str(p.behavior, 'auto') === 'auto' ? prof.behavior : str(p.behavior)) as VfxBehavior
  const motion = str(p.motion, 'auto') === 'auto' ? prof.motion : str(p.motion)
  const blend = (str(p.blend, 'auto') === 'auto' ? prof.blend : str(p.blend)) as FlipbookMeta['blend']
  const grid = /^\s*(\d+)\s*[x×]\s*(\d+)\s*$/i.exec(str(p.sheet_grid))
  let mode = str(p.mode, 'auto')
  if (mode === 'auto') mode = grid ? 'sheet' : 'procedural'
  const files = mode === 'frames' ? img.files : img.files.slice(0, 1)
  const name = `${ctx.bible.technical.naming.texture}${assetBaseName(ctx.asset)}_Flipbook`
  const args = ['flipbook', ...files.flatMap((f) => ['--in', f]), '--out-dir', ctx.dir, '--name', name, '--mode', mode, '--motion', motion, '--blend', blend]
  args.push('--frames', String(clamp(num(p.frames, 16), 1, 64)), '--size', String(clamp(num(p.size, 256), 32, 1024)), '--seed', String(7 + (ctx.candidate ?? 0) * 13))
  if (grid) args.push('--cols', grid[1], '--rows', grid[2])
  const r = await runBlenderScript<{ file: string; rows: number; cols: number; frames: number; mode: string }>({
    blenderPath: getSettings().blenderPath,
    script: 'blender_image2d.py',
    args,
    stats: path.join(ctx.dir, `${name}_flipbook.json`),
    what: L('Flipbook atlası üretilemedi', 'Could not generate the flipbook atlas', '无法生成 Flipbook 图集'),
    log: ctx.log,
    signal: ctx.signal
  })
  const flipbook: FlipbookMeta = { rows: r.rows, cols: r.cols, frames: r.frames, blend, behavior, loop: isLooping(behavior), loops: Math.max(1, num(p.loops, 1)) }
  ctx.log(
    L(
      `Flipbook: ${r.frames} kare (${r.cols}×${r.rows}) · Niagara: ${BEHAVIOR_LABEL[behavior]} · ${blend === 'additive' ? 'toplamalı (parlayan)' : 'saydam'} karışım`,
      `Flipbook: ${r.frames} frames (${r.cols}×${r.rows}) · Niagara: ${BEHAVIOR_LABEL[behavior]} · ${blend === 'additive' ? 'additive (glowing)' : 'translucent'} blend`,
      `Flipbook：${r.frames} 帧（${r.cols}×${r.rows}）· Niagara：${BEHAVIOR_LABEL[behavior]} · ${blend === 'additive' ? '叠加（发光）' : '半透明'}混合`
    )
  )
  ctx.progress(100)
  return { kind: 'image', files: [r.file], flipbook }
}

const USE_OF_KIND: Record<string, UiMeta['use']> = { icon: 'icon', ui: 'ui', sprite: 'sprite', tileset: 'tileset' }

export async function runUiPrep(ctx: ExecCtx, p: Params, img: ImageArt): Promise<ImageArt> {
  const src = img.files[0]
  if (!src) throw new Error(L('Hazırlanacak görsel yok', 'No image to prepare', '没有可处理的图像'))
  const use = (str(p.use, 'auto') === 'auto' ? (USE_OF_KIND[ctx.asset.kind] ?? 'ui') : str(p.use)) as UiMeta['use']
  const pixel = isPixelArt(ctx, p)
  const name = `${ctx.bible.technical.naming.texture}${assetBaseName(ctx.asset)}${use === 'icon' ? '_Icon' : ''}`
  const common = { blenderPath: getSettings().blenderPath, script: 'blender_image2d.py', log: ctx.log, signal: ctx.signal }
  if (use === 'tileset') {
    const r = await runBlenderScript<{ files: string[]; tile: number; cols: number; rows: number; width: number; height: number }>({
      ...common,
      args: ['tiles', '--in', src, '--out-dir', ctx.dir, '--name', name, '--size', String(clamp(num(p.tile, 32), 8, 512)), '--grid', str(p.grid), '--pixel', pixel ? '1' : '0'],
      stats: path.join(ctx.dir, `${name}_tiles.json`),
      what: L('Tileset hazırlanamadı', 'Could not prepare the tileset', '无法准备瓦片集')
    })
    ctx.progress(100)
    return { kind: 'image', files: r.files, ui: { use, width: r.width, height: r.height, tile: r.tile, cols: r.cols, rows: r.rows, pixel } }
  }
  const sizes = str(p.sizes, use === 'icon' ? '512,256,128' : '')
  const r = await runBlenderScript<{ files: string[]; width: number; height: number; sizes?: number[]; nine?: number[]; keyed: boolean }>({
    ...common,
    args: [
      'ui',
      '--in',
      src,
      '--out-dir',
      ctx.dir,
      '--name',
      name,
      '--use',
      use,
      '--sizes',
      sizes,
      '--pad',
      String(num(p.pad, -1)),
      '--key',
      str(p.key, 'auto'),
      '--nine',
      str(p.nine, 'auto'),
      '--pixel',
      pixel ? '1' : '0'
    ],
    stats: path.join(ctx.dir, `${name}_ui.json`),
    what: L('Görsel hazırlanamadı', 'Could not prepare the image', '无法准备图像')
  })
  const ui: UiMeta = { use, width: r.width, height: r.height, pixel }
  if (r.sizes) ui.sizes = r.sizes
  if (r.nine?.length === 4) ui.nine = r.nine as UiMeta['nine']
  if (use === 'ui' && !ui.nine && str(p.nine, 'auto') === 'auto')
    ctx.log(
      L(
        '9-slice: gerilebilir kenar bulunamadı; düz doku olarak kullanılacak',
        '9-slice: no stretchable margins found; it will be used as a plain texture',
        '9-slice：未找到可拉伸边距，将作为普通纹理使用'
      )
    )
  ctx.progress(100)
  return { kind: 'image', files: r.files, ui }
}

export async function runIconRender(ctx: ExecCtx, p: Params, model: ModelArt): Promise<ImageArt> {
  const file = model.glb ?? model.file
  if (!file) throw new Error(L('İkon için model dosyası yok', 'No model file for the icon', '没有用于图标的模型文件'))
  const out = path.join(ctx.dir, `${ctx.bible.technical.naming.texture}${assetBaseName(ctx.asset)}_IconRender.png`)
  await runBlenderScript({
    blenderPath: getSettings().blenderPath,
    script: 'blender_icon.py',
    args: ['--in', file, '--out', out, '--size', String(clamp(num(p.size, 1024), 128, 4096)), '--angle', str(p.angle, 'three_quarter'), '--engine', str(p.engine, 'auto')],
    stats: path.join(ctx.dir, 'icon_render.json'),
    what: L('İkon render edilemedi', 'Could not render the icon', '无法渲染图标'),
    log: ctx.log,
    signal: ctx.signal
  })
  ctx.progress(100)
  return { kind: 'image', files: [out] }
}
