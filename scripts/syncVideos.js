const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config');

class VideoSync {
    constructor() {
        this.connection = null;
        this.videoExtensions = config.baiduNetdisk.videoExtensions;
        this.materialExtensions = config.baiduNetdisk.materialExtensions;
        this.basePath = config.baiduNetdisk.basePath;
    }

    async connect() {
        this.connection = await mysql.createConnection(config.database);
        console.log('数据库连接成功');
    }

    async disconnect() {
        if (this.connection) {
            await this.connection.end();
            console.log('数据库连接已关闭');
        }
    }

    scanDirectory(dir, category = null) {
        const items = [];
        const files = fs.readdirSync(dir);

        for (const file of files) {
            const fullPath = path.join(dir, file);
            const stat = fs.statSync(fullPath);

            if (stat.isDirectory()) {
                const subItems = this.scanDirectory(fullPath, file);
                items.push(...subItems);
            } else {
                const ext = path.extname(file).toLowerCase();
                const relativePath = path.relative(this.basePath, fullPath);

                if (this.videoExtensions.includes(ext)) {
                    items.push({
                        type: 'video',
                        title: path.basename(file, ext),
                        path: relativePath,
                        fullPath: fullPath,
                        category: category,
                        size: stat.size,
                        extension: ext
                    });
                } else if (this.materialExtensions.includes(ext)) {
                    items.push({
                        type: 'material',
                        title: path.basename(file, ext),
                        path: relativePath,
                        fullPath: fullPath,
                        category: category,
                        size: stat.size,
                        extension: ext
                    });
                }
            }
        }

        return items;
    }

    async getCategoryByName(name) {
        const [rows] = await this.connection.execute(
            'SELECT id FROM categories WHERE name = ?',
            [name]
        );
        return rows.length > 0 ? rows[0].id : null;
    }

    async createCategory(name, description = '') {
        const [result] = await this.connection.execute(
            'INSERT INTO categories (name, description) VALUES (?, ?)',
            [name, description]
        );
        return result.insertId;
    }

    async getVideoByPath(filePath) {
        const [rows] = await this.connection.execute(
            'SELECT id FROM videos WHERE file_path = ?',
            [filePath]
        );
        return rows.length > 0 ? rows[0].id : null;
    }

    async getMaterialByPath(filePath) {
        const [rows] = await this.connection.execute(
            'SELECT id FROM materials WHERE file_path = ?',
            [filePath]
        );
        return rows.length > 0 ? rows[0].id : null;
    }

    async insertVideo(video) {
        let categoryId = null;
        if (video.category) {
            categoryId = await this.getCategoryByName(video.category);
            if (!categoryId) {
                categoryId = await this.createCategory(video.category, `自动创建的分类: ${video.category}`);
            }
        }

        const [result] = await this.connection.execute(
            `INSERT INTO videos (title, description, category_id, file_path, file_size, status) 
             VALUES (?, ?, ?, ?, ?, 1)`,
            [video.title, '', categoryId, video.path, video.size]
        );
        return result.insertId;
    }

    async insertMaterial(material) {
        let categoryId = null;
        if (material.category) {
            categoryId = await this.getCategoryByName(material.category);
            if (!categoryId) {
                categoryId = await this.createCategory(material.category, `自动创建的分类: ${material.category}`);
            }
        }

        const [result] = await this.connection.execute(
            `INSERT INTO materials (title, description, category_id, file_path, file_size, file_type, status) 
             VALUES (?, ?, ?, ?, ?, ?, 1)`,
            [material.title, '', categoryId, material.path, material.size, material.extension.substring(1)]
        );
        return result.insertId;
    }

    async sync() {
        try {
            await this.connect();

            console.log('开始扫描视频目录...');
            const items = this.scanDirectory(this.basePath);
            console.log(`扫描完成，共发现 ${items.length} 个文件`);

            let videoCount = 0;
            let materialCount = 0;
            let skipCount = 0;

            for (const item of items) {
                if (item.type === 'video') {
                    const exists = await this.getVideoByPath(item.path);
                    if (!exists) {
                        await this.insertVideo(item);
                        videoCount++;
                        console.log(`添加视频: ${item.title}`);
                    } else {
                        skipCount++;
                    }
                } else if (item.type === 'material') {
                    const exists = await this.getMaterialByPath(item.path);
                    if (!exists) {
                        await this.insertMaterial(item);
                        materialCount++;
                        console.log(`添加资料: ${item.title}`);
                    } else {
                        skipCount++;
                    }
                }
            }

            console.log('\n同步完成！');
            console.log(`新增视频: ${videoCount} 个`);
            console.log(`新增资料: ${materialCount} 个`);
            console.log(`跳过已存在: ${skipCount} 个`);

        } catch (error) {
            console.error('同步失败:', error);
            throw error;
        } finally {
            await this.disconnect();
        }
    }
}

if (require.main === module) {
    const sync = new VideoSync();
    sync.sync().catch(console.error);
}

module.exports = VideoSync;
