const mysql = require('mysql2/promise');
const config = require('../config');

class PlaylistManager {
    constructor() {
        this.connection = null;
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

    async createPlaylist(name, description = '') {
        const [result] = await this.connection.execute(
            'INSERT INTO playlists (name, description) VALUES (?, ?)',
            [name, description]
        );
        return result.insertId;
    }

    async addVideoToPlaylist(playlistId, videoId, sortOrder = 0) {
        const [result] = await this.connection.execute(
            `INSERT INTO playlist_items (playlist_id, video_id, sort_order) 
             VALUES (?, ?, ?) 
             ON DUPLICATE KEY UPDATE sort_order = VALUES(sort_order)`,
            [playlistId, videoId, sortOrder]
        );
        return result.insertId;
    }

    async updatePlaylistVideoCount(playlistId) {
        const [result] = await this.connection.execute(
            'UPDATE playlists SET video_count = (SELECT COUNT(*) FROM playlist_items WHERE playlist_id = ?) WHERE id = ?',
            [playlistId, playlistId]
        );
        return result.affectedRows;
    }

    async createPlaylistFromCategory(categoryName, playlistName = null) {
        try {
            await this.connect();

            const [categories] = await this.connection.execute(
                'SELECT id FROM categories WHERE name = ?',
                [categoryName]
            );

            if (categories.length === 0) {
                console.log(`分类 "${categoryName}" 不存在`);
                return null;
            }

            const categoryId = categories[0].id;
            const name = playlistName || `${categoryName}播放列表`;

            const playlistId = await this.createPlaylist(name, `从分类 "${categoryName}" 自动创建的播放列表`);
            console.log(`创建播放列表: ${name} (ID: ${playlistId})`);

            const [videos] = await this.connection.execute(
                'SELECT id FROM videos WHERE category_id = ? ORDER BY id',
                [categoryId]
            );

            console.log(`找到 ${videos.length} 个视频`);

            for (let i = 0; i < videos.length; i++) {
                await this.addVideoToPlaylist(playlistId, videos[i].id, i + 1);
            }

            await this.updatePlaylistVideoCount(playlistId);

            console.log(`播放列表创建完成，共添加 ${videos.length} 个视频`);
            return playlistId;

        } catch (error) {
            console.error('创建播放列表失败:', error);
            throw error;
        } finally {
            await this.disconnect();
        }
    }

    async createAllCategoryPlaylists() {
        try {
            await this.connect();

            const [categories] = await this.connection.execute(
                'SELECT name FROM categories WHERE name NOT IN ("小学课程", "初中课程", "高中课程", "兴趣培养", "学习方法")'
            );

            console.log(`找到 ${categories.length} 个自定义分类`);

            for (const category of categories) {
                await this.createPlaylistFromCategory(category.name);
            }

            console.log('\n所有分类播放列表创建完成！');

        } catch (error) {
            console.error('批量创建播放列表失败:', error);
            throw error;
        } finally {
            await this.disconnect();
        }
    }

    async listPlaylists() {
        try {
            await this.connect();

            const [playlists] = await this.connection.execute(
                'SELECT id, name, description, video_count, created_at FROM playlists ORDER BY id'
            );

            console.log('\n播放列表列表:');
            console.log('='.repeat(80));
            playlists.forEach(playlist => {
                console.log(`ID: ${playlist.id}`);
                console.log(`名称: ${playlist.name}`);
                console.log(`描述: ${playlist.description || '无'}`);
                console.log(`视频数量: ${playlist.video_count}`);
                console.log(`创建时间: ${playlist.created_at}`);
                console.log('-'.repeat(80));
            });

            return playlists;

        } catch (error) {
            console.error('获取播放列表失败:', error);
            throw error;
        } finally {
            await this.disconnect();
        }
    }

    async getPlaylistVideos(playlistId) {
        try {
            await this.connect();

            const [videos] = await this.connection.execute(
                `SELECT v.id, v.title, v.description, v.file_path, v.view_count, c.name as category_name
                 FROM videos v
                 INNER JOIN playlist_items pi ON v.id = pi.video_id
                 LEFT JOIN categories c ON v.category_id = c.id
                 WHERE pi.playlist_id = ?
                 ORDER BY pi.sort_order`,
                [playlistId]
            );

            console.log(`\n播放列表 ${playlistId} 的视频:`);
            console.log('='.repeat(80));
            videos.forEach((video, index) => {
                console.log(`${index + 1}. ${video.title}`);
                console.log(`   分类: ${video.category_name || '无'}`);
                console.log(`   路径: ${video.file_path}`);
                console.log(`   观看次数: ${video.view_count}`);
                console.log('-'.repeat(80));
            });

            return videos;

        } catch (error) {
            console.error('获取播放列表视频失败:', error);
            throw error;
        } finally {
            await this.disconnect();
        }
    }
}

if (require.main === module) {
    const manager = new PlaylistManager();
    
    const args = process.argv.slice(2);
    const command = args[0];

    switch (command) {
        case 'create':
            const categoryName = args[1];
            const playlistName = args[2];
            if (!categoryName) {
                console.log('用法: node createPlaylist.js create <分类名称> [播放列表名称]');
                process.exit(1);
            }
            manager.createPlaylistFromCategory(categoryName, playlistName).catch(console.error);
            break;
        case 'create-all':
            manager.createAllCategoryPlaylists().catch(console.error);
            break;
        case 'list':
            manager.listPlaylists().catch(console.error);
            break;
        case 'show':
            const playlistId = args[1];
            if (!playlistId) {
                console.log('用法: node createPlaylist.js show <播放列表ID>');
                process.exit(1);
            }
            manager.getPlaylistVideos(playlistId).catch(console.error);
            break;
        default:
            console.log('可用命令:');
            console.log('  create <分类名称> [播放列表名称] - 从分类创建播放列表');
            console.log('  create-all - 为所有分类创建播放列表');
            console.log('  list - 列出所有播放列表');
            console.log('  show <播放列表ID> - 显示播放列表中的视频');
    }
}

module.exports = PlaylistManager;
