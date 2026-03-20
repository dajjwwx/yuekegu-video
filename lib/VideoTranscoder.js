const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const ffmpegPath = require('ffmpeg-static');
const os = require('os');

class VideoTranscoder {
    constructor(options = {}) {
        this.ffmpegPath = ffmpegPath;
        this.outputDir = options.outputDir || path.join(__dirname, '..', 'transcoded_videos');
        this.maxConcurrency = options.maxConcurrency || Math.max(1, os.cpus().length - 1);
        this.useHardwareAcceleration = options.useHardwareAcceleration !== false;
        this.hardwareAccelerator = options.hardwareAccelerator || null;
        
        // 转码队列
        this.queue = [];
        this.activeJobs = new Map();
        
        // 确保输出目录存在
        if (!fs.existsSync(this.outputDir)) {
            fs.mkdirSync(this.outputDir, { recursive: true });
        }
        
        // 检测可用的硬件加速器
        this.detectHardwareAccelerator();
    }

    async detectHardwareAccelerator() {
        try {
            const { execSync } = require('child_process');
            
            try {
                execSync(`${this.ffmpegPath} -encoders`, { encoding: 'utf8' });
            } catch (error) {
                console.warn('无法检测FFmpeg编码器:', error.message);
                return;
            }
            
            const encodersOutput = execSync(`${this.ffmpegPath} -encoders`, { encoding: 'utf8' });
            
            if (encodersOutput.includes('h264_nvenc')) {
                this.hardwareAccelerator = 'nvenc';
                console.log('检测到NVIDIA NVENC硬件加速');
            } else if (encodersOutput.includes('h264_qsv')) {
                this.hardwareAccelerator = 'qsv';
                console.log('检测到Intel Quick Sync Video硬件加速');
            } else if (encodersOutput.includes('h264_videotoolbox')) {
                this.hardwareAccelerator = 'videotoolbox';
                console.log('检测到Apple VideoToolbox硬件加速');
            } else {
                console.log('未检测到硬件加速，使用软件编码');
                this.hardwareAccelerator = null;
            }
        } catch (error) {
            console.warn('硬件加速检测失败:', error.message);
            this.hardwareAccelerator = null;
        }
    }

    async transcode(inputPath, outputPath, options = {}) {
        return new Promise((resolve, reject) => {
            const args = this.buildFFmpegArgs(inputPath, outputPath, options);
            
            console.log('开始转码视频...');
            console.log(`输入文件: ${inputPath}`);
            console.log(`输出文件: ${outputPath}`);
            
            const ffmpeg = spawn(this.ffmpegPath, args);
            
            let stderr = '';
            
            ffmpeg.stderr.on('data', (data) => {
                stderr += data.toString();
                
                if (options.onProgress) {
                    const progressMatch = stderr.match(/time=(\d{2}):(\d{2}):(\d{2}\.\d{2})/);
                    if (progressMatch) {
                        const hours = parseInt(progressMatch[1]);
                        const minutes = parseInt(progressMatch[2]);
                        const seconds = parseFloat(progressMatch[3]);
                        const currentTime = hours * 3600 + minutes * 60 + seconds;
                        options.onProgress(currentTime);
                    }
                }
            });
            
            ffmpeg.on('close', (code) => {
                if (code === 0) {
                    console.log('视频转码完成！');
                    resolve(outputPath);
                } else {
                    console.error('视频转码失败，退出代码:', code);
                    console.error('错误信息:', stderr);
                    reject(new Error(`FFmpeg exited with code ${code}`));
                }
            });
            
            ffmpeg.on('error', (error) => {
                console.error('FFmpeg进程错误:', error);
                reject(error);
            });
        });
    }

    buildFFmpegArgs(inputPath, outputPath, options = {}) {
        const args = ['-i', inputPath];
        
        if (this.useHardwareAcceleration && this.hardwareAccelerator && !options.forceSoftware) {
            switch (this.hardwareAccelerator) {
                case 'nvenc':
                    args.push('-c:v', 'h264_nvenc');
                    args.push('-preset', 'p6');
                    args.push('-tune', 'll');
                    break;
                case 'qsv':
                    args.push('-c:v', 'h264_qsv');
                    args.push('-preset', 'medium');
                    break;
                case 'videotoolbox':
                    args.push('-c:v', 'h264_videotoolbox');
                    args.push('-b:v', options.bitrate || '1M');
                    break;
            }
        } else {
            args.push('-c:v', options.codec || 'libx264');
            args.push('-preset', options.preset || 'medium');
        }
        
        if (options.codec && options.forceSoftware) {
            args.push('-c:v', options.codec);
        }
        
        args.push('-c:a', options.audioCodec || 'aac');
        
        if (!this.hardwareAccelerator || this.hardwareAccelerator !== 'videotoolbox') {
            args.push('-b:v', options.bitrate || '1M');
        }
        
        args.push('-b:a', options.audioBitrate || '128k');
        
        if (options.resolution) {
            args.push('-s', options.resolution);
        }
        
        if (options.fps) {
            args.push('-r', options.fps.toString());
        }
        
        if (!options.preset || options.forceSoftware) {
            args.push('-preset', options.preset || 'medium');
        }
        
        args.push('-profile:v', options.profile || 'high');
        
        args.push('-threads', options.threads || this.maxConcurrency.toString());
        
        args.push('-movflags', '+faststart');
        
        args.push('-y');
        
        args.push(outputPath);
        
        return args;
    }

