import { renderScene, presetScene, AMB_PRESETS, AMB_KINDS, newLayer, normalizeScene, sceneStats } from '../src/shared/ambience'
for (const p of AMB_PRESETS) {
  const t = performance.now()
  const a = renderScene(presetScene(p, 42))
  const st = sceneStats(a)
  console.log(p.id.padEnd(14), `${Math.round(performance.now() - t)} ms`, 'peak', st.peak.toFixed(2), 'rms', st.rms.toFixed(3), 'nan', a.l.some(Number.isNaN))
}
for (const k of AMB_KINDS) {
  for (const d of [0, 1]) {
    const sc = normalizeScene({ length: 10, layers: [newLayer(k, 7, { density: d, gain: -6 })] })
    const t = performance.now()
    const a = renderScene(sc)
    const st = sceneStats(a)
    console.log(k.padEnd(9), 'd', d, `${Math.round(performance.now() - t)} ms`, 'peak', st.peak.toFixed(2), 'rms', st.rms.toFixed(3))
  }
}
