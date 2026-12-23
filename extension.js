// AI 编程环境体检 - VS Code 扩展
// 作者：小猫Lolita日记
// 一键检查本机 AI 编程环境：Node / Python / Git / Claude Code / API Key / 网络 / 界面语言

const vscode = require('vscode');
const cp = require('child_process');
const os = require('os');
const fs = require('fs');
const path = require('path');
const net = require('net');

// ---------- 基础工具 ----------

function run(cmd, ms = 5000) {
  return new Promise((resolve) => {
    cp.exec(cmd, { timeout: ms, windowsHide: true, encoding: 'utf8' }, (err, stdout, stderr) => {
      const out = ((stdout || '') + (stderr || '')).trim();
      resolve({ ok: !err, out: out.slice(0, 300) });
    });
  });
}

function tcpPing(host, port = 443, ms = 2500) {
  return new Promise((resolve) => {
    const sock = net.connect({ host, port });
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch (e) {}
      resolve(ok);
    };
    sock.setTimeout(ms, () => finish(false));
    sock.on('connect', () => finish(true));
    sock.on('error', () => finish(false));
  });
}

function maskSecret(v) {
  if (!v) return '';
  if (v.length <= 8) return '****';
  return v.slice(0, 4) + '...' + v.slice(-4);
}

// ---------- 体检项目 ----------

async function collect() {
  const items = [];

  // 1. Node.js
  {
    const r = await run('node -v');
    const m = r.out.match(/v(\d+)\./);
    if (r.ok && m) {
      const major = parseInt(m[1], 10);
      if (major < 18) {
        items.push({ name: 'Node.js', status: 'warn', detail: r.out, tip: '版本低于 18，一些 AI 工具会跑不起来。去 https://nodejs.org 下载 LTS 版装上。' });
      } else {
        items.push({ name: 'Node.js', status: 'ok', detail: r.out });
      }
    } else {
      items.push({ name: 'Node.js', status: 'fail', detail: '没装', tip: '去 https://nodejs.org 下载 LTS 版，装完重新打开 VS Code。' });
    }
  }

  // 2. npm
  {
    const r = await run('npm -v');
    if (r.ok && r.out) items.push({ name: 'npm', status: 'ok', detail: 'v' + r.out.split('\n')[0].trim() });
    else items.push({ name: 'npm', status: 'fail', detail: '没装', tip: 'npm 一般跟 Node.js 一起装。重装 Node.js 即可。' });
  }

  // 3. Python
  {
    let r = await run('python --version');
    if (!r.ok || /not found|不是内部或外部命令/i.test(r.out)) {
      r = await run('py --version');
    }
    if (r.ok && /Python/i.test(r.out)) {
      items.push({ name: 'Python', status: 'ok', detail: r.out.split('\n')[0].trim() });
    } else {
      items.push({ name: 'Python', status: 'fail', detail: '没装', tip: '去 https://www.python.org/downloads/ 下载；安装时勾上「Add python.exe to PATH」。' });
    }
  }

  // 4. Git
  {
    const r = await run('git --version');
    if (r.ok && /git version/i.test(r.out)) items.push({ name: 'Git', status: 'ok', detail: r.out.split('\n')[0].trim() });
    else items.push({ name: 'Git', status: 'fail', detail: '没装', tip: '去 https://git-scm.com/downloads 下载安装。' });
  }

  // 5. Claude Code CLI
  {
    const r = await run('claude --version');
    if (r.ok && r.out) items.push({ name: 'Claude Code 命令行', status: 'ok', detail: r.out.split('\n')[0].trim() });
    else items.push({
      name: 'Claude Code 命令行', status: 'warn', detail: '没装（或不在 PATH 里）',
      tip: '在终端运行下面这条命令安装：', cmd: 'npm install -g @anthropic-ai/claude-code'
    });
  }

  // 6. Claude Code 扩展
  {
    const ext = vscode.extensions.getExtension('anthropic.claude-code')
      || vscode.extensions.all.find((e) => e.id.toLowerCase().includes('claude'));
    if (ext) {
      items.push({ name: 'Claude Code 扩展', status: 'ok', detail: ext.id + ' ' + ((ext.packageJSON && ext.packageJSON.version) || '') });
    } else {
      items.push({
        name: 'Claude Code 扩展', status: 'warn', detail: '没装',
        tip: '在 VS Code 扩展商店搜 Claude Code 安装，或在终端运行：',
        cmd: 'code --install-extension anthropic.claude-code'
      });
    }
  }

  // 7. API 配置（环境变量 / ~/.claude/settings.json）
  {
    const keys = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL'];
    const found = [];
    for (const k of keys) {
      if (process.env[k]) {
        found.push(k + ' = ' + (/KEY|TOKEN/.test(k) ? maskSecret(process.env[k]) : process.env[k]));
      }
    }
    let settingsEnv = null;
    try {
      const p = path.join(os.homedir(), '.claude', 'settings.json');
      if (fs.existsSync(p)) {
        const j = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (j && j.env && Object.keys(j.env).length) settingsEnv = true;
      }
    } catch (e) {}

    if (found.length || settingsEnv) {
      const parts = found.slice();
      if (settingsEnv) parts.push('~/.claude/settings.json 里也有 env 配置');
      items.push({ name: 'API 配置', status: 'ok', detail: parts.join('；') });
    } else {
      items.push({
        name: 'API 配置', status: 'warn', detail: '没有找到 ANTHROPIC_* 环境变量，也没有 ~/.claude/settings.json 的 env 配置',
        tip: '还没配 API Key 的话：按你用的服务商设环境变量（ANTHROPIC_API_KEY、ANTHROPIC_BASE_URL 等），或者写进 ~/.claude/settings.json 的 env 里。'
      });
    }
  }

  // 8. 网络
  {
    const hosts = ['api.deepseek.com', 'api.anthropic.com'];
    const res = await Promise.all(hosts.map((h) => tcpPing(h, 443)));
    hosts.forEach((h, i) => {
      if (res[i]) {
        items.push({ name: '网络：' + h, status: 'ok', detail: '能连上' });
      } else if (h.includes('anthropic')) {
        items.push({ name: '网络：' + h, status: 'warn', detail: '连不上（超时）', tip: '国内直连 api.anthropic.com 通常不通，需要走代理。' });
      } else {
        items.push({ name: '网络：' + h, status: 'fail', detail: '连不上（超时）', tip: '连不上 deepseek，检查一下网络。' });
      }
    });

    const px = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy || process.env.http_proxy;
    if (px) items.push({ name: '代理', status: 'ok', detail: '检测到代理：' + px });
  }

  // 9. 界面语言
  {
    const lang = (vscode.env.language || '').toLowerCase();
    if (lang.startsWith('zh')) {
      items.push({ name: '界面语言', status: 'ok', detail: '中文（' + lang + '）' });
    } else {
      items.push({
        name: '界面语言', status: 'warn',
        detail: '现在是 ' + (lang || 'en') + '，不是中文',
        tip: '点下面的「一键变中文」，装微软官方中文语言包并设为中文，重启后生效。',
        action: 'chinese'
      });
    }
  }

  return { items, when: new Date().toLocaleString('zh-CN') };
}

