// SPDX-License-Identifier: AGPL-3.0-only
// Flipbook atlasını kare kare oynatır (Unreal'daki görünüme yakın: toplamalı karışım siyah zeminde)
import { useEffect, useState } from 'react'
import type { FlipbookMeta } from '../../../shared/types'
import { BEHAVIOR_LABEL } from '../../../shared/vfx'
import { forgeUrl } from '../store'

import { enPlural, L } from '../../../shared/i18n'
export default function FlipbookPreview({ file, fb, size = 160 }: { file: string; fb: FlipbookMeta; size?: number }) {
  const [frame, setFrame] = useState(0)
  const [showAtlas, setShowAtlas] = useState(false)
  useEffect(() => {
    if (fb.frames < 2) return
    const id = window.setInterval(() => setFrame((f) => (f + 1) % fb.frames), 1000 / 20)
    return () => window.clearInterval(id)
  }, [fb.frames])
  const col = frame % fb.cols
  const row = Math.floor(frame / fb.cols)
  return (
    <div className="artifact">
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div
          className="flipbook-view"
          title={L(
            "Önizleme: 20 kare/sn. Unreal'da kare parçacığın ömrüyle ilerler.",
            'Preview: 20 frames/s. In Unreal, frames advance over the particle’s lifetime.',
            '预览：20 帧/秒。在 Unreal 中，帧会随粒子生命周期推进。'
          )}
          style={{
            width: size,
            height: size,
            backgroundColor: fb.blend === 'additive' ? '#000' : '#4a4f5a',
            backgroundImage: `url("${forgeUrl(file)}")`,
            backgroundSize: `${fb.cols * size}px ${fb.rows * size}px`,
            backgroundPosition: `-${col * size}px -${row * size}px`,
            mixBlendMode: 'normal'
          }}
          onClick={() => window.forge.openPath(file)}
        />
        <div className="small">
          <div>
            <b>{L(`${fb.frames} kare`, `${fb.frames} ${enPlural(fb.frames, 'frame')}`, `${fb.frames} 帧`)}</b> · {fb.cols}×{fb.rows} {L('atlas', 'atlas', '图集')}
          </div>
          <div className="muted">Niagara: {BEHAVIOR_LABEL[fb.behavior]}</div>
          <div className="muted">
            {fb.blend === 'additive' ? L('Toplamalı (parlayan) karışım', 'Additive (glowing) blend', '叠加（发光）混合') : L('Saydam karışım', 'Translucent blend', '半透明混合')}
          </div>
          <button className="btn ghost small" style={{ marginTop: 6 }} onClick={() => setShowAtlas((v) => !v)}>
            {showAtlas ? L('Atlası gizle', 'Hide atlas', '隐藏图集') : L('Atlası göster', 'Show atlas', '显示图集')}
          </button>
        </div>
      </div>
      {showAtlas && <img className="flipbook-atlas" src={forgeUrl(file)} onClick={() => window.forge.openPath(file)} title={file} />}
    </div>
  )
}
