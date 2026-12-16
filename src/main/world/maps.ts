// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası (ana süreç): yükseklik / bölge boyası PNG'leri (maps/<id>/), içe aktarılacak görseli çözme, Unreal için
// dışa aktarma (16 bit yükseklik, boya katmanları, dünya haritası dokusu, su / alan / arazi mesh'leri, plan JSON) ve
// açık Unreal editörüne gönderme (ue_map.py). Landscape'i AssetForge Editor Helper eklentisi kurar; eklenti yoksa
// istenirse Nanite arazi mesh'i konur.
import fs from 'node:fs'
import path from 'node:path'
import { nativeImage } from 'electron'
import type { MapPoi, Project, WorldMap } from '../../shared/types'
import { type MapUeOptions, GROUND_LAYERS, PAINT_RES, POI_KINDS, ZONE_KINDS, asciiName, normalizeMap, stageIndex, toUe, ueLandscapeScale } from '../../shared/worldMap'
import { planetLiquid, planetSnow } from '../../shared/planetModel'
import { analyzeMap, carveRivers, downsample, lakeBounds, layerWeights, renderView, riverSurface, sampleHeight, waterDepth, type HeightGrid } from '../../shared/mapRaster'
import { L } from '../../shared/i18n'
import { npcName, storySource } from '../../shared/mapStory'
import { readPng, writePng, encodePng } from './png'
import { gridMesh, prismMesh, ribbonMesh, writeGlb, type GlbMaterial } from './glb'
import { runInUe, saveDirtyIn } from '../integrations/ue'
import { resourcePath } from '../util'

const ID = /^[A-Za-z0-9_-]{1,64}$/

export function mapFolder(dir: string, id: string): string {
  if (!ID.test(id)) throw new Error(L('Geçersiz harita kimliği', 'Invalid map id', '无效的地图 ID'))
  return path.join(dir, 'maps', id)
}

export interface MapRasters {
  res: number
  /** 16 bit yükseklik (res²) ya da yoksa null */
  height: Uint16Array | null
  paintSize: number
  /** Bölge boyası (paintSize²) ya da yoksa null */
  paint: Uint8Array | null
}

export function loadMapRasters(dir: string, id: string): MapRasters {
  const folder = mapFolder(dir, id)
  const hf = path.join(folder, 'height.png')
  const pf = path.join(folder, 'regions.png')
  let height: Uint16Array | null = null
  let res = 0
  if (fs.existsSync(hf)) {
    const p = readPng(hf)
    if (p.channels !== 1 || p.width !== p.height) throw new Error(L('height.png kare ve gri olmalı', 'height.png must be square and grayscale', 'height.png 必须是正方形灰度图'))
    res = p.width
    height = p.bits === 16 ? (p.data as Uint16Array) : Uint16Array.from(p.data, (v) => v * 257)
  }
  let paint: Uint8Array | null = null
  let paintSize = PAINT_RES
  if (fs.existsSync(pf)) {
    const p = readPng(pf)
    if (p.channels === 1 && p.bits === 8 && p.width === p.height) {
      paint = p.data as Uint8Array
      paintSize = p.width
    }
  }
  return { res, height, paintSize, paint }
}

export function saveMapRasters(dir: string, id: string, res: number, height: Uint16Array | null, paint: Uint8Array | null, paintSize = PAINT_RES): void {
  const folder = mapFolder(dir, id)
  fs.mkdirSync(folder, { recursive: true })
  if (height) {
    if (!(height instanceof Uint16Array) || height.length !== res * res)
      throw new Error(L('Yükseklik verisi çözünürlükle uyuşmuyor', 'Height data does not match the resolution', '高度数据与分辨率不符'))
    writePng(path.join(folder, 'height.png'), res, res, 16, 1, height)
  }
  if (paint) {
    if (!(paint instanceof Uint8Array) || paint.length !== paintSize * paintSize) throw new Error(L('Boya verisi boyutla uyuşmuyor', 'Paint data does not match its size', '绘制数据与尺寸不符'))
    writePng(path.join(folder, 'regions.png'), paintSize, paintSize, 8, 1, paint)
  }
}

