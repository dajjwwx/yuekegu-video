# 悦课谷视频点播系统

一个用于展示网课视频的视频点播系统，支持从百度网盘API或本地目录自动读取视频和资料，并创建播放列表。

## 功能特性

- 支持百度网盘API直接同步
- 支持本地目录扫描
- 自动创建分类和播放列表
- RESTful API 接口
- 支持视频分类管理
- 支持学习资料管理
- 视频观看次数统计
- 自动下载百度网盘文件到本地

## 系统要求

- Node.js 14+
- MySQL 5.7+
- 百度网盘开放平台API密钥（可选）

## 安装步骤

### 1. 安装依赖

```bash
npm install
```

### 2. 配置数据库和百度网盘API

编辑 `config.js` 文件，修改数据库连接信息和百度网盘API密钥：

```javascript
database: {
    host: 'localhost',
    user: 'root',
    password: 'your_password',
    database: 'yuekegu_video',
    charset: 'utf8mb4'
},
baiduNetdisk: {
    basePath: 'E:\\BaiduSyncdisk\\wwwroot\\video.yuekegu.com\\videos',
    videoExtensions: ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm'],
    materialExtensions: ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.xlsx', '.xls'],
    api: {
        appKey: 'your_app_key',
        secretKey: 'your_secret_key',
        signKey: 'your_sign_key',
        oauthUrl: 'https://openapi.baidu.com/oauth/2.0/authorize',
        tokenUrl: 'https://openapi.baidu.com/oauth/2.0/token',
        apiUrl: 'https://pan.baidu.com/rest/2.0/xpan',
        redirectUri: 'http://localhost:3000/auth/callback'
    }
}
```

### 3. 初始化数据库

```bash
npm run init-db
```

### 4. 配置百度网盘（可选）

如果您想使用百度网盘API直接同步，需要先进行OAuth认证：

```bash
npm run baidu-auth
```

系统会显示一个授权URL，请在浏览器中访问该URL，授权后复制回调URL中的code参数，然后运行：

```bash
npm run baidu-auth <code>
```

### 5. 同步视频到数据库

**方式一：从百度网盘同步（推荐）**

```bash
# 仅同步文件信息到数据库
npm run baidu-sync

# 同步文件信息并下载到本地
npm run baidu-sync-download
```

**方式二：从本地目录同步**

```bash
npm run sync-videos
```

### 6. 创建播放列表

```bash
node scripts/createPlaylist.js create-all
```

### 7. 启动服务器

```bash
npm start
```

服务器将在 http://localhost:3000 启动

## 百度网盘使用

### 列出百度网盘文件

```bash
# 列出根目录
npm run baidu-list

# 列出指定目录
npm run baidu-list /视频课程
```

### 同步百度网盘文件

```bash
# 仅同步文件信息到数据库（不下载）
npm run baidu-sync

# 同步文件信息并下载到本地
npm run baidu-sync-download
```

## 目录结构建议

在 `videos` 目录下按分类组织视频文件：

```
videos/
├── 小学数学/
│   ├── 第一章.mp4
│   ├── 第二章.mp4
│   └── 资料.pdf
├── 初中物理/
│   ├── 力学.mp4
│   ├── 电磁学.mp4
│   └── 习题.docx
└── 高中化学/
    ├── 有机化学.mp4
    └── 无机化学.mp4
```

## API 接口

### 获取所有分类
```
GET /api/categories
```

### 获取视频列表
```
GET /api/videos?category_id=1
```

### 获取视频详情
```
GET /api/videos/:id
```

### 获取播放列表
```
GET /api/playlists
```

### 获取播放列表详情
```
GET /api/playlists/:id
```

### 获取资料列表
```
GET /api/materials?category_id=1&file_type=pdf
```

## 播放列表管理

### 为所有分类创建播放列表
```bash
node scripts/createPlaylist.js create-all
```

### 为指定分类创建播放列表
```bash
node scripts/createPlaylist.js create "小学数学" "小学数学精选"
```

### 列出所有播放列表
```bash
node scripts/createPlaylist.js list
```

### 查看播放列表中的视频
```bash
node scripts/createPlaylist.js show 1
```

## 数据库表结构

- `categories` - 视频分类表
- `videos` - 视频表
- `playlists` - 播放列表表
- `playlist_items` - 播放列表项表
- `materials` - 学习资料表

## 注意事项

1. 确保数据库连接信息正确
2. 确保视频目录路径正确且可访问
3. 视频文件名将被用作视频标题
4. 目录名将被用作分类名称
5. 重复运行同步命令不会重复添加相同的视频
6. 百度网盘API需要先进行OAuth认证
7. 百度网盘Token会自动保存和刷新
8. 下载大文件时请确保网络稳定

## 开发

### 重新初始化数据库
```bash
npm run init-db
```

### 同步视频
```bash
# 从百度网盘同步
npm run baidu-sync

# 从本地目录同步
npm run sync-videos
```

### 启动开发服务器
```bash
npm start
```
