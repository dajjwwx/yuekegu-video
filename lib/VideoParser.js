const axios = require('axios');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

class VideoParser {
    constructor() {
        this.supportedPlatforms = ['bilibili', 'youtube'];
    }

    async parseUrl(url) {
        const urlStr = url.trim();
        
        if (this.isBilibili(urlStr)) {
            return await this.parseBilibili(urlStr);
        } else if (this.isYoutube(urlStr)) {
            return await this.parseYoutube(urlStr);
        } else {
            return await this.parseGenericVideo(urlStr);
        }
    }

    isBilibili(url) {
        return url.includes('bilibili.com') || url.includes('b23.tv');
    }

    isYoutube(url) {
        return url.includes('youtube.com') || url.includes('youtu.be');
    }

    async parseBilibili(url) {
        let bvid = '';
        
        if (url.includes('b23.tv')) {
            const realUrl = await this.resolveShortUrl(url);
            url = realUrl;
        }
        
        const bvidMatch = url.match(/BV[\w]+/);
        if (bvidMatch) {
            bvid = bvidMatch[0];
        } else {
            const aidMatch = url.match(/av(\d+)/i);
            if (aidMatch) {
                bvid = await this.getBvidByAid(aidMatch[1]);
            } else {
                throw new Error('无法从URL中提取B站视频ID');
            }
        }
        
        return await this.getBilibiliInfo(bvid);
    }

    async resolveShortUrl(shortUrl) {
        try {
            const response = await axios.get(shortUrl, {
                maxRedirects: 5,
                timeout: 10000
            });
            return response.request.res.responseUrl || shortUrl;
        } catch (error) {
            console.error('解析短链接失败:', error.message);
            return shortUrl;
        }
    }

    async getBvidByAid(aid) {
        try {
            const response = await axios.get(
                `https://api.bilibili.com/x/web-interface/view?aid=${aid}`,
                { timeout: 10000 }
            );
            if (response.data && response.data.data && response.data.data.bvid) {
                return response.data.data.bvid;
            }
            throw new Error('无法获取BV号');
        } catch (error) {
            console.error('获取BV号失败:', error.message);
            throw new Error('获取视频信息失败');
        }
    }