/** Haritanın klasörünü maps/.trash/ altına taşır (silmez) */
export function trashMap(dir: string, id: string): void {
  const folder = mapFolder(dir, id)
  if (!fs.existsSync(folder)) return
  const trash = path.join(dir, 'maps', '.trash')
  fs.mkdirSync(trash, { recursive: true })
  fs.renameSync(folder, path.join(trash, `${id}-${Date.now()}`))
}

export interface DecodedImage {
  width: number
  height: number
  /** 1 = gri, 4 = RGBA */
  channels: 1 | 4
  bits: 8 | 16
  data: Uint8Array | Uint16Array
}

/**
 * İçe aktarılacak görseli çözer: PNG (8/16 bit, gri ya da renkli), JPG / WebP / BMP (8 bit renkli), R16 / RAW (kare,
 * küçük sonlu 16 bit). 16 bit gri PNG ve R16 yükseklik olarak, renkliler çizim harita olarak kullanılır.
 */
export function decodeImage(file: string): DecodedImage {
  const ext = path.extname(file).toLowerCase()
  if (ext === '.r16' || ext === '.raw') {
    const b = fs.readFileSync(file)
    const n = Math.round(Math.sqrt(b.length / 2))
    if (n * n * 2 !== b.length) throw new Error(L('RAW dosyası kare 16 bit bir yükseklik haritası değil', 'The RAW file is not a square 16-bit heightmap', 'RAW 文件不是正方形的 16 位高度图'))
    const data = new Uint16Array(n * n)
    for (let i = 0; i < data.length; i++) data[i] = b.readUInt16LE(i * 2)
    return { width: n, height: n, channels: 1, bits: 16, data }
  }
  if (ext === '.png') {
    try {
      const p = readPng(file)
      if (p.channels === 1) return { width: p.width, height: p.height, channels: 1, bits: p.bits, data: p.data }
      if (p.bits === 8) {
        const n = p.width * p.height
        const out = new Uint8Array(n * 4)
        for (let i = 0; i < n; i++) {
          const c = p.channels
          out[i * 4] = p.data[i * c]
          out[i * 4 + 1] = p.data[i * c + (c >= 3 ? 1 : 0)]
          out[i * 4 + 2] = p.data[i * c + (c >= 3 ? 2 : 0)]
          out[i * 4 + 3] = c === 4 ? p.data[i * c + 3] : c === 2 ? p.data[i * c + 1] : 255
        }
        return { width: p.width, height: p.height, channels: 4, bits: 8, data: out }
      }
    } catch {
      /* paletli / taramalı PNG: Electron çözer */
    }
  }
  const img = nativeImage.createFromPath(file)
  if (img.isEmpty()) throw new Error(L('Görsel açılamadı', 'Could not open the image', '无法打开图像'))
  const { width, height } = img.getSize()
  const bgra = img.toBitmap()
  const out = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    out[i * 4] = bgra[i * 4 + 2]
    out[i * 4 + 1] = bgra[i * 4 + 1]
    out[i * 4 + 2] = bgra[i * 4]
    out[i * 4 + 3] = bgra[i * 4 + 3]
  }
  // gri görünümlü 8 bit görsel (her piksel R = G = B): yükseklik olarak da kullanılabilsin diye gri döner
  let gray = true
  for (let i = 0; i < width * height && gray; i += 97) if (out[i * 4] !== out[i * 4 + 1] || out[i * 4 + 1] !== out[i * 4 + 2]) gray = false
  if (gray) return { width, height, channels: 1, bits: 8, data: Uint8Array.from({ length: width * height }, (_, i) => out[i * 4]) }
  return { width, height, channels: 4, bits: 8, data: out }
}

// ---------------------------------------------------------------------------
// Unreal'a dışa aktarma

export type { MapUeOptions }

type V3 = [number, number, number]

