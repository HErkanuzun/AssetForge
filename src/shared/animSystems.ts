// SPDX-License-Identifier: AGPL-3.0-only
// Animasyon sistemleri kataloğu — oyunlarda yaygın kullanılan yapılar, ne işe yaradıkları,
// profesyonellerin nasıl ürettiği ve AssetForge'un neyi otomatikleştirdiği.
// Klip promptlarında {S} = sistemin stil öznesi ("A person", "A tired soldier" ...).

import type { AnimClipRole, AnimSystem, AnimSystemAxis, AnimSystemClip, AnimSystemKind } from './types'
import { L } from './i18n'

export interface AnimSystemInfo {
  kind: AnimSystemKind
  title: string
  /** UE'deki karşılığı */
  ue: string
  short: string
  what: string
  when: string
  pro: string
  auto: string
  /** Dürüst sınırlar */
  limits: string
  icon: string
  axes?: { x: AnimSystemAxis; y?: AnimSystemAxis }
  clips: () => AnimSystemClip[]
}

export const SPEED = { walk: 1.5, jog: 3.2, run: 5.0 }

function clip(key: string, label: string, group: string, role: AnimClipRole, prompt: string, o: Partial<AnimSystemClip> = {}): AnimSystemClip {
  const loop = o.loop ?? (role === 'idle' || role === 'loop' || role === 'jump_loop')
  return {
    key,
    label,
    group,
    role,
    prompt,
    seconds: o.seconds ?? (role === 'idle' ? 3 : loop ? 1.2 : 1.6),
    loop,
    rootMotion: o.rootMotion ?? 'root',
    speed: 0,
    moveDir: 0,
    turn: 0,
    constrainPath: role !== 'action' && role !== 'other' && role !== 'jump_start' && role !== 'jump_loop' && role !== 'land',
    enabled: true,
    ...o
  }
}

const idle = (o: Partial<AnimSystemClip> = {}) =>
  clip('idle', L('Bekleme', 'Idle'), L('Döngüler', 'Loops'), 'idle', '{S} stands still and breathes calmly, shifting weight slightly.', { seconds: 3, ...o })

function locoLoop(gait: 'walk' | 'jog' | 'run', dir: 0 | 90 | -90 | 180, o: Partial<AnimSystemClip> = {}): AnimSystemClip {
  const v = SPEED[gait]
  const verb = gait === 'walk' ? 'walks' : gait === 'jog' ? 'jogs' : 'runs'
  const tr = { walk: L('Yürü', 'Walk'), jog: L('Koş (jog)', 'Jog'), run: L('Koş (hızlı)', 'Run') }[gait]
  const dirTxt = { 0: 'forward', 90: 'sideways to the right while facing forward', [-90]: 'sideways to the left while facing forward', 180: 'backward while facing forward' }[dir]
  const dirTr = { 0: L('ileri', 'forward'), 90: L('sağa', 'right'), [-90]: L('sola', 'left'), 180: L('geri', 'back') }[dir]
  const key = `${gait}_${{ 0: 'fwd', 90: 'right', [-90]: 'left', 180: 'back' }[dir]}`
  return clip(key, `${tr} ${dirTr}`, L('Döngüler', 'Loops'), 'loop', `{S} ${verb} ${dirTxt} at a steady pace.`, { speed: v, moveDir: dir, seconds: gait === 'walk' ? 1.2 : 0.8, ...o })
}

// ---------------------------------------------------------------------------

