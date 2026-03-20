const mysql = require('mysql2/promise');
const config = require('./config');

async function fixEncoding() {
    const connection = await mysql.createConnection({
        ...config.database,
        charset: 'utf8mb4',
        collation: 'utf8mb4_unicode_ci'
    });
    
    try {
        console.log('开始修复数据库编码...');
        
        // 修复materials表
        const [materials] = await connection.execute('SELECT id, title, description FROM materials');
        console.log(`找到 ${materials.length} 条资料记录`);
        
        for (const material of materials) {
            if (material.title) {
                // 尝试修复编码
                let fixedTitle = material.title;
                let fixedDescription = material.description || '';
                
                // 尝试从错误的UTF-8编码中恢复
                try {
                    // 如果数据是错误的UTF-8编码，尝试重新编码
                    const buffer = Buffer.from(material.title, 'binary');
                    fixedTitle = buffer.toString('utf8');
                } catch (e) {
                    console.log(`无法修复资料 ${material.id} 的标题: ${material.title}`);
                }
                
                try {
                    if (material.description) {
                        const buffer = Buffer.from(material.description, 'binary');
                        fixedDescription = buffer.toString('utf8');
                    }
                } catch (e) {
                    console.log(`无法修复资料 ${material.id} 的描述`);
                }
                
                // 更新数据库
                await connection.execute(
                    'UPDATE materials SET title = ?, description = ? WHERE id = ?',
                    [fixedTitle, fixedDescription, material.id]
                );
                
                console.log(`修复资料 ${material.id}: ${material.title} -> ${fixedTitle}`);
            }
        }
        
        // 修复videos表
        const [videos] = await connection.execute('SELECT id, title, description FROM videos');
        console.log(`找到 ${videos.length} 条视频记录`);
        
        for (const video of videos) {
            if (video.title) {
                let fixedTitle = video.title;
                let fixedDescription = video.description || '';
                
                try {
                    const buffer = Buffer.from(video.title, 'binary');
                    fixedTitle = buffer.toString('utf8');
                } catch (e) {
                    console.log(`无法修复视频 ${video.id} 的标题: ${video.title}`);
                }
                
                try {
                    if (video.description) {
                        const buffer = Buffer.from(video.description, 'binary');
                        fixedDescription = buffer.toString('utf8');
                    }
                } catch (e) {
                    console.log(`无法修复视频 ${video.id} 的描述`);
                }
                
                await connection.execute(
                    'UPDATE videos SET title = ?, description = ? WHERE id = ?',
                    [fixedTitle, fixedDescription, video.id]
                );
                
                console.log(`修复视频 ${video.id}: ${video.title} -> ${fixedTitle}`);
            }
        }
        
        console.log('编码修复完成！');
    } catch (error) {
        console.error('修复编码失败:', error);
    } finally {
        await connection.end();
    }
}

fixEncoding();