export interface UeMapPlan {
  map: string
  name: string
  label: string
  content: string
  landscape: { heightmap: string; center: V3; scale: V3; resolution: number; layers: { name: string; file: string; color: V3 }[]; gridSize: number }
  terrainMesh: string
  worldMap: string
  sizeCm: number
  seaZ: number | null
  lakes: { name: string; x: number; y: number; z: number; w: number; d: number }[]
  rivers: { name: string; glb: string }[]
  zones: { id: string; name: string; asset: string; kind: string; kindLabel: string; color: V3; minLevel: number; maxLevel: number; opensAt: string; opensAtName: string; hard: boolean; glb: string }[]
  pois: {
    id: string
    label: string
    name: string
    kind: string
    kindLabel: string
    x: number
    y: number
    z: number
    stage: string
    stageName: string
    unlocks: string
    unlocksName: string
    order: number
    level: number
    quest: string
    /** Bağlı bölümün başlığı ve NPC'nin adı ('' = yok) */
    chapter: string
    npc: string
  }[]
  paths: { id: string; name: string; kind: string; width: number; points: V3[] }[]
  story: { stage: number; stageName: string; points: V3[]; ok: boolean }[]
  /** Üretilen gezegenin oyun bilgisi (çekim g, gün uzunluğu dk) */
  planet?: { type: string; seed: number; sun: string; gravity: number; dayMin: number; hazard: string; liquid: string }
  options: Required<MapUeOptions>
}

const hex = (c: string): V3 => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c)
  return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [1, 1, 1]
}

function contentRoot(project: Project): string {
  const root = (project.bible?.technical as { ueContentRoot?: string } | undefined)?.ueContentRoot?.trim() || '/Game/AssetForge'
  return root.replace(/\/+$/, '')
}

export interface ExportedMap {
  folder: string
  plan: UeMapPlan
  files: string[]
}

