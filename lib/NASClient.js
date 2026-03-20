const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const config = require('../config');

class NASClient {
    constructor() {
        this.nasAddress = config.nas?.address || '\\\\192.168.0.107';
        this.nasUsername = config.nas?.username || '';
        this.nasPassword = config.nas?.password || '';
        this.isConnected = false;
    }

    async connect() {
        try {
            console.log('尝试连接NAS服务器:', this.nasAddress);
            
            if (this.nasUsername && this.nasPassword) {
                try {
                    const command = `net use ${this.nasAddress} /user:${this.nasUsername} ${this.nasPassword}`;
                    const { stdout, stderr } = await execAsync(command);
                    console.log('NAS连接命令输出:', stdout);
                    if (stderr && !stderr.includes('已经存在') && !stderr.includes('找不到网络路径')) {
                        console.warn('NAS连接警告:', stderr);
                    }
                } catch (error) {
                    console.warn('NAS连接命令执行失败，但将继续尝试操作:', error.message);
                }
            }
            
            this.isConnected = true;
            console.log('NAS服务器连接状态设置为已连接');
            return true;
        } catch (error) {
            console.error('连接NAS服务器失败:', error.message);
            this.isConnected = false;
            return false;
        }
    }

    async disconnect() {
        try {
            if (this.nasUsername && this.nasPassword) {
                const command = `net use ${this.nasAddress} /delete`;
                const { stdout, stderr } = await execAsync(command);
                console.log('NAS断开连接命令输出:', stdout);
            }
            this.isConnected = false;
            console.log('NAS服务器断开连接成功');
            return true;
        } catch (error) {
            console.error('断开NAS服务器连接失败:', error.message);
            return false;
        }
    }

