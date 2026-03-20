const axios = require('axios');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

class BaiduPanAPI {
    constructor() {
        this.appKey = config.baiduNetdisk.api.appKey;
        this.secretKey = config.baiduNetdisk.api.secretKey;
        this.signKey = config.baiduNetdisk.api.signKey;
        this.oauthUrl = config.baiduNetdisk.api.oauthUrl;
        this.tokenUrl = config.baiduNetdisk.api.tokenUrl;
        this.apiUrl = config.baiduNetdisk.api.apiUrl;
        this.redirectUri = config.baiduNetdisk.api.redirectUri;
        this.accessToken = null;
        this.refreshToken = null;
        this.tokenExpireTime = null;
    }

    getAuthUrl() {
        const params = new URLSearchParams({
            scope: 'basic,netdisk',
            redirect_uri: 'oob',
            response_type: 'code',
            client_id: this.appKey
        });
        return `${this.oauthUrl}?${params.toString()}`;
    }

    async getAccessToken(code) {
        try {
            const params = new URLSearchParams({
                grant_type: 'authorization_code',
                code: code,
                client_id: this.appKey,
                client_secret: this.secretKey,
                redirect_uri: 'oob'
            });

            const response = await axios.post(this.tokenUrl, params, {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });

            const data = response.data;
            this.accessToken = data.access_token;
            this.refreshToken = data.refresh_token;
            this.tokenExpireTime = Date.now() + (data.expires_in * 1000);

            this.saveToken();

            console.log('获取access_token成功');
            return data;
        } catch (error) {
            console.error('获取access_token失败:', error.response?.data || error.message);
            throw error;
        }
    }

    saveToken() {
        try {
            const tokenData = {
                access_token: this.accessToken,
                refresh_token: this.refreshToken,
                expire_time: this.tokenExpireTime
            };
            fs.writeFileSync(path.join(__dirname, '../baidu_token.json'), JSON.stringify(tokenData, null, 2));
            console.log('保存token成功');
        } catch (error) {
            console.error('保存token失败:', error.message);
        }
    }

    async refreshAccessToken() {
        try {
            const params = new URLSearchParams({
                grant_type: 'refresh_token',
                refresh_token: this.refreshToken,
                client_id: this.appKey,
                client_secret: this.secretKey
            });

            const response = await axios.post(this.tokenUrl, params, {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });

            const data = response.data;
            this.accessToken = data.access_token;
            this.refreshToken = data.refresh_token;
            this.tokenExpireTime = Date.now() + (data.expires_in * 1000);

            this.saveToken();

            console.log('刷新access_token成功');
            return data;
        } catch (error) {
            console.error('刷新access_token失败:', error.response?.data || error.message);
            throw error;
        }
    }

    async ensureAccessToken() {
        if (!this.accessToken || (this.tokenExpireTime && Date.now() >= this.tokenExpireTime - 60000)) {
            if (this.refreshToken) {
                await this.refreshAccessToken();
            } else {
                throw new Error('未授权，请先进行OAuth认证');
            }
        }
    }

    isTokenValid() {
        if (!this.accessToken) {
            return false;
        }
        if (!this.tokenExpireTime) {
            return false;
        }
        return Date.now() < this.tokenExpireTime;
    }

    async request(method, endpoint, params = {}) {
        await this.ensureAccessToken();

        const url = `${this.apiUrl}${endpoint}?access_token=${this.accessToken}`;
        
        try {
            const response = await axios({
                method: method,
                url: url,
                data: params,
                responseType: 'json',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Accept': 'application/json',
                    'Accept-Charset': 'utf-8'
                }
            });

            return response.data;
        } catch (error) {
            const errorData = error.response?.data;
            const errorCode = errorData?.error_code;
            const errorMsg = errorData?.error_msg;

            console.error(`请求失败 ${endpoint}:`, errorData || error.message);

            if (errorCode === 31045 || errorCode === 31061 || errorCode === 31062) {
                console.log('access_token无效，尝试刷新token...');
                try {
                    await this.refreshAccessToken();
                    const newUrl = `${this.apiUrl}${endpoint}?access_token=${this.accessToken}`;
                    const retryResponse = await axios({
                        method: method,
                        url: newUrl,
                        data: params,
                        responseType: 'json',
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded',
                            'Accept': 'application/json',
                            'Accept-Charset': 'utf-8'
                        }
                    });
                    return retryResponse.data;
                } catch (retryError) {
                    console.error('刷新token后重试失败:', retryError.response?.data || retryError.message);
                    throw retryError;
                }
            }