/** Haritanın Unreal dosyalarını maps/<id>/ue/ altına yazar ve gönderim planını döndürür */
export function exportMap(dir: string, project: Project, id: string, o: MapUeOptions = {}): ExportedMap {
  const raw = (project.maps ?? []).find((m) => m.id === id)
  const map = raw ? normalizeMap(raw) : null
  if (!map) throw new Error(L('Harita bulunamadı', 'Map not found', '找不到地图'))
  const r = loadMapRasters(dir, id)
  if (!r.height || r.res !== map.res)
    throw new Error(
      L(
        'Haritanın yüksekliği yok: önce bir arazi oluşturun ya da içe aktarın, sonra kaydedin.',
        'The map has no heights yet: create or import a terrain first, then save.',
        '地图还没有高度：请先创建或导入地形，然后保存。'
      )
    )
  const options: Required<MapUeOptions> = { landscape: true, meshFallback: false, water: true, zones: true, pois: true, paths: true, rebuild: true, target: 'own', openLevel: '', ...o }
  const name = asciiName(map.name, 'Map')
  const folder = path.join(mapFolder(dir, id), 'ue')
  fs.mkdirSync(folder, { recursive: true })
  const files: string[] = []
  const res = r.res
  const base: HeightGrid = { res, h: Float32Array.from(r.height, (v) => v / 65535) }
  const riverDepth = new Float32Array(res * res)
  const g = carveRivers(map, base, riverDepth)
  const water = waterDepth(map, g, riverDepth, base)
  const regions = project.world?.regions ?? []
  const regionOf = (v: number) => regions.find((x) => x.id === map.regionIds[v - 1])
  const biomeOf = (v: number) => regionOf(v)?.biome
  const tintOf = (v: number) => regionOf(v)?.color

  // yükseklik (16 bit)
  const hm = path.join(folder, `${name}_Height.png`)
  writePng(
    hm,
    res,
    res,
    16,
    1,
    Uint16Array.from(g.h, (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535))
  )
  files.push(hm)

  // boya katmanları
  const weights = layerWeights(map, g, water, r.paint, r.paintSize, biomeOf)
  const layers = weights.layers.map((l, i) => {
    const file = path.join(folder, `${name}_${l}.png`)
    writePng(file, res, res, 8, 1, weights.data[i])
    files.push(file)
    return { name: l, file, color: GROUND_LAYERS[l].color as V3 }
  })

  // dünya haritası dokusu (arayüzdeki harita ekranı ve yedek arazi mesh'i için)
  const view = Math.min(2048, res)
  const work = downsample(g, Math.min(res, 1025))
  const workWater = downsampleWater(water, res, work.res)
  const rgba = renderView({
    map,
    g: work,
    water: workWater,
    paint: r.paint ?? undefined,
    paintSize: r.paintSize,
    biomeOf,
    tintOf,
    snowcaps: planetSnow(map.planet),
    liquid: planetLiquid(map.planet),
    size: view,
    mode: 'terrain'
  })
  const rgb = new Uint8Array(view * view * 3)
  for (let i = 0; i < view * view; i++) {
    rgb[i * 3] = rgba[i * 4]
    rgb[i * 3 + 1] = rgba[i * 4 + 1]
    rgb[i * 3 + 2] = rgba[i * 4 + 2]
  }
  const wm = path.join(folder, `T_${name}_WorldMap.png`)
  writePng(wm, view, view, 8, 3, rgb)
  files.push(wm)

  const scale = ueLandscapeScale(map)
  const zeroM = scale.zeroM
  const hAt = (x: number, y: number) => sampleHeight(g, x, y)
  const ue = (x: number, y: number, liftCm = 0): V3 => {
    const p = toUe(map, x, y, hAt(x, y))
    return [round(p[0]), round(p[1]), round(p[2] + liftCm)]
  }

  // yedek arazi mesh'i (eklenti yoksa)
  let terrainMesh = ''
  if (options.meshFallback) {
    const n = Math.min(res, 1025)
    const mesh = n === res ? g : downsample(g, n)
    const heights = Float32Array.from(mesh.h, (v) => v * map.heightM - zeroM)
    terrainMesh = path.join(folder, `SM_${name}_Terrain.glb`)
    writeGlb(terrainMesh, [gridMesh(`SM_${name}_Terrain`, heights, n, map.sizeM, { name: `M_${name}_Terrain`, color: [1, 1, 1, 1], roughness: 0.92, texture: encodePng(view, view, 8, 3, rgb) })])
    files.push(terrainMesh)
  }

  // göller ve nehirler
  // göl sınırı nehirler kazılmadan önceki zeminde (göl, çıkan nehrin yatağından aşağı yayılmaz)
  const lakeGrid = downsample(base, Math.min(res, 1025))
  const lakes = options.water
    ? map.lakes.flatMap((lake) => {
        const b = lakeBounds(lakeGrid, lake, map.heightM)
        if (!b) return []
        const pad = 0.04 * Math.max(b.x1 - b.x0, b.y1 - b.y0) + 2 / map.sizeM
        const x0 = Math.max(0, b.x0 - pad)
        const x1 = Math.min(1, b.x1 + pad)
        const y0 = Math.max(0, b.y0 - pad)
        const y1 = Math.min(1, b.y1 + pad)
        return [
          {
            name: asciiName(lake.name || 'Lake', 'Lake'),
            x: round(((x0 + x1) / 2 - 0.5) * map.sizeM * 100),
            y: round(((y0 + y1) / 2 - 0.5) * map.sizeM * 100),
            z: round((lake.level - zeroM) * 100),
            w: round((x1 - x0) * map.sizeM * 100),
            d: round((y1 - y0) * map.sizeM * 100)
          }
        ]
      })
    : []
  const waterMat: GlbMaterial = { name: `M_${name}_River`, color: [0.06, 0.24, 0.3, 0.75], roughness: 0.05, blend: true, doubleSided: true }
  const rivers = options.water
    ? map.rivers.flatMap((river, i) => {
        const line = riverSurface(map, base, river, Math.max(4, river.width / 2))
        if (line.length < 2) return []
        const glb = path.join(folder, `SM_${name}_River_${i + 1}.glb`)
        writeGlb(glb, [
          ribbonMesh(
            `SM_${name}_River_${i + 1}`,
            line.map((p) => [(p.x - 0.5) * map.sizeM, p.surfaceM - zeroM, (p.y - 0.5) * map.sizeM]),
            line.map((p) => p.widthM * 1.15),
            waterMat
          )
        ])
        files.push(glb)
        return [{ name: asciiName(river.name || `River${i + 1}`, 'River'), glb }]
      })
    : []

  // oynanış alanları: taban çokgeni üzerinde, arazinin altından tepesinin üstüne prizma
  const zones = options.zones
    ? map.zones.flatMap((z, i) => {
        if (z.points.length < 3) return []
        let lo = Infinity
        let hi = -Infinity
        const probe = [...z.points]
        const n = 24
        let x0 = 1
        let y0 = 1
        let x1 = 0
        let y1 = 0
        for (const p of z.points) {
          x0 = Math.min(x0, p.x)
          y0 = Math.min(y0, p.y)
          x1 = Math.max(x1, p.x)
          y1 = Math.max(y1, p.y)
        }
        for (let yy = 0; yy <= n; yy++) for (let xx = 0; xx <= n; xx++) probe.push({ x: x0 + ((x1 - x0) * xx) / n, y: y0 + ((y1 - y0) * yy) / n })
        for (const p of probe) {
          const h = hAt(p.x, p.y) * map.heightM - zeroM
          lo = Math.min(lo, h)
          hi = Math.max(hi, h)
        }
        const asset = `SM_${name}_Zone_${String(i + 1).padStart(2, '0')}`
        const glb = path.join(folder, `${asset}.glb`)
        const c = hex(ZONE_KINDS[z.kind].color)
        writeGlb(glb, [
          prismMesh(
            asset,
            z.points.map((p) => [(p.x - 0.5) * map.sizeM, (p.y - 0.5) * map.sizeM]),
            lo - 30,
            hi + 120,
            { name: `M_${name}_Zone_${z.kind}`, color: [c[0], c[1], c[2], 0.25], blend: true, doubleSided: true }
          )
        ])
        files.push(glb)
        const st = z.opensAt ? map.stages[stageIndex(map, z.opensAt)] : undefined
        return [
          {
            id: z.id,
            name: z.name || `${ZONE_KINDS[z.kind].label} ${i + 1}`,
            asset,
            kind: z.kind,
            kindLabel: ZONE_KINDS[z.kind].label,
            color: c,
            minLevel: z.minLevel,
            maxLevel: z.maxLevel,
            opensAt: z.opensAt,
            opensAtName: st?.name ?? '',
            hard: z.hard,
            glb
          }
        ]
      })
    : []

  const storySrc = storySource(project)
  const stageName = (sid: string | undefined) => (sid ? (map.stages.find((s) => s.id === sid)?.name ?? '') : '')
  const pois = options.pois
    ? map.pois.map((p: MapPoi, i) => {
        const [x, y, z] = ue(p.x, p.y, 50)
        return {
          id: p.id,
          label: `${String(i + 1).padStart(2, '0')} ${p.name || POI_KINDS[p.kind].label}`,
          name: p.name || POI_KINDS[p.kind].label,
          kind: p.kind,
          kindLabel: POI_KINDS[p.kind].label,
          x,
          y,
          z,
          stage: p.stage,
          stageName: stageName(p.stage),
          unlocks: p.unlocks ?? '',
          unlocksName: stageName(p.unlocks),
          order: p.order ?? 0,
          level: p.level ?? 0,
          quest: p.quest ?? '',
          chapter: p.chapter ? (storySrc.chapters.find((c) => c.id === p.chapter)?.title ?? '') : '',
          npc: p.kind === 'npc' ? npcName(storySrc, p.npc) || p.name : ''
        }
      })
    : []
  const paths = options.paths
    ? map.paths.filter((p) => p.points.length >= 2).map((p) => ({ id: p.id, name: p.name, kind: p.kind, width: p.width, points: p.points.map((q) => ue(q.x, q.y, 100)) }))
    : []

  // hikâye yolu: denetimin bulduğu ayaklar
  const nav = downsample(g, 161)
  const report = analyzeMap(map, nav, downsampleWater(water, res, nav.res))
  const story = options.paths
    ? report.legs.map((leg) => ({ stage: leg.stage, stageName: map.stages[leg.stage]?.name ?? '', points: densify(leg.points, 40 / map.sizeM).map((q) => ue(q.x, q.y, 150)), ok: leg.ok }))
    : []

  const content = `${contentRoot(project)}/Maps/${name}`
  const plan: UeMapPlan = {
    map: map.id,
    name,
    label: map.name,
    content,
    landscape: {
      heightmap: hm,
      center: [0, 0, round(scale.locationZCm)],
      scale: [round(scale.scaleXyCm, 4), round(scale.scaleXyCm, 4), round(scale.scaleZ, 4)],
      resolution: res,
      layers,
      gridSize: 2
    },
    terrainMesh,
    worldMap: wm,
    sizeCm: map.sizeM * 100,
    seaZ: options.water && map.seaM !== undefined ? 0 : null,
    lakes,
    rivers,
    zones,
    pois,
    paths,
    story,
    ...(map.planet
      ? {
          planet: {
            type: map.planet.type,
            seed: map.planet.seed,
            sun: map.planet.sun,
            gravity: map.planet.gravity,
            dayMin: map.planet.dayMin,
            hazard: map.planet.hazard,
            liquid: map.planet.liquid ?? 'water'
          }
        }
      : {}),
    options
  }
  const planFile = path.join(folder, `${name}_map.json`)
  fs.writeFileSync(planFile, JSON.stringify(plan, null, 1))
  files.push(planFile)
  return { folder, plan, files }
}