    async transcodeForWeb(inputPath, options = {}) {
        const basename = path.basename(inputPath, path.extname(inputPath));
        const outputPath = path.join(this.outputDir, `${basename}_web.mp4`);
        
        const webOptions = {
            codec: 'libx264',
            audioCodec: 'aac',
            bitrate: '1M',
            audioBitrate: '128k',
            preset: 'medium',
            profile: 'high',
            ...options
        };
        
        return await this.transcode(inputPath, outputPath, webOptions);
    }

    async transcodeForMobile(inputPath, options = {}) {
        const basename = path.basename(inputPath, path.extname(inputPath));
        const outputPath = path.join(this.outputDir, `${basename}_mobile.mp4`);
        
        const mobileOptions = {
            codec: 'libx264',
            audioCodec: 'aac',
            bitrate: '500k',
            audioBitrate: '96k',
            resolution: '854x480',
            preset: 'fast',
            profile: 'main',
            ...options
        };
        
        return await this.transcode(inputPath, outputPath, mobileOptions);
    }

    async getVideoInfo(filePath) {
        return new Promise((resolve, reject) => {
            const args = ['-i', filePath];
            
            const ffmpeg = spawn(this.ffmpegPath, args);
            
            let stderr = '';
            
            ffmpeg.stderr.on('data', (data) => {
                stderr += data.toString();
            });
            
            ffmpeg.on('close', (code) => {
                const info = this.parseFFmpegOutput(stderr);
                resolve(info);
            });
            
            ffmpeg.on('error', (error) => {
                reject(error);
            });
        });
    }

    parseFFmpegOutput(output) {
        const info = {
            duration: null,
            video: {},
            audio: {}
        };
        
        const durationMatch = output.match(/Duration: (\d{2}):(\d{2}):(\d{2}\.\d{2})/);
        if (durationMatch) {
            const hours = parseInt(durationMatch[1]);
            const minutes = parseInt(durationMatch[2]);
            const seconds = parseFloat(durationMatch[3]);
            info.duration = hours * 3600 + minutes * 60 + seconds;
        }
        
        const videoMatch = output.match(/Stream #\d+:\d+.*Video: (\w+).*?(\d+)x(\d+).*?(\d+(?:\.\d+)?) fps/);
        if (videoMatch) {
            info.video.codec = videoMatch[1];
            info.video.width = parseInt(videoMatch[2]);
            info.video.height = parseInt(videoMatch[3]);
            info.video.fps = parseFloat(videoMatch[4]);
        }
        
        const audioMatch = output.match(/Stream #\d+:\d+.*Audio: (\w+).*?(\d+) Hz.*?(\d+) channels/);
        if (audioMatch) {
            info.audio.codec = audioMatch[1];
            info.audio.sampleRate = parseInt(audioMatch[2]);
            info.audio.channels = parseInt(audioMatch[3]);
        }
        
        return info;
    }

    async isBrowserCompatible(filePath) {
        try {
            const info = await this.getVideoInfo(filePath);
            
            const isH264 = info.video.codec === 'h264' || info.video.codec === 'avc1';
            const isAAC = info.audio.codec === 'aac';
            const isMP4 = path.extname(filePath).toLowerCase() === '.mp4';
            
            return isH264 && isAAC && isMP4;
        } catch (error) {
            console.error('检查视频兼容性失败:', error);
            return false;
        }
    }

    async addToQueue(inputPath, outputPath, options = {}) {
        return new Promise((resolve, reject) => {
            const jobId = Date.now() + Math.random();
            
            this.queue.push({
                jobId,
                inputPath,
                outputPath,
                options,
                resolve,
                reject
            });
            
            this.processQueue();
        });
    }

    async processQueue() {
        if (this.activeJobs.size >= this.maxConcurrency || this.queue.length === 0) {
            return;
        }
        
        const job = this.queue.shift();
        this.activeJobs.set(job.jobId, job);
        
        try {
            const result = await this.transcode(job.inputPath, job.outputPath, job.options);
            job.resolve(result);
        } catch (error) {
            job.reject(error);
        } finally {
            this.activeJobs.delete(job.jobId);
            this.processQueue();
        }
    }

    getQueueStatus() {
        return {
            queued: this.queue.length,
            active: this.activeJobs.size,
            maxConcurrency: this.maxConcurrency
        };
    }
}

module.exports = VideoTranscoder;