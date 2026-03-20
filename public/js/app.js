// 全局变量
let currentVideoId = null;

// 页面加载完成后执行
document.addEventListener('DOMContentLoaded', function() {
    setupNavigation();
    setupModals();
    setupBaiduAuth();
    // loadStats();
    loadFeaturedVideos();
    loadCategories();
    loadVideos();
    loadPlaylists();
    loadMaterials();
});

// 设置导航功能
function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item[data-section]');
    const sections = document.querySelectorAll('.section');
    
    navItems.forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            const section = this.getAttribute('data-section');
            
            // 更新导航项状态
            navItems.forEach(nav => nav.classList.remove('active'));
            this.classList.add('active');
            
            // 显示对应 section
            sections.forEach(sec => sec.classList.remove('active'));
            document.getElementById(`${section}-section`).classList.add('active');
        });
    });
}

// 设置模态框
function setupModals() {
    // 点击视频时打开模态框
    document.addEventListener('click', function(e) {
        if (e.target.closest('.video-item')) {
            const videoItem = e.target.closest('.video-item');
            const videoId = videoItem.getAttribute('data-id');
            openVideoModal(videoId);
        }
    });
    
    // 点击模态框外部关闭
    window.onclick = function(event) {
        const modal = document.getElementById('video-modal');
        if (event.target == modal) {
            closeModal();
        }
        
        const baiduModal = document.getElementById('baidu-auth-modal');
        if (event.target == baiduModal) {
            closeBaiduAuthModal();
        }
    };
    
    // 按ESC键关闭模态框
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            closeModal();
            closeBaiduAuthModal();
            closeFullscreen();
        }
    });
}

// 打开视频模态框
function openVideoModal(videoId) {
    currentVideoId = videoId;
    
    fetch(`/api/videos/${videoId}`)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const video = data.data;
                document.getElementById('modal-video-title').textContent = video.title;
                document.getElementById('modal-video-description').textContent = video.description || '无描述';
                document.getElementById('modal-video-category').textContent = video.category_name || '未分类';
                document.getElementById('modal-video-views').textContent = `观看 ${video.view_count || 0} 次`;
                
                const videoSource = document.getElementById('video-source');
                videoSource.src = video.file_path;
                videoSource.type = 'video/mp4';
                
                const videoPlayer = document.getElementById('video-player');
                videoPlayer.load();
                videoPlayer.play();
                
                document.getElementById('video-modal').style.display = 'block';
            }
        })
        .catch(error => console.error('加载视频详情失败:', error));
}

// 关闭视频模态框
function closeModal() {
    const modal = document.getElementById('video-modal');
    modal.style.display = 'none';
    
    const videoPlayer = document.getElementById('video-player');
    if (videoPlayer) {
        videoPlayer.pause();
        videoPlayer.currentTime = 0;
    }
    
    currentVideoId = null;
}

// 全屏播放
function openFullscreen() {
    const videoPlayer = document.getElementById('video-player');
    const videoSrc = videoPlayer.querySelector('source').src;
    
    if (!videoSrc) {
        alert('没有可播放的视频');
        return;
    }
    
    const fullscreenPlayer = document.getElementById('fullscreen-player');
    const fullscreenVideo = document.getElementById('fullscreen-video');
    fullscreenVideo.querySelector('source').src = videoSrc;
    fullscreenPlayer.style.display = 'flex';
    fullscreenVideo.load();
    fullscreenVideo.play();
}

// 关闭全屏播放
function closeFullscreen() {
    const fullscreenPlayer = document.getElementById('fullscreen-player');
    const fullscreenVideo = document.getElementById('fullscreen-video');
    fullscreenVideo.pause();
    fullscreenPlayer.style.display = 'none';
}

// 设置百度网盘授权
function setupBaiduAuth() {
    const authBtn = document.getElementById('baidu-auth-btn');
    authBtn.addEventListener('click', function() {
        document.getElementById('baidu-auth-modal').style.display = 'block';
        checkBaiduAuthStatus();
    });
    
    document.getElementById('get-auth-url-btn').addEventListener('click', function() {
        getBaiduAuthUrl();
    });
    
    document.getElementById('submit-auth-code-btn').addEventListener('click', function() {
        submitBaiduAuthCode();
    });
}

