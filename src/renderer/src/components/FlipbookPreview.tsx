// SPDX-License-Identifier: AGPL-3.0-only
// Flipbook atlasını kare kare oynatır (Unreal'daki görünüme yakın: toplamalı karışım siyah zeminde)
import { useEffect, useState } from 'react'
import type { FlipbookMeta } from '../../../shared/types'
import { BEHAVIOR_LABEL } from '../../../shared/vfx'
import { forgeUrl } from '../store'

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
          title="Önizleme: 20 kare/sn. Unreal'da kare parçacığın ömrüyle ilerler."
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
            <b>{fb.frames} kare</b> · {fb.cols}×{fb.rows} atlas
          </div>
          <div className="muted">Niagara: {BEHAVIOR_LABEL[fb.behavior]}</div>
          <div className="muted">{fb.blend === 'additive' ? 'Toplamalı (parlayan)' : 'Saydam'} karışım</div>
          <button className="btn ghost small" style={{ marginTop: 6 }} onClick={() => setShowAtlas((v) => !v)}>
            {showAtlas ? 'Atlası gizle' : 'Atlası göster'}
          </button>
        </div>
      </div>
      {showAtlas && <img className="flipbook-atlas" src={forgeUrl(file)} onClick={() => window.forge.openPath(file)} title={file} />}
    </div>
  )
}
