// SPDX-License-Identifier: AGPL-3.0-only
import type { UeAuditReport } from '../shared/ueAudit'
import type { MapUeOptions } from '../shared/worldMap'
import type { StoryPlacement } from '../shared/mapStory'
import type { MenuSceneUeResult } from '../shared/menuScene'
import type { NeedsQuery, NeedsReport, NeedState } from '../shared/needs'
import type {
  PixelDoc,
  FlipbookMeta,
  AccountResult,
  AccountSignUp,
  AccountState,
  AdminInstalls,
  AdminUserRow,
  GameData,
  GameDataTable,
  AnimSystem,
  BatchPlan,
  BatchRecord,
  BuiltinPackStatus,
  AnimSystemClipState,
  AnimSystemKind,
  AgentConversation,
  AgentCliInfo,
  AgentTrustView,
  ParamValue,
  CliEngine,
  CliStatus,
  BackendStatus,
  ComfyFit,
  CustomBackend,
  GradioEndpointInfo,
  ComfyLocalStatus,
  ComfyServerState,
  ComfyWorkflowEntry,
  ConnectEvent,
  ConnectService,
  AgentEvent,
  AgentInput,
  McpServerStatus,
  AnimSegment,
  AssetKind,
  AssetSpec,
  Bible,
  DesignSection,
  GameDesign,
  Brief,
  BriefEvent,
  BriefInput,
  BriefMode,
  ImportResult,
  Job,
  KimodoStatus,
  KimodoPrecheck,
  Project,
  SettingsPatch,
  SettingsPublic,
  SurveyAnswers,
  RemoteDevice,
  RemoteJob,
  RemoteState,
  UeNode,
  UpdateState,
  WebMe,
  WebRole,
  WebStatus,
  WebUserPublic,
  CloudProject,
  CloudState,
  UiTheme
} from '../shared/types'
import type { LedgerEntry } from '../shared/licenses'
import type { SkillInfo } from '../shared/skillContracts'
import type { StyleAnalyzeInput, StyleAnalyzeResult } from '../shared/gameStyle'
import type { NewsFeed } from '../shared/news'
import type { AiAnswer, AiEngine, AiFillResult, AiFormSpec, AiQuestion } from '../shared/aiFill'
import type { StoryAiRequest, StoryAiResponse } from '../shared/story'
import type { SoundFile } from '../shared/mix'
import type { ExternalChange, ExternalTool } from '../shared/external'
import type { LoopAiRequest, LoopAiResult } from '../shared/loops'
import type { SfxAiRequest, SfxAiResult } from '../shared/sfx'
import type { QualityEntry } from '../shared/modelScore'
import type { QualityAiRequest, QualityAiResult } from '../shared/quality'
import type { AmbAiRequest, AmbAiResult } from '../shared/ambience'
import type { TexAiRequest, TexAiResult, TexMap } from '../shared/texture'
import type { VfxAiRequest, VfxAiResult, VfxSaved, VfxUeResult } from '../shared/vfxLab'
import type { MusicAiRequest, MusicAiResult, MusicSaved, MusicUeItem, MusicUeResult } from '../shared/music'
import type { UiAiRequest, UiAiResult, UiSaved, UiSoundOut, UiTextureOut, UiUeResult } from '../shared/uiStudio'
import type { PaletteAiRequest, PaletteAiResult } from '../shared/pixel'
import type { SpriteAiRequest, SpriteAiResult, SpriteImageRequest, SpriteImageResult } from '../shared/pixelAi'
import type { PackOptions, PackResult } from '../shared/pack'
import type { BuildOptions, BuildResult, BuildStage, ReleaseSettings, UeProjectInfo } from '../shared/build'
import type { PromoOptions, PromoResult } from '../shared/promo'
import type { TrailerOptions, TrailerResult, TrailerSound } from '../shared/trailer'
import type { UmgResult } from '../shared/umg'
import type { SliceOptions, SliceResult } from '../shared/slice'

export interface AiFillRequest {
  spec: AiFormSpec
  prompt: string
  answers?: AiAnswer[]
  engine: AiEngine
  project?: Project
}

