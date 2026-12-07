// SPDX-License-Identifier: AGPL-3.0-only
// GitHub iş akışları: her dış eylem değişmez bir commit'e kilitli, araçlar sürümle kurulur.
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'

const dir = new URL('../.github/workflows/', import.meta.url)
const files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))

describe('iş akışları', () => {
  it('her uses: 40 haneli commit SHA ve sürüm notuyla yazılır', () => {
    expect(files.length).toBeGreaterThan(0)
    for (const f of files) {
      const text = fs.readFileSync(new URL(f, dir), 'utf8')
      for (const line of text.split('\n').filter((l) => /^\s*(-\s+)?uses:/.test(l))) {
        // Etiket (v7) taşınabilir: biri yeniden yönlendirirse kod değişir. Commit değişmez.
        expect(line, `${f}: ${line.trim()}`).toMatch(/uses:\s+[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+\s*$/)
      }
    }
  })

  it('pip ile kurulan araçların sürümü sabit', () => {
    for (const f of files) {
      const text = fs.readFileSync(new URL(f, dir), 'utf8')
      for (const m of text.matchAll(/pip install ([^\n]+)/g)) {
        const pkgs = m[1].trim().split(/\s+/)
        for (const pkg of pkgs.filter((p) => !p.startsWith('-'))) expect(pkg, `${f}: ${m[0]}`).toMatch(/==\d/)
      }
    }
  })
})
