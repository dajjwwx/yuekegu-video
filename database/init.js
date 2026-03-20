const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const config = require('../config');

const dbConfig = config.database;

async function initDatabase() {
    let connection;
    try {
        connection = await mysql.createConnection({
            host: dbConfig.host,
            user: dbConfig.user,
            password: dbConfig.password,
            charset: dbConfig.charset
        });

        console.log('已连接到MySQL服务器');

        const schemaPath = path.join(__dirname, 'schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');

        const statements = schema.split(';').filter(stmt => stmt.trim());
        
        for (const statement of statements) {
            if (statement.trim()) {
                if (statement.trim().toUpperCase().startsWith('USE')) {
                    await connection.query(statement);
                } else {
                    await connection.execute(statement);
                }
            }
        }

        console.log('数据库 yuekegu_video 创建成功！');
        console.log('数据表创建成功！');

    } catch (error) {
        console.error('数据库初始化失败:', error.message);
        throw error;
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

if (require.main === module) {
    initDatabase().catch(console.error);
}

module.exports = { initDatabase, dbConfig };
