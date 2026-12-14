// SPDX-License-Identifier: AGPL-3.0-only
// window.forge nesnesi: masaüstünde IPC'ye, tarayıcıda web sunucusuna (HTTP + olay akışı) bağlanır.
// İşlem adları iki tarafta aynıdır; yalnızca taşıyıcı değişir.
import type { ForgeApi } from '../preload/api'

export interface ForgeBridge {
  call<T>(channel: string, ...args: unknown[]): Promise<T>
  /** Olay dinleyicisi; dönen işlev dinlemeyi bırakır */
  on<T>(channel: string, cb: (payload: T) => void): () => void
  /** Sürükle-bırak dosyasının yolu (tarayıcıda yok: boş) */
  pathForFile(f: File): string
  /** Bırakılan dosyayı kullanılabilir bir yola çevirir (tarayıcıda sunucuya yükler) */
  dropFile(f: File): Promise<string>
  web: boolean
}

export function createApi(b: ForgeBridge): ForgeApi {
  const call = b.call.bind(b) as <T>(channel: string, ...args: unknown[]) => Promise<T>
  return {
    isWeb: b.web,
    settings: {
      get: () => call('settings:get'),
      set: (patch) => call('settings:set', patch),
      onChanged: (cb) => b.on('settings:changed', cb)
    },
    project: {
      load: () => call('project:load'),
      save: (p) => call('project:save', p),
      pickDir: () => call('project:pickDir')
    },
    pickFiles: (filters, multi = false) => call('dialog:pickFiles', filters, multi),
    importAssets: (file) => call('assets:import', file),
    extractBible: (pdfs, current, hint) => call('bible:extract', pdfs, current, hint),
    ai: {
      ask: (input) => call('ai:ask', input),
      fill: (input) => call('ai:fill', input)
    },
    quality: {
      ledger: () => call('quality:ledger'),
      clear: () => call('quality:clear'),
      ai: (input) => call('quality:ai', input)
    },
    sound: {
      list: () => call('sound:list'),
      import: (files) => call('sound:import', files),
      saveMix: (name, wav) => call('sound:saveMix', name, wav),
      saveLoop: (name, wav) => call('sound:saveLoop', name, wav),
      loopAi: (input) => call('loops:ai', input),
      saveSfx: (name, wav) => call('sound:saveSfx', name, wav),
      sfxAi: (input) => call('sfx:ai', input),
      saveAmbience: (name, wav) => call('sound:saveAmbience', name, wav),
      ambAi: (input) => call('amb:ai', input)
    },
    pixel: {
      list: () => call('pixel:list'),
      save: (doc) => call('pixel:save', doc),
      remove: (id) => call('pixel:remove', id),
      export: (name, files) => call('pixel:export', name, files),
      readImage: (file) => call('pixel:readImage', file),
      palette: (input) => call('pixel:palette', input),
      sprite: (input) => call('pixel:sprite', input),
      image: (input) => call('pixel:image', input)
    },
    texture: {
      save: (name, files) => call('texture:save', name, files),
      ai: (input) => call('texture:ai', input),
      show: (folder) => call('texture:show', folder)
    },
    vfx: {
      save: (name, png, meta) => call('vfx:save', name, png, meta),
      ue: (file, meta) => call('vfx:ue', file, meta),
      ai: (input) => call('vfx:ai', input)
    },
    music: {
      save: (name, wav, meta) => call('music:save', name, wav, meta),
      ue: (items) => call('music:ue', items),
      ai: (input) => call('music:ai', input)
    },
    uiStudio: {
      save: (name, theme, textures, sounds) => call('uistudio:save', name, theme, textures, sounds),
      ue: (name) => call('uistudio:ue', name),
      ai: (input) => call('uistudio:ai', input)
    },
    external: {
      tools: () => call('external:tools'),
      open: (toolId, file, jobId) => call('external:open', toolId, file, jobId),
      revert: (jobId, file) => call('external:revert', jobId, file),
      onChanged: (cb) => b.on('external:changed', cb)
    },
    story: {
      ai: (input) => call('story:ai', input),
      exportMd: (project) => call('story:exportMd', project)
    },
    design: {
      generate: (project, section, instruction, engine) => call('design:generate', project, section, instruction, engine),
      exportMd: (project) => call('design:exportMd', project),
      teachUe: (project) => call('design:teachUe', project)
    },
    run: {
      start: (pipelineId, assetIds, group) => call('run:start', pipelineId, assetIds, group),
      cancel: (jobId) => call('run:cancel', jobId),
      estimate: (assetIds, o) => call('run:estimate', assetIds, o)
    },
    batch: {
      start: (assetIds, o) => call('batch:start', assetIds, o),
      list: () => call('batch:list'),
      stop: (id) => call('batch:stop', id),
      retry: (id) => call('batch:retry', id),
      report: (id) => call('batch:report', id),
      onUpdate: (cb) => b.on('batch:update', cb)
    },
    clearCache: () => call('cache:clear'),
    world: {
      env: (regionId) => call('world:env', regionId),
      scatter: (regionId, o) => call('world:scatter', regionId, o)
    },
    menuScene: {
      ue: (o) => call('menuScene:ue', o)
    },
    map: {
      load: (id) => call('map:load', id),
      save: (id, res, height, paint, paintSize) => call('map:save', id, res, height, paint, paintSize),
      trash: (id) => call('map:trash', id),
      readImage: (file) => call('map:readImage', file),
      exportFiles: (id, o) => call('map:export', id, o),
      ue: (id, o) => call('map:ue', id, o),
      helper: () => call('map:helper'),
      level: (id) => call('map:level', id),
      ueRemove: (id) => call('map:ueRemove', id),
      storyAi: (digest, engine, prompt) => call('map:storyAi', digest, engine, prompt),
      installHelper: () => call('map:installHelper')
    },
    gameData: {
      generate: (project, tables, instruction, engine) => call('gamedata:generate', project, tables, instruction, engine),
      exportFiles: (project) => call('gamedata:exportFiles', project),
      exportUe: (project, tables) => call('gamedata:exportUe', project, tables)
    },
    gameplay: {
      build: (project, o) => call('gameplay:build', project, o)
    },
    umg: {
      build: (project, o) => call('umg:build', project, o)
    },
    slice: {
      build: (project, o) => call('slice:build', project, o)
    },
    release: {
      ledger: (project) => call('release:ledger', project),
      export: (project) => call('release:export', project),
      pack: (project, o) => call('release:pack', project, o),
      ueProject: (rs) => call('release:ueProject', rs),
      images: (project) => call('release:images', project),
      promo: (project, o) => call('release:promo', project, o),
      shots: (o) => call('release:shots', o),
      build: (project, rs, o) => call('release:build', project, rs, o),
      cancelBuild: () => call('release:build:cancel'),
      fixPlugins: (rs, names) => call('release:fixPlugins', rs, names),
      buildRunning: () => call('release:build:running'),
      onBuildLog: (cb) => b.on('release:build:log', cb),
      onBuildStage: (cb) => b.on('release:build:stage', cb),
      trailer: (project, o) => call('release:trailer', project, o),
      cancelTrailer: () => call('release:trailer:cancel'),
      trailerRunning: () => call('release:trailer:running'),
      trailerSounds: (project) => call('release:trailer:sounds', project),
      onTrailerProgress: (cb) => b.on('release:trailer:progress', cb)
    },
    jobs: () => call('jobs:list'),
    onNavigate: (cb) => b.on('nav:page', cb),
    closing: {
      on: (cb) => b.on('app:closing', cb),
      cancel: () => call('app:cancelClose')
    },
    onJobUpdate: (cb) => b.on('job:update', cb),
    ueDiscover: () => call('ue:discover'),
    ueStatus: () => call('ue:status'),
    ueReveal: (assetId) => call('ue:reveal', assetId),
    ueTidy: (apply) => call('ue:tidy', apply),
    ueCollections: () => call('ue:collections'),
    ueSearchable: () => call('ue:searchable'),
    ueAudit: () => call('ue:audit'),
    ueShow: (paths) => call('ue:show', paths),
    setupStatus: () => call('setup:status'),
    testClaude: () => call('test:claude'),
    testMeshy: () => call('test:meshy'),
    testComfy: (id, draft) => call('test:comfy', id, draft),
    openPath: (p) => call('shell:openPath', p),
    showItem: (p) => call('shell:showItem', p),
    pathForFile: (f) => b.pathForFile(f),
    dropFile: (f) => b.dropFile(f),
    brief: {
      create: (seed) => call('brief:create', seed),
      list: () => call('brief:list'),
      get: (id) => call('brief:get', id),
      send: (id, input) => call('brief:send', id, input),
      patch: (id, patch) => call('brief:patch', id, patch),
      remove: (id) => call('brief:delete', id),
      toAssets: (id) => call('brief:toAssets', id),
      onEvent: (cb) => b.on('brief:event', cb)
    },
    style: {
      import: (files) => call('style:import', files),
      analyze: (input) => call('style:analyze', input)
    },
    library: {
      thumbs: () => call('library:thumbs')
    },
    agent: {
      list: () => call('agent:list'),
      get: (id) => call('agent:get', id),
      create: (providerId) => call('agent:create', providerId),
      send: (id, input) => call('agent:send', id, input),
      approve: (id, toolId, ok) => call('agent:approve', id, toolId, ok),
      stop: (id) => call('agent:stop', id),
      remove: (id) => call('agent:delete', id),
      onEvent: (cb) => b.on('agent:event', cb),
      clis: (force) => call('agent:clis', force),
      trustState: (pipelineId, nodeId, params) => call('agent:trust:state', pipelineId, nodeId, params),
      trustGrant: (pipelineId, nodeId, params) => call('agent:trust:grant', pipelineId, nodeId, params),
      trustRevoke: (pipelineId, nodeId, params) => call('agent:trust:revoke', pipelineId, nodeId, params),
      skills: () => call('agent:skills'),
      onExternal: (cb) => b.on('agent:external', cb)
    },
    onProjectChanged: (cb) => b.on('project:changed', cb),
    llm: {
      test: (providerId) => call('llm:test', providerId),
      clis: () => call('llm:clis'),
      selectCli: (engine) => call('llm:selectCli', engine),
      cliLogin: (engine) => call('llm:cliLogin', engine),
      auto: () => call('llm:auto'),
      assignClaude: () => call('llm:assignClaude'),
      onAuto: (cb) => b.on('llm:auto', cb)
    },
    keys: {
      save: (name, value) => call('keys:save', name, value)
    },
    account: {
      state: () => call('account:state'),
      signUp: (input) => call('account:signUp', input),
      signIn: (email, password) => call('account:signIn', email, password),
      verify: (email, code, kind) => call('account:verify', email, code, kind),
      resend: (email) => call('account:resend', email),
      recover: (email) => call('account:recover', email),
      setPassword: (password) => call('account:setPassword', password),
      update: (patch) => call('account:update', patch),
      signOut: () => call('account:signOut'),
      remove: () => call('account:delete'),
      admin: () => call('account:admin'),
      adminInstalls: () => call('account:adminInstalls'),
      guest: () => call('account:guest'),
      survey: (answers) => call('account:survey', answers),
      setAnon: (on) => call('account:anon', on),
      nudged: () => call('account:nudged'),
      track: (page) => call('account:track', page),
      news: () => call('account:news'),
      onState: (cb) => b.on('account:state', cb)
    },
    remote: {
      state: () => call('remote:state'),
      setEnabled: (on) => call('remote:enable', on),
      devices: () => call('remote:devices'),
      jobs: () => call('remote:jobs'),
      send: (input) => call('remote:send', input),
      cancel: (id) => call('remote:cancel', id),
      onState: (cb) => b.on('remote:state', cb)
    },
    cloud: {
      state: () => call('cloud:state'),
      sync: () => call('cloud:sync'),
      list: () => call('cloud:list'),
      download: (id) => call('cloud:download', id),
      remove: (id) => call('cloud:delete', id),
      create: (name) => call('cloud:create', name),
      onState: (cb) => b.on('cloud:state', cb)
    },
    connect: {
      start: (service) => call('connect:start', service),
      cancel: () => call('connect:cancel'),
      tryClipboard: () => call('connect:tryClipboard'),
      onEvent: (cb) => b.on('connect:event', cb)
    },
    diag: {
      save: () => call('diag:save'),
      openLogs: () => call('diag:openLogs')
    },
    update: {
      state: () => call('update:state'),
      check: () => call('update:check'),
      download: () => call('update:download'),
      install: () => call('update:install'),
      onState: (cb) => b.on('update:state', cb)
    },
    mcp: {
      status: () => call('mcp:status'),
      test: (id) => call('mcp:test', id)
    },
    comfy: {
      status: () => call('comfy:status'),
      step: (step) => call('comfy:step', step),
      logs: () => call('comfy:logs'),
      open: (id) => call('comfy:open', id),
      servers: () => call('comfy:servers'),
      discover: () => call('comfy:discover'),
      wf: {
        import: (o) => call('comfy:wf:import', o),
        replace: (id, o) => call('comfy:wf:replace', id, o),
        update: (id, patch) => call('comfy:wf:update', id, patch),
        remove: (id) => call('comfy:wf:remove', id),
        duplicate: (id) => call('comfy:wf:duplicate', id),
        setDefault: (id) => call('comfy:wf:default', id),
        fit: (id) => call('comfy:wf:fit', id),
        show: (id) => call('comfy:wf:show', id)
      },
      onLog: (cb) => b.on('comfy:log', cb),
      pack: {
        status: () => call('comfy:pack:status'),
        download: (id) => call('comfy:pack:download', id),
        onProgress: (cb) => b.on('comfy:pack:progress', cb)
      }
    },
    backends: {
      status: () => call('backends:status'),
      add: (url) => call('backends:add', url),
      setRecipe: (id, json) => call('backends:recipe', id, json),
      install: (id) => call('backends:install', id),
      start: (id) => call('backends:start', id),
      stop: (id) => call('backends:stop', id),
      logs: (id) => call('backends:logs', id),
      remove: (id) => call('backends:remove', id),
      folder: (id) => call('backends:folder', id),
      open: (id) => call('backends:open', id),
      inspect: (url) => call('gradio:inspect', url),
      onLog: (cb) => b.on('backends:log', cb)
    },
    needs: {
      status: () => call('needs:status'),
      check: (q) => call('needs:check', q)
    },
    kimodo: {
      status: () => call('kimodo:status'),
      step: (step) => call('kimodo:step', step),
      logs: () => call('kimodo:logs'),
      precheck: () => call('kimodo:precheck'),
      install: () => call('kimodo:install'),
      suggest: (text, character) => call('kimodo:suggest', text, character),
      onLog: (cb) => b.on('kimodo:log', cb)
    },
    animsys: {
      list: (characterId) => call('animsys:list', characterId),
      create: (kind, characterId, name, style) => call('animsys:create', kind, characterId, name, style),
      save: (sys) => call('animsys:save', sys),
      remove: (id, withAssets) => call('animsys:delete', id, withAssets),
      states: (id) => call('animsys:states', id),
      plan: (id, request) => call('animsys:plan', id, request),
      produce: (id, opts) => call('animsys:produce', id, opts),
      stop: (id) => call('animsys:stop', id),
      build: (id) => call('animsys:build', id)
    },
    web: {
      me: () => call('web:me'),
      status: () => call('web:status'),
      setOwner: (name, password) => call('web:setOwner', name, password),
      invite: (role, hours, maxUses) => call('web:invite', role, hours, maxUses),
      revokeInvite: (token) => call('web:revokeInvite', token),
      removeUser: (id) => call('web:removeUser', id),
      setRole: (id, role) => call('web:setRole', id, role),
      headless: () => call('web:headless')
    }
  }
}
