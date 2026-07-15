---
created: 2026-07-15
tags: [obsidian, mcp, setup]
---

# Obsidian + Claude Code MCP連携 セットアップ記録

## 実施した内容

1. **Obsidian本体のインストール**
   - `winget install --id Obsidian.Obsidian` で導入
   - インストール先: `C:\Users\井口修志\AppData\Local\Programs\Obsidian\Obsidian.exe`

2. **Vaultの新規作成**
   - パス: `C:\Users\井口修志\Documents\Obsidian Vault`

3. **Local REST APIプラグインの導入**
   - GitHubリリース (coddingtonbear/obsidian-local-rest-api v4.1.7) から `main.js` / `manifest.json` / `styles.css` を取得し、
     `.obsidian/plugins/obsidian-local-rest-api/` に配置
   - `.obsidian/community-plugins.json` に登録して有効化
   - Obsidian上で「制限モードの解除」を手動で実施(セキュリティ上、ここのみ自動化不可)
   - プラグインがHTTPSサーバー (`https://127.0.0.1:27124`) とAPIキーを自動生成

4. **Claude CodeへMCPサーバーを登録**
   - パッケージ: `obsidian-mcp-server` (npm, cyanheads製)
   - 登録コマンド: `claude mcp add obsidian-mcp-server --env ... -- npx -y obsidian-mcp-server@latest`
   - 環境変数:
     - `OBSIDIAN_BASE_URL=https://127.0.0.1:27124`
     - `OBSIDIAN_VERIFY_SSL=false` (自己署名証明書のため)
     - `OBSIDIAN_API_KEY=`(Local REST APIプラグインが生成したキー)
   - `claude mcp list` で `✔ Connected` を確認済み

## 使えるようになったツール(セッション再起動後)

`obsidian_get_note`, `obsidian_list_notes`, `obsidian_search_notes`, `obsidian_write_note`,
`obsidian_append_to_note`, `obsidian_patch_note`, `obsidian_manage_frontmatter`,
`obsidian_manage_tags`, `obsidian_delete_note`, `obsidian_list_commands` など14ツール

## 補足・注意点

- 「制限モードの解除」トグルはVault内の設定ファイルには保存されず、Obsidianアプリのローカルストレージ側で管理されている(セキュリティ設計上、他デバイスに同期しても自動で有効にならない仕組み)。そのため今後別PCで同じVaultを開く場合は、この手順だけ再度手動で行う必要がある。
- APIキーは `.obsidian/plugins/obsidian-local-rest-api/data.json` に平文で保存されている。取り扱い注意。