// 检查百度网盘授权状态
function checkBaiduAuthStatus() {
    const statusDiv = document.getElementById('baidu-auth-status');
    statusDiv.innerHTML = '<p>检查授权状态中...</p>';
    
    fetch('/api/baidu/auth-status')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                statusDiv.innerHTML = '<p style="color: green;">已授权，状态正常</p>';
                document.getElementById('baidu-auth-actions').style.display = 'none';
            } else {
                statusDiv.innerHTML = '<p style="color: red;">未授权，请获取授权链接</p>';
                document.getElementById('baidu-auth-actions').style.display = 'block';
            }
        })
        .catch(error => {
            statusDiv.innerHTML = '<p style="color: red;">检查授权状态失败</p>';
            document.getElementById('baidu-auth-actions').style.display = 'block';
        });
}

// 获取百度网盘授权链接
function getBaiduAuthUrl() {
    fetch('/api/baidu/auth-url')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const authUrlContainer = document.getElementById('auth-url-container');
                authUrlContainer.style.display = 'block';
                document.getElementById('auth-url-link').href = data.data.authUrl;
                document.getElementById('auth-url-link').textContent = data.data.authUrl;
            }
        })
        .catch(error => console.error('获取授权链接失败:', error));
}

// 提交百度网盘授权码
function submitBaiduAuthCode() {
    const code = document.getElementById('auth-code-input').value.trim();
    if (!code) {
        alert('请输入授权码');
        return;
    }
    
    fetch('/api/baidu/auth', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ code })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            alert('授权成功！');
            checkBaiduAuthStatus();
        } else {
            alert('授权失败: ' + data.message);
        }
    })
    .catch(error => console.error('提交授权码失败:', error));
}

// 关闭百度网盘授权模态框
function closeBaiduAuthModal() {
    document.getElementById('baidu-auth-modal').style.display = 'none';
}

// 加载统计数据
function loadStats() {
    fetch('/api/stats')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                document.getElementById('total-videos').textContent = data.data.totalVideos;
                document.getElementById('total-playlists').textContent = data.data.totalPlaylists;
                document.getElementById('total-materials').textContent = data.data.totalMaterials;
            }
        })
        .catch(error => console.error('加载统计数据失败:', error));
}

// 加载热门视频
function loadFeaturedVideos() {
    fetch('/api/videos?limit=6')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const videos = data.data;
                const container = document.getElementById('featured-videos');
                container.innerHTML = '';
                
                videos.forEach(video => {
                    const videoItem = createVideoItem(video);
                    container.appendChild(videoItem);
                });
            }
        })
        .catch(error => console.error('加载热门视频失败:', error));
}

// 加载分类
function loadCategories() {
    fetch('/api/categories')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const categories = data.data;
                const categoryFilter = document.getElementById('category-filter');
                const materialCategoryFilter = document.getElementById('material-category-filter');
                
                categories.forEach(category => {
                    const option = document.createElement('option');
                    option.value = category.id;
                    option.textContent = category.name;
                    categoryFilter.appendChild(option);
                    
                    const materialOption = document.createElement('option');
                    materialOption.value = category.id;
                    materialOption.textContent = category.name;
                    materialCategoryFilter.appendChild(materialOption);
                });
                
                // 绑定筛选事件
                categoryFilter.addEventListener('change', loadVideos);
                materialCategoryFilter.addEventListener('change', loadMaterials);
            }
        })
        .catch(error => console.error('加载分类失败:', error));
}

// 加载视频
function loadVideos() {
    const categoryFilter = document.getElementById('category-filter');
    const categoryId = categoryFilter.value;
    const searchInput = document.getElementById('search-input');
    const searchTerm = searchInput.value;
    
    let url = '/api/videos';
    const params = [];
    
    if (categoryId) {
        params.push(`category_id=${categoryId}`);
    }
    if (searchTerm) {
        params.push(`search=${encodeURIComponent(searchTerm)}`);
    }
    
    if (params.length > 0) {
        url += '?' + params.join('&');
    }
    
    fetch(url)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const videos = data.data;
                const container = document.getElementById('video-list');
                container.innerHTML = '';
                
                videos.forEach(video => {
                    const videoItem = createVideoItem(video);
                    container.appendChild(videoItem);
                });
            }
        })
        .catch(error => console.error('加载视频失败:', error));
}

