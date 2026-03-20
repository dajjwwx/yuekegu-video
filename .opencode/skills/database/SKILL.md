---
name: database
description: 数据库操作和SQL查询
license: ISC
compatibility: opencode
metadata:
  audience: developers
---

## 数据库概述

项目使用MySQL数据库，配置在 `config.js` 文件中。

## 核心表结构

### categories (分类表)
- `id` - 主键
- `name` - 分类名称
- `parent_id` - 父分类ID
- `description` - 描述

### videos (视频表)
- `id` - 主键
- `title` - 视频标题
- `category_id` - 分类ID
- `file_path` - 文件路径
- `file_size` - 文件大小
- `duration` - 时长
- `view_count` - 观看次数
- `created_at` - 创建时间

### playlists (播放列表表)
- `id` - 主键
- `name` - 播放列表名称
- `category_id` - 分类ID
- `description` - 描述

### playlist_items (播放列表项表)
- `id` - 主键
- `playlist_id` - 播放列表ID
- `video_id` - 视频ID
- `order_index` - 排序索引

### materials (资料表)
- `id` - 主键
- `title` - 资料标题
- `category_id` - 分类ID
- `file_path` - 文件路径
- `file_type` - 文件类型

## 常用操作

### 初始化数据库
```bash
npm run init-db
```

### 查看数据库文件
- 数据库初始化脚本: `database/init.js`
- 数据库表结构: `database/schema.sql`

## 注意事项

- 数据库配置在 `config.js` 中修改
- 使用 mysql2 库进行数据库操作
- 执行操作前确保数据库服务已启动