function round(v: number, digits = 1): number {
  const k = 10 ** digits
  return Math.round(v * k) / k
}

function downsampleWater(w: Float32Array, res: number, n: number): Float32Array {
  if (n >= res) return w
  const out = new Float32Array(n * n)
  const s = (res - 1) / (n - 1)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = w[Math.round(y * s) * res + Math.round(x * s)]
  return out
}

/** Çizgiyi en çok step aralıklı noktalara böler (spline arazinin üstünde kalsın) */
function densify(line: { x: number; y: number }[], step: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < line.length; i++) {
    if (i === 0) {
      out.push(line[0])
      continue
    }
    const a = line[i - 1]
    const b = line[i]
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step))
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })
  }
  return out
}

export interface MapUeResult {
  notes: string[]
  errors: string[]
  landscape: string
  helper: boolean
  actors: number
  folder: string
  via: 'remote' | 'mcp'
  /** Haritanın kurulduğu seviye */
  level: string
  created: boolean
  saved: boolean
}

/** Unreal'da açık olan seviye */
export interface MapLevelState {
  /** Tam yol (/Game/…); kaydedilmemiş yeni seviyede /Temp/Untitled_1 gibi */
  level: string
  name: string
  actors: number
  /** Kaydedilmemiş değişiklik var */
  unsaved: boolean
  /** Oyun (Play) çalışıyor */
  playing: boolean
  /** İçindeki AssetForge haritalarının kimlikleri */
  maps: string[]
  /** Bunlardan bu haritanın kurulacağı yerde duranlar (kenara taşınmış harita sayılmaz) */
  overlap: string[]
  /** Haritanın kendi seviyesi projede var */
  ownExists: boolean
}

