const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const ffmpegPath = require('ffmpeg-static');

class ThumbnailGenerator {
    constructor() {
        this.ffmpegPath = ffmpegPath;
        this.outputDir = path.join(__dirname, '..', 'thumbnails');
        
        if (!fs.existsSync(this.outputDir)) {
            fs.mkdirSync(this.outputDir, { recursive: true });
        }
    }

    async generateThumbnail(videoPath, outputPath, options = {}) {
        const {
            timestamp = '00:00:01',
            width = 320,
            height = null,
            quality = 2
        } = options;
        
        return new Promise((resolve, reject) => {
            const args = [
                '-ss', timestamp,
                '-i', videoPath,
                '-vframes', '1',
                '-q:v', quality.toString(),
                '-vf', `scale=${width}:${height || -1}`
            ];
            
            if (outputPath) {
                args.push(outputPath);
            } else {
                args.push('-f', 'image2', 'pipe:1');
            }
            
            const ffmpeg = spawn(this.ffmpegPath, args);
            
            let stdout = '';
            let stderr = '';
            
            ffmpeg.stdout.on('data', (data) => {
                stdout += data;
            });
            
            ffmpeg.stderr.on('data', (data) => {
                stderr += data;
            });
            
            ffmpeg.on('close', (code) => {
                if (code === 0) {
                    if (outputPath) {
                        resolve(outputPath);
                    } else {
                        resolve(stdout);
                    }
                } else {
                    reject(new Error(`FFmpeg process exited with code ${code}: ${stderr}`));
                }
            });
            
            ffmpeg.on('error', (err) => {
                reject(err);
            });
        });
    }

    async generateMultipleThumbnails(videoPath, count = 5, options = {}) {
        const { width = 320, height = null } = options;
        const thumbnails = [];
        
        const videoInfo = await this.getVideoInfo(videoPath);
        const duration = videoInfo.duration;
        
        const interval = duration / (count + 1);
        
        for (let i = 1; i <= count; i++) {
            const timestamp = i * interval;
            const timestampStr = this.formatTimestamp(timestamp);
            
            const outputPath = path.join(
                this.outputDir,
                `${path.basename(videoPath, path.extname(videoPath))}_thumb_${i}.jpg`
            );
            
            await this.generateThumbnail(videoPath, outputPath, {
                timestamp: timestampStr,
                width,
                height
            });
            
            thumbnails.push({
                index: i,
                timestamp: timestamp,
                path: outputPath
            });
        }
        
        return thumbnails;
    }

    async generateSpriteSheet(videoPath, outputPath, options = {}) {
        const { count = 10, width = 160, height = 90, columns = 5 } = options;
        
        const thumbnails = await this.generateMultipleThumbnails(videoPath, count, { width, height });
        
        const rows = Math.ceil(count / columns);
        const canvasWidth = width * columns;
        const canvasHeight = height * rows;
        
        const sharp = require('sharp');
        
        let compositeImages = [];
        
        for (let i = 0; i < thumbnails.length; i++) {
            const thumb = thumbnails[i];
            const image = sharp(thumb.path).resize(width, height);
            const buffer = await image.toBuffer();
            
            const row = Math.floor(i / columns);
            const col = i % columns;
            
            compositeImages.push({
                input: buffer,
                left: col * width,
                top: row * height
            });
        }
        
        await sharp({
            create: {
                width: canvasWidth,
                height: canvasHeight,
                channels: 3,
                background: { r: 0, g: 0, b: 0 }
            }
        }).composite(compositeImages).toFile(outputPath);
        
        return outputPath;
    }

    async getVideoInfo(videoPath) {
        return new Promise((resolve, reject) => {
            const args = ['-i', videoPath, '-f', 'null', '-'];
            
            const ffmpeg = spawn(this.ffmpegPath, args);
            
            let stderr = '';
            
            ffmpeg.stderr.on('data', (data) => {
                stderr += data;
            });
            
            ffmpeg.on('close', (code) => {
                const durationMatch = stderr.match(/Duration: (\d{2}):(\d{2}):(\d{2}\.\d{2})/);
                const widthMatch = stderr.match(/(\d{3,4})x(\d{3,4})/);
                
                const info = {
                    duration: 0,
                    width: 0,
                    height: 0
                };
                
                if (durationMatch) {
                    const hours = parseInt(durationMatch[1]);
                    const minutes = parseInt(durationMatch[2]);
                    const seconds = parseFloat(durationMatch[3]);
                    info.duration = hours * 3600 + minutes * 60 + seconds;
                }
                
                if (widthMatch) {
                    info.width = parseInt(widthMatch[1]);
                    info.height = parseInt(widthMatch[2]);
                }
                
                resolve(info);
            });
            
            ffmpeg.on('error', (err) => {
                reject(err);
            });
        });
    }

    formatTimestamp(seconds) {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);
        
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    async generateForVideo(videoId, videoPath, options = {}) {
        const { count = 1, type = 'single' } = options;
        
        const videoName = path.basename(videoPath, path.extname(videoPath));
        const thumbnailDir = path.join(this.outputDir, videoId.toString());
        
        if (!fs.existsSync(thumbnailDir)) {
            fs.mkdirSync(thumbnailDir, { recursive: true });
        }
        
        if (type === 'single') {
            const outputPath = path.join(thumbnailDir, `${videoName}_thumb.jpg`);
            await this.generateThumbnail(videoPath, outputPath, options);
            return `/thumbnails/${videoId}/${path.basename(outputPath)}`;
        } else if (type === 'multiple') {
            const thumbnails = await this.generateMultipleThumbnails(videoPath, count, options);
            
            for (const thumb of thumbnails) {
                const newPath = path.join(thumbnailDir, `${videoName}_thumb_${thumb.index}.jpg`);
                fs.renameSync(thumb.path, newPath);
                thumb.path = `/thumbnails/${videoId}/${path.basename(newPath)}`;
            }
            
            return thumbnails;
        } else if (type === 'sprite') {
            const outputPath = path.join(thumbnailDir, `${videoName}_sprite.jpg`);
            await this.generateSpriteSheet(videoPath, outputPath, options);
            return `/thumbnails/${videoId}/${path.basename(outputPath)}`;
        }
    }
}

module.exports = ThumbnailGenerator;