// ---------- 页面 ----------

function renderHtml(res) {
  const { items, when } = res;
  const pass = items.filter((i) => i.status === 'ok').length;
  const fail = items.length - pass;
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);

  const rows = items.map((it) => {
    const icon = it.status === 'ok' ? '✅' : it.status === 'fail' ? '❌' : '⚠️';
    const detail = it.detail ? `<div class="detail">${esc(it.detail)}</div>` : '';
    const tip = it.tip ? `<div class="tip">${esc(it.tip)}</div>` : '';
    const cmd = it.cmd ? `<div class="cmdrow"><code>${esc(it.cmd)}</code><button class="mini" data-copy="${esc(it.cmd)}">复制</button></div>` : '';
    const act = it.action === 'chinese' ? `<div class="cmdrow"><button class="mini primary" id="fix-chinese">一键变中文</button></div>` : '';
    return `<div class="item ${it.status}"><div class="row"><span class="ico">${icon}</span><span class="name">${esc(it.name)}</span></div>${detail}${tip}${cmd}${act}</div>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 16px 24px; line-height: 1.6; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .sub { opacity: .7; margin-bottom: 12px; }
  .summary { padding: 10px 14px; border-radius: 8px; margin: 12px 0 18px; background: var(--vscode-editorWidget-background); }
  .item { border: 1px solid var(--vscode-panel-border, #8884); border-radius: 8px; padding: 10px 14px; margin-bottom: 10px; }
  .item.ok { border-left: 4px solid #2ea043; }
  .item.fail { border-left: 4px solid #f85149; }
  .item.warn { border-left: 4px solid #d29922; }
  .row { display: flex; align-items: center; gap: 8px; }
  .ico { font-size: 16px; }
  .name { font-weight: 600; font-size: 15px; }
  .detail { opacity: .85; margin-top: 2px; word-break: break-all; }
  .tip { margin-top: 4px; }
  .cmdrow { display: flex; align-items: center; gap: 8px; margin-top: 6px; flex-wrap: wrap; }
  code { background: var(--vscode-textCodeBlock-background, #8882); padding: 2px 6px; border-radius: 4px; }
  button.mini { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; border-radius: 4px; padding: 4px 10px; cursor: pointer; }
  button.mini:hover { background: var(--vscode-button-hoverBackground); }
  button.primary { font-weight: 600; }
  #rerun { margin-top: 6px; }
</style>
</head>
<body>
  <h1>AI 编程环境体检</h1>
  <div class="sub">VS Code ${esc(vscode.version)} · ${esc(when)}</div>
  <div class="summary">共 ${items.length} 项：<b>通过 ${pass} 项</b>${fail ? `，<b>有问题 ${fail} 项</b>（看下面标红/标黄的）` : '，全部正常'}</div>
  ${rows}
  <button class="mini" id="rerun">重新体检</button>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.querySelectorAll('[data-copy]').forEach(function (b) {
      b.addEventListener('click', function () {
        vscode.postMessage({ type: 'copy', text: b.getAttribute('data-copy') });
      });
    });
    var f = document.getElementById('fix-chinese');
    if (f) f.addEventListener('click', function () { vscode.postMessage({ type: 'chinese' }); });
    document.getElementById('rerun').addEventListener('click', function () { vscode.postMessage({ type: 'rerun' }); });
  </script>
</body>
</html>`;
}

// ---------- 一键中文 ----------

function setLocaleInArgv() {
  const argvPath = path.join(os.homedir(), '.vscode', 'argv.json');
  let txt = '';
  try { txt = fs.readFileSync(argvPath, 'utf8'); } catch (e) {}
  if (!txt.trim()) {
    fs.mkdirSync(path.dirname(argvPath), { recursive: true });
    fs.writeFileSync(argvPath, '{\n\t"locale": "zh-cn"\n}\n', 'utf8');
    return;
  }
  if (/"locale"\s*:\s*"[^"]*"/.test(txt)) {
    txt = txt.replace(/"locale"\s*:\s*"[^"]*"/, '"locale": "zh-cn"');
  } else {
    const idx = txt.lastIndexOf('}');
    if (idx < 0) return;
    const before = txt.slice(0, idx).replace(/\s+$/, '');
    const needsComma = !/\{\s*$/.test(before);
    txt = before + (needsComma ? ',' : '') + '\n\t"locale": "zh-cn"\n' + txt.slice(idx);
  }
  fs.writeFileSync(argvPath, txt, 'utf8');
}

async function enableChinese() {
  const extId = 'MS-CEINTL.vscode-language-pack-zh-hans';
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: '正在安装中文语言包…' },
      async () => {
        await vscode.commands.executeCommand('workbench.extensions.installExtension', extId);
      }
    );
  } catch (e) {
    vscode.window.showErrorMessage('装中文语言包失败：' + (e && e.message ? e.message : e));
    return;
  }
  try { setLocaleInArgv(); } catch (e) {}
  const pick = await vscode.window.showInformationMessage('中文语言包装好了。重启 VS Code 后界面变中文。', '立即重启');
  if (pick === '立即重启') {
    await vscode.commands.executeCommand('workbench.action.reloadWindow');
  }
}