type LevelAction = 'status' | 'own' | 'here' | 'save' | 'remove'

/** Haritanın kendi seviyesi: asset'lerinin yanında L_<Ad> */
export function mapLevelPath(project: Project, map: Pick<WorldMap, 'name'>): string {
  const name = asciiName(map.name, 'Map')
  return `${contentRoot(project)}/Maps/${name}/L_${name}`
}

async function mapLevel(project: Project, map: WorldMap, action: LevelAction): Promise<MapLevelState & { result?: string; saved?: boolean; removed?: number }> {
  const lv = { action, map: map.id, own: mapLevelPath(project, map), sizeCm: map.sizeM * 100, heightCm: map.heightM * 100 }
  const b64 = Buffer.from(JSON.stringify(lv), 'utf8').toString('base64')
  const script = `import base64, json\nLV = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_map_level.py'), 'utf8')
  const r = await runInUe(script, action === 'status' ? 60_000 : 10 * 60 * 1000)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-600) || L('Unreal yanıt vermedi', 'Unreal did not answer', 'Unreal 没有响应'))
  return JSON.parse(line.slice(13))
}

function findMap(project: Project, id: string): WorldMap {
  const raw = (project.maps ?? []).find((m) => m.id === id)
  const map = raw ? normalizeMap(raw) : null
  if (!map) throw new Error(L('Harita bulunamadı', 'Map not found', '找不到地图'))
  return map
}

const playingError = () =>
  new Error(
    L(
      "Unreal'da oyun çalışıyor (Play). Önce durdurun, sonra yeniden deneyin.",
      'The game is running in Unreal (Play). Stop it first, then try again.',
      'Unreal 中正在运行游戏（Play）。请先停止，然后重试。'
    )
  )

/** Açık seviyeyi anlatır (hiçbir şeyi değiştirmez) ve haritanın kendi seviyesinin yolunu verir */
export async function mapLevelStatus(project: Project, id: string): Promise<MapLevelState & { own: string }> {
  const map = findMap(project, id)
  return { ...(await mapLevel(project, map, 'status')), own: mapLevelPath(project, map) }
}

/** Haritayı açık seviyeden kaldırır; asset'leri ve seviyenin geri kalanı durur, seviye kaydedilmez */
export async function removeMapFromUe(project: Project, id: string): Promise<{ level: string; removed: number }> {
  const r = await mapLevel(project, findMap(project, id), 'remove')
  if (r.result === 'playing') throw playingError()
  return { level: r.name, removed: r.removed ?? 0 }
}

/**
 * Haritayı Unreal'a kurar.
 *  - target 'own' (varsayılan): haritanın kendi seviyesine. Yoksa oluşturulur, varsa açılıp güncellenir. Açık seviyeye
 *    dokunulmaz. Seviye AssetForge'un olduğu için sonunda kaydedilir (kullanıcının kaydedilmemiş değişikliği yoksa).
 *  - target 'open': açık seviyenin içine. Seviye kaydedilmez. openLevel verilirse açık seviye o olmalı.
 */
export async function sendMapToUe(dir: string, project: Project, id: string, o: MapUeOptions = {}): Promise<MapUeResult> {
  const map = findMap(project, id)
  const own = o.target !== 'open'
  const before = own ? null : await mapLevel(project, map, 'status')
  if (before && o.openLevel && before.level !== o.openLevel)
    throw new Error(
      L(
        `Unreal'da açık seviye değişti: şimdi ${before.name} açık. Hiçbir şey kurulmadı.`,
        `The open level in Unreal has changed: ${before.name} is open now. Nothing was built.`,
        `Unreal 中打开的关卡已变化：现在打开的是 ${before.name}。未执行任何构建。`
      )
    )
  const ex = exportMap(dir, project, id, o)
  const lv = await mapLevel(project, map, own ? 'own' : 'here')
  if (lv.result === 'playing') throw playingError()
  if (lv.result === 'unsaved')
    throw new Error(
      L(
        `Unreal'da açık olan ${lv.name} seviyesinde kaydedilmemiş değişiklikler var. Haritanın kendi seviyesini açmak onları silerdi; hiçbir şey yapılmadı. Önce o seviyeyi kaydedin, sonra yeniden gönderin.`,
        `The level open in Unreal, ${lv.name}, has unsaved changes. Opening the map's own level would lose them; nothing was done. Save that level first, then send again.`,
        `Unreal 中打开的关卡 ${lv.name} 有未保存的更改。打开地图自己的关卡会丢失这些更改，因此未执行任何操作。请先保存该关卡，然后重新发送。`
      )
    )
  const other = lv.overlap.filter((x) => x !== id)
  if (other.length) {
    const names = other.map((x) => project.maps?.find((m) => m.id === x)?.name ?? x).join(', ')
    throw new Error(
      L(
        `${lv.name} seviyesinde zaten başka bir harita var: ${names}. Haritalar aynı yere kurulur ve üst üste biner; hiçbir şey kurulmadı. Bu haritayı kendi seviyesine gönderin.`,
        `The level ${lv.name} already holds another map: ${names}. Maps are built in the same place and would overlap; nothing was built. Send this map to its own level.`,
        `${lv.name} 关卡中已有另一张地图：${names}。地图会构建在同一位置并相互重叠，因此未执行任何构建。请将这张地图发送到它自己的关卡。`
      )
    )
  }
  // Yeni seviye de kaydedilmiş sayılır: ışıklarını AssetForge koydu
  const keepUnsaved = !own || (lv.unsaved && lv.result !== 'created')
  const b64 = Buffer.from(JSON.stringify(ex.plan), 'utf8').toString('base64')
  const script = `import base64, json\nMP = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_map.py'), 'utf8')
  const r = await runInUe(script, 30 * 60 * 1000)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-600) || L('Unreal betiği çalışmadı', 'The Unreal script did not run', 'Unreal 脚本未运行'))
  const out = JSON.parse(line.slice(13)) as Pick<MapUeResult, 'notes' | 'errors' | 'landscape' | 'helper' | 'actors'>
  await saveDirtyIn([ex.plan.content, `${ex.plan.content}/Layers`]).catch(() => [])
  const saved = !keepUnsaved && (await mapLevel(project, map, 'save').catch(() => null))?.saved === true
  return { ...out, folder: ex.folder, via: r.via, level: lv.level, created: lv.result === 'created', saved }
}

// ---------------------------------------------------------------------------
// AssetForge Editor Helper (Unreal eklentisi)

export interface HelperStatus {
  /** Açık editörde yüklü mü */
  loaded: boolean
  version: number
  /** Açık projenin .uproject yolu ('' = editör yok) */
  project: string
  /** Eklenti klasörü projede var mı (yeniden başlatma bekliyor olabilir) */
  inProject: boolean
  engine: string
  /** Motor Landscape'i Python'dan kendisi kurabiliyor (UE 5.9+ LandscapeEditorSubsystem): eklenti gerekmez */
  native: boolean
}

const HELPER = 'AssetForgeEditor'

export async function helperStatus(): Promise<HelperStatus> {
  const code = [
    'import json, unreal',
    'v = 0',
    'try:',
    '    v = int(unreal.AFLandscapeLibrary.get_helper_version())',
    'except Exception:',
    '    v = 0',
    'n = False',
    'try:',
    '    n = hasattr(unreal.get_editor_subsystem(unreal.LandscapeEditorSubsystem), "create_landscape")',
    'except Exception:',
    '    n = False',
    'p = unreal.Paths.convert_relative_path_to_full(unreal.Paths.get_project_file_path())',
    'print("FORGE_RESULT " + json.dumps({"version": v, "native": n, "project": p, "engine": unreal.SystemLibrary.get_engine_version()}))'
  ].join('\n')
  const r = await runInUe(code, 60_000)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || L('Unreal yanıt vermedi', 'Unreal did not answer', 'Unreal 没有响应'))
  const d = JSON.parse(line.slice(13)) as { version: number; native?: boolean; project: string; engine: string }
  const projDir = d.project ? path.dirname(d.project) : ''
  return {
    loaded: d.version > 0,
    version: d.version,
    project: d.project,
    inProject: !!projDir && fs.existsSync(path.join(projDir, 'Plugins', HELPER, `${HELPER}.uplugin`)),
    engine: d.engine,
    native: !!d.native
  }
}

/** Eklentiyi açık projenin Plugins/ klasörüne kopyalar; editör yeniden başlatılınca yüklenir */
export async function installHelper(): Promise<{ project: string; folder: string; prebuilt: boolean }> {
  const st = await helperStatus()
  if (!st.project) throw new Error(L('Açık Unreal projesi bulunamadı', 'No open Unreal project found', '未找到已打开的 Unreal 项目'))
  // Hazır derlenmiş eklenti Unreal 5.8 içindir; 5.9+ Landscape'i kendisi kurar, eklentiyi kopyalamak açılışta derleme ister
  if (st.native)
    throw new Error(
      L(
        `Unreal ${st.engine.split('-')[0]} Landscape’i kendisi kurabiliyor: eklenti gerekmez`,
        `Unreal ${st.engine.split('-')[0]} can build the Landscape itself: the plugin is not needed`,
        `Unreal ${st.engine.split('-')[0]} 可以自行构建地形，无需插件`
      )
    )
  const src = resourcePath('unreal', HELPER)
  if (!fs.existsSync(path.join(src, `${HELPER}.uplugin`))) throw new Error(L('Eklenti dosyaları bulunamadı', 'The plugin files are missing', '缺少插件文件'))
  const dest = path.join(path.dirname(st.project), 'Plugins', HELPER)
  copyDir(src, dest)
  const prebuilt = fs.existsSync(path.join(dest, 'Binaries', 'Win64', `UnrealEditor-${HELPER}.dll`))
  return { project: st.project, folder: dest, prebuilt }
}

function copyDir(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true })
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name === 'Intermediate') continue
    const s = path.join(src, e.name)
    const d = path.join(dest, e.name)
    if (e.isDirectory()) copyDir(s, d)
    else fs.copyFileSync(s, d)
  }
}
