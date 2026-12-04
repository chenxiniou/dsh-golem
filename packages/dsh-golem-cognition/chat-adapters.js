// 对外聊天适配器目录。
// 这里只描述“有哪些通道、适合什么模式”，具体发送/读取仍由对应器官执行。
export const CHAT_ADAPTERS = [
  {
    id: 'doubao-cdp',
    platform: 'doubao',
    label: '豆包 CDP',
    modes: ['background', 'foreground', 'assist'],
    requires: ['cdp:9333'],
    focus: false,
    priority: 100,
    read: 'eye',
    send: 'hand',
    available: true,
  },
  {
    id: 'doubao-api',
    platform: 'doubao',
    label: '豆包 API',
    modes: ['background', 'foreground', 'assist'],
    requires: ['DOUBAO_API_KEY'],
    focus: false,
    priority: 80,
    read: 'api',
    send: 'api',
    available: true,
  },
  {
    id: 'qq-mcp',
    platform: 'qq',
    label: 'QQ MCP',
    modes: ['background', 'foreground', 'assist'],
    requires: ['snowluma'],
    focus: false,
    priority: 100,
    read: 'eye',
    send: 'hand',
    available: true,
  },
  {
    id: 'desktop-ui',
    platform: 'desktop',
    label: '桌面 UI',
    modes: ['foreground', 'assist'],
    requires: ['uia', 'ocr'],
    focus: true,
    priority: 20,
    read: 'eye',
    send: 'hand',
    available: true,
    note: '实验：UI Automation 输入框定位，前台模式可用',
  },
]

export function chatAdapterCatalog() {
  return CHAT_ADAPTERS.map((adapter) => ({ ...adapter, modes: [...adapter.modes], requires: [...adapter.requires] }))
}

export function chatAdaptersFor(platform, mode = 'background') {
  return CHAT_ADAPTERS
    .filter((adapter) => adapter.platform === platform || adapter.platform === 'desktop')
    .filter((adapter) => adapter.modes.includes(mode))
    .sort((a, b) => b.priority - a.priority)
}
