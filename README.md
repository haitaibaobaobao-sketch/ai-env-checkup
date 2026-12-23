# AI 编程环境体检

一键检查本机 AI 编程环境有没有配好：哪项缺了、哪项不对、怎么补。

## 用法

1. 按 `Ctrl+Shift+P` 打开命令面板
2. 输入「AI 编程环境体检」，选择 **开始体检**
3. 看报告：✅ 通过 / ⚠️ 要注意 / ❌ 没装（带修复提示，命令可一键复制）
4. 改完点「重新体检」

## 检查项

- Node.js、npm、Python、Git 装没装、版本够不够
- Claude Code 命令行（`claude`）、Claude Code VS Code 扩展
- API 配置：ANTHROPIC_* 环境变量 / `~/.claude/settings.json`
- 网络：能不能连上 api.deepseek.com、api.anthropic.com；代理环境变量
- 界面语言：不是中文可以**一键变中文**

## 一键变中文

- 体检报告里点「一键变中文」按钮，或命令面板运行「AI 编程环境体检: 一键把界面变中文」
- 会安装微软官方中文语言包并写好 locale 设置，按提示重启 VS Code 后生效

## 作者

小猫Lolita日记 · 个人项目 · MIT 协议
