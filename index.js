const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const config = require('./config');
const BaiduPanAPI = require('./lib/BaiduPanAPI');
const NASClient = require('./lib/NASClient');
const ThumbnailGenerator = require('./lib/ThumbnailGenerator');
const VideoParser = require('./lib/VideoParser');

const app = express();
const PORT = config.server.port || 3000;

async function getDBConnection() {
    const connection = await mysql.createConnection({
        ...config.database,
        connectionLimit: 10,
        connectTimeout: 10000,
        acquireTimeout: 10000
    });
    await connection.execute('SET NAMES utf8mb4');
    await connection.execute('SET CHARACTER SET utf8mb4');
    await connection.execute('SET character_set_connection=utf8mb4');
    return connection;
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, `${uniqueSuffix}${ext}`);
    }
});

const upload = multer({ 
    storage: storage,
    fileFilter: function (req, file, cb) {
        const ext = path.extname(file.originalname).toLowerCase();
        const allowedExtensions = ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm', '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.xlsx', '.xls'];
        if (allowedExtensions.includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error('不支持的文件类型'));
        }
    }
});

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use('/videos', express.static(path.join(__dirname, 'videos')));
app.use('/thumbnails', express.static(path.join(__dirname, 'thumbnails')));
app.use('/materials', express.static(path.join(__dirname, 'materials')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

app.use((req, res, next) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    next();
});

app.get('/', (req, res) => {
    res.json({
        message: '悦课谷视频点播系统',
        version: '1.0.0',
        endpoints: {
            categories: '/api/categories',
            videos: '/api/videos',
            playlists: '/api/playlists',
            materials: '/api/materials'
        }
    });
});

app.get('/api/categories', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const [categories] = await connection.execute(
            'SELECT id, name, description, parent_id, sort_order FROM categories ORDER BY sort_order, id'
        );
        res.json({ success: true, data: categories });
    } catch (error) {
        console.error('获取分类失败:', error);
        res.status(500).json({ success: false, message: '获取分类失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/categories/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        
        const [categories] = await connection.execute(
            'SELECT id, name, description, parent_id, sort_order FROM categories WHERE id = ?',
            [id]
        );
        
        if (categories.length === 0) {
            return res.status(404).json({ success: false, message: '分类不存在' });
        }
        
        res.json({ success: true, data: categories[0] });
    } catch (error) {
        console.error('获取分类详情失败:', error);
        res.status(500).json({ success: false, message: '获取分类详情失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.post('/api/categories', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { name, description, parent_id, sort_order } = req.body;
        
        const [result] = await connection.execute(
            `INSERT INTO categories (name, description, parent_id, sort_order)
             VALUES (?, ?, ?, ?)`,
            [name, description, parent_id || null, sort_order || null]
        );
        
        res.json({ success: true, message: '添加成功', data: { id: result.insertId } });
    } catch (error) {
        console.error('添加分类失败:', error);
        res.status(500).json({ success: false, message: '添加分类失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.put('/api/categories/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        const { name, description, parent_id, sort_order } = req.body;
        
        await connection.execute(
            `UPDATE categories 
             SET name = ?, description = ?, parent_id = ?, sort_order = ?
             WHERE id = ?`,
            [name, description, parent_id || null, sort_order || null, id]
        );
        
        res.json({ success: true, message: '更新成功' });
    } catch (error) {
        console.error('更新分类失败:', error);
        res.status(500).json({ success: false, message: '更新分类失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.delete('/api/categories/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        
        await connection.execute('DELETE FROM categories WHERE id = ?', [id]);
        
        res.json({ success: true, message: '删除成功' });
    } catch (error) {
        console.error('删除分类失败:', error);
        res.status(500).json({ success: false, message: '删除分类失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/videos', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { category_id, status = 1, keyword } = req.query;
        
        let query = `
            SELECT v.id, v.title, v.description, v.category_id, v.file_path, 
                   v.duration, v.thumbnail, v.view_count, v.created_at,
                   c.name as category_name
            FROM videos v
            LEFT JOIN categories c ON v.category_id = c.id
            WHERE v.status = ?
        `;
        const params = [status];
        
        if (category_id) {
            query += ' AND v.category_id = ?';
            params.push(category_id);
        }
        
        if (keyword) {
            query += ' AND v.title LIKE ?';
            params.push(`%${keyword}%`);
        }
        
        query += ' ORDER BY v.id DESC';
        
        const [videos] = await connection.execute(query, params);
        res.json({ success: true, data: videos });
    } catch (error) {
        console.error('获取视频列表失败:', error);
        res.status(500).json({ success: false, message: '获取视频列表失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/videos/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        
        const [videos] = await connection.execute(
            `SELECT v.*, c.name as category_name
             FROM videos v
             LEFT JOIN categories c ON v.category_id = c.id
             WHERE v.id = ?`,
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

app.post('/api/videos', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { title, description, category_id, status = 1 } = req.body;
        
        const [result] = await connection.execute(
            `INSERT INTO videos (title, description, category_id, status, created_at)
             VALUES (?, ?, ?, ?, NOW())`,
            [title, description, category_id || null, status]
        );
        
        res.json({ success: true, message: '添加成功', data: { id: result.insertId } });
    } catch (error) {
        console.error('添加视频失败:', error);
        res.status(500).json({ success: false, message: '添加视频失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.put('/api/videos/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        const { title, description, category_id, status } = req.body;
        
        await connection.execute(
            `UPDATE videos 
             SET title = ?, description = ?, category_id = ?, status = ?
             WHERE id = ?`,
            [title, description, category_id || null, status, id]
        );
        
        res.json({ success: true, message: '更新成功' });
    } catch (error) {
        console.error('更新视频失败:', error);
        res.status(500).json({ success: false, message: '更新视频失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.delete('/api/videos/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        
        const [videos] = await connection.execute(
            'SELECT id, file_path, thumbnail FROM videos WHERE id = ?',
            [id]
        );
        
        if (videos.length > 0) {
            const video = videos[0];
            
            try {
                if (video.file_path) {
                    const videoPath = path.join(__dirname, 'videos', video.file_path.substring(1));
                    if (fs.existsSync(videoPath)) {
                        fs.unlinkSync(videoPath);
                    }
                }
                if (video.thumbnail) {
                    const thumbnailPath = path.join(__dirname, 'thumbnails', video.thumbnail.substring(1));
                    if (fs.existsSync(thumbnailPath)) {
                        fs.unlinkSync(thumbnailPath);
                    }
                }
            } catch (error) {
                console.error('删除视频文件失败:', video.file_path, error.message);
            }
        }
        
        await connection.execute('DELETE FROM videos WHERE id = ?', [id]);
        
        res.json({ success: true, message: '删除成功' });
    } catch (error) {
        console.error('删除视频失败:', error);
        res.status(500).json({ success: false, message: '删除视频失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.post('/api/videos/:id/play', async (req, res) => {
    const fs = require('fs');
    const path = require('path');
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        
        const [videos] = await connection.execute(
            `SELECT v.*
             FROM videos v
             WHERE v.id = ?`,
            [id]
        );
        
        if (videos.length === 0) {
            return res.status(404).json({ success: false, message: '视频不存在' });
        }
        
        const video = videos[0];
        
        await connection.execute(
            'UPDATE videos SET view_count = view_count + 1 WHERE id = ?',
            [id]
        );
        
        const videoPath = path.join(__dirname, 'videos', video.file_path.substring(1));
        
        if (!fs.existsSync(videoPath)) {
            return res.status(404).json({ success: false, message: '视频文件不存在' });
        }
        
        const stat = fs.statSync(videoPath);
        const fileSize = stat.size;
        const range = req.headers.range;
        
        if (range) {
            const parts = range.replace(/bytes=/, '').split('-');
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
            const chunksize = (end - start) + 1;
            const file = fs.createReadStream(videoPath, { start, end });
            const head = {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunksize,
                'Content-Type': 'video/mp4',
            };
            res.writeHead(206, head);
            file.pipe(res);
        } else {
            const head = {
                'Content-Length': fileSize,
                'Content-Type': 'video/mp4',
            };
            res.writeHead(200, head);
            fs.createReadStream(videoPath).pipe(res);
        }
    } catch (error) {
        console.error('播放视频失败:', error);
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: '播放视频失败' });
        }
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/playlists', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const [playlists] = await connection.execute(
            'SELECT * FROM playlists ORDER BY sort_order, id'
        );
        res.json({ success: true, data: playlists });
    } catch (error) {
        console.error('获取播放列表失败:', error);
        res.status(500).json({ success: false, message: '获取播放列表失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/playlists/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        
        const [playlists] = await connection.execute(
            'SELECT * FROM playlists WHERE id = ?',
            [id]
        );
        
        if (playlists.length === 0) {
            return res.status(404).json({ success: false, message: '播放列表不存在' });
        }
        
        const [videos] = await connection.execute(
            `SELECT v.id, v.title, v.description, v.file_path, v.duration, v.thumbnail, v.view_count,
                    pi.sort_order, c.name as category_name
             FROM videos v
             INNER JOIN playlist_items pi ON v.id = pi.video_id
             LEFT JOIN categories c ON v.category_id = c.id
             WHERE pi.playlist_id = ?
             ORDER BY pi.sort_order`,
            [id]
        );
        
        res.json({ 
            success: true, 
            data: {
                ...playlists[0],
                videos: videos
            }
        });
    } catch (error) {
        console.error('获取播放列表详情失败:', error);
        res.status(500).json({ success: false, message: '获取播放列表详情失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/materials', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { category_id, file_type, status = 1 } = req.query;
        
        let query = `
            SELECT m.id, m.title, m.description, m.category_id, m.file_path, 
                   m.file_size, m.file_type, m.download_count, m.created_at,
                   c.name as category_name
            FROM materials m
            LEFT JOIN categories c ON m.category_id = c.id
            WHERE m.status = ?
        `;
        const params = [status];
        
        if (category_id) {
            query += ' AND m.category_id = ?';
            params.push(category_id);
        }
        
        if (file_type) {
            query += ' AND m.file_type = ?';
            params.push(file_type);
        }
        
        query += ' ORDER BY m.id DESC';
        
        const [materials] = await connection.execute(query, params);
        
        res.json({ success: true, data: materials });
    } catch (error) {
        console.error('获取资料列表失败:', error);
        res.status(500).json({ success: false, message: '获取资料列表失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/materials/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        
        const [materials] = await connection.execute(
            `SELECT m.*, c.name as category_name
             FROM materials m
             LEFT JOIN categories c ON m.category_id = c.id
             WHERE m.id = ?`,
            [id]
        );
        
        if (materials.length === 0) {
            return res.status(404).json({ success: false, message: '资料不存在' });
        }
        
        res.json({ success: true, data: materials[0] });
    } catch (error) {
        console.error('获取资料详情失败:', error);
        res.status(500).json({ success: false, message: '获取资料详情失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.post('/api/materials', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { title, description, category_id, file_type, status = 1 } = req.body;
        
        const [result] = await connection.execute(
            `INSERT INTO materials (title, description, category_id, file_type, status, created_at)
             VALUES (?, ?, ?, ?, ?, NOW())`,
            [title, description, category_id || null, file_type, status]
        );
        
        res.json({ success: true, message: '添加成功', data: { id: result.insertId } });
    } catch (error) {
        console.error('添加资料失败:', error);
        res.status(500).json({ success: false, message: '添加资料失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.put('/api/materials/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        const { title, description, category_id, file_type, status } = req.body;
        
        await connection.execute(
            `UPDATE materials 
             SET title = ?, description = ?, category_id = ?, file_type = ?, status = ?
             WHERE id = ?`,
            [title, description, category_id || null, file_type, status, id]
        );
        
        res.json({ success: true, message: '更新成功' });
    } catch (error) {
        console.error('更新资料失败:', error);
        res.status(500).json({ success: false, message: '更新资料失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.delete('/api/materials/:id', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { id } = req.params;
        
        const [materials] = await connection.execute(
            'SELECT id, file_path FROM materials WHERE id = ?',
            [id]
        );
        
        if (materials.length > 0) {
            const material = materials[0];
            
            try {
                if (material.file_path) {
                    const materialPath = path.join(__dirname, 'materials', material.file_path.substring(1));
                    if (fs.existsSync(materialPath)) {
                        fs.unlinkSync(materialPath);
                    }
                }
            } catch (error) {
                console.error('删除资料文件失败:', material.file_path, error.message);
            }
        }
        
        await connection.execute('DELETE FROM materials WHERE id = ?', [id]);
        
        res.json({ success: true, message: '删除成功' });
    } catch (error) {
        console.error('删除资料失败:', error);
        res.status(500).json({ success: false, message: '删除资料失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/baidu/auth-status', async (req, res) => {
    const baiduPanAPI = new BaiduPanAPI();
    
    try {
        const tokenFile = path.join(__dirname, 'baidu_token.json');
        
        if (fs.existsSync(tokenFile)) {
            const tokenData = JSON.parse(fs.readFileSync(tokenFile, 'utf8'));
            baiduPanAPI.accessToken = tokenData.access_token;
            baiduPanAPI.refreshToken = tokenData.refresh_token;
            baiduPanAPI.tokenExpireTime = tokenData.expire_time;
            
            if (baiduPanAPI.isTokenValid()) {
                res.json({ success: true, authorized: true, message: '已授权' });
            } else {
                res.json({ success: false, authorized: false, message: '授权已过期' });
            }
        } else {
            res.json({ success: false, authorized: false, message: '未授权' });
        }
    } catch (error) {
        console.error('检查授权状态失败:', error);
        res.status(500).json({ success: false, message: '检查授权状态失败' });
    }
});

app.get('/api/baidu/auth-url', async (req, res) => {
    const baiduPanAPI = new BaiduPanAPI();
    
    try {
        const authUrl = baiduPanAPI.getAuthUrl();
        res.json({ success: true, data: { authUrl: authUrl } });
    } catch (error) {
        console.error('获取授权链接失败:', error);
        res.status(500).json({ success: false, message: '获取授权链接失败' });
    }
});

app.post('/api/baidu/auth', async (req, res) => {
    const { code } = req.body;
    const baiduPanAPI = new BaiduPanAPI();
    
    try {
        await baiduPanAPI.getAccessToken(code);
        res.json({ success: true, message: '授权成功' });
    } catch (error) {
        console.error('授权失败:', error);
        res.status(500).json({ success: false, message: '授权失败' });
    }
});

app.post('/api/baidu/sync', async (req, res) => {
    const BaiduPanSync = require('./scripts/syncBaiduPan');
    const sync = new BaiduPanSync();
    
    try {
        await sync.connect();
        await sync.loadToken();
        await sync.syncFiles();
        await sync.disconnect();
        res.json({ success: true, message: '同步成功' });
    } catch (error) {
        console.error('同步失败:', error);
        res.status(500).json({ success: false, message: '同步失败' });
    }
});

app.post('/api/baidu/files', async (req, res) => {
    const baiduPanAPI = new BaiduPanAPI();
    const { path: baiduPath = '/网课资源', fileType = 'all' } = req.body;
    
    try {
        const tokenFile = path.join(__dirname, 'baidu_token.json');
        if (fs.existsSync(tokenFile)) {
            const tokenData = JSON.parse(fs.readFileSync(tokenFile, 'utf8'));
            baiduPanAPI.accessToken = tokenData.access_token;
            baiduPanAPI.refreshToken = tokenData.refresh_token;
            baiduPanAPI.tokenExpireTime = tokenData.expire_time;
            
            if (!baiduPanAPI.isTokenValid()) {
                await baiduPanAPI.refreshAccessToken();
            }
        }
        
        const fileList = await baiduPanAPI.getFileList(baiduPath);
        
        console.log('百度网盘返回的文件列表:', JSON.stringify(fileList, null, 2));
        
        const videoExtensions = ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm'];
        const documentExtensions = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.xlsx', '.xls'];
        
        const filteredFiles = fileList.map(file => ({
            name: file.server_filename,
            path: file.path,
            isDirectory: file.isdir === 1,
            size: file.size,
            modifiedTime: new Date(file.server_ctime * 1000)
        })).filter(file => {
            if (file.isDirectory) {
                return true;
            }
            
            if (fileType === 'all') {
                return true;
            }
            
            const ext = '.' + file.name.split('.').pop().toLowerCase();
            
            if (fileType === 'video') {
                return videoExtensions.includes(ext);
            } else if (fileType === 'document') {
                return documentExtensions.includes(ext);
            }
            
            return true;
        });
        
        res.json({ success: true, data: filteredFiles });
    } catch (error) {
        console.error('获取百度网盘文件列表失败:', error);
        res.status(500).json({ success: false, message: '获取文件列表失败' });
    }
});

app.post('/api/nas/files', async (req, res) => {
    const nasClient = new NASClient();
    const { path: nasPath = '/', dir } = req.body;
    const actualPath = dir || nasPath;
    
    try {
        const files = await nasClient.listFiles(actualPath);
        res.json({ success: true, data: files });
    } catch (error) {
        console.error('获取NAS文件列表失败:', error);
        res.status(500).json({ success: false, message: '获取文件列表失败' });
    }
});

app.post('/api/import/files', async (req, res) => {
    const { source, fileIndex, categoryId, baiduPath, nasPath } = req.body;
    let connection;
    let filename = '';
    
    console.log('导入请求参数:', { source, fileIndex, categoryId, baiduPath, nasPath });
    
    try {
        connection = await getDBConnection();
        
        if (source === 'baidu') {
            const baiduPanAPI = new BaiduPanAPI();
            const tokenFile = path.join(__dirname, 'baidu_token.json');
            
            if (fs.existsSync(tokenFile)) {
                const tokenData = JSON.parse(fs.readFileSync(tokenFile, 'utf8'));
                baiduPanAPI.accessToken = tokenData.access_token;
                baiduPanAPI.refreshToken = tokenData.refresh_token;
                baiduPanAPI.tokenExpireTime = tokenData.expire_time;
                
                if (!baiduPanAPI.isTokenValid()) {
                    await baiduPanAPI.refreshAccessToken();
                }
            }
            
            const fileList = await baiduPanAPI.getFileList(baiduPath || '/网课资源');
            const file = fileList[fileIndex];
            
            console.log('要导入的文件索引:', fileIndex);
            console.log('要导入的文件对象:', JSON.stringify(file, null, 2));
            
            if (file) {
                filename = file.server_filename;
                const ext = path.extname(file.server_filename || '').toLowerCase();
                const videoExtensions = config.baiduNetdisk.videoExtensions;
                const materialExtensions = config.baiduNetdisk.materialExtensions;
                
                if (file.isdir === 1) {
                    const [result] = await connection.execute(
                        `INSERT INTO categories (name, description, parent_id, sort_order)
                         VALUES (?, ?, ?, ?)`,
                        [file.server_filename, `从百度网盘导入: ${file.server_filename}`, categoryId || null, 0]
                    );
                    const newCategoryId = result.insertId;
                    console.log(`创建新分类: ${file.server_filename}, ID: ${newCategoryId}, 父分类: ${categoryId}`);
                    
                    const subFiles = await baiduPanAPI.getFileList(file.path);
                    console.log(`目录 ${file.server_filename} 下有 ${subFiles.length} 个文件`);
                    console.log('子文件列表:', JSON.stringify(subFiles, null, 2));
                    
                    for (const subFile of subFiles) {
                        if (subFile.isdir !== 1) {
                            const subFilename = subFile.server_filename || subFile.name;
                            if (!subFilename) {
                                console.log('跳过没有文件名的文件:', subFile);
                                continue;
                            }
                            const subExt = path.extname(subFilename).toLowerCase();
                            
                            if (videoExtensions.includes(subExt)) {
                                const localPath = path.join(__dirname, 'videos', subFilename);
                                if (!subFile.path) {
                                    console.log('跳过没有路径的文件:', subFile);
                                    continue;
                                }
                                await baiduPanAPI.downloadFile(subFile.path, localPath);
                                
                                await connection.execute(
                                    `INSERT INTO videos (title, description, category_id, file_path, file_size, status)
                                     VALUES (?, ?, ?, ?, ?, ?)`,
                                    [subFilename, '', newCategoryId, `/videos/${subFilename}`, subFile.size, 1]
                                );
                            } else if (materialExtensions.includes(subExt)) {
                                const localPath = path.join(__dirname, 'materials', subFilename);
                                if (!subFile.path) {
                                    console.log('跳过没有路径的文件:', subFile);
                                    continue;
                                }
                                await baiduPanAPI.downloadFile(subFile.path, localPath);
                                
                                await connection.execute(
                                    `INSERT INTO materials (title, description, category_id, file_path, file_size, file_type, status)
                                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                                    [subFilename, '', newCategoryId, `/materials/${subFilename}`, subFile.size, subExt.substring(1), 1]
                                );
                            }
                        }
                    }
                } else if (videoExtensions.includes(ext)) {
                    const localPath = path.join(__dirname, 'videos', file.server_filename);
                    await baiduPanAPI.downloadFile(file.path, localPath);
                    
                    await connection.execute(
                        `INSERT INTO videos (title, description, category_id, file_path, file_size, status)
                         VALUES (?, ?, ?, ?, ?, ?)`,
                        [file.server_filename, '', categoryId, `/videos/${file.server_filename}`, file.size, 1]
                    );
                } else if (materialExtensions.includes(ext)) {
                    const localPath = path.join(__dirname, 'materials', file.server_filename);
                    await baiduPanAPI.downloadFile(file.path, localPath);
                    
                    await connection.execute(
                        `INSERT INTO materials (title, description, category_id, file_path, file_size, file_type, status)
                         VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [file.server_filename, '', categoryId, `/materials/${file.server_filename}`, file.size, ext.substring(1), 1]
                    );
                }
            }
        } else if (source === 'nas') {
            const nasClient = new NASClient();
            const fileList = await nasClient.listFiles(nasPath || '/');
            const file = fileList[fileIndex];
            
            if (file) {
                filename = file.name;
                const ext = path.extname(file.name).toLowerCase();
                const videoExtensions = config.nas.videoExtensions;
                const materialExtensions = config.nas.materialExtensions;
                
                if (file.isDirectory) {
                    const [result] = await connection.execute(
                        `INSERT INTO categories (name, description, parent_id, sort_order)
                         VALUES (?, ?, ?, ?)`,
                        [file.name, `从NAS导入: ${file.name}`, categoryId || null, 0]
                    );
                    const newCategoryId = result.insertId;
                    console.log(`创建新分类: ${file.name}, ID: ${newCategoryId}, 父分类: ${categoryId}`);
                    
                    const subFiles = await nasClient.listFiles(file.path);
                    console.log(`目录 ${file.name} 下有 ${subFiles.length} 个文件`);
                    
                    for (const subFile of subFiles) {
                        if (!subFile.isDirectory) {
                            const subExt = path.extname(subFile.name).toLowerCase();
                            const subFilename = subFile.name;
                            
                            if (videoExtensions.includes(subExt)) {
                                const localPath = path.join(__dirname, 'videos', subFilename);
                                await nasClient.downloadFile(subFile.path, localPath);
                                
                                await connection.execute(
                                    `INSERT INTO videos (title, description, category_id, file_path, file_size, status)
                                     VALUES (?, ?, ?, ?, ?, ?)`,
                                    [subFilename, '', newCategoryId, `/videos/${subFilename}`, subFile.size, 1]
                                );
                            } else if (materialExtensions.includes(subExt)) {
                                const localPath = path.join(__dirname, 'materials', subFilename);
                                await nasClient.downloadFile(subFile.path, localPath);
                                
                                await connection.execute(
                                    `INSERT INTO materials (title, description, category_id, file_path, file_size, file_type, status)
                                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                                    [subFilename, '', newCategoryId, `/materials/${subFilename}`, subFile.size, subExt.substring(1), 1]
                                );
                            }
                        }
                    }
                } else if (videoExtensions.includes(ext)) {
                    const localPath = path.join(__dirname, 'videos', file.name);
                    await nasClient.downloadFile(file.path, localPath);
                    
                    await connection.execute(
                        `INSERT INTO videos (title, description, category_id, file_path, file_size, status)
                         VALUES (?, ?, ?, ?, ?, ?)`,
                        [file.name, '', categoryId, `/videos/${file.name}`, file.size, 1]
                    );
                } else if (materialExtensions.includes(ext)) {
                    const localPath = path.join(__dirname, 'materials', file.name);
                    await nasClient.downloadFile(file.path, localPath);
                    
                    await connection.execute(
                        `INSERT INTO materials (title, description, category_id, file_path, file_size, file_type, status)
                         VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [file.name, '', categoryId, `/materials/${file.name}`, file.size, ext.substring(1), 1]
                    );
                }
            }
        }
        
        res.json({ success: true, message: '导入成功', data: { filename } });
    } catch (error) {
        console.error('导入文件失败:', error);
        res.status(500).json({ success: false, message: '导入失败: ' + error.message, data: { filename } });
    } finally {
        if (connection) await connection.end();
    }
});

app.post('/api/import/upload', upload.single('file'), async (req, res) => {
    let connection;
    
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: '没有上传文件' });
        }
        
        connection = await getDBConnection();
        const { categoryId, title, description } = req.body;
        
        const ext = path.extname(req.file.originalname).toLowerCase();
        const videoExtensions = config.baiduNetdisk.videoExtensions;
        const materialExtensions = config.baiduNetdisk.materialExtensions;
        
        if (videoExtensions.includes(ext)) {
            const targetDir = path.join(__dirname, 'videos');
            if (!fs.existsSync(targetDir)) {
                fs.mkdirSync(targetDir, { recursive: true });
            }
            
            const targetPath = path.join(targetDir, req.file.filename);
            fs.copyFileSync(req.file.path, targetPath);
            fs.unlinkSync(req.file.path);
            
            const [result] = await connection.execute(
                `INSERT INTO videos (title, description, category_id, file_path, file_size, status)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [title || req.file.originalname, description || '', categoryId, `/videos/${req.file.filename}`, req.file.size, 1]
            );
            
            const videoId = result.insertId;
            
            try {
                const thumbnailGenerator = new ThumbnailGenerator();
                const thumbnailDir = path.join(__dirname, 'thumbnails');
                if (!fs.existsSync(thumbnailDir)) {
                    fs.mkdirSync(thumbnailDir, { recursive: true });
                }
                const thumbnailPath = path.join(thumbnailDir, `${videoId}.jpg`);
                await thumbnailGenerator.generateThumbnail(targetPath, thumbnailPath, {
                    timestamp: '00:00:01',
                    width: 320
                });
                console.log(`视频封面生成成功: ${thumbnailPath}`);
            } catch (thumbError) {
                console.error('生成视频封面失败:', thumbError.message);
            }
        } else if (materialExtensions.includes(ext)) {
            const targetDir = path.join(__dirname, 'materials');
            if (!fs.existsSync(targetDir)) {
                fs.mkdirSync(targetDir, { recursive: true });
            }
            
            const targetPath = path.join(targetDir, req.file.filename);
            fs.copyFileSync(req.file.path, targetPath);
            fs.unlinkSync(req.file.path);
            
            await connection.execute(
                `INSERT INTO materials (title, description, category_id, file_path, file_size, file_type, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [title || req.file.originalname, description || '', categoryId, `/materials/${req.file.filename}`, req.file.size, ext.substring(1), 1]
            );
        }
        
        res.json({ success: true, message: '上传成功' });
    } catch (error) {
        console.error('上传文件失败:', error);
        res.status(500).json({ success: false, message: '上传失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.post('/api/import/url', async (req, res) => {
    let connection;
    
    try {
        const { url, title, description, categoryId } = req.body;
        
        if (!url) {
            return res.status(400).json({ success: false, message: '请输入视频URL' });
        }
        
        if (!title) {
            return res.status(400).json({ success: false, message: '请输入视频标题' });
        }
        
        const https = require('https');
        const http = require('http');
        
        const urlObj = new URL(url);
        const protocol = urlObj.protocol === 'https:' ? https : http;
        
        const filename = title.replace(/[^\w\u4e00-\u9fa5\.\-]/g, '_') + '.mp4';
        const targetDir = path.join(__dirname, 'videos');
        
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }
        
        const targetPath = path.join(targetDir, filename);
        
        console.log(`正在下载视频: ${url}`);
        console.log(`保存路径: ${targetPath}`);
        
        await new Promise((resolve, reject) => {
            const request = protocol.get(url, (response) => {
                if (response.statusCode === 301 || response.statusCode === 302) {
                    const redirectUrl = response.headers.location;
                    console.log(`重定向到: ${redirectUrl}`);
                    const redirectProtocol = redirectUrl.startsWith('https') ? https : http;
                    redirectProtocol.get(redirectUrl, (redirectResponse) => {
                        if (redirectResponse.statusCode !== 200) {
                            reject(new Error(`下载失败: HTTP ${redirectResponse.statusCode}`));
                            return;
                        }
                        
                        const fileSize = parseInt(redirectResponse.headers['content-length'] || 0, 10);
                        let downloadedSize = 0;
                        
                        const writer = fs.createWriteStream(targetPath);
                        
                        redirectResponse.on('data', (chunk) => {
                            downloadedSize += chunk.length;
                            writer.write(chunk);
                        });
                        
                        redirectResponse.on('end', () => {
                            writer.end();
                            console.log(`下载完成: ${downloadedSize} bytes`);
                            resolve();
                        });
                        
                        redirectResponse.on('error', (error) => {
                            writer.destroy();
                            reject(new Error(`下载流错误: ${error.message}`));
                        });
                    }).on('error', reject);
                    return;
                }
                
                if (response.statusCode !== 200) {
                    reject(new Error(`下载失败: HTTP ${response.statusCode}`));
                    return;
                }
                
                const fileSize = parseInt(response.headers['content-length'] || 0, 10);
                let downloadedSize = 0;
                
                const writer = fs.createWriteStream(targetPath);
                
                response.on('data', (chunk) => {
                    downloadedSize += chunk.length;
                    writer.write(chunk);
                });
                
                response.on('end', () => {
                    writer.end();
                    console.log(`下载完成: ${downloadedSize} bytes`);
                    resolve();
                });
                
                response.on('error', (error) => {
                    writer.destroy();
                    reject(new Error(`下载流错误: ${error.message}`));
                });
            });
            
            request.on('error', (error) => {
                reject(new Error(`请求错误: ${error.message}`));
            });
            
            request.setTimeout(3600000);
        });
        
        const fileStats = fs.statSync(targetPath);
        const fileSize = fileStats.size;
        
        connection = await getDBConnection();
        
        const [result] = await connection.execute(
            `INSERT INTO videos (title, description, category_id, file_path, file_size, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, NOW())`,
            [title, description || '', categoryId || null, `/videos/${filename}`, fileSize, 1]
        );
        
        const videoId = result.insertId;
        
        let thumbnailGenerated = false;
        try {
            const thumbnailGenerator = new ThumbnailGenerator();
            const thumbnailDir = path.join(__dirname, 'thumbnails');
            if (!fs.existsSync(thumbnailDir)) {
                fs.mkdirSync(thumbnailDir, { recursive: true });
            }
            const thumbnailPath = path.join(thumbnailDir, `${videoId}.jpg`);
            await thumbnailGenerator.generateThumbnail(targetPath, thumbnailPath, {
                timestamp: '00:00:01',
                width: 320
            });
            thumbnailGenerated = true;
            console.log(`视频封面生成成功: ${thumbnailPath}`);
        } catch (thumbError) {
            console.error('生成视频封面失败:', thumbError.message);
        }
        
        res.json({ 
            success: true, 
            message: '导入成功',
            data: {
                filename: filename,
                thumbnail: thumbnailGenerated
            }
        });
    } catch (error) {
        console.error('导入网络视频失败:', error);
        res.status(500).json({ success: false, message: '导入失败: ' + error.message });
    } finally {
        if (connection) await connection.end();
    }
});

app.post('/api/import/parse-url', async (req, res) => {
    try {
        const { url } = req.body;
        
        if (!url) {
            return res.status(400).json({ success: false, message: '请输入视频URL' });
        }
        
        const videoParser = new VideoParser();
        const videoInfo = await videoParser.parseUrl(url);
        
        res.json({
            success: true,
            data: videoInfo
        });
    } catch (error) {
        console.error('解析视频URL失败:', error);
        res.status(400).json({ success: false, message: error.message });
    }
});

app.post('/api/import/bilibili', async (req, res) => {
    let connection;
    
    try {
        const { url, title, description, categoryId, download = true } = req.body;
        
        if (!url) {
            return res.status(400).json({ success: false, message: '请输入B站视频URL' });
        }
        
        const videoParser = new VideoParser();
        
        const videoInfo = await videoParser.parseUrl(url);
        
        if (!videoInfo.success) {
            return res.status(400).json({ success: false, message: videoInfo.message || '解析视频信息失败' });
        }
        
        const videoTitle = title || videoInfo.title;
        const videoDescription = description || videoInfo.description || '';
        
        if (download) {
            const hasYtdlp = await videoParser.checkYtdlp();
            
            if (!hasYtdlp) {
                connection = await getDBConnection();
                
                const [result] = await connection.execute(
                    `INSERT INTO videos (title, description, category_id, status, created_at, source_url)
                     VALUES (?, ?, ?, ?, NOW(), ?)`,
                    [videoTitle, videoDescription, categoryId || null, 0, url]
                );
                
                const videoId = result.insertId;
                
                try {
                    if (videoInfo.cover) {
                        const thumbnailDir = path.join(__dirname, 'thumbnails');
                        if (!fs.existsSync(thumbnailDir)) {
                            fs.mkdirSync(thumbnailDir, { recursive: true });
                        }
                        
                        const thumbnailPath = path.join(thumbnailDir, `${videoId}.jpg`);
                        
                        const coverResponse = await axios.get(videoInfo.cover, {
                            responseType: 'arraybuffer',
                            timeout: 30000
                        });
                        
                        fs.writeFileSync(thumbnailPath, Buffer.from(coverResponse.data));
                        
                        await connection.execute(
                            'UPDATE videos SET thumbnail = ? WHERE id = ?',
                            [`/thumbnails/${videoId}.jpg`, videoId]
                        );
                    }
                } catch (thumbError) {
                    console.error('保存视频封面失败:', thumbError.message);
                }
                
                return res.json({
                    success: true,
                    message: '视频信息解析成功，但未安装yt-dlp，无法下载视频。请先安装yt-dlp: pip install yt-dlp。视频信息已保存，标记为禁用状态。',
                    data: {
                        parsed: true,
                        needDownload: true,
                        videoId: videoId,
                        videoInfo: videoInfo
                    }
                });
            }
            
            try {
                const targetDir = path.join(__dirname, 'videos');
                const downloadResult = await videoParser.downloadBilibili(
                    videoInfo.videoId,
                    targetDir
                );
                
                connection = await getDBConnection();
                
                const [result] = await connection.execute(
                    `INSERT INTO videos (title, description, category_id, file_path, file_size, status, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
                    [videoTitle, videoDescription, categoryId || null, `/videos/${downloadResult.filename}`, downloadResult.fileSize, 1]
                );
                
                const videoId = result.insertId;
                
                let thumbnailGenerated = false;
                
                try {
                    if (videoInfo.cover) {
                        const thumbnailDir = path.join(__dirname, 'thumbnails');
                        if (!fs.existsSync(thumbnailDir)) {
                            fs.mkdirSync(thumbnailDir, { recursive: true });
                        }
                        
                        const thumbnailPath = path.join(thumbnailDir, `${videoId}.jpg`);
                        
                        const coverResponse = await axios.get(videoInfo.cover, {
                            responseType: 'arraybuffer',
                            timeout: 30000
                        });
                        
                        fs.writeFileSync(thumbnailPath, Buffer.from(coverResponse.data));
                        thumbnailGenerated = true;
                        
                        await connection.execute(
                            'UPDATE videos SET thumbnail = ? WHERE id = ?',
                            [`/thumbnails/${videoId}.jpg`, videoId]
                        );
                        
                        console.log(`视频封面保存成功: ${thumbnailPath}`);
                    }
                } catch (thumbError) {
                    console.error('保存视频封面失败:', thumbError.message);
                }
                
                return res.json({
                    success: true,
                    message: 'B站视频导入成功！',
                    data: {
                        videoId: videoId,
                        title: videoTitle,
                        filename: downloadResult.filename,
                        thumbnail: thumbnailGenerated
                    }
                });
                
            } catch (downloadError) {
                console.error('下载B站视频失败:', downloadError.message);
                
                connection = await getDBConnection();
                
                const [result] = await connection.execute(
                    `INSERT INTO videos (title, description, category_id, status, created_at, source_url)
                     VALUES (?, ?, ?, ?, NOW(), ?)`,
                    [videoTitle, videoDescription, categoryId || null, 0, url]
                );
                
                const videoId = result.insertId;
                
                try {
                    if (videoInfo.cover) {
                        const thumbnailDir = path.join(__dirname, 'thumbnails');
                        if (!fs.existsSync(thumbnailDir)) {
                            fs.mkdirSync(thumbnailDir, { recursive: true });
                        }
                        
                        const thumbnailPath = path.join(thumbnailDir, `${videoId}.jpg`);
                        
                        const coverResponse = await axios.get(videoInfo.cover, {
                            responseType: 'arraybuffer',
                            timeout: 30000
                        });
                        
                        fs.writeFileSync(thumbnailPath, Buffer.from(coverResponse.data));
                        
                        await connection.execute(
                            'UPDATE videos SET thumbnail = ? WHERE id = ?',
                            [`/thumbnails/${videoId}.jpg`, videoId]
                        );
                    }
                } catch (thumbError) {
                    console.error('保存视频封面失败:', thumbError.message);
                }
                
                return res.json({
                    success: true,
                    message: `视频信息已保存，但下载失败: ${downloadError.message}。视频已标记为禁用状态，请稍后重试下载。`,
                    data: {
                        videoId: videoId,
                        title: videoTitle,
                        downloaded: false
                    }
                });
            }
        } else {
            connection = await getDBConnection();
            
            const [result] = await connection.execute(
                `INSERT INTO videos (title, description, category_id, status, created_at, source_url)
                 VALUES (?, ?, ?, ?, NOW(), ?)`,
                [videoTitle, videoDescription, categoryId || null, 0, url]
            );
            
            const videoId = result.insertId;
            
            try {
                if (videoInfo.cover) {
                    const thumbnailDir = path.join(__dirname, 'thumbnails');
                    if (!fs.existsSync(thumbnailDir)) {
                        fs.mkdirSync(thumbnailDir, { recursive: true });
                    }
                    
                    const thumbnailPath = path.join(thumbnailDir, `${videoId}.jpg`);
                    
                    const coverResponse = await axios.get(videoInfo.cover, {
                        responseType: 'arraybuffer',
                        timeout: 30000
                    });
                    
                    fs.writeFileSync(thumbnailPath, Buffer.from(coverResponse.data));
                    
                    await connection.execute(
                        'UPDATE videos SET thumbnail = ? WHERE id = ?',
                        [`/thumbnails/${videoId}.jpg`, videoId]
                    );
                    
                    console.log(`视频封面保存成功: ${thumbnailPath}`);
                }
            } catch (thumbError) {
                console.error('保存视频封面失败:', thumbError.message);
            }
            
            return res.json({
                success: true,
                message: '视频信息导入成功（未下载视频文件）',
                data: {
                    videoId: videoId,
                    title: videoTitle,
                    thumbnail: true,
                    downloaded: false
                }
            });
        }
    } catch (error) {
        console.error('导入B站视频失败:', error);
        res.status(500).json({ success: false, message: '导入失败: ' + error.message });
    } finally {
        if (connection) await connection.end();
    }
});

app.get('/api/video-parser/check-ytdlp', async (req, res) => {
    try {
        const videoParser = new VideoParser();
        const hasYtdlp = await videoParser.checkYtdlp();
        
        res.json({
            success: true,
            installed: hasYtdlp,
            message: hasYtdlp ? 'yt-dlp已安装' : 'yt-dlp未安装，请运行: pip install yt-dlp'
        });
    } catch (error) {
        res.json({
            success: false,
            installed: false,
            message: '检查失败: ' + error.message
        });
    }
});

app.post('/api/clear/data', async (req, res) => {
    let connection;
    
    try {
        connection = await getDBConnection();
        const { clearVideos = false, clearMaterials = false } = req.body;
        
        if (clearVideos) {
            await connection.execute('DELETE FROM videos');
            console.log('已清空视频数据');
        }
        
        if (clearMaterials) {
            await connection.execute('DELETE FROM materials');
            console.log('已清空资料数据');
        }
        
        res.json({ success: true, message: '清空成功' });
    } catch (error) {
        console.error('清空数据失败:', error);
        res.status(500).json({ success: false, message: '清空失败' });
    } finally {
        if (connection) await connection.end();
    }
});

app.listen(PORT, () => {
    console.log(`悦课谷视频点播系统已启动`);
    console.log(`服务器地址: http://localhost:${PORT}`);
    console.log(`API文档: http://localhost:${PORT}/`);
});

module.exports = app;