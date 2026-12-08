// SPDX-License-Identifier: AGPL-3.0-only
// Z-fighting denetimi: aynı düzlemde, aynı yöne bakan ve alanı üst üste binen üçgen çiftlerini bulur. Bunlar çizilirken
// derinlik değerleri eşit olur ve kamera döndükçe kare kare biri ya da öteki öne çıkar (kenarlarda titreme). Yalnızca
// testler kullanır (tests/landing.test.ts).

type V3 = number[]
type V2 = number[]

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** İki dışbükey 2B çokgenin kesişimi (Sutherland–Hodgman) */
function clip(subject: V2[], clipper: V2[]): V2[] {
  let out = subject
  for (let i = 0; i < clipper.length && out.length; i++) {
    const a = clipper[i]
    const b = clipper[(i + 1) % clipper.length]
    const side = (p: V2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    const inp = out
    out = []
    for (let k = 0; k < inp.length; k++) {
      const p = inp[k]
      const q = inp[(k + 1) % inp.length]
      const sp = side(p)
      const sq = side(q)
      if (sp >= 0) out.push(p)
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq)
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
    }
  }
  return out
}
const area2 = (P: V2[]): number => {
  let s = 0
  for (let i = 0; i < P.length; i++) {
    const a = P[i]
    const b = P[(i + 1) % P.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s / 2
}

/**
 * pos: Float32Array (üçgen başına 9 sayı). Üst üste binen çiftleri döndürür: [i, j, ortak alan, düzlem noktası].
 * eps: düzleme uzaklık toleransı (birim); minArea: bundan küçük ortak alan (yalnız kenar teması) sayılmaz.
 */
export function coplanarOverlaps(pos: ArrayLike<number>, { eps = 2e-4, minArea = 1e-6 } = {}): [number, number, number, V3][] {
  const n = pos.length / 9
  const T: { i: number; a: V3; N: V3; d: number; ax: number; P: V2[]; lo: V3; hi: V3 }[] = []
  for (let i = 0; i < n; i++) {
    const o = i * 9
    const a: V3 = [pos[o], pos[o + 1], pos[o + 2]]
    const b = [pos[o + 3], pos[o + 4], pos[o + 5]]
    const c = [pos[o + 6], pos[o + 7], pos[o + 8]]
    const nn = cross(sub(b, a), sub(c, a))
    const len = Math.hypot(...nn)
    if (len < 1e-12) continue
    const N = nn.map((v) => v / len)
    const ax = [0, 1, 2].reduce((m, k) => (Math.abs(N[k]) > Math.abs(N[m]) ? k : m), 0)
    const u = (ax + 1) % 3
    const v = (ax + 2) % 3
    let P = [a, b, c].map((p) => [p[u], p[v]])
    if (area2(P) < 0) P = [P[0], P[2], P[1]]
    const lo = [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])]
    const hi = [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])]
    T.push({ i, a, N, d: dot(N, a), ax, P, lo, hi })
  }
  const hits: [number, number, number, V3][] = []
  for (let x = 0; x < T.length; x++)
    for (let y = x + 1; y < T.length; y++) {
      const A = T[x]
      const B = T[y]
      // aynı yöne bakan yüzler (arka yüzler ayıklanır; zıt yönlüler birbirini göremez)
      if (dot(A.N, B.N) < 0.9995) continue
      if (Math.abs(A.d - B.d) > eps) continue
      if (A.lo.some((v, k) => v > B.hi[k] + eps) || B.lo.some((v, k) => v > A.hi[k] + eps)) continue
      if (A.ax !== B.ax) continue
      const I = clip(A.P, B.P)
      if (I.length < 3) continue
      const ar = Math.abs(area2(I))
      if (ar > minArea) hits.push([A.i, B.i, ar, A.a])
    }
  return hits
}
