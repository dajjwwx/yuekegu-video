const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');

class AuthService {
    constructor() {
        this.dbConfig = config.database;
    }

    async hashPassword(password) {
        const salt = await bcrypt.genSalt(10);
        return await bcrypt.hash(password, salt);
    }

    async comparePassword(password, hash) {
        return await bcrypt.compare(password, hash);
    }

    generateToken(userId, role = 'user') {
        return jwt.sign(
            { userId, role },
            config.jwt.secret || 'yuekegu-secret-key-2024',
            { expiresIn: config.jwt.expiresIn || '7d' }
        );
    }

    verifyToken(token) {
        try {
            return jwt.verify(token, config.jwt.secret || 'yuekegu-secret-key-2024');
        } catch (error) {
            return null;
        }
    }

    async register(username, password, email, role = 'user') {
        let connection;
        try {
            connection = await mysql.createConnection(this.dbConfig);

            const [existingUsers] = await connection.execute(
                'SELECT id FROM users WHERE username = ? OR email = ?',
                [username, email]
            );

            if (existingUsers.length > 0) {
                throw new Error('用户名或邮箱已存在');
            }

            const hashedPassword = await this.hashPassword(password);

            const [result] = await connection.execute(
                'INSERT INTO users (username, password, email, role) VALUES (?, ?, ?, ?)',
                [username, hashedPassword, email, role]
            );

            return {
                success: true,
                userId: result.insertId,
                message: '注册成功'
            };
        } catch (error) {
            console.error('注册失败:', error);
            throw error;
        } finally {
            if (connection) await connection.end();
        }
    }

    async login(username, password) {
        let connection;
        try {
            connection = await mysql.createConnection(this.dbConfig);

            const [users] = await connection.execute(
                'SELECT id, username, password, role FROM users WHERE username = ?',
                [username]
            );

            if (users.length === 0) {
                throw new Error('用户名或密码错误');
            }

            const user = users[0];
            const isPasswordValid = await this.comparePassword(password, user.password);

            if (!isPasswordValid) {
                throw new Error('用户名或密码错误');
            }

            const token = this.generateToken(user.id, user.role);

            return {
                success: true,
                token,
                user: {
                    id: user.id,
                    username: user.username,
                    role: user.role
                },
                message: '登录成功'
            };
        } catch (error) {
            console.error('登录失败:', error);
            throw error;
        } finally {
            if (connection) await connection.end();
        }
    }

    async getUserById(userId) {
        let connection;
        try {
            connection = await mysql.createConnection(this.dbConfig);

            const [users] = await connection.execute(
                'SELECT id, username, email, role, created_at FROM users WHERE id = ?',
                [userId]
            );

            if (users.length === 0) {
                return null;
            }

            return users[0];
        } catch (error) {
            console.error('获取用户信息失败:', error);
            throw error;
        } finally {
            if (connection) await connection.end();
        }
    }

    async updatePassword(userId, oldPassword, newPassword) {
        let connection;
        try {
            connection = await mysql.createConnection(this.dbConfig);

            const [users] = await connection.execute(
                'SELECT password FROM users WHERE id = ?',
                [userId]
            );

            if (users.length === 0) {
                throw new Error('用户不存在');
            }

            const isPasswordValid = await this.comparePassword(oldPassword, users[0].password);

            if (!isPasswordValid) {
                throw new Error('原密码错误');
            }

            const hashedPassword = await this.hashPassword(newPassword);

            await connection.execute(
                'UPDATE users SET password = ? WHERE id = ?',
                [hashedPassword, userId]
            );

            return {
                success: true,
                message: '密码修改成功'
            };
        } catch (error) {
            console.error('修改密码失败:', error);
            throw error;
        } finally {
            if (connection) await connection.end();
        }
    }

    async getAllUsers(page = 1, limit = 20) {
        let connection;
        try {
            connection = await mysql.createConnection(this.dbConfig);

            const offset = (page - 1) * limit;

            const [users] = await connection.execute(
                'SELECT id, username, email, role, created_at FROM users LIMIT ? OFFSET ?',
                [limit, offset]
            );

            const [count] = await connection.execute(
                'SELECT COUNT(*) as total FROM users'
            );

            return {
                success: true,
                data: users,
                pagination: {
                    page,
                    limit,
                    total: count[0].total,
                    totalPages: Math.ceil(count[0].total / limit)
                }
            };
        } catch (error) {
            console.error('获取用户列表失败:', error);
            throw error;
        } finally {
            if (connection) await connection.end();
        }
    }

    async updateUserRole(userId, role) {
        let connection;
        try {
            connection = await mysql.createConnection(this.dbConfig);

            await connection.execute(
                'UPDATE users SET role = ? WHERE id = ?',
                [role, userId]
            );

            return {
                success: true,
                message: '用户角色更新成功'
            };
        } catch (error) {
            console.error('更新用户角色失败:', error);
            throw error;
        } finally {
            if (connection) await connection.end();
        }
    }

    async deleteUser(userId) {
        let connection;
        try {
            connection = await mysql.createConnection(this.dbConfig);

            await connection.execute(
                'DELETE FROM users WHERE id = ?',
                [userId]
            );

            return {
                success: true,
                message: '用户删除成功'
            };
        } catch (error) {
            console.error('删除用户失败:', error);
            throw error;
        } finally {
            if (connection) await connection.end();
        }
    }
}

module.exports = AuthService;