export const ANIM_SYSTEMS: AnimSystemInfo[] = [
  {
    kind: 'single',
    title: L('Tek Klip', 'Single Clip'),
    ue: 'Animation Sequence',
    icon: 'film',
    short: L('Tek başına oynayan düz animasyon: döngü (bekleme) veya tek seferlik (selam, el sallama).', 'A plain animation that plays on its own: a loop (idle) or one-off (greeting, wave).'),
    what: L(
      'En temel animasyon varlığı. Belirli bir süre boyunca iskeletin her karesini tutar. Döngü (loop) olarak işaretlenirse başa sarar.',
      'The most basic animation asset. It stores every frame of the skeleton over a set time. If marked as a loop, it wraps around to the start.'
    ),
    when: L(
      'Ara sahneler, NPC davranışları, tek başına oynayan hareketler. Diğer tüm sistemler aslında bu kliplerden yapılır.',
      'Cutscenes, NPC behaviors, standalone moves. Every other system is really built from these clips.'
    ),
    pro: L(
      'Mocap stüdyosunda çekilir, MotionBuilder/Maya’da temizlenir (ayak kayması, gürültü), döngüyse ilk/son kare eşitlenir, Unreal’a FBX olarak girer.',
      'Shot in a mocap studio, cleaned up in MotionBuilder/Maya (foot sliding, noise), first/last frames matched if it loops, and brought into Unreal as FBX.'
    ),
    auto: L(
      'Kimodo metinden üretir; döngüyse en temiz döngü penceresini otomatik kesip dikişi kapatır, root motion ayarlar, karakterine retarget eder.',
      'Kimodo generates it from text; for loops it automatically cuts the cleanest loop window and closes the seam, sets up root motion and retargets it to your character.'
    ),
    limits: L('Çok özel veya nadir hareketlerde (spor, akrobasi) Kimodo zayıf kalabilir.', 'Kimodo can be weak on very specific or rare moves (sports, acrobatics).'),
    clips: () => [clip('main', L('Klip', 'Clip'), L('Klip', 'Clip'), 'other', '{S} waves hello with the right hand.', { seconds: 3, loop: false, constrainPath: false })]
  },
  {
    kind: 'montage',
    title: L('Aksiyon Montajı', 'Action Montage'),
    ue: 'Anim Montage (+ Slot)',
    icon: 'bolt',
    short: L(
      'Kod/Blueprint ile tetiklenen tek seferlik aksiyonlar: kapı açma, eşya alma, darbe alma, saldırı.',
      'One-off actions triggered from code/Blueprint: opening a door, picking up an item, taking a hit, attacking.'
    ),
    what: L(
      'Montage, bir veya birkaç sekansı “slot” üzerinden oynatır; bölümler (section), notify’lar (ör. hasar anı) ve root motion taşır. Lokomosyonun üstüne katmanlanabilir.',
      'A Montage plays one or more sequences through a “slot”; it carries sections, notifies (e.g. the moment of damage) and root motion. It can be layered on top of locomotion.'
    ),
    when: L(
      'Etkileşimler, saldırılar, şarjör değiştirme, hasar tepkileri — oyuncu aksiyonu bittiğinde lokomosyona geri dönülen her şey.',
      'Interactions, attacks, reloads, hit reactions — anything that returns to locomotion when the player’s action ends.'
    ),
    pro: L(
      'Her aksiyon ortak bir “bekleme pozundan” başlayıp ona döner; böylece blend in/out görünmez olur. Hasar/ses anları notify ile işaretlenir.',
      'Every action starts from and returns to a shared “idle pose”, so the blend in/out is invisible. Damage/sound moments are marked with notifies.'
    ),
    auto: L(
      'Önce bekleme klibini üretir, sonra her aksiyonun ilk ve son karesini o bekleme pozuna kilitler (poz eşleme). Unreal’da her biri için AM_ montajı kurar.',
      'Generates the idle clip first, then locks each action’s first and last frames to that idle pose (pose matching). Sets up an AM_ montage for each in Unreal.'
    ),
    limits: L('Silah/eşya tutan eller için IK hizalaması ve notify zamanları elle ince ayar ister.', 'IK alignment for hands holding weapons/items and notify timings need manual fine-tuning.'),
    clips: () => [
      idle(),
      clip('pickup', L('Yerden al', 'Pick up'), L('Aksiyonlar', 'Actions'), 'action', '{S} bends down and picks up an object from the ground with the right hand.', {
        seconds: 2.4,
        from: 'idle',
        to: 'idle'
      }),
      clip('push_door', L('Kapı it', 'Push door'), L('Aksiyonlar', 'Actions'), 'action', '{S} pushes open a heavy door in front of them with both hands.', { seconds: 2.2, from: 'idle', to: 'idle' }),
      clip('hit_front', L('Önden darbe', 'Hit from front'), L('Aksiyonlar', 'Actions'), 'action', '{S} gets hit in the chest from the front and staggers back one step.', {
        seconds: 1.6,
        from: 'idle',
        to: 'idle'
      })
    ]
  },
  {
    kind: 'blendspace1d',
    title: L('Hız Blend Space (1D)', 'Speed Blend Space (1D)'),
    ue: 'Blend Space 1D',
    icon: 'sliders',
    short: L('Tek eksen (hız) üzerinde bekleme → yürüme → koşma arasında yumuşak geçiş.', 'Smooth blending between idle → walk → run on a single axis (speed).'),
    what: L(
      'Aynı ritimdeki döngüleri bir eksen üzerine yerleştirir; karakterin hızına göre iki komşu klibi ağırlıklı karıştırır. Hız kadar yavaşlatma/hızlandırma (rate scale) da yapabilir.',
      'Places loops with the same rhythm on one axis and blends the two neighboring clips by weight based on the character’s speed. It can also slow down/speed up with speed (rate scale).'
    ),
    when: L('Basit lokomosyon: NPC’ler, kamera hep arkada olan oyunlar, hızlı prototip.', 'Simple locomotion: NPCs, games where the camera is always behind, quick prototypes.'),
    pro: L(
      'Tüm döngüler aynı ayakla başlar ve “sync marker” (L/R ayak basışı) taşır; böylece karışırken ayaklar çakışmaz. Örnekler eksene gerçek hızlarında konur, yoksa ayak kayar.',
      'All loops start on the same foot and carry “sync markers” (L/R foot plants), so the feet don’t clash while blending. Samples are placed on the axis at their real speeds, otherwise the feet slide.'
    ),
    auto: L(
      'Döngüleri hedef hızda kök yolu kısıtıyla üretir, sol ayak basışından kesip L/R sync marker’larını Kimodo ayak temaslarından otomatik ekler, örnekleri ölçülen gerçek hıza (cm/sn) yerleştirir.',
      'Generates the loops at the target speed with a root path constraint, cuts them at a left foot plant, adds L/R sync markers from Kimodo’s foot contacts automatically, and places samples at the measured real speed (cm/s).'
    ),
    limits: L(
      'Yön değişimi yok; dönüşler kapsülün dönmesiyle olur (ayak kayabilir). Daha iyisi için 2D veya Motion Matching.',
      'No direction changes; turning happens by rotating the capsule (feet may slide). For better results use 2D or Motion Matching.'
    ),
    axes: { x: { name: 'Speed', min: 0, max: 600, grid: 6 } },
    clips: () => [idle({ rootMotion: 'inplace' }), locoLoop('walk', 0, { rootMotion: 'inplace' }), locoLoop('jog', 0, { rootMotion: 'inplace' }), locoLoop('run', 0, { rootMotion: 'inplace' })]
  },
  {
    kind: 'blendspace2d',
    title: L('Yön × Hız Blend Space (2D)', 'Direction × Speed Blend Space (2D)'),
    ue: 'Blend Space (2D)',
    icon: 'grid',
    short: L(
      'Yön (-180…180) ve hız eksenleri: ileri, geri, yanlara (strafe) yürüme/koşma karışımı.',
      'Direction (-180…180) and speed axes: a blend of walking/running forward, backward and sideways (strafe).'
    ),
    what: L(
      'Klipleri iki boyutlu bir ızgaraya yerleştirir; hem hıza hem de bakışa göre hareket yönüne göre karıştırır. Nişan alırken yanlama (strafe) için standarttır.',
      'Places clips on a two-dimensional grid and blends by both speed and movement direction relative to facing. It is the standard for strafing while aiming.'
    ),
    when: L('TPS/FPS karakterler, nişan alırken hareket, her yöne dönmeden yürüyen düşmanlar.', 'TPS/FPS characters, moving while aiming, enemies that walk in any direction without turning.'),
    pro: L(
      'Her yön ve hız için ayrı döngü çekilir (genelde 8 yön × 2-3 hız); geri yön ızgarada hem -180 hem 180’e konur. Hepsi sync marker ile senkronlanır.',
      'A separate loop is shot for each direction and speed (usually 8 directions × 2-3 speeds); the backward direction is placed at both -180 and 180 on the grid. All are synced with sync markers.'
    ),
    auto: L(
      '4 yön × 2 hız + bekleme üretir; her klibi istenen yön ve hızda kök yolu ile kilitler, ölçülen gerçek değerlere yerleştirir, 180 klibini -180’e de kopyalar, sync marker ekler.',
      'Generates 4 directions × 2 speeds + idle; locks each clip to the requested direction and speed with a root path, places them at the measured real values, copies the 180 clip to -180 too and adds sync markers.'
    ),
    limits: L(
      'Çapraz yönler (45°) iki komşu klibin karışımıyla oluşur; çok hassas oyunlarda 8 yön önerilir (kartı genişletebilirsin).',
      'Diagonals (45°) come from blending two neighboring clips; for very precise games 8 directions are recommended (you can extend the card).'
    ),
    axes: { x: { name: 'Direction', min: -180, max: 180, grid: 8 }, y: { name: 'Speed', min: 0, max: 400, grid: 4 } },
    clips: () => [idle({ rootMotion: 'inplace' }), ...(['walk', 'jog'] as const).flatMap((g) => ([0, 90, -90, 180] as const).map((d) => locoLoop(g, d, { rootMotion: 'inplace' })))]
  },
  {
    kind: 'statemachine',
    title: L('Zıplama Durum Makinesi', 'Jump State Machine'),
    ue: 'AnimBP State Machine',
    icon: 'flow',
    short: L('Zıplama başı → havada döngü → iniş → bekleme; durumlar arası geçişler.', 'Jump start → in-air loop → land → idle; transitions between states.'),
    what: L(
      'Animasyon Blueprint içindeki durum makinesi, karakterin durumuna göre (yerde, havada, iniyor) hangi klibin/sistemin oynayacağını seçer ve geçişleri yönetir.',
      'The state machine inside the Animation Blueprint picks which clip/system plays based on the character’s state (grounded, in air, landing) and manages the transitions.'
    ),
    when: L('Zıplama, düşme, tırmanma, siper alma gibi aşamalı her hareket.', 'Any staged move such as jumping, falling, climbing or taking cover.'),
    pro: L(
      'Her aşama ayrı klip: Start (tek sefer) → Loop (havada, döngü) → Land (tek sefer). Uçlar komşu durumun pozuyla eşleşir; geçişler “time remaining” veya yere değme koşuluyla.',
      'Each stage is its own clip: Start (one-off) → Loop (in air, looping) → Land (one-off). The ends match the neighboring state’s pose; transitions use “time remaining” or a ground-contact condition.'
    ),
    auto: L(
      'Bekleme pozundan başlayan Start’ı, havada döngüyü ve beklemeye dönen Land’i poz eşlemeyle üretir; Unreal’da klipleri ve döngü bayraklarını kurar, durum makinesi bağlantı rehberi yazar.',
      'Generates the Start from the idle pose, the in-air loop and the Land back to idle with pose matching; sets up the clips and loop flags in Unreal and writes a wiring guide for the state machine.'
    ),
    limits: L(
      'AnimBP grafiği Python ile çizilemiyor; durumları rehbere göre elle bağlaman gerekir (~5 dk). Fiziksel zıplama yüksekliğini CharacterMovement belirler.',
      'The AnimBP graph cannot be drawn with Python; you need to wire the states by hand following the guide (~5 min). The physical jump height is set by CharacterMovement.'
    ),
    clips: () => [
      idle({ rootMotion: 'inplace' }),
      clip('jump_start', L('Zıplama başı', 'Jump start'), L('Zıplama', 'Jump'), 'jump_start', '{S} jumps straight up from a standing position, pushing off with both legs.', {
        seconds: 0.8,
        from: 'idle',
        rootMotion: 'inplace'
      }),
      clip('jump_loop', L('Havada', 'In air'), L('Zıplama', 'Jump'), 'jump_loop', '{S} is falling through the air with knees slightly bent and arms out for balance.', {
        seconds: 1.0,
        rootMotion: 'inplace'
      }),
      clip('land', L('İniş', 'Land'), L('Zıplama', 'Jump'), 'land', '{S} lands on both feet from a jump, absorbs the impact and stands up.', { seconds: 1.2, to: 'idle', rootMotion: 'inplace' })
    ]
  },
  {
    kind: 'aimoffset',
    title: L('Nişan Ofseti', 'Aim Offset'),
    ue: 'Aim Offset',
    icon: 'target',
    short: L(
      'Üst gövdenin bakılan yere dönmesi: yukarı/aşağı/sola/sağa nişan pozları, lokomosyonun üstüne eklenir.',
      'The upper body turning toward where you look: up/down/left/right aim poses added on top of locomotion.'
    ),
    what: L(
      'Merkez poza göre fark (additive) olarak tutulan 9 poz. Kamera açısına göre karışıp yürüme/koşmanın üstüne bindirilir.',
      '9 poses stored as a difference (additive) from the center pose. They blend by camera angle and are layered over walking/running.'
    ),
    when: L('Silahlı karakterler, kafanın/gövdenin hedefe bakması, araçta bakınma.', 'Armed characters, head/torso looking at a target, looking around in a vehicle.'),
    pro: L(
      'Mocap veya elle 9 poz (3×3) hazırlanır, merkez poz referans alınarak “mesh space additive” yapılır.',
      '9 poses (3×3) are made with mocap or by hand and made “mesh space additive” using the center pose as reference.'
    ),
    auto: L(
      'Merkez pozu üretip diğer 8 pozun alt gövdesini aynı poza kilitler; Unreal’da sekansları additive (mesh space, referans = merkez) yapıp AO_ asset’ini kurar.',
      'Generates the center pose and locks the lower body of the other 8 poses to it; in Unreal makes the sequences additive (mesh space, reference = center) and sets up the AO_ asset.'
    ),
    limits: L(
      'Kimodo açıyı derece hassasiyetinde tutturamaz; açılar yaklaşık olur. Hassas nişan için Control Rig ile düzeltme önerilir.',
      'Kimodo cannot hit angles to the degree; angles are approximate. For precise aiming, a Control Rig correction is recommended.'
    ),
    axes: { x: { name: 'Yaw', min: -90, max: 90, grid: 2 }, y: { name: 'Pitch', min: -60, max: 60, grid: 2 } },
    clips: () => {
      const out: AnimSystemClip[] = []
      for (const pitch of [60, 0, -60])
        for (const yaw of [-90, 0, 90]) {
          const c = yaw === 0 && pitch === 0
          const v = pitch > 0 ? 'up' : pitch < 0 ? 'down' : ''
          const h = yaw < 0 ? 'to the left' : yaw > 0 ? 'to the right' : ''
          const where = [v, h].filter(Boolean).join(' and ') || 'straight ahead'
          const tr =
            [pitch > 0 ? L('Yukarı', 'Up') : pitch < 0 ? L('Aşağı', 'Down') : '', yaw < 0 ? L('Sol', 'Left') : yaw > 0 ? L('Sağ', 'Right') : ''].filter(Boolean).join(' ') || L('Merkez', 'Center')
          out.push(
            clip(
              c ? 'aim_cc' : `aim_${pitch > 0 ? 'u' : pitch < 0 ? 'd' : 'c'}${yaw < 0 ? 'l' : yaw > 0 ? 'r' : 'c'}`,
              tr,
              L('Nişan', 'Aim'),
              'aim',
              `{S} stands still holding a rifle and aims ${where}.`,
              {
                seconds: 1,
                loop: false,
                rootMotion: 'inplace',
                aim: { yaw, pitch },
                sample: { x: yaw, y: pitch },
                from: c ? undefined : 'aim_cc'
              }
            )
          )
        }
      return out
    }
  },
  {
    kind: 'motionmatching',
    title: 'Motion Matching',
    ue: 'Pose Search Database + Schema',
    icon: 'matrix',
    short: L(
      'Yüzlerce kısa klip arasından her karede mevcut poza ve gidilecek yöne en uygun anı bulur.',
      'Finds the best moment among hundreds of short clips every frame, for the current pose and the direction you are heading.'
    ),
    what: L(
      'Sistem her karede karakterin şu anki pozunu (ayaklar, kalça hızı) ve gelecekteki yolunu (trajektori) bir veritabanında arar, en uygun klibin en uygun anına atlar. Geçişleri elle kurmazsın; veri ne kadar zenginse hareket o kadar doğal.',
      'Every frame, the system searches a database for the character’s current pose (feet, hip velocity) and future path (trajectory) and jumps to the best moment of the best clip. You don’t build transitions by hand; the richer the data, the more natural the motion.'
    ),
    when: L(
      'AAA kalitesinde lokomosyon: ani durma, dönme, pivot, kavis — Unreal 5.4+ (Game Animation Sample bunu kullanır).',
      'AAA-quality locomotion: sudden stops, turns, pivots, curves — Unreal 5.4+ (the Game Animation Sample uses it).'
    ),
    pro: L(
      '“Dans kartı” denen bir çekim listesi kullanılır: her hız için döngüler, başlangıçlar (0/90/180), duruşlar, yerinde dönüşler, pivotlar, daireler. Hepsi root motion’lı ve aynı stilde olmalı. GASP’ta ~500 klip var.',
      'A shot list called a “dance card” is used: loops for each speed, starts (0/90/180), stops, turns in place, pivots, circles. All must have root motion and the same style. GASP has ~500 clips.'
    ),
    auto: L(
      'Dans kartını tek stil öznesiyle üretir: döngüleri tam hızda kök yoluyla, başlangıç/duruş/pivotları komşu döngünün ve beklemenin pozlarıyla kilitleyerek (poz eşleme) zincirler. Unreal’da Schema (trajektori + ayak/kalça kanalları) ve Database’i kurup tüm klipleri ekler.',
      'Generates the dance card with a single style subject: loops at full speed with a root path, and chains starts/stops/pivots by locking them to the poses of the neighboring loop and idle (pose matching). In Unreal it sets up the Schema (trajectory + foot/hip channels) and the Database and adds all clips.'
    ),
    limits: L(
      'Karakter Blueprint’inde Motion Matching düğümü + trajektori bileşeni gerekir (GASP’tan kopyalanabilir). Kalite veri miktarıyla artar: kartı varyasyonlarla büyütmek (aynı klip farklı tohum) önerilir.',
      'The character Blueprint needs a Motion Matching node + trajectory component (can be copied from GASP). Quality grows with the amount of data: growing the card with variations (same clip, different seed) is recommended.'
    ),
    clips: () => {
      const w = SPEED.walk
      const j = SPEED.jog
      const g = (k: string, l: string, grp: string, role: AnimClipRole, p: string, o: Partial<AnimSystemClip>) => clip(k, l, grp, role, p, o)
      return [
        idle(),
        locoLoop('walk', 0),
        locoLoop('walk', 180),
        locoLoop('walk', -90),
        locoLoop('walk', 90),
        locoLoop('jog', 0),
        locoLoop('jog', 180),
        locoLoop('jog', -90),
        locoLoop('jog', 90),
        g('walk_start_0', L('Yürü başla', 'Walk start'), L('Başlangıçlar', 'Starts'), 'start', '{S} starts walking forward from standing still.', {
          speed: 0,
          speedEnd: w,
          from: 'idle',
          to: 'walk_fwd',
          seconds: 1.4
        }),
        g('walk_start_l90', L('Yürü başla 90° sol', 'Walk start 90° left'), L('Başlangıçlar', 'Starts'), 'start', '{S} turns 90 degrees to the left and starts walking.', {
          speed: 0,
          speedEnd: w,
          turn: -90,
          from: 'idle',
          to: 'walk_fwd',
          seconds: 1.6
        }),
        g('walk_start_r90', L('Yürü başla 90° sağ', 'Walk start 90° right'), L('Başlangıçlar', 'Starts'), 'start', '{S} turns 90 degrees to the right and starts walking.', {
          speed: 0,
          speedEnd: w,
          turn: 90,
          from: 'idle',
          to: 'walk_fwd',
          seconds: 1.6
        }),
        g('walk_start_180', L('Yürü başla 180°', 'Walk start 180°'), L('Başlangıçlar', 'Starts'), 'start', '{S} turns around 180 degrees and starts walking.', {
          speed: 0,
          speedEnd: w,
          turn: 180,
          from: 'idle',
          to: 'walk_fwd',
          seconds: 1.8
        }),
        g('jog_start_0', L('Koş başla', 'Jog start'), L('Başlangıçlar', 'Starts'), 'start', '{S} starts jogging forward from standing still.', {
          speed: 0,
          speedEnd: j,
          from: 'idle',
          to: 'jog_fwd',
          seconds: 1.3
        }),
        g('jog_start_180', L('Koş başla 180°', 'Jog start 180°'), L('Başlangıçlar', 'Starts'), 'start', '{S} turns around 180 degrees and starts jogging.', {
          speed: 0,
          speedEnd: j,
          turn: 180,
          from: 'idle',
          to: 'jog_fwd',
          seconds: 1.7
        }),
        g('walk_stop', L('Yürü dur', 'Walk stop'), L('Duruşlar', 'Stops'), 'stop', '{S} walking forward comes to a stop and stands still.', {
          speed: w,
          speedEnd: 0,
          from: 'walk_fwd',
          to: 'idle',
          seconds: 1.4
        }),
        g('jog_stop', L('Koş dur', 'Jog stop'), L('Duruşlar', 'Stops'), 'stop', '{S} jogging forward slows down and comes to a stop.', {
          speed: j,
          speedEnd: 0,
          from: 'jog_fwd',
          to: 'idle',
          seconds: 1.5
        }),
        g('turn_l90', L('Yerinde 90° sol', 'Turn in place 90° left'), L('Dönüşler', 'Turns'), 'turn', '{S} standing still turns in place 90 degrees to the left.', {
          turn: -90,
          from: 'idle',
          to: 'idle',
          seconds: 1.4
        }),
        g('turn_r90', L('Yerinde 90° sağ', 'Turn in place 90° right'), L('Dönüşler', 'Turns'), 'turn', '{S} standing still turns in place 90 degrees to the right.', {
          turn: 90,
          from: 'idle',
          to: 'idle',
          seconds: 1.4
        }),
        g('turn_180', L('Yerinde 180°', 'Turn in place 180°'), L('Dönüşler', 'Turns'), 'turn', '{S} standing still turns around 180 degrees in place.', {
          turn: 180,
          from: 'idle',
          to: 'idle',
          seconds: 1.8
        }),
        g('walk_pivot', L('Yürü pivot 180°', 'Walk pivot 180°'), L('Pivotlar', 'Pivots'), 'pivot', '{S} walking forward plants a foot and quickly turns around to walk the opposite way.', {
          speed: w,
          speedEnd: w,
          turn: 180,
          from: 'walk_fwd',
          to: 'walk_fwd',
          seconds: 1.6
        }),
        g('jog_pivot', L('Koş pivot 180°', 'Jog pivot 180°'), L('Pivotlar', 'Pivots'), 'pivot', '{S} jogging forward plants a foot and quickly turns around to jog the opposite way.', {
          speed: j,
          speedEnd: j,
          turn: 180,
          from: 'jog_fwd',
          to: 'jog_fwd',
          seconds: 1.5
        }),
        g('walk_circle_l', L('Yürü kavis sol', 'Walk curve left'), L('Kavisler', 'Curves'), 'loop', '{S} walks in a wide circle to the left.', { speed: w, turn: -40, seconds: 1.2 }),
        g('walk_circle_r', L('Yürü kavis sağ', 'Walk curve right'), L('Kavisler', 'Curves'), 'loop', '{S} walks in a wide circle to the right.', { speed: w, turn: 40, seconds: 1.2 }),
        g('jog_circle_l', L('Koş kavis sol', 'Jog curve left'), L('Kavisler', 'Curves'), 'loop', '{S} jogs in a wide circle to the left.', { speed: j, turn: -35, seconds: 0.8 }),
        g('jog_circle_r', L('Koş kavis sağ', 'Jog curve right'), L('Kavisler', 'Curves'), 'loop', '{S} jogs in a wide circle to the right.', { speed: j, turn: 35, seconds: 0.8 })
      ]
    }
  }
]

