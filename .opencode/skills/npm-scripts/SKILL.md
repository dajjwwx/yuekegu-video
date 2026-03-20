---
name: npm-scripts
description: 运行项目的npm脚本命令
license: ISC
compatibility: opencode
metadata:
  audience: developers
---

## 项目可用脚本

使用以下命令运行项目脚本：

### 启动服务
- `npm start` - 启动Express服务器

### 数据库操作
- `npm run init-db` - 初始化MySQL数据库

### 视频同步
- `npm run sync-videos` - 从本地videos目录同步视频到数据库
- `npm run baidu-sync` - 从百度网盘同步文件信息
- `npm run baidu-sync-download` - 同步并下载百度网盘文件

### 百度网盘
- `npm run baidu-auth` - 百度网盘OAuth认证
- `npm run baidu-list` - 列出百度网盘文件

### 播放列表
- 使用 `node scripts/createPlaylist.js` 命令管理播放列表

## 使用场景

- 启动开发服务器: `npm start`
- 同步视频: 根据数据源选择 `sync-videos` 或 `baidu-sync`
- 管理播放列表: 使用 `scripts/createPlaylist.js`
