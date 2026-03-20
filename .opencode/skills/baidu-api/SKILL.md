---
name: baidu-api
description: 百度网盘API操作和同步
license: ISC
compatibility: opencode
metadata:
  audience: developers
---

## 百度网盘API概述

项目支持从百度网盘同步视频和资料文件，使用OAuth 2.0进行认证。

## API配置

在 `config.js` 中配置百度网盘API密钥：
```javascript
baiduNetdisk: {
    basePath: '本地存储路径',
    api: {
        appKey: '你的appKey',
        secretKey: '你的secretKey',
        signKey: '你的signKey',
        // ... 其他配置
    }
}
```

## 认证流程

1. 运行 `npm run baidu-auth` 获取授权URL
2. 在浏览器中访问授权URL
3. 授权后获取回调URL中的code参数
4. 运行 `npm run baidu-auth <code>` 完成认证
5. Token会自动保存到 `baidu_token.json`

## 同步命令

### 同步文件信息（不下载）
```bash
npm run baidu-sync
```

### 同步并下载文件
```bash
npm run baidu-sync-download
```

### 列出网盘文件
```bash
npm run baidu-list
npm run baidu-list /视频课程
```

## 核心文件

- `lib/BaiduPanAPI.js` - 百度网盘API封装
- `scripts/syncBaiduPan.js` - 同步脚本
- `baidu_token.json` - 存储认证Token

## 注意事项

- Token会自动刷新
- 下载大文件需要稳定网络
- 确保API密钥配置正确