    async listFiles(dir = '/') {
        try {
            if (!this.isConnected) {
                await this.connect();
            }
            
            let nasPath;
            if (dir === '/' || dir === '') {
                nasPath = this.nasAddress;
            } else {
                nasPath = this.nasAddress + dir.replace(/\//g, '\\');
            }
            
            console.log('扫描NAS目录:', nasPath);
            
            if (!fs.existsSync(nasPath)) {
                console.error('NAS目录不存在:', nasPath);
                return [];
            }
            
            const files = fs.readdirSync(nasPath, { withFileTypes: true });
            const fileList = [];
            const excludedDirs = [
                '.verysync', '.git', '.svn', 'System Volume Information', '$RECYCLE.BIN',
                'node_modules', 'venv', 'env', 'build', 'dist',
                'Program Files', 'Program Files (x86)', 'Windows', 'WinSxS',
                'AppData', 'Local Settings', 'ProgramData', 'Microsoft',
                'MATLAB', 'Adobe', 'Autodesk', 'Microsoft Office',
                'Java', 'Python', 'Ruby', 'Perl',
                'npm', 'yarn', 'composer', 'bower',
                'node', 'php', 'mysql', 'apache', 'nginx',
                'wwwroot', 'vendor', 'node_modules', 'bower_components',
                'tests', 'test', 'docs', 'documentation',
                'examples', 'sample', 'samples', 'demo', 'demos'
            ];
            
            for (const file of files) {
                // 跳过隐藏目录、系统目录和大型目录
                if (file.isDirectory && (
                    file.name.startsWith('.') || 
                    excludedDirs.includes(file.name) ||
                    file.name.includes('Program Files') ||
                    file.name.includes('Windows') ||
                    file.name.includes('AppData') ||
                    file.name.includes('wwwroot') ||
                    file.name.includes('vendor') ||
                    file.name.includes('node_modules')
                )) {
                    console.log('跳过目录:', file.name);
                    continue;
                }
                
                try {
                    const filePath = nasPath + '\\' + file.name;
                    const relativePath = (dir === '/' ? '' : dir) + '/' + file.name;
                    const stats = fs.statSync(filePath);
                    
                    fileList.push({
                        name: file.name,
                        path: relativePath,
                        fullPath: filePath,
                        isDirectory: file.isDirectory(),
                        size: stats.size,
                        modifiedTime: stats.mtime,
                        createdTime: stats.birthtime
                    });
                } catch (error) {
                    console.warn('无法读取文件信息:', file.name, ':', error.message);
                    continue;
                }
            }
            
            console.log(`扫描到 ${fileList.length} 个文件/目录`);
            return fileList;
        } catch (error) {
            console.error('扫描NAS目录失败:', error.message);
            throw error;
        }
    }

    async scanVideos(dir = '/', videoExtensions = ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm']) {
        try {
            const files = await this.listFiles(dir);
            const videos = [];
            
            for (const file of files) {
                if (file.isDirectory) {
                    const subVideos = await this.scanVideos(file.path, videoExtensions);
                    videos.push(...subVideos);
                } else {
                    const ext = path.extname(file.name).toLowerCase();
                    if (videoExtensions.includes(ext)) {
                        videos.push({
                            name: file.name,
                            path: file.path,
                            fullPath: file.fullPath,
                            size: file.size,
                            modifiedTime: file.modifiedTime,
                            fileType: ext.substring(1)
                        });
                    }
                }
            }
            
            return videos;
        } catch (error) {
            console.error('扫描NAS视频失败:', error.message);
            throw error;
        }
    }

    async downloadFile(remotePath, localPath, onProgress = null) {
        try {
            if (!this.isConnected) {
                await this.connect();
            }
            
            let nasFilePath;
            if (remotePath === '/' || remotePath === '') {
                nasFilePath = this.nasAddress;
            } else {
                nasFilePath = this.nasAddress + remotePath.replace(/\//g, '\\');
            }
            
            console.log('从NAS下载文件:', nasFilePath, '->', localPath);
            
            if (!fs.existsSync(nasFilePath)) {
                throw new Error('NAS文件不存在: ' + nasFilePath);
            }
            
            const stats = fs.statSync(nasFilePath);
            const totalSize = stats.size;
            let downloadedSize = 0;
            
            const dir = path.dirname(localPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            
            const readStream = fs.createReadStream(nasFilePath);
            const writeStream = fs.createWriteStream(localPath);
            
            readStream.on('data', (chunk) => {
                downloadedSize += chunk.length;
                if (onProgress && totalSize > 0) {
                    onProgress(downloadedSize, totalSize);
                }
            });
            
            return new Promise((resolve, reject) => {
                readStream.pipe(writeStream);
                writeStream.on('finish', () => {
                    console.log('NAS文件下载完成:', localPath);
                    resolve(localPath);
                });
                writeStream.on('error', reject);
                readStream.on('error', reject);
            });
        } catch (error) {
            console.error('从NAS下载文件失败:', error.message);
            throw error;
        }
    }

    async fileExists(remotePath) {
        try {
            if (!this.isConnected) {
                await this.connect();
            }
            
            let nasFilePath;
            if (remotePath === '/' || remotePath === '') {
                nasFilePath = this.nasAddress;
            } else {
                nasFilePath = this.nasAddress + remotePath.replace(/\//g, '\\');
            }
            
            return fs.existsSync(nasFilePath);
        } catch (error) {
            console.error('检查NAS文件存在性失败:', error.message);
            return false;
        }
    }

    async getFileInfo(remotePath) {
        try {
            if (!this.isConnected) {
                await this.connect();
            }
            
            let nasFilePath;
            if (remotePath === '/' || remotePath === '') {
                nasFilePath = this.nasAddress;
            } else {
                nasFilePath = this.nasAddress + remotePath.replace(/\//g, '\\');
            }
            
            if (!fs.existsSync(nasFilePath)) {
                throw new Error('NAS文件不存在: ' + nasFilePath);
            }
            
            const stats = fs.statSync(nasFilePath);
            
            return {
                name: path.basename(remotePath),
                path: remotePath,
                fullPath: nasFilePath,
                size: stats.size,
                modifiedTime: stats.mtime,
                createdTime: stats.birthtime,
                isDirectory: stats.isDirectory()
            };
        } catch (error) {
            console.error('获取NAS文件信息失败:', error.message);
            throw error;
        }
    }
}

module.exports = NASClient;