export const animSystemInfo = (k: AnimSystemKind): AnimSystemInfo => ANIM_SYSTEMS.find((s) => s.kind === k) ?? ANIM_SYSTEMS[0]

/** Stil öznesini prompta yerleştir: "{S} walks" → "A tired soldier walks" */
export function stylePrompt(prompt: string, style: string): string {
  const s = (style || 'A person').trim().replace(/[.,;]+$/, '')
  const subj = /^(a|an|the)\s/i.test(s) ? s : `A ${s}`
  if (prompt.includes('{S}')) return prompt.split('{S}').join(subj)
  return prompt
}

export function newAnimSystem(kind: AnimSystemKind, characterId: string, name?: string, style = 'A person'): AnimSystem {
  const info = animSystemInfo(kind)
  const now = Date.now()
  return {
    id: 'sys_' + now.toString(36) + Math.random().toString(36).slice(2, 6),
    name: name || info.title,
    kind,
    characterId,
    style,
    description: '',
    clips: info.clips(),
    axes: info.axes ? JSON.parse(JSON.stringify(info.axes)) : undefined,
    createdAt: now,
    updatedAt: now
  }
}

/** Üretim sırası: önce bağımlı olunan klipler (poz eşleme kaynağı) */
export function productionPhases(sys: AnimSystem): AnimSystemClip[][] {
  const clips = sys.clips.filter((c) => c.enabled)
  const keys = new Set(clips.map((c) => c.key))
  const deps = (c: AnimSystemClip) => [c.from, c.to].filter((k): k is string => !!k && k !== c.key && keys.has(k))
  const done = new Set<string>()
  const phases: AnimSystemClip[][] = []
  let left = clips
  while (left.length) {
    const ready = left.filter((c) => deps(c).every((d) => done.has(d)))
    const ph = ready.length ? ready : left // döngüsel bağımlılık → kalanları birlikte
    phases.push(ph)
    for (const c of ph) done.add(c.key)
    left = left.filter((c) => !ph.includes(c))
  }
  return phases
}

/** Klip için UE'deki örnek koordinatı (ölçüm varsa ondan) */
export function sampleFor(sys: AnimSystem, c: AnimSystemClip, measured?: { speed: number; direction: number; displacementSpeed: number }): { x: number; y?: number } {
  if (c.sample) return c.sample
  const speedCm = Math.round(((measured ? (c.loop ? measured.displacementSpeed : measured.speed) : c.speed) || 0) * 100)
  if (sys.kind === 'blendspace1d') return { x: c.role === 'idle' ? 0 : speedCm }
  if (sys.kind === 'blendspace2d') {
    let dir = c.moveDir
    if (measured && c.role !== 'idle' && Math.abs(wrap(measured.direction - c.moveDir)) < 25) dir = Math.abs(c.moveDir) === 180 ? c.moveDir : Math.round(measured.direction)
    return { x: c.role === 'idle' ? 0 : dir, y: c.role === 'idle' ? 0 : speedCm }
  }
  if (sys.kind === 'aimoffset') return { x: c.aim?.yaw ?? 0, y: c.aim?.pitch ?? 0 }
  return { x: 0 }
}

export const wrap = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180
