// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar: yapay zeka sağlayıcıları ve görev atamaları (ModelSettings), MCP sunucusu ve dış araçlar (McpSettings)
import { CardHead } from './overlay'
import { useEffect, useRef, useState } from 'react'
import type { LlmProvider, LlmRoles, McpServerConfig, McpServerStatus } from '../../../shared/types'
import { providerUsable, rolesInUse } from '../../../shared/llmReady'
import { useStore } from '../store'
import { Icon } from './icons'
import { Toggle } from './ui'

import { L } from '../../../shared/i18n'
const PRESETS: { label: string; p: Omit<LlmProvider, 'id'> }[] = [
  { label: L('Ollama (yerel)', 'Ollama (local)', 'Ollama（本地）'), p: { name: 'Ollama', kind: 'openai', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen3:14b', vision: false } },
  { label: L('LM Studio (yerel)', 'LM Studio (local)', 'LM Studio（本地）'), p: { name: 'LM Studio', kind: 'openai', baseUrl: 'http://127.0.0.1:1234/v1', model: 'local-model', vision: false } },
  { label: 'OpenRouter', p: { name: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-4-maverick', vision: true } },
  { label: L('OpenAI (görsel + ses)', 'OpenAI (image + audio)', 'OpenAI（图像 + 音频）'), p: { name: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: '', vision: true } },
  { label: L('Kokoro TTS (yerel ses)', 'Kokoro TTS (local speech)', 'Kokoro TTS（本地语音）'), p: { name: 'Kokoro', kind: 'openai', baseUrl: 'http://127.0.0.1:8880/v1', model: '', vision: false } },
  {
    label: L('LocalAI (yerel görsel + ses)', 'LocalAI (local image + audio)', 'LocalAI（本地图像 + 音频）'),
    p: { name: 'LocalAI', kind: 'openai', baseUrl: 'http://127.0.0.1:8080/v1', model: '', vision: false }
  },
  {
    label: L('OpenAI uyumlu (özel)', 'OpenAI-compatible (custom)', 'OpenAI 兼容（自定义）'),
    p: { name: L('Özel', 'Custom', '自定义'), kind: 'openai', baseUrl: 'http://127.0.0.1:8000/v1', model: '', vision: false }
  },
  {
    label: L('Anthropic uyumlu uç', 'Anthropic-compatible endpoint', 'Anthropic 兼容端点'),
    p: { name: L('Claude (özel uç)', 'Claude (custom endpoint)', 'Claude（自定义端点）'), kind: 'anthropic', baseUrl: '', model: 'claude-sonnet-5-5', vision: true }
  }
]

const MCP_PRESETS: { label: string; s: Omit<McpServerConfig, 'id'> }[] = [
  {
    label: 'Blender MCP',
    s: { name: 'Blender', transport: 'stdio', command: 'uvx', args: 'blender-mcp', env: '', url: '', headers: '', enabled: true, autoApprove: false }
  },
  {
    label: L('Dosya sistemi', 'File system', '文件系统'),
    s: {
      name: L('Dosyalar', 'Files', '文件'),
      transport: 'stdio',
      command: 'npx',
      args: '-y @modelcontextprotocol/server-filesystem C:/Projelerim/MyGame',
      env: '',
      url: '',
      headers: '',
      enabled: true,
      autoApprove: false
    }
  },
  {
    label: L('Özel (komut)', 'Custom (command)', '自定义（命令）'),
    s: { name: L('Araç', 'Tool', '工具'), transport: 'stdio', command: '', args: '', env: '', url: '', headers: '', enabled: true, autoApprove: false }
  },
  {
    label: L('Özel (HTTP)', 'Custom (HTTP)', '自定义（HTTP）'),
    s: { name: L('Sunucu', 'Server', '服务器'), transport: 'http', command: '', args: '', env: '', url: 'http://127.0.0.1:8000/mcp', headers: '', enabled: true, autoApprove: false }
  }
]

export const CLAUDE_MODELS = [
  { value: 'claude-opus-5-5', label: L('Claude Opus 5.5 (önerilen)', 'Claude Opus 5.5 (recommended)', 'Claude Opus 5.5（推荐）') },
  { value: 'claude-fable-5-1', label: L('Claude Fable 5.1 (en güçlü, pahalı)', 'Claude Fable 5.1 (most capable, expensive)', 'Claude Fable 5.1（能力最强、价格最高）') },
  { value: 'claude-sonnet-5-5', label: L('Claude Sonnet 5.5 (hızlı/ucuz)', 'Claude Sonnet 5.5 (fast/cheap)', 'Claude Sonnet 5.5（速度快、价格低）') },
  { value: 'claude-haiku-5-5', label: L('Claude Haiku 5.5 (en ucuz)', 'Claude Haiku 5.5 (cheapest)', 'Claude Haiku 5.5（价格最低）') }
]

const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`

function copy(text: string, toast: (t: string, k?: 'ok') => void) {
  navigator.clipboard.writeText(text).then(() => toast(L('Kopyalandı', 'Copied', '已复制'), 'ok'))
}

function useSettingsPatch() {
  const { settings, setSettings, toast } = useStore()
  const patch = async (p: Parameters<typeof window.forge.settings.set>[0]) => setSettings(await window.forge.settings.set(p))
  return { s: settings!, patch, toast }
}

/** Yapay zeka sağlayıcıları ve görev atamaları */
export function ModelSettings() {
  const { s, patch, toast } = useSettingsPatch()
  const { setSettings } = useStore()
  const [keys, setKeys] = useState<Record<string, string>>({})
  const [testing, setTesting] = useState('')
  const [claudeKey, setClaudeKey] = useState('')
  const [busy, setBusy] = useState('')
  const custom = s.llmProviders.filter((p) => !p.builtin)
  const use = rolesInUse(s)
  const allOnClaude = Object.values(s.llmRoles).every((id) => id === 'claude')

  const setProviders = (list: LlmProvider[]) => patch({ llmProviders: list })
  const editProvider = (id: string, ch: Partial<LlmProvider>) => setProviders(custom.map((p) => (p.id === id ? { ...p, ...ch } : p)))
  const setRole = (role: keyof LlmRoles, id: string) => patch({ llmRoles: { ...s.llmRoles, [role]: id } })

  // Sağlayıcı anahtarı alandan çıkınca kaydedilir. "Test"e basınca alan, tıklamadan hemen önce odağı bırakır: test, bu
  // kaydı bekler (önceden anahtar kaydedilmeden test edilip "anahtar yok" hatası veriyordu).
  const keysRef = useRef(keys)
  keysRef.current = keys
  const saving = useRef<Record<string, Promise<void>>>({})
  const flushKey = (id: string): Promise<void> => {
    if (id in saving.current) return saving.current[id]
    const v = keysRef.current[id]
    if (v === undefined) return Promise.resolve()
    const job = (async () => {
      try {
        await patch({ providerKeys: { [id]: v } })
        setKeys(({ [id]: _x, ...rest }) => rest)
        toast(v ? L('Anahtar kaydedildi', 'Key saved', '密钥已保存') : L('Anahtar silindi', 'Key removed', '密钥已删除'), 'ok')
      } finally {
        delete saving.current[id]
      }
    })()
    saving.current[id] = job
    return job
  }

  const test = async (id: string) => {
    setTesting(id)
    try {
      await flushKey(id)
      toast(L('Bağlantı tamam — ', 'Connection OK — ', '连接成功：') + (await window.forge.llm.test(id)), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setTesting('')
    }
  }

  const saveClaudeKey = async () => {
    setBusy('claudeKey')
    try {
      const r = await window.forge.keys.save('anthropic', claudeKey)
      setSettings(r.settings)
      setClaudeKey('')
      toast(r.message, r.warn ? 'info' : 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  const auto = async () => {
    setBusy('auto')
    try {
      const r = await window.forge.llm.auto()
      setSettings(r.settings)
      if (r.message) toast(r.message, 'ok')
      else
        toast(
          L(
            'Bağlı bir yapay zekâ bulunamadı. Claude API anahtarını yukarıya yapıştırın ya da aşağıdaki kartta Claude Code / Codex’e giriş yapın.',
            'No connected AI found. Paste a Claude API key above, or sign in to Claude Code / Codex in the card below.',
            '未找到已连接的 AI。请在上方粘贴 Claude API 密钥，或在下方卡片中登录 Claude Code / Codex。'
          ),
          'info'
        )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  const label = (p: LlmProvider) =>
    `${p.name} · ${p.model || (p.kind === 'cli' ? L('varsayılan model', 'default model', '默认模型') : '?')}${providerUsable(p, !!p.hasKey) ? '' : L(' · anahtar yok', ' · no key', ' · 无密钥')}`
  const roleOpts = s.llmProviders.map((p) => (
    <option key={p.id} value={p.id}>
      {label(p)}
    </option>
  ))
  // Atanan kullanılamıyorsa görevin gerçekte neyle çalıştığı
  const roleNote = (role: keyof LlmRoles) => {
    const u = use[role]
    if (!u.usable)
      return (
        <span className="small role-note" style={{ color: 'var(--warn, #fbbf24)' }}>
          {L('Bağlı bir yapay zekâ yok: anahtar girin ya da “Otomatik seç”e basın', 'No AI connected: enter a key or press “Pick automatically”', '未连接 AI：输入密钥或点击“自动选择”')}
        </span>
      )
    if (u.used.id !== u.assigned.id)
      return (
        <span className="small muted role-note">
          {L(
            `${u.assigned.name} kullanılamıyor; şu an ${u.used.name} çalışıyor`,
            `${u.assigned.name} is not usable; ${u.used.name} is running instead`,
            `${u.assigned.name} 不可用，当前改用 ${u.used.name}`
          )}
        </span>
      )
    return null
  }

  return (
    <section className="card llm-card">
      <CardHead
        title={L('Sağlayıcılar', 'Providers', '服务商')}
        desc={
          <>
            {L(
              'Claude varsayılandır. Yerel modeller (Ollama, LM Studio, vLLM) ya da başka API’ler (OpenRouter, OpenAI uyumlu her uç) eklenebilir ve görevlere ayrı ayrı atanabilir. Yerel modellerde araç kullanımı (tool calling) destekleyen bir model seçin — ör. Qwen3, Llama 3.3/4, Mistral Small 3. OpenAI uyumlu kayıtlar ayrıca hatlardaki ',
              'Claude is the default. Local models (Ollama, LM Studio, vLLM) or other APIs (OpenRouter, any OpenAI-compatible endpoint) can be added and assigned to tasks one by one. For local models, pick one that supports tool calling — e.g. Qwen3, Llama 3.3/4, Mistral Small 3. OpenAI-compatible entries are also used by the pipeline nodes ',
              '默认使用 Claude。你可以添加本地模型（Ollama、LM Studio、vLLM）或其他 API（OpenRouter、任意 OpenAI 兼容端点），并分别分配给各项任务。本地模型需选择支持工具调用（tool calling）的模型，例如 Qwen3、Llama 3.3/4、Mistral Small 3。OpenAI 兼容配置也会用于管线节点中的 '
            )}
            <b>{L('OpenAI Uyumlu Görsel', 'OpenAI-Compatible Image', 'OpenAI 兼容图像')}</b>
            {L(' ve ', ' and ', '和')}
            <b>{L('Ses Satırı (TTS)', 'Voice Line (TTS)', '语音台词（TTS）')}</b>{' '}
            {L('düğümlerinde kullanılır (görsel/ses modelinin adı düğümde seçilir); ', '(the image/audio model name is chosen on the node); the ', '（图像/音频模型名称在节点上选择）；')}
            <b>{L('HTTP İsteği', 'HTTP Request', 'HTTP 请求')}</b>
            {L(' düğümü de anahtarını buradan alabilir.', ' node can take its key from here too.', '节点也可从这里获取密钥。')}
          </>
        }
      />
      <div className="prov prov-claude">
        <b>Claude (Anthropic)</b>
        {s.hasKeys.anthropic ? (
          <span className="muted small">
            {L('Anthropic API · ✓ anahtar kayıtlı', 'Anthropic API · ✓ key saved', 'Anthropic API · ✓ 密钥已保存')}
            {!allOnClaude && (
              <>
                {' · '}
                <button
                  className="btn small ghost"
                  disabled={busy === 'useClaude'}
                  onClick={async () => {
                    setBusy('useClaude')
                    try {
                      setSettings(await window.forge.llm.assignClaude())
                      toast(L('Görevler Claude API’ye atandı', 'Tasks assigned to the Claude API', '任务已分配给 Claude API'), 'ok')
                    } finally {
                      setBusy('')
                    }
                  }}
                >
                  {L('Görevlerde kullan', 'Use for tasks', '用于任务')}
                </button>
              </>
            )}
          </span>
        ) : (
          <div className="row prov-key" style={{ gap: 6 }}>
            <input
              className="input"
              type="password"
              value={claudeKey}
              placeholder={L('API anahtarı (sk-ant-api…)', 'API key (sk-ant-api…)', 'API 密钥（sk-ant-api…）')}
              title={L(
                'Yapıştırın (Ctrl+V ya da sağ tık). Kaydetmeden önce Claude’a sorulur.',
                'Paste it (Ctrl+V or right-click). It is checked with Claude before saving.',
                '粘贴（Ctrl+V 或右键单击）。保存前会通过 Claude 验证。'
              )}
              onChange={(e) => setClaudeKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && claudeKey.trim() && void saveClaudeKey()}
            />
            <button className="btn small primary" disabled={!claudeKey.trim() || busy === 'claudeKey'} onClick={() => void saveClaudeKey()}>
              {busy === 'claudeKey' ? <span className="spinner" /> : L('Bağlan', 'Connect', '连接')}
            </button>
          </div>
        )}
        <select className="input" value={s.claudeModel} onChange={(e) => patch({ claudeModel: e.target.value })} title={L('Claude modeli', 'Claude model', 'Claude 模型')}>
          {CLAUDE_MODELS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <span className="chip ok" style={{ justifySelf: 'start' }}>
          {L('görsel ✓', 'image ✓', '图像 ✓')}
        </span>
        <button className="btn" disabled={testing === 'claude'} onClick={() => test('claude')}>
          {testing === 'claude' ? <span className="spinner" /> : 'Test'}
        </button>
      </div>
      {custom
        .filter((p) => p.kind === 'cli')
        .map((p) => (
          <div key={p.id} className="prov prov-cli">
            <b>{p.name}</b>
            <span className="muted small">{L('bu bilgisayardaki CLI · kendi girişi, anahtar gerekmez', 'CLI on this computer · its own sign-in, no key needed', '本机 CLI · 自带登录，无需密钥')}</span>
            <input
              className="input"
              value={p.model}
              placeholder={L('model (boş = CLI varsayılanı)', 'model (empty = CLI default)', '模型（留空 = CLI 默认）')}
              onChange={(e) => editProvider(p.id, { model: e.target.value })}
              title={L('Model adı ya da takma adı (ör. sonnet, opus, gpt-5)', 'Model name or alias (e.g. sonnet, opus, gpt-5)', '模型名称或别名（如 sonnet、opus、gpt-5）')}
            />
            <div className="row">
              <button className="btn" disabled={testing === p.id} onClick={() => test(p.id)}>
                {testing === p.id ? <span className="spinner" /> : 'Test'}
              </button>
              <button className="btn ghost" title={L('Sil', 'Delete', '删除')} onClick={() => setProviders(custom.filter((x) => x.id !== p.id))}>
                <Icon name="trash" size={14} />
              </button>
            </div>
          </div>
        ))}
      {custom
        .filter((p) => p.kind !== 'cli')
        .map((p) => (
          <div key={p.id} className="prov prov-custom">
            <input className="input" value={p.name} onChange={(e) => editProvider(p.id, { name: e.target.value })} title={L('Ad', 'Name', '名称')} />
            <input
              className="input"
              value={p.baseUrl}
              placeholder={p.kind === 'anthropic' ? L('boş = api.anthropic.com', 'empty = api.anthropic.com', '留空 = api.anthropic.com') : 'http://127.0.0.1:11434/v1'}
              onChange={(e) => editProvider(p.id, { baseUrl: e.target.value })}
              title={L('Adres', 'Address', '地址')}
            />
            <input
              className="input"
              value={p.model}
              placeholder={L('model adı', 'model name', '模型名称')}
              onChange={(e) => editProvider(p.id, { model: e.target.value })}
              title={L('Model', 'Model', '模型')}
            />
            <div className="row">
              <input
                className="input"
                type="password"
                placeholder={p.hasKey ? L('•••• kayıtlı', '•••• saved', '•••• 已保存') : L('anahtar (ops.)', 'key (opt.)', '密钥（可选）')}
                title={L(
                  'Yapıştırın (Ctrl+V ya da sağ tık); alandan çıkınca ya da Enter’la kaydedilir',
                  'Paste it (Ctrl+V or right-click); saved when you leave the field or press Enter',
                  '粘贴（Ctrl+V 或右键单击）；离开输入框或按 Enter 时保存'
                )}
                value={keys[p.id] ?? ''}
                onChange={(e) => setKeys({ ...keys, [p.id]: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && void flushKey(p.id)}
                onBlur={() => void flushKey(p.id).catch((e: Error) => toast(e.message, 'error'))}
              />
            </div>
            <div className="row">
              <button className="btn" disabled={testing === p.id} onClick={() => test(p.id)}>
                {testing === p.id ? <span className="spinner" /> : 'Test'}
              </button>
              <button className="btn ghost" title={L('Sil', 'Delete', '删除')} onClick={() => setProviders(custom.filter((x) => x.id !== p.id))}>
                <Icon name="trash" size={14} />
              </button>
            </div>
            <div className="row small muted" style={{ gridColumn: '1 / -1' }}>
              <select className="input" style={{ width: 200, height: 30, padding: '0 8px' }} value={p.kind} onChange={(e) => editProvider(p.id, { kind: e.target.value as LlmProvider['kind'] })}>
                <option value="openai">{L('OpenAI uyumlu API', 'OpenAI-compatible API', 'OpenAI 兼容 API')}</option>
                <option value="anthropic">{L('Anthropic uyumlu API', 'Anthropic-compatible API', 'Anthropic 兼容 API')}</option>
              </select>
              <Toggle value={p.vision} onChange={(v) => editProvider(p.id, { vision: v })} label={L('Görsel girdi destekliyor', 'Supports image input', '支持图像输入')} />
            </div>
          </div>
        ))}
      <div className="presets">
        {PRESETS.map((x) => (
          <button key={x.label} className="btn" onClick={() => setProviders([...custom, { ...x.p, id: rid('llm') }])}>
            <Icon name="plus" size={13} /> {x.label}
          </button>
        ))}
      </div>

      <div className="row" style={{ marginTop: 10 }}>
        <h3 style={{ margin: 0, flex: 1 }}>{L('Görev atamaları', 'Task assignments', '任务分配')}</h3>
        <button
          className="btn small"
          disabled={busy === 'auto'}
          title={L(
            'En iyi bağlantıyı seçer ve üç görevi ona atar: Claude API anahtarı varsa o, yoksa bu bilgisayarda giriş yapılmış Claude Code, o da yoksa Codex',
            'Picks the best connection and assigns all three tasks to it: the Claude API key if there is one, otherwise Claude Code signed in on this computer, otherwise Codex',
            '选择最佳连接，并把全部三项任务分配给它：优先使用 Claude API 密钥；没有则使用本机已登录的 Claude Code；都没有时改用 Codex'
          )}
          onClick={() => void auto()}
        >
          {busy === 'auto' ? <span className="spinner" /> : <Icon name="wand" size={13} />} {L('Otomatik seç', 'Pick automatically', '自动选择')}
        </button>
      </div>
      <div className="kv2 llm-roles">
        <span>{L('Yapımcı asistanı', 'Producer assistant', '制作人助手')}</span>
        <select className="input" value={s.llmRoles.assistant} onChange={(e) => setRole('assistant', e.target.value)}>
          {roleOpts}
        </select>
        {roleNote('assistant')}
        <span>{L('Prompt motoru · Proje Kitabı · hareket', 'Prompt engine · Project Bible · motion', '提示词引擎 · 项目设定集 · 动作')}</span>
        <select className="input" value={s.llmRoles.prompts} onChange={(e) => setRole('prompts', e.target.value)}>
          {roleOpts}
        </select>
        {roleNote('prompts')}
        <span>{L('Görsel kalite kontrol', 'Visual quality check', '视觉质量检查')}</span>
        <select className="input" value={s.llmRoles.vision} onChange={(e) => setRole('vision', e.target.value)}>
          {s.llmProviders
            .filter((p) => p.vision)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {label(p)}
              </option>
            ))}
        </select>
        {roleNote('vision')}
        <span>{L('Web araması (Claude)', 'Web search (Claude)', '网络搜索（Claude）')}</span>
        <Toggle value={s.webSearch} onChange={(v) => patch({ webSearch: v })} label={L('Referans ve teknik araştırma için', 'For reference and technical research', '用于参考资料和技术研究')} />
      </div>
      <p className="dim small" style={{ marginTop: 8 }}>
        {L(
          'Brief sohbeti prompt motorunun sağlayıcısıyla çalışır: bu bilgisayardaki Claude Code / Codex ya da Claude API.',
          'The brief chat runs on the prompt engine’s provider: Claude Code / Codex on this computer, or the Claude API.',
          '需求简报对话使用提示词引擎的服务商：本机的 Claude Code / Codex，或 Claude API。'
        )}
      </p>
    </section>
  )
}

/** AssetForge MCP sunucusu (dışarı açma) ve dış MCP araç sunucuları */
export function McpSettings() {
  const { s, patch, toast } = useSettingsPatch()
  const [mcp, setMcp] = useState<{ servers: McpServerStatus[]; expose: { running: boolean; url: string } } | null>(null)
  const [testing, setTesting] = useState('')

  const refreshMcp = () => window.forge.mcp.status().then(setMcp, () => undefined)
  useEffect(() => {
    refreshMcp()
  }, [])

  const setServers = (list: McpServerConfig[]) => patch({ mcpServers: list })
  const editServer = (id: string, ch: Partial<McpServerConfig>) => setServers(s.mcpServers.map((x) => (x.id === id ? { ...x, ...ch } : x)))

  const url = `http://127.0.0.1:${s.mcpExpose.port}/mcp`
  const ccCmd = `claude mcp add --transport http assetforge ${url} --header "Authorization: Bearer ${s.mcpExpose.token}"`
  const desktop = JSON.stringify({ mcpServers: { assetforge: { command: 'npx', args: ['-y', 'mcp-remote', `${url}?token=${s.mcpExpose.token}`] } } }, null, 2)

  return (
    <>
      <section className="card">
        <CardHead
          title={L('Claude’u bağla — AssetForge MCP sunucusu', 'Connect Claude — AssetForge MCP server', '将 Claude 连接到造物工坊 MCP 服务器')}
          desc={L(
            'AssetForge kendi araçlarını (asset oluşturma, üretim başlatma, sonuçları görme, animasyon, Unreal Python) MCP üzerinden dışarı açar. Claude Code ya da Claude Desktop bağlanınca projeni sohbetten yönetebilir. Yalnızca bu bilgisayardan (127.0.0.1) ve aşağıdaki gizli anahtarla erişilir.',
            'AssetForge exposes its own tools (creating assets, starting generation, viewing results, animation, Unreal Python) over MCP. Once Claude Code or Claude Desktop connects, it can manage your project from chat. Only reachable from this computer (127.0.0.1) and with the secret key below.',
            '造物工坊通过 MCP 开放自身工具（创建资产、启动生成、查看结果、动画、Unreal Python）。接入 Claude Code 或 Claude Desktop 后，即可通过对话管理项目。仅可从本机（127.0.0.1）并使用下方密钥访问。'
          )}
        />
        <div className="row wrap" style={{ marginBottom: 8 }}>
          <Toggle value={s.mcpExpose.enabled} onChange={(v) => patch({ mcpExpose: { ...s.mcpExpose, enabled: v } }).then(refreshMcp)} label={L('Sunucu açık', 'Server on', '服务器已开启')} />
          <span className="dim small">{L('Port', 'Port', '端口')}</span>
          <input
            className="input"
            type="number"
            style={{ width: 90 }}
            value={s.mcpExpose.port}
            onChange={(e) => patch({ mcpExpose: { ...s.mcpExpose, port: Number(e.target.value) || 9560 } }).then(refreshMcp)}
          />
          <span className={`chip ${mcp?.expose.running ? 'ok' : ''}`}>{mcp?.expose.running ? L(`çalışıyor · ${url}`, `running · ${url}`, `运行中 · ${url}`) : L('kapalı', 'off', '已关闭')}</span>
          <span className="spacer" />
          <button
            className="btn ghost"
            onClick={() => {
              const t = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('')
              patch({ mcpExpose: { ...s.mcpExpose, token: t } }).then(refreshMcp)
            }}
          >
            <Icon name="refresh" size={13} /> {L('Anahtarı yenile', 'Regenerate key', '重新生成密钥')}
          </button>
        </div>
        <div className="dim small">{L('Claude Code (terminalde bir kez çalıştır):', 'Claude Code (run once in a terminal):', 'Claude Code（在终端中运行一次）：')}</div>
        <div className="row" style={{ alignItems: 'stretch' }}>
          <div className="codebox" style={{ flex: 1 }}>
            {ccCmd}
          </div>
          <button className="btn" onClick={() => copy(ccCmd, toast)}>
            {L('Kopyala', 'Copy', '复制')}
          </button>
        </div>
        <div className="dim small">Claude Desktop (claude_desktop_config.json):</div>
        <div className="row" style={{ alignItems: 'stretch' }}>
          <div className="codebox" style={{ flex: 1 }}>
            {desktop}
          </div>
          <button className="btn" onClick={() => copy(desktop, toast)}>
            {L('Kopyala', 'Copy', '复制')}
          </button>
        </div>
      </section>

      <section className="card">
        <CardHead
          title={L('Dış araç sunucuları (MCP)', 'External tool servers (MCP)', '外部工具服务器（MCP）')}
          desc={L(
            'Blender MCP, Unreal MCP, dosya sistemi, arama gibi MCP sunucularını ekle; araçları Yapımcı’ya katılır. “Onaysız çalıştır” kapalıyken her çağrı için onay istenir.',
            'Add MCP servers such as Blender MCP, Unreal MCP, file system or search; their tools join the Producer. While “Run without approval” is off, every call asks for approval.',
            '添加 Blender MCP、Unreal MCP、文件系统或搜索等 MCP 服务器；它们的工具会加入制作人助手。关闭“无需批准运行”时，每次调用都会先请求批准。'
          )}
        />
        {s.mcpServers.map((x) => {
          const st = mcp?.servers.find((y) => y.id === x.id)
          return (
            <div key={x.id} className="mcp-row">
              <div className="row" style={{ marginBottom: 8 }}>
                <input className="input" style={{ width: 160 }} value={x.name} onChange={(e) => editServer(x.id, { name: e.target.value })} />
                <select className="input" style={{ width: 120 }} value={x.transport} onChange={(e) => editServer(x.id, { transport: e.target.value as 'stdio' | 'http' })}>
                  <option value="stdio">{L('Komut', 'Command', '命令')}</option>
                  <option value="http">HTTP</option>
                </select>
                {x.transport === 'stdio' ? (
                  <>
                    <input className="input" style={{ width: 110 }} placeholder={L('komut', 'command', '命令')} value={x.command} onChange={(e) => editServer(x.id, { command: e.target.value })} />
                    <input className="input" style={{ flex: 1 }} placeholder={L('argümanlar', 'arguments', '参数')} value={x.args} onChange={(e) => editServer(x.id, { args: e.target.value })} />
                  </>
                ) : (
                  <input className="input" style={{ flex: 1 }} placeholder="https://…/mcp" value={x.url} onChange={(e) => editServer(x.id, { url: e.target.value })} />
                )}
              </div>
              <div className="row">
                <Toggle value={x.enabled} onChange={(v) => editServer(x.id, { enabled: v })} label={L('Etkin', 'Enabled', '已启用')} />
                <Toggle value={x.autoApprove} onChange={(v) => editServer(x.id, { autoApprove: v })} label={L('Onaysız çalıştır', 'Run without approval', '无需批准运行')} />
                <span className="spacer" />
                {st?.connected && <span className="chip ok">{L(`${st.tools.length} araç`, `${st.tools.length} tools`, `${st.tools.length} 个工具`)}</span>}
                {st?.error && (
                  <span className="chip pink ellipsis" style={{ maxWidth: 280 }} title={st.error}>
                    {st.error}
                  </span>
                )}
                <button
                  className="btn"
                  disabled={testing === x.id}
                  onClick={async () => {
                    setTesting(x.id)
                    const r = await window.forge.mcp.test(x.id)
                    setTesting('')
                    await refreshMcp()
                    if (r.connected) toast(`${x.name}: ${r.tools.length} ${L('araç', 'tools', '个工具')} — ${r.tools.slice(0, 6).join(', ')}`, 'ok')
                    else toast(`${x.name}: ${r.error}`, 'error')
                  }}
                >
                  {testing === x.id ? <span className="spinner" /> : L('Bağlan / test', 'Connect / test', '连接 / 测试')}
                </button>
                <button
                  className="btn ghost"
                  title={L('Sunucuyu sil', 'Delete the server', '删除服务器')}
                  aria-label={L('Sunucuyu sil', 'Delete the server', '删除服务器')}
                  onClick={() => setServers(s.mcpServers.filter((y) => y.id !== x.id))}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
              <details style={{ marginTop: 6 }}>
                <summary className="dim small" style={{ cursor: 'pointer' }}>
                  {x.transport === 'stdio' ? L('Ortam değişkenleri', 'Environment variables', '环境变量') : L('Başlıklar', 'Headers', '请求头')}
                </summary>
                <textarea
                  className="input"
                  rows={3}
                  style={{ width: '100%', marginTop: 6, fontFamily: 'Cascadia Mono, Consolas, monospace', fontSize: 12 }}
                  placeholder={x.transport === 'stdio' ? 'API_KEY=…' : 'Authorization: Bearer …'}
                  value={x.transport === 'stdio' ? x.env : x.headers}
                  onChange={(e) => editServer(x.id, x.transport === 'stdio' ? { env: e.target.value } : { headers: e.target.value })}
                />
              </details>
            </div>
          )
        })}
        <div className="presets">
          {MCP_PRESETS.map((x) => (
            <button key={x.label} className="btn" onClick={() => setServers([...s.mcpServers, { ...x.s, id: rid('mcp') }])}>
              <Icon name="plus" size={13} /> {x.label}
            </button>
          ))}
        </div>
      </section>
    </>
  )
}