            throw error;
        }
    }

    async getFileList(dir = '/') {
        try {
            await this.ensureAccessToken();
            
            const url = `${this.apiUrl}/file?method=list&dir=${encodeURIComponent(dir)}&access_token=${this.accessToken}`;
            
            const response = await axios.get(url, {
                responseType: 'json',
                headers: {
                    'Accept': 'application/json',
                    'Accept-Charset': 'utf-8'
                }
            });
            
            const data = response.data;
            
            if (data.errno === 0 && data.list) {
                return data.list;
            } else {
                throw new Error(data.errmsg || '获取文件列表失败');
            }
        } catch (error) {
            console.error('获取文件列表失败:', error.response?.data || error.message);
            throw error;
        }
    }

    async getFileMeta(path) {
        try {
            await this.ensureAccessToken();
            
            const url = `${this.apiUrl}/file?method=meta&access_token=${this.accessToken}&path=${encodeURIComponent(path)}`;
            
            const response = await axios.get(url, {
                responseType: 'json',
                headers: {
                    'Accept': 'application/json',
                    'Accept-Charset': 'utf-8'
                }
            });
            
            if (response.data.errno === 0 && response.data.list) {
                return response.data.list[0];
            } else {
                throw new Error(response.data.errmsg || '获取文件信息失败');
            }
        } catch (error) {
            console.error('获取文件信息失败:', error.response?.data || error.message);
            throw error;
        }
    }

    async getDownloadLink(path) {
        try {
            await this.ensureAccessToken();
            
            const url = `${this.apiUrl}/file?method=download&access_token=${this.accessToken}&path=${encodeURIComponent(path)}`;
            
            const response = await axios.get(url, {
                responseType: 'json',
                headers: {
                    'Accept': 'application/json',
                    'Accept-Charset': 'utf-8'
                }
            });
            
            if (response.data.errno === 0 && response.data.link) {
                return response.data.link;
            } else {
                console.error('获取下载链接失败，错误信息:', response.data);
                throw new Error(response.data.errmsg || '获取下载链接失败');
            }
        } catch (error) {
            console.error('获取下载链接失败:', error.response?.data || error.message);
            console.error('完整错误:', error);
            throw error;
        }
    }

    async downloadFile(remotePath, localPath, onProgress = null) {
        try {
            const downloadUrl = await this.getDownloadLink(remotePath);
            
            const https = require('https');
            const http = require('http');
            
            return new Promise((resolve, reject) => {
                const protocol = downloadUrl.startsWith('https') ? https : http;
                
                const request = protocol.get(downloadUrl, (response) => {
                    if (response.statusCode !== 200) {
                        reject(new Error(`下载失败: HTTP ${response.statusCode}`));
                        return;
                    }
                    
                    const totalLength = parseInt(response.headers['content-length'], 10);
                    let downloadedLength = 0;
                    
                    const dir = path.dirname(localPath);
                    if (!fs.existsSync(dir)) {
                        fs.mkdirSync(dir, { recursive: true });
                    }
                    
                    const writer = fs.createWriteStream(localPath);
                    
                    response.on('data', (chunk) => {
                        downloadedLength += chunk.length;
                        writer.write(chunk);
                        if (onProgress && totalLength) {
                            onProgress(downloadedLength, totalLength);
                        }
                    });
                    
                    response.on('end', () => {
                        writer.end();
                        console.log(`下载完成: ${remotePath}`);
                        resolve(localPath);
                    });
                    
                    response.on('error', (error) => {
                        writer.destroy();
                        reject(new Error(`下载流错误: ${error.message}`));
                    });
                });
                
                request.on('error', (error) => {
                    reject(new Error(`请求错误: ${error.message}`));
                });
                
                request.on('timeout', () => {
                    request.destroy();
                    reject(new Error('下载超时'));
                });
                
                request.setTimeout(3600000); // 1小时超时
            });
        } catch (error) {
            console.error('下载文件失败:', error.message);
            throw error;
        }
    }

    async searchFiles(keyword, dir = '/') {
        try {
            const params = new URLSearchParams({
                method: 'search',
                key: keyword,
                dir: dir
            });

            const response = await this.request('GET', `/file?${params.toString()}`);
            
            if (response.errno === 0 && response.list) {
                return response.list;
            } else {
                throw new Error(response.errmsg || '搜索文件失败');
            }
        } catch (error) {
            console.error('搜索文件失败:', error.message);
            throw error;
        }
    }

    async getVideoPlayLink(filePath) {
        try {
            await this.ensureAccessToken();
            
            const url = `${this.apiUrl}/file?method=streaming&access_token=${this.accessToken}&path=${encodeURIComponent(filePath)}`;
            
            const response = await axios.get(url, {
                responseType: 'json',
                headers: {
                    'Accept': 'application/json',
                    'Accept-Charset': 'utf-8'
                }
            });
            
            if (response.data.errno === 0 && response.data.list && response.data.list[0]) {
                const fileInfo = response.data.list[0];
                return {
                    playLink: fileInfo.url,
                    fileName: fileInfo.server_filename,
                    fileSize: fileInfo.size,
                    fileType: path.extname(fileInfo.server_filename).substring(1)
                };
            } else {
                throw new Error(response.data.errmsg || '获取视频播放链接失败');
            }
        } catch (error) {
            console.error('获取视频播放链接失败:', error.response?.data || error.message);
            throw error;
        }
    }

    async getQuota() {
        try {
            const params = new URLSearchParams({
                method: 'info'
            });

            const response = await this.request('GET', `/quota?${params.toString()}`);
            
            if (response.errno === 0) {
                return response;
            } else {
                throw new Error(response.errmsg || '获取配额信息失败');
            }
        } catch (error) {
            console.error('获取配额信息失败:', error.message);
            throw error;
        }
    }
}

module.exports = BaiduPanAPI;
