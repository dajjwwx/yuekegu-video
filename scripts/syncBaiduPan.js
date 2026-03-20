const BaiduPanAPI = require('../lib/BaiduPanAPI');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const config = require('../config');

class BaiduPanSync {
    constructor() {
        this.api = new BaiduPanAPI();
        this.connection = null;
        this.videoExtensions = config.baiduNetdisk.videoExtensions;
        this.materialExtensions = config.baiduNetdisk.materialExtensions;
        this.basePath = config.baiduNetdisk.basePath;
        this.tokenFile = path.join(__dirname, '..', 'baidu_token.json');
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

    async loadToken() {
        if (fs.existsSync(this.tokenFile)) {
            const tokenData = JSON.parse(fs.readFileSync(this.tokenFile, 'utf8'));
            this.api.accessToken = tokenData.access_token;
            this.api.refreshToken = tokenData.refresh_token;
            this.api.tokenExpireTime = tokenData.expire_time;
            console.log('已加载保存的token');
            return true;
        }
        return false;
    }

    async saveToken() {
        const tokenData = {
            access_token: this.api.accessToken,
            refresh_token: this.api.refreshToken,
            expire_time: this.api.tokenExpireTime
        };
        fs.writeFileSync(this.tokenFile, JSON.stringify(tokenData, null, 2));
        console.log('Token已保存');
    }

    async authenticate(code = null) {
        const hasToken = await this.loadToken();
        
        if (!hasToken && !code) {
            const authUrl = this.api.getAuthUrl();
            console.log('\n请访问以下URL进行授权:');
            console.log(authUrl);
            console.log('\n授权完成后，请复制回调URL中的code参数，然后运行:');
            console.log('node scripts/syncBaiduPan.js <code>');
            process.exit(0);
        }

        if (code) {
            await this.api.getAccessToken(code);
            await this.saveToken();
        }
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
                categoryId = await this.createCategory(video.category, `百度网盘分类: ${video.category}`);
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
                categoryId = await this.createCategory(material.category, `百度网盘分类: ${material.category}`);
            }
        }

        const [result] = await this.connection.execute(
            `INSERT INTO materials (title, description, category_id, file_path, file_size, file_type, status) 
             VALUES (?, ?, ?, ?, ?, ?, 1)`,
            [material.title, '', categoryId, material.path, material.size, material.extension.substring(1)]
        );
        return result.insertId;
    }

    async scanBaiduPan(dir = '/') {
        const items = [];
        console.log(`开始扫描目录: ${dir}`);
        try {
            const files = await this.api.getFileList(dir);
            console.log(`目录 ${dir} 包含 ${files.length} 个文件/文件夹`);

            for (const file of files) {
                if (file.isdir === 1) {
                    console.log(`发现子目录: ${file.path}`);
                    const subItems = await this.scanBaiduPan(file.path);
                    items.push(...subItems);
                } else {
                    const ext = path.extname(file.server_filename).toLowerCase();
                    
                    if (this.videoExtensions.includes(ext)) {
                        items.push({
                            type: 'video',
                            title: path.basename(file.server_filename, ext),
                            path: file.path,
                            size: file.size,
                            category: this.extractCategory(file.path),
                            extension: ext,
                            fs_id: file.fs_id
                        });
                    } else if (this.materialExtensions.includes(ext)) {
                        items.push({
                            type: 'material',
                            title: path.basename(file.server_filename, ext),
                            path: file.path,
                            size: file.size,
                            category: this.extractCategory(file.path),
                            extension: ext,
                            fs_id: file.fs_id
                        });
                    }
                }
            }
        } catch (error) {
            console.error(`扫描目录 ${dir} 失败:`, error.message);
        }

        return items;
    }

    extractCategory(filePath) {
        const parts = filePath.split('/').filter(p => p);
        if (parts.length > 1) {
            return parts[parts.length - 2];
        }
        return '未分类';
    }

    async downloadFile(remotePath, localPath, onProgress = null) {
        const dir = path.dirname(localPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        if (fs.existsSync(localPath)) {
            console.log(`文件已存在，跳过下载: ${remotePath}`);
            return localPath;
        }

        console.log(`开始下载: ${remotePath}`);
        await this.api.downloadFile(remotePath, localPath, onProgress);
        return localPath;
    }

    async sync(downloadFiles = false) {
        try {
            await this.connect();
            await this.authenticate();

            console.log('开始扫描百度网盘...');
            const items = await this.scanBaiduPan('/网课资源');
            console.log(`扫描完成，共发现 ${items.length} 个文件`);

            let videoCount = 0;
            let materialCount = 0;
            let skipCount = 0;
            let downloadCount = 0;

            for (const item of items) {
                if (item.type === 'video') {
                    const exists = await this.getVideoByPath(item.path);
                    if (!exists) {
                        if (downloadFiles) {
                            const localPath = path.join(this.basePath, item.path.substring(1));
                            await this.downloadFile(item.path, localPath);
                            downloadCount++;
                        }
                        await this.insertVideo(item);
                        videoCount++;
                        console.log(`添加视频: ${item.title}`);
                    } else {
                        skipCount++;
                    }
                } else if (item.type === 'material') {
                    const exists = await this.getMaterialByPath(item.path);
                    if (!exists) {
                        if (downloadFiles) {
                            const localPath = path.join(this.basePath, item.path.substring(1));
                            await this.downloadFile(item.path, localPath);
                            downloadCount++;
                        }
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
            console.log(`下载文件: ${downloadCount} 个`);
            console.log(`跳过已存在: ${skipCount} 个`);

        } catch (error) {
            console.error('同步失败:', error);
            throw error;
        } finally {
            await this.disconnect();
        }
    }

    async listFiles(dir = '/') {
        try {
            await this.authenticate();

            console.log(`\n列出目录: ${dir}`);
            console.log('='.repeat(80));

            const files = await this.api.getFileList(dir);

            for (const file of files) {
                const type = file.isdir === 1 ? '📁' : '📄';
                const size = file.isdir === 1 ? '' : ` (${this.formatSize(file.size)})`;
                console.log(`${type} ${file.server_filename}${size}`);
            }

            console.log('='.repeat(80));
            console.log(`共 ${files.length} 个项目`);

        } catch (error) {
            console.error('列出文件失败:', error);
            throw error;
        }
    }

    formatSize(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    }
}

if (require.main === module) {
    const sync = new BaiduPanSync();
    const args = process.argv.slice(2);
    const command = args[0];

    switch (command) {
        case 'auth':
            const code = args[1];
            sync.authenticate(code).catch(console.error);
            break;
        case 'list':
            const dir = args[1] || '/';
            sync.listFiles(dir).catch(console.error);
            break;
        case 'sync':
            const download = args.includes('--download');
            sync.sync(download).catch(console.error);
            break;
        default:
            console.log('可用命令:');
            console.log('  auth [code] - 使用授权码进行认证');
            console.log('  list [dir] - 列出指定目录的文件');
            console.log('  sync [--download] - 同步百度网盘文件到数据库（--download 同时下载文件）');
    }
}

module.exports = BaiduPanSync;