    async getBilibiliInfo(bvid) {
        try {
            const response = await axios.get(
                `https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`,
                {
                    timeout: 10000,
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Referer': 'https://www.bilibili.com'
                    }
                }
            );
            
            if (!response.data || response.data.code !== 0) {
                throw new Error(response.data?.message || '获取视频信息失败');
            }
            
            const data = response.data.data;
            
            let description = data.desc || '';
            if (description.length > 500) {
                description = description.substring(0, 500) + '...';
            }
            
            let duration = data.duration || 0;
            const minutes = Math.floor(duration / 60);
            const seconds = duration % 60;
            const durationStr = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            
            const pic = data.pic ? data.pic.replace('http:', 'https:') : '';
            
            const owner = data.owner || {};
            
            return {
                success: true,
                platform: 'bilibili',
                videoId: bvid,
                aid: data.aid,
                title: data.title,
                description: description,
                cover: pic,
                duration: durationStr,
                durationSeconds: data.duration,
                author: owner.name || '未知',
                viewCount: data.stat?.view || 0,
                likeCount: data.stat?.like || 0,
                coinCount: data.stat?.coin || 0,
                favoriteCount: data.stat?.favorite || 0,
                shareCount: data.stat?.share || 0,
                commentCount: data.stat?.reply || 0,
                publishTime: new Date(data.pubdate * 1000).toISOString(),
                category: owner.name || 'B站视频',
                tags: data.tag ? data.tag.map(t => t.tag_name).slice(0, 5) : [],
                url: `https://www.bilibili.com/video/${bvid}`
            };
        } catch (error) {
            console.error('获取B站视频信息失败:', error.message);
            throw new Error(`获取B站视频信息失败: ${error.message}`);
        }
    }

    async parseYoutube(url) {
        let videoId = '';
        
        const ytMatch = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
        if (ytMatch) {
            videoId = ytMatch[1];
        } else {
            throw new Error('无法从URL中提取YouTube视频ID');
        }
        
        try {
            const response = await axios.get(
                `https://www.googleapis.com/youtube/v3/videos?id=${videoId}&key=YOUR_API_KEY&part=snippet,statistics`,
                { timeout: 10000 }
            );
            
            if (response.data.items && response.data.items.length > 0) {
                const item = response.data.items[0];
                return {
                    success: true,
                    platform: 'youtube',
                    videoId: videoId,
                    title: item.snippet.title,
                    description: item.snippet.description,
                    cover: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url,
                    author: item.snippet.channelTitle,
                    viewCount: parseInt(item.statistics?.viewCount || 0),
                    likeCount: parseInt(item.statistics?.likeCount || 0),
                    commentCount: parseInt(item.statistics?.commentCount || 0),
                    publishTime: item.snippet.publishedAt,
                    url: `https://www.youtube.com/watch?v=${videoId}`
                };
            }
            throw new Error('视频不存在');
        } catch (error) {
            console.error('获取YouTube视频信息失败:', error.message);
            throw new Error(`获取YouTube视频信息失败: ${error.message}`);
        }
    }

    async parseGenericVideo(url) {
        try {
            const urlObj = new URL(url);
            const response = await axios.head(url, {
                timeout: 10000,
                maxRedirects: 5
            });
            
            const contentType = response.headers['content-type'] || '';
            const contentLength = parseInt(response.headers['content-length'] || 0, 10);
            
            const isVideo = contentType.includes('video') || 
                           /\.(mp4|avi|mkv|mov|wmv|flv|webm|3gp)(\?.*)?$/i.test(url);
            
            if (!isVideo) {
                throw new Error('URL不指向视频文件');
            }
            
            const filename = path.basename(urlObj.pathname) || 'video.mp4';
            const title = filename.replace(/\.[^/.]+$/, '');
            
            return {
                success: true,
                platform: 'generic',
                videoId: '',
                title: title,
                description: '',
                cover: '',
                duration: '',
                fileSize: contentLength,
                url: url,
                filename: filename
            };
        } catch (error) {
            console.error('解析视频URL失败:', error.message);
            throw new Error(`解析视频URL失败: ${error.message}`);
        }
    }

    async downloadBilibili(bvid, targetDir, options = {}) {
        const ytdlpPath = options.ytdlpPath || 'yt-dlp';
        
        return new Promise(async (resolve, reject) => {
            try {
                if (!fs.existsSync(targetDir)) {
                    fs.mkdirSync(targetDir, { recursive: true });
                }
                
                const outputPath = path.join(targetDir, '%(title)s.%(ext)s');
                
                const cmd = `${ytdlpPath} "https://www.bilibili.com/video/${bvid}" -o "${outputPath}" --format mp4 --no-playlist`;
                
                console.log('执行下载命令:', cmd);
                
                exec(cmd, { maxBuffer: 1024 * 1024 * 1024 }, async (error, stdout, stderr) => {
                    if (error) {
                        console.error('下载失败:', error.message);
                        console.error('stderr:', stderr);
                        
                        if (stderr.includes('yt-dlp') || error.message.includes('yt-dlp')) {
                            reject(new Error('请先安装yt-dlp: pip install yt-dlp'));
                        } else {
                            reject(new Error(`下载失败: ${error.message}`));
                        }
                        return;
                    }
                    
                    console.log('下载输出:', stdout);
                    
                    const files = fs.readdirSync(targetDir);
                    const videoFile = files.find(f => f.endsWith('.mp4'));
                    
                    if (videoFile) {
                        const filePath = path.join(targetDir, videoFile);
                        const stats = fs.statSync(filePath);
                        
                        resolve({
                            success: true,
                            filename: videoFile,
                            filePath: filePath,
                            fileSize: stats.size
                        });
                    } else {
                        reject(new Error('未找到下载的视频文件'));
                    }
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    async checkYtdlp() {
        return new Promise((resolve) => {
            exec('yt-dlp --version', (error, stdout, stderr) => {
                if (error) {
                    resolve(false);
                } else {
                    resolve(true);
                }
            });
        });
    }
}

module.exports = VideoParser;