// ---------- 入口 ----------

function activate(context) {
  let panel = null;

  const show = async () => {
    if (!panel) {
      panel = vscode.window.createWebviewPanel(
        'aiEnvCheckup', 'AI 编程环境体检', vscode.ViewColumn.Active,
        { enableScripts: true, retainContextWhenHidden: true }
      );
      panel.onDidDispose(() => { panel = null; });
      panel.webview.onDidReceiveMessage(async (msg) => {
        if (msg.type === 'copy') {
          await vscode.env.clipboard.writeText(msg.text);
          vscode.window.showInformationMessage('已复制：' + msg.text);
        } else if (msg.type === 'chinese') {
          await enableChinese();
        } else if (msg.type === 'rerun' && panel) {
          const r = await collect();
          panel.webview.html = renderHtml(r);
        }
      });
    }
    panel.webview.html = '<html><body style="font-family:sans-serif;padding:20px">正在体检…</body></html>';
    panel.reveal();
    const result = await collect();
    panel.webview.html = renderHtml(result);
  };

  context.subscriptions.push(vscode.commands.registerCommand('aiEnvCheckup.run', show));
  context.subscriptions.push(vscode.commands.registerCommand('aiEnvCheckup.chinese', enableChinese));
}

module.exports = { activate, _collect: collect, _renderHtml: renderHtml };
