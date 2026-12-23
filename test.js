// 本地自测：不启动 VS Code，用假的 vscode 模块跑一遍 collect()
const Module = require('module');
const orig = Module._load;
const mock = {
  version: '1.105.0',
  env: { language: 'en' },
  extensions: { getExtension: () => null, all: [] },
  window: {},
  commands: { registerCommand: () => ({ dispose() {} }) },
  workspace: {},
  languages: {}
};
Module._load = function (request) {
  if (request === 'vscode') return mock;
  return orig.apply(this, arguments);
};
const ext = require('./extension.js');
ext._collect().then((r) => {
  console.log('when:', r.when);
  r.items.forEach((i) => {
    console.log('[' + i.status + ']', i.name, '-', i.detail, i.tip ? '| ' + i.tip : '', i.cmd ? '| CMD: ' + i.cmd : '');
  });
  const html = ext._renderHtml(r);
  require('fs').writeFileSync(require('path').join(__dirname, '_test_report.html'), html);
  console.log('HTML length:', html.length);
});
