// SPDX-License-Identifier: AGPL-3.0-only
// Arazi üretimi (Blender): biyoma göre yükseklik haritası, Nanite arazi mesh'i, katman maskesi, makro renk ve
// ayrıntı normal haritası; Unreal Landscape için 16 bit PNG ve içe aktarma ölçekleri
import path from 'node:path'
import { biomeOf, TERRAIN_SIZES } from '../../shared/world'
import { assetBaseName } from '../../shared/templates'
import type { Artifact, ParamValue, TerrainMeta } from '../../shared/types'
import { runBlenderScript } from '../integrations/blender'
import { getSettings } from '../settings'
import type { ExecCtx } from './executors'
import { L, locale } from '../../shared/i18n'

type ModelArt = Extract<Artifact, { kind: 'model' }>
type Params = Record<string, ParamValue>

interface TerrainStats {
  files: { heightmap: string; splat: string; basecolor: string; normal: string; relief: string; mesh: string }
  biome: string
  size_m: number
  height_m: number
  res: number
  mesh_res: number
  tris: number
  sea_level_m: number | null
  water: boolean
  landscape: { resolution: number; scale_xy_cm: number; scale_z: number; location_z_cm: number }
  coverage: Record<string, number>
  seed: number
}

const str = (v: ParamValue | undefined, d = '') => (v === undefined || v === '' ? d : String(v))
const num = (v: ParamValue | undefined, d = 0) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v))

/** Asset kimliğinden kararlı seed (aday üretiminde kayar) */
export function terrainSeed(assetId: string, candidate = 0): number {
  let h = 2166136261
  for (const c of assetId) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return ((h >>> 0) % 100000) + 1 + candidate * 7919
}

/** Blender betiğine giden argümanlar (test edilebilir) */
export function terrainArgs(ctx: Pick<ExecCtx, 'asset' | 'dir' | 'candidate' | 'bible'>, p: Params): { args: string[]; biome: string; name: string } {
  const biome = str(p.biome, 'auto') === 'auto' ? biomeOf(ctx.asset) : str(p.biome)
  const name = assetBaseName(ctx.asset)
  const res = TERRAIN_SIZES.includes(num(p.res, 1009)) ? num(p.res, 1009) : 1009
  const seed = num(p.seed, 0) > 0 ? num(p.seed) + (ctx.candidate ?? 0) : terrainSeed(ctx.asset.id, ctx.candidate)
  const args = [
    '--out-dir',
    ctx.dir,
    '--name',
    name,
    '--biome',
    biome,
    '--size',
    String(Math.max(50, num(p.size, 2000))),
    '--res',
    String(res),
    '--mesh-res',
    String(Math.min(1024, Math.max(32, num(p.mesh_res, 512)))),
    '--seed',
    String(seed)
  ]
  if (num(p.height, 0) > 0) args.push('--height', String(num(p.height)))
  if (str(p.erosion, 'auto') !== 'auto') args.push('--erosion', String(Math.max(0, num(p.erosion, 20))))
  return { args, biome, name }
}

export async function runTerrain(ctx: ExecCtx, p: Params): Promise<ModelArt> {
  const { args, biome } = terrainArgs(ctx, p)
  const r = await runBlenderScript<TerrainStats>({
    blenderPath: getSettings().blenderPath,
    script: 'blender_terrain.py',
    args,
    stats: path.join(ctx.dir, 'terrain.json'),
    what: L('Arazi üretilemedi', 'Could not generate the terrain', '无法生成地形'),
    log: ctx.log,
    signal: ctx.signal,
    timeoutMs: 20 * 60 * 1000
  })
  const terrain: TerrainMeta = {
    biome,
    heightmap: r.files.heightmap,
    splat: r.files.splat,
    sizeM: r.size_m,
    heightM: r.height_m,
    water: r.water,
    seaLevelM: r.sea_level_m ?? undefined,
    landscape: { resolution: r.landscape.resolution, scaleXyCm: r.landscape.scale_xy_cm, scaleZ: r.landscape.scale_z, locationZCm: r.landscape.location_z_cm },
    coverage: r.coverage
  }
  const cov = Object.entries(r.coverage)
    .filter(([, v]) => v >= 0.01)
    .map(
      ([k, v]) =>
        `${{ grass: L('çimen', 'grass', '草地'), rock: L('kaya', 'rock', '岩石'), sand: L('kum', 'sand', '沙地'), snow: L('kar', 'snow', '积雪') }[k] ?? k} ${L(`%${Math.round(v * 100)}`, `${Math.round(v * 100)}%`)}`
    )
    .join(', ')
  ctx.log(
    L(
      `Arazi: ${r.size_m} m × ${r.size_m} m, ${r.height_m} m yükseklik · harita ${r.res}² · mesh ${r.tris.toLocaleString(locale())} üçgen · ${cov}${r.water ? ' · deniz seviyesi z = 0' : ''}`,
      `Terrain: ${r.size_m} m × ${r.size_m} m, ${r.height_m} m height · map ${r.res}² · mesh ${r.tris.toLocaleString(locale())} triangles · ${cov}${r.water ? ' · sea level z = 0' : ''}`,
      `地形：${r.size_m} m × ${r.size_m} m，高 ${r.height_m} m · 地图 ${r.res}² · 网格 ${r.tris.toLocaleString(locale())} 个三角形 · ${cov}${r.water ? ' · 海平面 z = 0' : ''}`
    )
  )
  ctx.progress(100)
  return {
    kind: 'model',
    file: r.files.mesh,
    textures: { BaseColor: r.files.basecolor, Normal: r.files.normal },
    thumbnail: r.files.relief,
    previews: [r.files.relief],
    stats: {
      tris: r.tris,
      originalTris: r.tris,
      verts: (r.mesh_res + 1) ** 2,
      objects: 1,
      materials: 1,
      hasUV: true,
      dims: [r.size_m, r.size_m, r.height_m],
      rigged: false,
      decimated: false,
      scaled: 1
    },
    terrain
  }
}
