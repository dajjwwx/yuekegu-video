# 悦课谷视频点播系统 - 开发指南

## 项目概述

悦课谷视频点播系统是一个用于展示网课视频的平台，支持从百度网盘API或本地目录自动读取视频和资料。

## 技术栈

- **后端**: Node.js + Express
- **数据库**: MySQL (mysql2/promise)
- **前端**: 原生HTML/CSS/JavaScript
- **视频处理**: ffmpeg-static, sharp
- **认证**: JWT + bcryptjs
- **HTTP客户端**: axios

## 常用命令

### 启动服务
```bash
npm start
```

### 数据库操作
```bash
npm run init-db          # 初始化MySQL数据库
```

### 视频同步
```bash
npm run sync-videos      # 从本地videos目录同步视频
npm run baidu-sync       # 从百度网盘同步文件信息
npm run baidu-sync-download  # 同步并下载百度网盘文件
```

### 百度网盘操作
```bash
npm run baidu-auth       # 百度网盘OAuth认证
npm run baidu-list       # 列出百度网盘文件
```

## 代码规范

### 1. 模块系统

项目使用 **CommonJS** 模块系统 (require/module.exports)，不是ES模块。

```javascript
const express = require('express');
const axios = require('axios');
const config = require('./config');
```

### 2. 导入顺序

按以下顺序组织导入：
1. Node.js内置模块 (fs, path, crypto)
2. 第三方模块 (express, axios, mysql2)
3. 项目内部模块 (./lib, ./config)
4. 相对路径模块

```javascript
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const express = require('express');
const axios = require('axios');
const mysql = require('mysql2/promise');

const config = require('./config');
const BaiduPanAPI = require('./lib/BaiduPanAPI');
```

### 3. 命名规范

- **文件/目录**: 蛇形命名 (kebab-case): `syncVideos.js`, `BaiduPanAPI.js`
- **类**: 帕斯卡命名 (PascalCase): `class BaiduPanAPI`, `class AuthService`
- **函数/变量**: 驼峰命名 (camelCase): `getDBConnection()`, `filePath`, `videoList`
- **常量**: 全大写蛇形: `MAX_FILE_SIZE`, `DEFAULT_PORT`
- **数据库表**: 蛇形命名: `video_categories`, `playlist_items`

### 4. 缩进与格式

- 使用 **4空格** 缩进
- 关键字后保留空格: `if (condition)`, `function name() {`
- 操作符周围空格: `const sum = a + b;`
- 对象字面量空格: `{ key: value }` (冒号后不留空格)
- 不允许行尾空格

### 5. API路由设计

- 使用RESTful风格
- 路由使用小写字母和短横线: `/api/video-list`, `/api/category-info`
- 路由参数使用小写: `/api/videos/:id`
- 响应格式统一:

```javascript
// 成功响应
res.json({ success: true, data: result });

// 错误响应
res.status(404).json({ success: false, message: '资源不存在' });
res.status(500).json({ success: false, message: '服务器错误' });
```

### 6. 错误处理

- 使用 try-catch 包裹异步代码
- 始终在 finally 块中关闭数据库连接
- 错误日志使用 console.error
- 不向客户端暴露内部错误详情

```javascript
app.get('/api/videos/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        const [videos] = await connection.execute(
            'SELECT * FROM videos WHERE id = ?',
            [id]
        );
        
        if (videos.length === 0) {
            return res.status(404).json({ success: false, message: '视频不存在' });
        }
        
        res.json({ success: true, data: videos[0] });
    } catch (error) {
        console.error('获取视频详情失败:', error);
        res.status(500).json({ success: false, message: '获取视频详情失败' });
    } finally {
        if (connection) await connection.end();
    }
});
```

### 7. 数据库操作

- 使用参数化查询防止SQL注入
- 使用 mysql2/promise 异步API
- 始终设置字符集: `SET NAMES utf8mb4`

```javascript
const [rows] = await connection.execute(
    'SELECT * FROM videos WHERE id = ? AND status = ?',
    [id, status]
);
```

### 8. 配置管理

- 配置文件放在 `config.js`
- 不提交敏感配置到版本控制
- 使用环境变量处理生产环境配置

### 9. 前端代码规范

- 使用原生JavaScript (ES6+)
- DOM操作使用querySelector/querySelectorAll
- 事件监听使用addEventListener
- 使用fetch或axios进行API调用

### 10. 目录结构

```
├── index.js              # Express应用入口
├── config.js             # 配置文件
├── database/             # 数据库相关
│   ├── init.js          # 初始化脚本
│   └── schema.sql       # 表结构
├── lib/                  # 核心库
│   ├── BaiduPanAPI.js   # 百度网盘API
│   ├── AuthService.js   # 认证服务
│   ├── VideoTranscoder.js
│   └── ThumbnailGenerator.js
├── scripts/              # 脚本工具
├── public/               # 静态资源
│   ├── index.html       # 首页
│   ├── admin.html       # 管理页
│   ├── js/              # 前端JS
│   └── css/             # 样式
├── videos/               # 视频存储
├── materials/            # 资料存储
└── uploads/              # 上传目录
```

## 可用Skills

- **npm-scripts**: 运行项目的npm脚本命令
- **database**: 数据库操作和表结构信息
- **baidu-api**: 百度网盘API操作

## 注意事项

1. 修改代码前先阅读相关文件的上下文
2. 使用项目已有的依赖和库
3. 需要搜索文档时使用 context7 MCP
4. 百度网盘API配置在 config.js 中
5. 数据库连接配置在 config.js 中