// 加载播放列表
function loadPlaylists() {
    fetch('/api/playlists')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const playlists = data.data;
                const container = document.getElementById('playlist-list');
                container.innerHTML = '';
                
                playlists.forEach(playlist => {
                    const playlistItem = document.createElement('div');
                    playlistItem.className = 'playlist-item';
                    playlistItem.innerHTML = `
                        <h3>${playlist.name}</h3>
                        <p>${playlist.description || '无描述'}</p>
                        <p>视频数: ${playlist.video_count || 0}</p>
                    `;
                    container.appendChild(playlistItem);
                });
            }
        })
        .catch(error => console.error('加载播放列表失败:', error));
}

// 加载资料
function loadMaterials() {
    const categoryFilter = document.getElementById('material-category-filter');
    const typeFilter = document.getElementById('material-type-filter');
    const categoryId = categoryFilter.value;
    const fileType = typeFilter.value;
    
    let url = '/api/materials';
    const params = [];
    
    if (categoryId) {
        params.push(`category_id=${categoryId}`);
    }
    if (fileType) {
        params.push(`file_type=${fileType}`);
    }
    
    if (params.length > 0) {
        url += '?' + params.join('&');
    }
    
    fetch(url)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const materials = data.data;
                const container = document.getElementById('material-list');
                container.innerHTML = '';
                
                materials.forEach(material => {
                    const materialItem = document.createElement('div');
                    materialItem.className = 'material-item';
                    materialItem.innerHTML = `
                        <a href="${material.file_path}" target="_blank">
                            <div class="material-icon">
                                ${getFileIcon(material.file_type)}
                            </div>
                            <div class="material-info">
                                <h3>${material.title}</h3>
                                <p>${material.description || '无描述'}</p>
                                <div class="material-meta">
                                    <span>${material.file_type.toUpperCase()}</span>
                                    <span>下载 ${material.download_count || 0} 次</span>
                                </div>
                            </div>
                        </a>
                    `;
                    container.appendChild(materialItem);
                });
            }
        })
        .catch(error => console.error('加载资料失败:', error));
}

// 创建视频项元素
function createVideoItem(video) {
    const videoItem = document.createElement('div');
    videoItem.className = 'video-item';
    videoItem.setAttribute('data-id', video.id);
    
    videoItem.innerHTML = `
        <div class="video-thumbnail">
            <img src="/thumbnails/${video.id}.jpg" alt="${video.title}" onerror="this.src='/css/default-thumbnail.png'">
            <div class="video-duration">${formatDuration(video.duration || 0)}</div>
        </div>
        <div class="video-info">
            <h3>${video.title}</h3>
            <p>${video.description || '无描述'}</p>
            <div class="video-meta">
                <span>${video.category_name || '未分类'}</span>
                <span>${video.view_count || 0} 次观看</span>
            </div>
        </div>
    `;
    
    return videoItem;
}

// 获取文件图标
function getFileIcon(fileType) {
    const icons = {
        'pdf': '📄',
        'doc': '📃',
        'docx': '📃',
        'ppt': '📊',
        'pptx': '📊',
        'xls': '📈',
        'xlsx': '📈',
        'txt': '📝'
    };
    
    return icons[fileType] || '📁';
}

// 格式化视频时长
function formatDuration(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

// 搜索功能
if (document.getElementById('search-input')) {
    document.getElementById('search-input').addEventListener('input', function() {
        loadVideos();
    });
}

// 资料类型筛选
if (document.getElementById('material-type-filter')) {
    document.getElementById('material-type-filter').addEventListener('change', loadMaterials);
}

window.closeModal = closeModal;
window.openFullscreen = openFullscreen;
window.closeFullscreen = closeFullscreen;