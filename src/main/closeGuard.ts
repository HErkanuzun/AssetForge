// SPDX-License-Identifier: AGPL-3.0-only
// Kapanış koruması: üretim sürerken (iş kuyruğu, oyun derlemesi, fragman, süren yapay zekâ / Unreal / ComfyUI
// istekleri, başka bir işin bitmesini bekleyen işler) pencere ya da uygulama kapatılmak istenince neyin yarıda
// kalacağını listeler. Electron'dan bağımsızdır; soru penceresi ve kapanış akışı index.ts'tedir.
import { L } from '../shared/i18n'
import type { BusyItem } from '../shared/types'

export type { BusyItem, CloseAsk, CloseChoice } from '../shared/types'

export interface BusyState {
  /** çalışan üretim işleri */
  running: number
  /** sırada bekleyen üretim işleri */
  queued: number
  /** oyun derlemesi sürüyor */
  build: boolean
  /** fragman hazırlanıyor */
  trailer: boolean
  /** uzun süren isteklerin kanalları */
  calls: string[]
  /** arayüzde başka bir işin bitmesini bekleyen işler (kapatınca kaybolur) */
  deferred: number
  /** son değişiklik kaydedilemedi */
  unsaved: boolean
}

/** Kısa ya da kullanıcıyı bekleyen istekler: kapanışta yarıda kalacak iş sayılmaz */
const QUIET = new Set(['settings', 'project', 'dialog', 'account', 'update', 'web', 'diag', 'jobs', 'library', 'shell', 'mcp', 'setup', 'test', 'cache', 'app'])

const AREA: Record<string, () => string> = {
  comfy: () => 'ComfyUI',
  kimodo: () => 'Kimodo',
  gradio: () => 'Gradio',
  backends: () => L('Araç kurulumu', 'Tool setup', '工具设置'),
  release: () => L('Yayın ve derleme', 'Release and build', '发布和构建'),
  ue: () => 'Unreal',
  slice: () => L('Test seviyesi', 'Test level', '测试关卡'),
  umg: () => 'Unreal UI',
  gameplay: () => 'Unreal gameplay',
  world: () => L('Evren', 'World', '世界'),
  agent: () => L('Yapımcı', 'Producer', '制作人'),
  brief: () => 'Brief',
  ai: () => L('Yapay zekâ', 'AI'),
  llm: () => L('Yapay zekâ', 'AI'),
  run: () => L('Üretim', 'Production', '生成'),
  batch: () => L('Toplu üretim', 'Batch production', '批量生成'),
  texture: () => L('Doku Lab', 'Texture Lab', '纹理'),
  vfx: () => 'VFX Lab',
  music: () => L('Müzik Odası', 'Music Room', '音乐'),
  uistudio: () => L('Arayüz Stüdyosu', 'UI Studio', '界面'),
  sound: () => L('Ses Stüdyosu', 'Sound Studio', '音频'),
  sfx: () => L('Ses Stüdyosu', 'Sound Studio', '音频'),
  amb: () => L('Ses Stüdyosu', 'Sound Studio', '音频'),
  loops: () => L('Ses Stüdyosu', 'Sound Studio', '音频'),
  pixel: () => L('Piksel', 'Pixel', '像素画'),
  animsys: () => L('Animasyon', 'Animation', '动画'),
  design: () => L('Oyun Tasarımı', 'Game Design', '游戏设计'),
  story: () => L('Hikâye Odası', 'Story Room', '故事'),
  gamedata: () => L('Oyun Verisi', 'Game Data', '游戏数据'),
  external: () => L('Dış uygulama', 'External app', '外部应用'),
  bible: () => L('Proje Kitabı', 'Project Bible', '项目设定集'),
  cloud: () => L('Bulut yedeği', 'Cloud backup', '云备份'),
  connect: () => L('Bağlantı', 'Connection', '连接'),
  assets: () => L('Kütüphane', 'Library', '资产库')
}

const areaOf = (channel: string): string => channel.split(':')[0]
export const areaLabel = (channel: string): string => (AREA[areaOf(channel)] ?? (() => L('Bir işlem', 'A task', '任务')))()

/** Süren istekler (masaüstü penceresinden gelenler) */
const inflight = new Map<number, { channel: string; at: number }>()
let seq = 0

/** İsteğin başladığını kaydeder; dönen işlev bitişini kaydeder */
export function beginCall(channel: string, now = Date.now()): () => void {
  const id = ++seq
  inflight.set(id, { channel, at: now })
  return () => {
    inflight.delete(id)
  }
}

/** En az minMs'dir süren ve sessiz sayılmayan isteklerin kanalları */
export function longCalls(minMs = 1000, now = Date.now()): string[] {
  return [...inflight.values()].filter((c) => now - c.at >= minMs && !QUIET.has(areaOf(c.channel))).map((c) => c.channel)
}

/** Kapanışta yarıda kalacak şeylerin listesi (boşsa sormadan kapanır) */
export function describeBusy(s: BusyState): BusyItem[] {
  const out: BusyItem[] = []
  const add = (kind: BusyItem['kind'], text: string) => out.push({ kind, text })
  if (s.running)
    add('running', L(`${s.running} üretim işi çalışıyor`, `${s.running} production job${s.running === 1 ? ' is' : 's are'} running`, `正在运行 ${s.running} 个生成任务${s.running === 1 ? '' : ''}`))
  if (s.queued)
    add('queued', L(`${s.queued} üretim işi sırada`, `${s.queued} production job${s.queued === 1 ? ' is' : 's are'} waiting in the queue`, `${s.queued} 个生成任务正在排队${s.queued === 1 ? '' : ''}`))
  if (s.deferred)
    add(
      'deferred',
      L(
        `${s.deferred} iş başka bir işin bitmesini bekliyor`,
        `${s.deferred} job${s.deferred === 1 ? ' waits' : 's wait'} for another job to finish`,
        `${s.deferred} 个任务正在等待另一项任务完成${s.deferred === 1 ? '' : ''}`
      )
    )
  if (s.build) add('build', L('Oyun derlemesi sürüyor', 'A game build is running', '正在运行游戏构建'))
  if (s.trailer) add('trailer', L('Fragman hazırlanıyor', 'A trailer is being made', '正在制作预告片'))
  const groups = new Map<string, number>()
  for (const c of s.calls) groups.set(areaLabel(c), (groups.get(areaLabel(c)) ?? 0) + 1)
  for (const [area, n] of groups) add('task', L(`${area}: ${n} işlem sürüyor`, `${area}: ${n} task${n === 1 ? '' : 's'} in progress`, `${area}: ${n} 个任务正在进行${n === 1 ? '' : ''}`))
  if (s.unsaved) add('unsaved', L('Son değişiklik kaydedilemedi', 'The last change could not be saved', '最后一项更改无法保存'))
  return out
}

/** "İşler bitince kapat" yalnız kendiliğinden biten işler varken anlamlıdır */
export const canWaitFor = (s: BusyState): boolean => s.running + s.queued + s.deferred > 0 || s.build || s.trailer || s.calls.length > 0