export interface ForgeApi {
  /** Tarayıcıdan (web sunucusu üzerinden) mı açıldı */
  isWeb: boolean
  /** Herkese açık web sürümü: projeler bulutta, üretim ve dosyalar masaüstünde */
  isCloud?: boolean
  settings: {
    get(): Promise<SettingsPublic>
    set(patch: SettingsPatch): Promise<SettingsPublic>
    /** Ayarlar başka yerden değişti (ör. bu bilgisayarda ilk girişte buluttaki tercihler alındı) */
    onChanged(cb: (s: SettingsPublic) => void): () => void
  }
  project: {
    load(): Promise<Project>
    /** rev: kaydedilen sürüm; project: başkasının değişiklikleriyle birleştiyse yeni hal */
    save(p: Project): Promise<{ rev: number; project?: Project }>
    pickDir(): Promise<Project | null>
  }
  pickFiles(filters: { name: string; extensions: string[] }[], multi?: boolean): Promise<string[]>
  importAssets(file: string): Promise<ImportResult>
  extractBible(pdfs: string[], current: Bible, categoryHint: string): Promise<{ data: Partial<Bible>; usd: number }>
  /** Yapay zekâ ile doldur: form kendini tarif eder; önce (gerekirse) sorular, sonra önerilen değerler. Kaydetmez. */
  ai: {
    ask(input: AiFillRequest): Promise<{ questions: AiQuestion[]; usd: number }>
    fill(input: AiFillRequest): Promise<AiFillResult>
  }
  pixel: {
    /** Proje klasöründeki piksel belgeleri (pixel/*.json), en yeni önce */
    list(): Promise<PixelDoc[]>
    save(doc: PixelDoc): Promise<PixelDoc>
    /** pixel/.trash/ altına taşır */
    remove(id: string): Promise<void>
    /** sprites/<ad>/<ad>_<parça> olarak yazar */
    export(name: string, files: { part: string; bytes: Uint8Array }[]): Promise<{ folder: string; files: string[] }>
    /** İçe aktarmak için görsel dosyasını okur */
    readImage(file: string): Promise<Uint8Array>
    /** Tariften palet (kaydetmez) */
    palette(input: PaletteAiRequest): Promise<PaletteAiResult>
    /** Claude sprite'ı ya da animasyon karelerini doğrudan piksel ızgarası olarak çizer (kaydetmez) */
    sprite(input: SpriteAiRequest): Promise<SpriteAiResult>
    /** Görsel modeliyle pixel/refs/ altına kaynak görsel üretir; pikselleştirmeyi arayüz yapar */
    image(input: SpriteImageRequest): Promise<SpriteImageResult>
  }
  texture: {
    /** Doku Laboratuvarı PNG'lerini textures/<ad>/ altına yazar */
    save(name: string, files: { map: TexMap; png: Uint8Array }[]): Promise<{ folder: string; files: string[] }>
    /** Tarif edilen yüzeyi doku ayarlarına çevirir (kaydetmez) */
    ai(input: TexAiRequest): Promise<TexAiResult>
    /** Klasörü dosya gezgininde gösterir (yalnız proje içi) */
    show(folder: string): Promise<void>
  }
  vfx: {
    /** VFX Laboratuvarı atlasını vfx/<ad>/T_<ad>_Flipbook.png olarak yazar (yanına ızgara bilgisi JSON'u) */
    save(name: string, png: Uint8Array, meta: FlipbookMeta): Promise<VfxSaved>
    /** Yazılmış atlası açık Unreal editörüne aktarır: doku, flipbook malzemesi, Niagara sistemi */
    ue(file: string, meta: FlipbookMeta): Promise<VfxUeResult>
    /** Tarif edilen efekti parçacık ayarlarına çevirir (kaydetmez) */
    ai(input: VfxAiRequest): Promise<VfxAiResult>
  }
  music: {
    /** Müzik Odası parçasını audio/music/<ad>/<ad>.wav olarak yazar (yanına tempo / ölçü / ton bilgisi) */
    save(name: string, wav: Uint8Array, meta: { role: string; bpm: number; bars: number; loop: boolean; key: string; seconds: number }): Promise<MusicSaved>
    /** Yazılmış parçaları açık Unreal editörüne aktarır: döngülü SoundWave'ler ya da (aynı tempo ve uzunlukta 2-4 döngü) uyarlanabilir müzik MetaSound'u */
    ue(items: MusicUeItem[]): Promise<MusicUeResult>
    /** Tarif edilen müziği besteci ayarlarına çevirir (kaydetmez) */
    ai(input: MusicAiRequest): Promise<MusicAiResult>
  }
  uiStudio: {
    /** Arayüz Stüdyosu temasını ui/<ad>/ altına yazar: textures/*.png (9 dilimli), sounds/*.wav ve <ad>_ui.json */
    save(name: string, theme: UiTheme, textures: UiTextureOut[], sounds: UiSoundOut[]): Promise<UiSaved>
    /** Yazılmış temayı açık Unreal editörüne aktarır: UI dokuları ve fırçaları, UI sesleri, düğme / onay kutusu / kaydırıcı stilleri */
    ue(name: string): Promise<UiUeResult>
    /** Tarif edilen arayüzü tema ayarlarına çevirir (kaydetmez) */
    ai(input: UiAiRequest): Promise<UiAiResult>
  }
  /** Kalite: model karnesi defteri ve yapay zekâ ile kalite ayarı */
  quality: {
    ledger(): Promise<QualityEntry[]>
    clear(): Promise<void>
    /** Tarifi kalite ayarlarına çevirir (kaydetmez) */
    ai(input: QualityAiRequest): Promise<QualityAiResult>
  }
  sound: {
    list(): Promise<SoundFile[]>
    /** Dışarıdaki ses dosyalarını projeye kopyalar; yeni yolları döndürür */
    import(files: string[]): Promise<string[]>
    /** WAV'ı audio/mixes'e yazar; dosya yolunu döndürür */
    saveMix(name: string, wav: Uint8Array): Promise<string>
    /** Döngü makinesi çıktısı: audio/loops'a yazar */
    saveLoop(name: string, wav: Uint8Array): Promise<string>
    /** Tarif edilen tarzda davul + bas + melodi deseni önerir (kaydetmez) */
    loopAi(input: LoopAiRequest): Promise<LoopAiResult>
    /** Efekt Laboratuvarı çıktısı: audio/sfx'e yazar */
    saveSfx(name: string, wav: Uint8Array): Promise<string>
    /** Tarif edilen efekti sentez parametrelerine çevirir (kaydetmez) */
    sfxAi(input: SfxAiRequest): Promise<SfxAiResult>
    /** Ortam Sesi Stüdyosu çıktısı: audio/ambience'a yazar */
    saveAmbience(name: string, wav: Uint8Array): Promise<string>
    ambAi(input: AmbAiRequest): Promise<AmbAiResult>
  }
  /** Dış araçlar: Blender köprüsü ve Krita / GIMP / Audacity… ile açma (yalnızca masaüstü) */
  external: {
    /** Bu bilgisayarda bulunan uygulamalar */
    tools(): Promise<ExternalTool[]>
    /** toolId: araç kimliği ya da "system" (varsayılan uygulama). jobId verilirse Blender'da kaydedilen model işe işlenir */
    open(toolId: string, file: string, jobId?: string): Promise<{ tool: string; blend?: string }>
    /** Düzenlenmiş modeli orijinaline döndürür */
    revert(jobId: string, file: string): Promise<Job>
    onChanged(cb: (c: ExternalChange) => void): () => void
  }
  story: {
    ai(input: StoryAiRequest): Promise<StoryAiResponse>
    exportMd(project: Project): Promise<string>
  }
  design: {
    generate(project: Project, section: DesignSection, instruction: string, engine: 'api' | 'claude-code' | 'codex'): Promise<{ data: Partial<GameDesign>; usd: number }>
    exportMd(project: Project): Promise<string>
    /** Tasarımı ve asset kurallarını Unreal Agent Skill olarak yazar */
    teachUe(project: Project): Promise<string[]>
  }
  run: {
    /** group: aynı üretimden çıkan işler art arda kalite hatası sayacını paylaşır (ör. bir brief'in tüm parçaları) */
    start(pipelineId: string, assetIds: string[], group?: string): Promise<Job[]>
    cancel(jobId: string): Promise<void>
    /** Toplu üretim öncesi maliyet ve süre tahmini */
    estimate(assetIds: string[], o?: { pipelineId?: string; skipDone?: boolean }): Promise<BatchPlan>
  }
  /** Toplu üretim: bütçe tavanı, özet rapor */
  batch: {
    start(assetIds: string[], o: { name?: string; budgetUsd: number; useCache: boolean; skipDone?: boolean; pipelineId?: string }): Promise<BatchRecord>
    list(): Promise<BatchRecord[]>
    stop(id: string): Promise<void>
    /** Başarısız ve başlamamış işleri yeniden üretir (biten adımlar önbellekten) */
    retry(id: string): Promise<BatchRecord>
    /** Markdown rapor ('' = henüz yok) */
    report(id: string): Promise<string>
    onUpdate(cb: (b: BatchRecord) => void): () => void
  }
  /** Düğüm önbelleğini siler; silinen kayıt sayısı */
  clearCache(): Promise<number>
  /** Evren: bölgenin ortamını (güneş, gökyüzü, sis) açık Unreal seviyesine kurar */
  world: {
    env(regionId: string): Promise<{ notes: string[]; errors: string[]; via: string }>
    /** Bölgenin kaya / bitki / dekorunu araziye göre açık seviyeye örneklenmiş mesh olarak koyar (Ctrl+Z ile geri alınır) */
    scatter(
      regionId: string,
      o?: { density?: number; rebuild?: boolean; placeTerrain?: boolean; seed?: number }
    ): Promise<{
      actor: string
      terrain: string
      layers: { mesh: string; placed: number; rejected: number; missing: boolean }[]
      planned: { name: string; points: number }[]
      skipped: string[]
      errors: string[]
      notes: string[]
    }>
  }
  /** Harita Masası: yükseklik / bölge boyası dosyaları, içe aktarma, Unreal'a gönderme */
  /** Sahneli menü (Arayüz Stüdyosu) */
  menuScene: {
    /** Çekimleri açık Unreal seviyesine sinema kamerası olarak koyar; rebuildMenus: menü widget'larını geçişlerle yeniden kurar */
    ue(o: { rebuildMenus?: boolean }): Promise<MenuSceneUeResult>
  }
  map: {
    /** maps/<id>/height.png (16 bit) ve regions.png; yoksa null */
    load(id: string): Promise<{ res: number; height: Uint16Array | null; paintSize: number; paint: Uint8Array | null }>
    save(id: string, res: number, height: Uint16Array | null, paint: Uint8Array | null, paintSize?: number): Promise<void>
    /** Klasörü maps/.trash/ altına taşır */
    trash(id: string): Promise<void>
    /** PNG (8/16 bit), JPG, WebP, BMP, R16 / RAW çözer */
    readImage(file: string): Promise<{ width: number; height: number; channels: 1 | 4; bits: 8 | 16; data: Uint8Array | Uint16Array }>
    /** Unreal dosyalarını maps/<id>/ue/ altına yazar */
    exportFiles(id: string, o?: MapUeOptions): Promise<{ folder: string; files: string[] }>
    /** Haritayı kendi Unreal seviyesine (varsayılan) ya da açık seviyeye kurar */
    ue(
      id: string,
      o?: MapUeOptions
    ): Promise<{ notes: string[]; errors: string[]; landscape: string; helper: boolean; actors: number; folder: string; via: string; level: string; created: boolean; saved: boolean }>
    /** Hikâyeyi yapay zekâyla yerleştirir (öneri; kaydetmez). digest: harita özeti (mapDigest) */
    storyAi(digest: string, engine: 'api' | 'claude-code' | 'codex', prompt?: string): Promise<StoryPlacement & { usd: number }>
    /** Unreal'da açık olan seviye (değiştirmez) ve haritanın kendi seviyesinin yolu */
    level(id: string): Promise<{ level: string; name: string; actors: number; unsaved: boolean; playing: boolean; maps: string[]; overlap: string[]; ownExists: boolean; own: string }>
    /** Haritayı açık seviyeden kaldırır (seviyeyi kaydetmez) */
    ueRemove(id: string): Promise<{ level: string; removed: number }>
    /** AssetForge Editor Helper eklentisinin durumu (açık editörde) */
    helper(): Promise<{ loaded: boolean; version: number; project: string; inProject: boolean; engine: string; native: boolean }>
    /** Eklentiyi açık projenin Plugins/ klasörüne kopyalar (editör yeniden başlatılınca yüklenir) */
    installHelper(): Promise<{ project: string; folder: string; prebuilt: boolean }>
  }
  /** Oyun verisi: eşya, düşman, görev, diyalog tabloları */
  gameData: {
    /** Yapay zekâ ile tabloları yazar / geliştirir; birleştirilmiş veriyi döndürür (kaydetmez) */
    generate(project: Project, tables: GameDataTable[], instruction: string, engine: 'api' | 'claude-code' | 'codex'): Promise<{ data: GameData; usd: number }>
    /** CSV + JSON dışa aktarır; klasör yolunu döndürür */
    exportFiles(project: Project): Promise<string>
    /** Açık Unreal projesine veri sınıfları, Data Asset'ler ve diyalog StringTable'ı kurar */
    exportUe(
      project: Project,
      tables?: GameDataTable[]
    ): Promise<{ tables: { key: string; class: string; created: number; updated: number; missing_refs: string[] }[]; errors: string[]; notes: string[]; root: string; via: string }>
  }
  /** Yayın: köken ve lisans defteri, Steam AI beyanı, satış paketi, oyun derlemesi */
  release: {
    ledger(project: Project): Promise<{ entries: LedgerEntry[]; steam: string }>
    /** release/ klasörüne ledger.md / .csv / .json ve steam_ai_disclosure.txt yazar */
    export(project: Project): Promise<string>
    /** Satış paketi: Source / Unreal / Previews, README, AI beyanı, ZIP'ler (release/packs/<ad>) */
    pack(project: Project, o: PackOptions): Promise<PackResult>
    /** Derlenecek Unreal projesi: ayarlı .uproject ya da açık editör; motor, Blueprint / C++, kaydedilmemiş paketler */
    ueProject(rs?: ReleaseSettings): Promise<UeProjectInfo>
    /** Üretilmiş görseller (anahtar görsel seçimi için; Tanıtım kategorisi önce) */
    images(project: Project): Promise<{ assetId: string; name: string; file: string; category: string }[]>
    /** Mağaza görselleri: Steam / itch.io kapsülleri, kütüphane görselleri, saydam logo (release/store) */
    promo(project: Project, o: PromoOptions): Promise<PromoResult>
    /** Açık Unreal seviyesindeki her kameradan (yoksa görünümden) ekran görüntüsü → release/store/screenshots */
    shots(o: { width: number; height: number; max?: number }): Promise<{ dir: string; files: { file: string; camera: string; w: number; h: number }[]; cameras: number; warnings: string[] }>
    /** RunUAT BuildCookRun ile Win64 oyun derlemesi (release/builds/<ad>_<sürüm>_<yapılandırma>); Steam / itch betikleri */
    build(project: Project, rs: ReleaseSettings, o: BuildOptions): Promise<BuildResult>
    cancelBuild(): Promise<boolean>
    /** Paketli oyunu çökerten, yalnızca editör modülü olan eklentileri .uproject'te editörle sınırlar (önce yedek) */
    fixPlugins(rs: ReleaseSettings, names: string[]): Promise<{ uproject: string; changed: string[]; backup: string }>
    buildRunning(): Promise<boolean>
    onBuildLog(cb: (lines: string[]) => void): () => void
    onBuildStage(cb: (stage: BuildStage) => void): () => void
    /** Fragman: seviye kameralarından (yoksa otomatik çekimlerden) Level Sequence; istenirse MP4 render (release/store/trailer) */
    trailer(project: Project, o: TrailerOptions): Promise<TrailerResult>
    cancelTrailer(): Promise<boolean>
    trailerRunning(): Promise<boolean>
    /** Unreal'a aktarılmış sesler (müzik seçimi; SC_Music önce) */
    trailerSounds(project: Project): Promise<TrailerSound[]>
    onTrailerProgress(cb: (msg: string) => void): () => void
  }
  /** Oynanış Blueprint şablonlarını açık Unreal projesine kurar (var olanlara dokunmaz; rebuild ile yeniden kurar) */
  gameplay: {
    build(project: Project, o?: { only?: string[]; rebuild?: boolean }): Promise<{ blueprints: { name: string; path: string; status: string; compile?: string }[]; errors: string[]; via: string }>
  }
  /** Tasarım sayfasındaki ekranları UMG Widget Blueprint'leri ve BP_AF_HUD olarak kurar (var olanlara dokunmaz) */
  umg: {
    build(project: Project, o?: { rebuild?: boolean }): Promise<UmgResult>
  }
  /** Oynanabilir deneme haritası: zemin, ışık, NavMesh, oynanış şablonları ve import edilen mesh'ler tek seviyede */
  slice: {
    build(project: Project, o?: SliceOptions): Promise<SliceResult>
  }
  jobs(): Promise<Job[]>
  /** Görev çubuğu kısayolundan sayfa açma isteği */
  onNavigate(cb: (page: string) => void): () => void
  /** Kapanış: "İşler bitince kapat" seçildi (waiting: true) ya da bekleme bitti / iptal edildi */
  closing: {
    on(cb: (s: { waiting: boolean }) => void): () => void
    /** Bitince kapanmayı iptal eder */
    cancel(): Promise<void>
  }
  onJobUpdate(cb: (job: Job) => void): () => void
  ueDiscover(): Promise<UeNode[]>
  ueStatus(): Promise<{ remote: UeNode[]; mcp: boolean; python: string }>
  /** Asset'in Unreal'daki karşılıklarını bulur ve Content Browser'ı onlara götürür */
  ueReveal(assetId: string): Promise<{ found: number; folder: string; paths: string[] }>
  /** Klasik düzendeki asset'leri düzenli düzene taşır; apply=false yalnızca önizler */
  ueTidy(apply: boolean): Promise<{ applied: boolean; moves: { id: string; from: string; to: string }[]; clashes: { id: string; from: string; to: string }[]; moved: number; errors: string[] }>
  ueCollections(): Promise<{ added: number; matched: number; collections: Record<string, number> }>
  ueSearchable(): Promise<{ written: string[]; config: string; resaved: number; tagged: number }>
  /** AssetForge asset'lerinin Unreal'daki durumu (yerinde / taşınmış / yok / kalıntı); hiçbir şey değişmez */
  ueAudit(): Promise<UeAuditReport>
  /** Content Browser'ı verilen paketlere götürür */
  ueShow(paths: string[]): Promise<{ shown: number }>
  /** İlk açılış kurulum kartı için yerel denetimler */
  setupStatus(): Promise<{ blender: boolean }>
  testClaude(): Promise<string>
  testMeshy(): Promise<number>
  /** ComfyUI sürümü ve GPU */
  /** Kayıtlı sunucuyu (boş = bu bilgisayar) ya da kaydedilmemiş adres/token'ı dener */
  testComfy(id?: string, draft?: { url?: string; token?: string }): Promise<string>
  openPath(p: string): Promise<string>
  showItem(p: string): Promise<void>
  /** Sürükle-bırak ile gelen dosyanın diskteki yolu */
  pathForFile(f: File): string
  /** Bırakılan dosyanın kullanılabilir yolu (tarayıcıda sunucuya yüklenir) */
  dropFile(f: File): Promise<string>
  brief: {
    create(seed?: { title?: string; kind?: AssetKind; mode?: BriefMode }): Promise<Brief>
    list(): Promise<Brief[]>
    get(id: string): Promise<Brief | null>
    send(id: string, input: BriefInput): Promise<Brief>
    patch(id: string, patch: Partial<Pick<Brief, 'title' | 'kit' | 'status' | 'committedAssetIds' | 'mode'>>): Promise<Brief>
    remove(id: string): Promise<void>
    toAssets(id: string): Promise<AssetSpec[]>
    onEvent(cb: (e: BriefEvent) => void): () => void
  }
  /** Tasarım dili: oyunun görsellerini projeye al (style_refs/), tasarım dilini tanı */
  style: {
    import(files: string[]): Promise<string[]>
    analyze(input: StyleAnalyzeInput): Promise<StyleAnalyzeResult>
  }
  library: {
    thumbs(): Promise<Record<string, string>>
  }
  agent: {
    list(): Promise<AgentConversation[]>
    get(id: string): Promise<AgentConversation | null>
    create(providerId?: string): Promise<AgentConversation>
    send(id: string, input: AgentInput): Promise<AgentConversation>
    approve(id: string, toolId: string, ok: boolean): Promise<void>
    stop(id: string): Promise<void>
    remove(id: string): Promise<void>
    onEvent(cb: (e: AgentEvent) => void): () => void
    /** Dış MCP istemcisi (ör. Claude Code) bir araç çağırdı */
    /** Kurulu Claude Code / Codex CLI ve sürümleri (force = yeniden tara) */
    clis(force?: boolean): Promise<AgentCliInfo[]>
    /** Ajan Görevi izni: düğüm onay sormadan dış araç / terminal kullanacak mı, bu bilgisayarda izinli mi (params: düzenlenmekte olan değerler) */
    trustState(pipelineId: string, nodeId: string, params: Record<string, ParamValue>): Promise<AgentTrustView>
    /** Yalnızca sahip: bu içerik için bu bilgisayarda izin verir / kaldırır */
    trustGrant(pipelineId: string, nodeId: string, params: Record<string, ParamValue>): Promise<AgentTrustView>
    trustRevoke(pipelineId: string, nodeId: string, params: Record<string, ParamValue>): Promise<AgentTrustView>
    /** Uygulamayla gelen beceriler */
    skills(): Promise<SkillInfo[]>
    onExternal(cb: (toolName: string) => void): () => void
  }
  onProjectChanged(cb: (p: Project) => void): () => void
  llm: {
    test(providerId: string): Promise<string>
    /** Bu bilgisayardaki Claude Code / Codex: kurulu mu, giriş yapılmış mı */
    clis(): Promise<CliStatus[]>
    /** CLI'yı sağlayıcı olarak ekler ve üç görevi ona atar */
    selectCli(engine: CliEngine): Promise<SettingsPublic>
    /** CLI'nın giriş penceresini açar (tarayıcıda giriş yapılır) */
    cliLogin(engine: CliEngine): Promise<void>
    /** En iyi bağlantıyı seçer: Claude API anahtarı, yoksa bu bilgisayardaki Claude Code / Codex (message boşsa bulunamadı) */
    auto(): Promise<{ message: string; settings: SettingsPublic }>
    /** Üç görevi de Claude API'ye atar */
    assignClaude(): Promise<SettingsPublic>
    /** Dil modeli bağlı değilken bu bilgisayardaki CLI kendiliğinden seçildi */
    onAuto(cb: (e: { message: string }) => void): () => void
  }
  /** Elle girilen anahtar: servise sorulup doğrulanır, sonra şifreli kaydedilir; reddedilirse hata (kaydedilmez). Boş = sil */
  keys: {
    save(name: 'anthropic' | 'meshy' | 'elevenlabs' | 'huggingface', value: string): Promise<{ message: string; warn?: boolean; settings: SettingsPublic }>
  }
  /** Üyelik: kayıt, giriş, e-posta kodu, şifre sıfırlama, profil ve yönetici görünümü (yalnızca masaüstü) */
  account: {
    state(): Promise<AccountState>
    signUp(input: AccountSignUp): Promise<AccountResult>
    signIn(email: string, password: string): Promise<AccountResult>
    /** E-postadaki kod: kayıt doğrulaması ya da şifre sıfırlama */
    verify(email: string, code: string, kind: 'signup' | 'recovery'): Promise<AccountResult>
    resend(email: string): Promise<void>
    recover(email: string): Promise<void>
    setPassword(password: string): Promise<AccountResult>
    update(patch: { name?: string; usageStats?: boolean }): Promise<AccountState>
    signOut(): Promise<AccountState>
    remove(): Promise<AccountState>
    admin(): Promise<AdminUserRow[]>
    /** Yönetici: anonim kurulum sayımı ve ilk giriş sorularının özeti */
    adminInstalls(): Promise<AdminInstalls>
    /** Giriş ekranında "Hesapsız devam et" */
    guest(): Promise<AccountState>
    /** İlk giriş soruları; null: geçildi */
    survey(answers: SurveyAnswers | null): Promise<AccountState>
    /** Anonim sayımı aç / kapat (kapatınca sunucudaki kayıt silinir) */
    setAnon(on: boolean): Promise<AccountState>
    /** Hesapsızken çıkan "hesap aç" kartı kapatıldı */
    nudged(): Promise<AccountState>
    /** Sayfa açılışı (yalnızca kullanıcı paylaşmayı kabul ettiyse gönderilir) */
    track(page: string): Promise<void>
    /** Giriş ekranının duyuruları ve üyelik planları (belge sitesindeki news.json; internet yoksa son indirilen ya da yerleşik içerik) */
    news(): Promise<NewsFeed>
    onState(cb: (s: AccountState) => void): () => void
  }
  /** Web'den istenen üretim: işi hesabın masaüstü yapar, dosyalar o bilgisayarda kalır (server/remote.sql) */
  remote: {
    /** Masaüstü: bu bilgisayarın durumu */
    state(): Promise<RemoteState>
    /** Masaüstü: web'den gelen işleri bu bilgisayarda çalıştır */
    setEnabled(on: boolean): Promise<RemoteState>
    /** Hesabın masaüstleri */
    devices(): Promise<RemoteDevice[]>
    /** Hesabın son web işleri */
    jobs(): Promise<RemoteJob[]>
    /** Web: açık bulut projesinde bu hatla şu asset'leri masaüstünde üret */
    send(input: { pipelineId: string; assetIds: string[]; deviceId?: string }): Promise<RemoteJob>
    /** Henüz alınmamış işi iptal et */
    cancel(id: string): Promise<boolean>
    onState(cb: (s: RemoteState) => void): () => void
  }
  /** Bulut depolama: projeler ve gizli olmayan ayarlar hesaba yedeklenir (server/cloud.sql) */
  cloud: {
    state(): Promise<CloudState>
    /** Şimdi eşitle: bulutta yeni hal varsa al ve birleştir, yereldeki farkı gönder */
    sync(): Promise<CloudState>
    list(): Promise<CloudProject[]>
    /** Boş bir klasör seçtirir, projeyi oraya indirir ve açar (vazgeçilirse null) */
    download(id: string): Promise<Project | null>
    remove(id: string): Promise<void>
    /** Web sürümü: bulutta yeni boş proje açar ve ona geçer */
    create(name: string): Promise<Project>
    onState(cb: (s: CloudState) => void): () => void
  }
  /** Hızlı bağlantı: servis sayfasını tarayıcıda açar, anahtarı otomatik yakalar */
  connect: {
    start(service: ConnectService): Promise<void>
    cancel(): Promise<void>
    /** Bekleyen bağlantıda panodaki metni hemen dene */
    tryClipboard(): Promise<void>
    onEvent(cb: (e: ConnectEvent) => void): () => void
  }
  diag: {
    /** Tanılama dosyasını kaydeder; kaydedilen yol ya da iptalde null */
    save(): Promise<string | null>
    openLogs(): Promise<void>
  }
  /** Uygulama güncellemesi (kurulu sürüm indirip kurar, taşınabilir yalnızca haber verir) */
  update: {
    state(): Promise<UpdateState>
    check(): Promise<UpdateState>
    download(): Promise<void>
    /** Uygulama kapanır, güncelleme sessizce kurulur ve yeniden açılır */
    install(): Promise<void>
    onState(cb: (s: UpdateState) => void): () => void
  }
  mcp: {
    status(): Promise<{ servers: McpServerStatus[]; expose: { running: boolean; url: string } }>
    test(id: string): Promise<McpServerStatus>
  }
  /** AssetForge'un kurduğu yerel ComfyUI */
  comfy: {
    status(): Promise<ComfyLocalStatus>
    step(step: string): Promise<void>
    logs(): Promise<string>
    /** Düğüm editörünü tarayıcıda açar (boş = bu bilgisayar) */
    open(id?: string): Promise<void>
    /** Tüm sunucuların durumu */
    servers(): Promise<ComfyServerState[]>
    /** Bu bilgisayarda çalışan ComfyUI'lar */
    discover(): Promise<{ url: string; info: string; known: boolean }[]>
    /** Workflow kitaplığı */
    wf: {
      import(o: { file?: string; json?: string; name?: string }): Promise<ComfyWorkflowEntry>
      replace(id: string, o: { file?: string; json?: string }): Promise<ComfyWorkflowEntry>
      update(id: string, patch: { name?: string; serverId?: string }): Promise<ComfyWorkflowEntry>
      remove(id: string): Promise<void>
      duplicate(id: string): Promise<ComfyWorkflowEntry>
      setDefault(id: string): Promise<void>
      fit(id: string): Promise<ComfyFit[]>
      /** Kayıtlı dosyayı Gezgin'de gösterir ('' = yerleşik şablon) */
      show(id: string): Promise<void>
    }
    onLog(cb: (line: string) => void): () => void
    /** Hazır workflow paketi: model durumu ve indirme (bu bilgisayardaki ComfyUI'a) */
    pack: {
      status(): Promise<BuiltinPackStatus[]>
      download(id: string): Promise<void>
      onProgress(cb: (p: { id: string; file: string; done: number; total: number }) => void): () => void
    }
  }
  /** Git deposundan kurulan özel arka uçlar ve Gradio uygulamaları */
  backends: {
    status(): Promise<BackendStatus[]>
    /** Depoyu indirir ve tarif önerir (kod çalıştırmaz) */
    add(url: string): Promise<{ backend: CustomBackend; notes: string[] }>
    setRecipe(id: string, json: string): Promise<CustomBackend>
    install(id: string): Promise<void>
    /** Başlatır ve hazır olana kadar bekler; adresi döner */
    start(id: string): Promise<string>
    stop(id: string): Promise<void>
    logs(id: string): Promise<string>
    remove(id: string): Promise<void>
    folder(id: string): Promise<string>
    open(id: string): Promise<void>
    /** Gradio uygulamasının uç noktaları ve girişlerin eşlenmesi */
    inspect(url: string): Promise<GradioEndpointInfo[]>
    onLog(cb: (m: { id: string; line: string }) => void): () => void
  }
  /** Gereksinimler: bu bilgisayarda neyin kurulu / bağlı olduğu ve bir hattın neyi eksik (shared/needs.ts) */
  needs: {
    status(): Promise<NeedsReport>
    check(q: NeedsQuery): Promise<NeedState[]>
  }
  kimodo: {
    status(): Promise<KimodoStatus>
    step(step: string): Promise<void>
    logs(): Promise<string>
    /** "Kimodo'yu kur" öncesi: ekran kartı, disk, Hugging Face, Blender */
    precheck(): Promise<KimodoPrecheck>
    /** Eksik adımları sırayla kurar ve servisi açar (günlük kimodo:log ile akar) */
    install(): Promise<void>
    suggest(text: string, character: string): Promise<{ segments: AnimSegment[]; loop: boolean; name: string; usd: number }>
    onLog(cb: (line: string) => void): () => void
  }
  animsys: {
    list(characterId?: string): Promise<AnimSystem[]>
    create(kind: AnimSystemKind, characterId: string, name?: string, style?: string): Promise<AnimSystem>
    save(sys: AnimSystem): Promise<AnimSystem>
    remove(id: string, withAssets?: boolean): Promise<void>
    states(id: string): Promise<AnimSystemClipState[]>
    plan(id: string, request: string): Promise<{ system: AnimSystem; rationale: string; usd: number }>
    produce(id: string, opts?: { keys?: string[]; force?: boolean }): Promise<{ clips: number; phases: number }>
    stop(id: string): Promise<void>
    build(id: string): Promise<NonNullable<AnimSystem['lastBuild']>>
  }
  /** Paylaşım: web sunucusu hesapları ve davetler */
  web: {
    me(): Promise<WebMe>
    status(): Promise<WebStatus>
    setOwner(name: string, password: string): Promise<WebUserPublic>
    /** Davet bağlantısı döner */
    invite(role: WebRole, hours?: number, maxUses?: number): Promise<string>
    revokeInvite(token: string): Promise<void>
    removeUser(id: string): Promise<void>
    setRole(id: string, role: WebRole): Promise<void>
    /** Pencereyi kapatır; sunucu bildirim alanında çalışmaya devam eder */
    headless(): Promise<void>
  }
}

declare global {
  interface Window {
    forge: ForgeApi
  }
}
