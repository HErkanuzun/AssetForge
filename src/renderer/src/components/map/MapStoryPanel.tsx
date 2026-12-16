// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası → Hikâye sekmesinin alt yarısı: hikâyeyi haritaya yerleştirme (yapay zekâ ya da otomatik) ve kapsam
// listeleri (hangi bölüm, karakter, görev haritada; olmayanı tek tıkla koyma).
import { useState } from 'react'
import type { MapPoiKind, WorldMap } from '../../../../shared/types'
import { POI_KINDS, stageIndex } from '../../../../shared/worldMap'
import type { StoryCoverage, StoryPlacement, StorySource } from '../../../../shared/mapStory'
import type { AiEngine } from '../../../../shared/aiFill'
import { L } from '../../../../shared/i18n'
import { CardHead } from '../overlay'
import { AsyncButton, Select, TextArea } from '../ui'
import { Icon } from '../icons'
import { AI_ENGINES, readEngine, saveEngine } from '../AiFill'

export interface PlacePreset {
  kind: MapPoiKind
  name: string
  stage: number
  chapter?: string
  npc?: string
  quest?: string
}

export function MapStoryPanel(props: {
  map: WorldMap
  src: StorySource
  coverage: StoryCoverage
  readOnly: boolean
  ready: boolean
  /** Harita özeti (yapay zekâ için) */
  digest: () => string
  autoPlan: () => StoryPlacement
  onProposal: (p: StoryPlacement, by: 'ai' | 'auto', usd?: number) => void
  onPlace: (p: PlacePreset) => void
  onSelect: (poiId: string) => void
  onStagesFromActs: () => void
}) {
  const { map, src, coverage } = props
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [prompt, setPrompt] = useState('')
  const [open, setOpen] = useState({ chapters: true, npcs: true, quests: false })
  const empty = !src.acts.length && !src.chapters.length && !src.npcs.length && !src.quests.length
  const unlinkedActs = src.acts.length > 0 && src.acts.some((a) => !map.stages.some((s) => s.actId === a.id))
  const placedCh = coverage.chapters.filter((c) => c.poi || c.on !== undefined).length
  const placedNpc = coverage.npcs.filter((c) => c.poi || c.on !== undefined).length
  const placedQ = coverage.quests.filter((c) => c.poi || c.on !== undefined).length
  // bölümün aşaması: perdelere eşit bölünür (yerleştirirken öneri)
  const chapterStage = (i: number) => Math.min(map.stages.length - 1, Math.floor((i * map.stages.length) / Math.max(1, src.chapters.length)))

  return (
    <>
      <CardHead
        title={L('Hikâyeyi haritaya yerleştir', 'Lay the story on the map', '把故事布置到地图上')}
        info={L(
          'Oyun Tasarımı’ndaki perdeler aşama, Hikâye Odası’ndaki bölümler hikâye noktası, perde sonları kırılma noktası, karakterler NPC, görevler görev noktası olur. Önce önizlenir; beğenirseniz uygularsınız.',
          'Acts from Game Design become stages, Story Room chapters become story points, act ends become breaking points, characters become NPCs and quests become quest points. You preview it first and apply it if you like it.',
          '游戏设计中的幕对应阶段，故事中的章节对应故事点，幕的结尾对应转折点，角色对应 NPC，任务对应任务点。生成后会先预览，满意再应用。'
        )}
      />
      {empty ? (
        <p className="muted small">
          {L(
            'Henüz hikâye yok. Oyun Tasarımı’nda perde ve karakter, Hikâye Odası’nda bölüm ya da Oyun Verisi’nde görev ekleyin; burada haritaya dağıtılır.',
            'No story yet. Add acts and characters in Game Design, chapters in the Story Room or quests in Game Data; they are laid out on the map here.',
            '还没有故事。请先在游戏设计中添加幕和角色，在故事中添加章节，或在游戏数据中添加任务；随后可在这里放置到地图上。'
          )}
        </p>
      ) : (
        <>
          <p className="muted small">
            {L(
              `${src.acts.length} perde · ${src.chapters.length} bölüm · ${src.npcs.length} karakter · ${src.quests.length} görev`,
              `${src.acts.length} acts · ${src.chapters.length} chapters · ${src.npcs.length} characters · ${src.quests.length} quests`,
              `${src.acts.length} 幕 · ${src.chapters.length} 章节 · ${src.npcs.length} 个角色 · ${src.quests.length} 个任务`
            )}
          </p>
          {unlinkedActs && (
            <button className="btn ghost small" disabled={props.readOnly} onClick={props.onStagesFromActs}>
              {L('Perdeleri aşama yap', 'Turn the acts into stages', '把幕变成阶段')}
            </button>
          )}
          <TextArea
            value={prompt}
            rows={2}
            placeholder={L(
              'İsteğe bağlı: ör. köy ortada olsun, kuzey son perdeye kadar kapalı kalsın',
              'Optional: e.g. put the village in the middle, keep the north closed until the last act',
              '可选：例如把村庄放在中间，北部在最后一幕之前保持封闭'
            )}
            onChange={setPrompt}
          />
          <div className="map-inline">
            <Select
              value={engine}
              onChange={(v) => {
                setEngine(v as AiEngine)
                saveEngine(v as AiEngine)
              }}
              options={AI_ENGINES}
            />
          </div>
          <div className="map-inline">
            <AsyncButton
              className="primary small"
              disabled={props.readOnly || !props.ready}
              onClick={async () => {
                const r = await window.forge.map.storyAi(props.digest(), engine, prompt)
                props.onProposal(r, 'ai', r.usd)
              }}
            >
              <Icon name="spark" size={13} /> {L('Yapay zekâ ile yerleştir', 'Place with AI', '用 AI 放置')}
            </AsyncButton>
            <button
              className="btn ghost small"
              disabled={props.readOnly || !props.ready}
              onClick={() => props.onProposal(props.autoPlan(), 'auto')}
              title={L('Yapay zekâsız, hemen', 'Without AI, instantly', '不使用 AI，立即放置')}
            >
              {L('Otomatik yerleştir', 'Auto place', '自动放置')}
            </button>
          </div>
        </>
      )}

      {src.chapters.length > 0 && (
        <div className="map-cover">
          <button className="map-cover-head" onClick={() => setOpen((o) => ({ ...o, chapters: !o.chapters }))}>
            <Icon name="chevron" size={12} /> {L('Bölümler', 'Chapters', '章节')}
            <span className="muted">
              {placedCh}/{src.chapters.length}
            </span>
          </button>
          {open.chapters &&
            coverage.chapters.map((c) => (
              <div key={c.chapter.id} className={`map-cover-row ${c.poi ? 'on' : ''}`}>
                <span className="num">{c.index + 1}</span>
                <span className="grow" title={c.chapter.summary}>
                  {c.chapter.title}
                </span>
                {c.on !== undefined && (
                  <span className="muted small" title={L('Projenin başka bir haritasında yeri var', 'Already placed on another map of this project', '已放置在该项目的另一张地图上')}>
                    {c.on}
                  </span>
                )}
                {c.poi ? (
                  <button className="btn ghost small" onClick={() => props.onSelect(c.poi!.id)} title={L('Haritada göster', 'Show on the map', '在地图上显示')}>
                    {map.stages[stageIndex(map, c.poi.stage)]?.name ?? ''} <Icon name="search" size={11} />
                  </button>
                ) : (
                  <button
                    className="btn ghost small"
                    disabled={props.readOnly}
                    onClick={() => props.onPlace({ kind: 'story', name: c.chapter.title, chapter: c.chapter.id, stage: chapterStage(c.index) })}
                  >
                    {L('Koy', 'Place', '放置')}
                  </button>
                )}
              </div>
            ))}
        </div>
      )}

      {src.npcs.length > 0 && (
        <div className="map-cover">
          <button className="map-cover-head" onClick={() => setOpen((o) => ({ ...o, npcs: !o.npcs }))}>
            <Icon name="chevron" size={12} /> {L('Karakterler (NPC)', 'Characters (NPCs)', '角色（NPC）')}
            <span className="muted">
              {placedNpc}/{src.npcs.length}
            </span>
          </button>
          {open.npcs &&
            coverage.npcs.map((c) => (
              <div key={c.npc.key} className={`map-cover-row ${c.poi ? 'on' : ''}`}>
                <span className="glyph" style={{ color: POI_KINDS.npc.color }}>
                  {POI_KINDS.npc.glyph}
                </span>
                <span className="grow" title={c.npc.role}>
                  {c.npc.name} <span className="muted small">{c.npc.role}</span>
                </span>
                {c.on !== undefined && (
                  <span className="muted small" title={L('Projenin başka bir haritasında yeri var', 'Already placed on another map of this project', '已放置在该项目的另一张地图上')}>
                    {c.on}
                  </span>
                )}
                {c.poi ? (
                  <button className="btn ghost small" onClick={() => props.onSelect(c.poi!.id)}>
                    <Icon name="search" size={11} />
                  </button>
                ) : (
                  <button className="btn ghost small" disabled={props.readOnly} onClick={() => props.onPlace({ kind: 'npc', name: c.npc.name, npc: c.npc.key, stage: 0 })}>
                    {L('Koy', 'Place', '放置')}
                  </button>
                )}
              </div>
            ))}
        </div>
      )}

      {src.quests.length > 0 && (
        <div className="map-cover">
          <button className="map-cover-head" onClick={() => setOpen((o) => ({ ...o, quests: !o.quests }))}>
            <Icon name="chevron" size={12} /> {L('Görevler', 'Quests', '任务')}
            <span className="muted">
              {placedQ}/{src.quests.length}
            </span>
          </button>
          {open.quests &&
            coverage.quests.map((c) => (
              <div key={c.quest.id} className={`map-cover-row ${c.poi ? 'on' : ''}`}>
                <span className="glyph" style={{ color: POI_KINDS.quest.color }}>
                  {POI_KINDS.quest.glyph}
                </span>
                <span className="grow" title={c.quest.summary}>
                  {c.quest.title}
                  {c.quest.giver && <span className="muted small"> · {c.quest.giver}</span>}
                </span>
                {c.on !== undefined && (
                  <span className="muted small" title={L('Projenin başka bir haritasında yeri var', 'Already placed on another map of this project', '已放置在该项目的另一张地图上')}>
                    {c.on}
                  </span>
                )}
                {c.poi ? (
                  <button className="btn ghost small" onClick={() => props.onSelect(c.poi!.id)}>
                    <Icon name="search" size={11} />
                  </button>
                ) : (
                  <button className="btn ghost small" disabled={props.readOnly} onClick={() => props.onPlace({ kind: 'quest', name: c.quest.title, quest: c.quest.id, stage: 0 })}>
                    {L('Koy', 'Place', '放置')}
                  </button>
                )}
              </div>
            ))}
        </div>
      )}
    </>
  )
}
