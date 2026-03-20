let currentSection = 'videos';
let currentPage = 1;
let itemsPerPage = 10;

document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initImportTabs();
    loadCategories();
    loadVideos();
    loadMaterials();
    loadCategoriesTable();
    
    document.getElementById('video-form').addEventListener('submit', handleVideoSubmit);
    document.getElementById('material-form').addEventListener('submit', handleMaterialSubmit);
    document.getElementById('category-form').addEventListener('submit', handleCategorySubmit);
});

function initNavigation() {
    const navButtons = document.querySelectorAll('.admin-nav button');
    navButtons.forEach(button => {
        button.addEventListener('click', () => {
            navButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            
            const section = button.dataset.section;
            currentSection = section;
            
            document.querySelectorAll('.admin-section').forEach(sec => {
                sec.classList.remove('active');
            });
            document.getElementById(`${section}-section`).classList.add('active');
            
            currentPage = 1;
            if (section === 'videos') {
                loadVideos();
            } else if (section === 'materials') {
                loadMaterials();
            } else if (section === 'categories') {
                loadCategoriesTable();
            } else if (section === 'import') {
                loadImportCategories();
            }
        });
    });
}

function initImportTabs() {
    const tabButtons = document.querySelectorAll('.import-tab');
    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            tabButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            
            const tab = button.dataset.tab;
            document.querySelectorAll('.import-content').forEach(content => {
                content.classList.remove('active');
            });
            document.getElementById(`${tab}-tab`).classList.add('active');
        });
    });
}

async function loadImportCategories() {
    try {
        const response = await fetch('/api/categories');
        const result = await response.json();
        
        if (result.success) {
            const categories = result.data;
            const options = categories.map(cat => 
                `<option value="${cat.id}">${cat.name}</option>`
            ).join('');
            
            document.getElementById('upload-category').innerHTML = '<option value="">选择分类</option>' + options;
            document.getElementById('baidu-category').innerHTML = '<option value="">选择分类</option>' + options;
            document.getElementById('nas-category').innerHTML = '<option value="">选择分类</option>' + options;
            document.getElementById('url-category').innerHTML = '<option value="">选择分类</option>' + options;
            document.getElementById('bilibili-category').innerHTML = '<option value="">选择分类</option>' + options;
        }
    } catch (error) {
        console.error('加载分类失败:', error);
    }
}

async function handleUpload() {
    const fileInput = document.getElementById('upload-file');
    const files = fileInput.files;
    
    if (files.length === 0) {
        alert('请选择要上传的文件');
        return;
    }
    
    const categoryId = document.getElementById('upload-category').value;
    const title = document.getElementById('upload-title').value;
    const description = document.getElementById('upload-description').value;
    
    const progressDiv = document.getElementById('upload-progress');
    progressDiv.innerHTML = '上传中...';
    
    let successCount = 0;
    let failCount = 0;
    
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const formData = new FormData();
        formData.append('file', file);
        formData.append('categoryId', categoryId);
        formData.append('title', title || file.name);
        formData.append('description', description);
        
        try {
            const response = await fetch('/api/import/upload', {
                method: 'POST',
                body: formData
            });
            const result = await response.json();
            
            if (result.success) {
                successCount++;
            } else {
                failCount++;
                console.error(`上传失败: ${file.name}`, result.message);
            }
        } catch (error) {
            failCount++;
            console.error(`上传失败: ${file.name}`, error);
        }
        
        progressDiv.innerHTML = `已处理 ${i + 1}/${files.length} 个文件`;
    }
    
    progressDiv.innerHTML = `上传完成！成功: ${successCount}, 失败: ${failCount}`;
    
    if (successCount > 0) {
        loadVideos();
        loadMaterials();
    }
}

let baiduFilesList = [];
let currentBaiduPath = '/网课资源';

async function loadBaiduFiles() {
    const path = document.getElementById('baidu-path').value || '/网课资源';
    currentBaiduPath = path;
    const container = document.getElementById('baidu-files');
    
    container.innerHTML = '加载中...';
    
    try {
        const response = await fetch('/api/baidu/files', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ path: path, fileType: 'all' })
        });
        
        const result = await response.json();
        
        if (result.success) {
            baiduFilesList = result.data;
            displayBaiduFiles(baiduFilesList);
        } else {
            container.innerHTML = '加载失败: ' + result.message;
        }
    } catch (error) {
        container.innerHTML = '加载失败: ' + error.message;
    }
}

function displayBaiduFiles(files) {
    const container = document.getElementById('baidu-files');
    
    if (files.length === 0) {
        container.innerHTML = '没有找到文件';
        return;
    }
    
    const showBack = currentBaiduPath !== '/' && currentBaiduPath !== '';
    const pathNav = showBack ? `
        <div class="file-item" style="background: #f8f9fa; font-weight: bold;">
            <button onclick="goBackBaiduDir()" style="padding: 5px 10px; cursor: pointer;">⬆ 返回上级目录</button>
            <span style="margin-left: 10px;">当前: ${currentBaiduPath}</span>
        </div>
    ` : '';
    
    container.innerHTML = '<div class="file-list">' + pathNav + files.map((file, index) => `
        <div class="file-item">
            <input type="checkbox" class="baidu-file-checkbox" data-index="${index}" ${file.isDirectory ? 'disabled' : ''}>
            <span class="file-type" style="cursor: pointer; ${file.isDirectory ? 'color: #667eea; text-decoration: underline;' : ''}" 
                  onclick="${file.isDirectory ? `enterBaiduDir('${file.path}')` : ''}">${file.isDirectory ? '📁 目录' : getFileType(file.name)}</span>
            <div class="file-info">
                <div class="file-name" style="cursor: ${file.isDirectory ? 'pointer' : 'default'}; ${file.isDirectory ? 'color: #667eea;' : ''}" 
                     onclick="${file.isDirectory ? `enterBaiduDir('${file.path}')` : ''}">${file.name}</div>
                <div class="file-size">${file.isDirectory ? '' : formatFileSize(file.size)}</div>
            </div>
        </div>
    `).join('') + '</div>';
}

function enterBaiduDir(path) {
    document.getElementById('baidu-path').value = path;
    currentBaiduPath = path;
    loadBaiduFiles();
}

function goBackBaiduDir() {
    const path = currentBaiduPath;
    if (path === '/' || path === '') return;
    
    const parts = path.split('/');
    parts.pop();
    const parentPath = parts.join('/') || '/';
    
    document.getElementById('baidu-path').value = parentPath;
    currentBaiduPath = parentPath;
    loadBaiduFiles();
}

async function importBaiduFiles() {
    const checkboxes = document.querySelectorAll('.baidu-file-checkbox:checked');
    const categoryId = document.getElementById('baidu-category').value;
    
    if (checkboxes.length === 0) {
        alert('请选择要导入的文件');
        return;
    }
    
    const container = document.getElementById('baidu-files');
    container.innerHTML = '导入中...';
    
    let successCount = 0;
    let failCount = 0;
    
    for (const checkbox of checkboxes) {
        const index = parseInt(checkbox.dataset.index);
        const file = baiduFilesList[index];
        
        try {
            const response = await fetch('/api/import/files', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    source: 'baidu',
                    fileIndex: index,
                    categoryId: categoryId,
                    baiduPath: document.getElementById('baidu-path').value
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                successCount++;
            } else {
                failCount++;
                console.error(`导入失败: ${file.name}`, result.message);
            }
        } catch (error) {
            failCount++;
            console.error(`导入失败: ${file.name}`, error);
        }
    }
    
    container.innerHTML = `导入完成！成功: ${successCount}, 失败: ${failCount}`;
    
    if (successCount > 0) {
        loadVideos();
        loadMaterials();
    }
}

let nasFilesList = [];
let currentNasPath = '/';

async function loadNasFiles() {
    const path = document.getElementById('nas-path').value || '/';
    currentNasPath = path;
    const container = document.getElementById('nas-files');
    
    container.innerHTML = '加载中...';
    
    try {
        const response = await fetch('/api/nas/files', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ path: path })
        });
        
        const result = await response.json();
        
        if (result.success) {
            nasFilesList = result.data;
            displayNasFiles(nasFilesList);
        } else {
            container.innerHTML = '加载失败: ' + result.message;
        }
    } catch (error) {
        container.innerHTML = '加载失败: ' + error.message;
    }
}

function displayNasFiles(files) {
    const container = document.getElementById('nas-files');
    
    if (files.length === 0) {
        container.innerHTML = '没有找到文件';
        return;
    }
    
    const showBack = currentNasPath !== '/' && currentNasPath !== '';
    const pathNav = showBack ? `
        <div class="file-item" style="background: #f8f9fa; font-weight: bold;">
            <button onclick="goBackNasDir()" style="padding: 5px 10px; cursor: pointer;">⬆ 返回上级目录</button>
            <span style="margin-left: 10px;">当前: ${currentNasPath}</span>
        </div>
    ` : '';
    
    container.innerHTML = '<div class="file-list">' + pathNav + files.map((file, index) => `
        <div class="file-item">
            <input type="checkbox" class="nas-file-checkbox" data-index="${index}" ${file.isDirectory ? 'disabled' : ''}>
            <span class="file-type" style="cursor: pointer; ${file.isDirectory ? 'color: #667eea; text-decoration: underline;' : ''}" 
                  onclick="${file.isDirectory ? `enterNasDir('${file.path}')` : ''}">${file.isDirectory ? '📁 目录' : getFileType(file.name)}</span>
            <div class="file-info">
                <div class="file-name" style="cursor: ${file.isDirectory ? 'pointer' : 'default'}; ${file.isDirectory ? 'color: #667eea;' : ''}" 
                     onclick="${file.isDirectory ? `enterNasDir('${file.path}')` : ''}">${file.name}</div>
                <div class="file-size">${file.isDirectory ? '' : formatFileSize(file.size)}</div>
            </div>
        </div>
    `).join('') + '</div>';
}

function enterNasDir(path) {
    document.getElementById('nas-path').value = path;
    currentNasPath = path;
    loadNasFiles();
}

function goBackNasDir() {
    const path = currentNasPath;
    if (path === '/' || path === '') return;
    
    const parts = path.split('/');
    parts.pop();
    const parentPath = parts.join('/') || '/';
    
    document.getElementById('nas-path').value = parentPath;
    currentNasPath = parentPath;
    loadNasFiles();
}

async function importNasFiles() {
    const checkboxes = document.querySelectorAll('.nas-file-checkbox:checked');
    const categoryId = document.getElementById('nas-category').value;
    
    if (checkboxes.length === 0) {
        alert('请选择要导入的文件');
        return;
    }
    
    const container = document.getElementById('nas-files');
    container.innerHTML = '导入中...';
    
    let successCount = 0;
    let failCount = 0;
    
    for (const checkbox of checkboxes) {
        const index = parseInt(checkbox.dataset.index);
        const file = nasFilesList[index];
        
        try {
            const response = await fetch('/api/import/files', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    source: 'nas',
                    fileIndex: index,
                    categoryId: categoryId,
                    nasPath: document.getElementById('nas-path').value
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                successCount++;
            } else {
                failCount++;
                console.error(`导入失败: ${file.name}`, result.message);
            }
        } catch (error) {
            failCount++;
            console.error(`导入失败: ${file.name}`, error);
        }
    }
    
    container.innerHTML = `导入完成！成功: ${successCount}, 失败: ${failCount}`;
    
    if (successCount > 0) {
        loadVideos();
        loadMaterials();
    }
}

async function handleUrlImport() {
    const url = document.getElementById('url-input').value.trim();
    const categoryId = document.getElementById('url-category').value;
    const title = document.getElementById('url-title').value.trim();
    const description = document.getElementById('url-description').value;
    
    if (!url) {
        alert('请输入视频URL');
        return;
    }
    
    if (!title) {
        alert('请输入视频标题');
        return;
    }
    
    const progressDiv = document.getElementById('url-progress');
    progressDiv.innerHTML = '正在下载视频...';
    
    try {
        const response = await fetch('/api/import/url', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                url: url,
                title: title,
                description: description,
                categoryId: categoryId
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            progressDiv.innerHTML = '导入成功！视频: ' + result.data.filename + '<br>封面: ' + (result.data.thumbnail ? '已生成' : '生成失败');
            document.getElementById('url-input').value = '';
            document.getElementById('url-title').value = '';
            document.getElementById('url-description').value = '';
            loadVideos();
        } else {
            progressDiv.innerHTML = '导入失败: ' + result.message;
        }
    } catch (error) {
        progressDiv.innerHTML = '导入失败: ' + error.message;
    }
}

async function checkYtdlpStatus() {
    try {
        const response = await fetch('/api/video-parser/check-ytdlp');
        const result = await response.json();
        return result;
    } catch (error) {
        return { success: false, installed: false };
    }
}

async function handleBilibiliImport() {
    const url = document.getElementById('bilibili-url').value.trim();
    const categoryId = document.getElementById('bilibili-category').value;
    const title = document.getElementById('bilibili-title').value.trim();
    const description = document.getElementById('bilibili-description').value;
    const download = document.getElementById('bilibili-download').checked;
    
    if (!url) {
        alert('请输入B站视频URL');
        return;
    }
    
    const progressDiv = document.getElementById('bilibili-progress');
    const previewDiv = document.getElementById('bilibili-preview');
    
    progressDiv.innerHTML = '正在解析视频信息...';
    previewDiv.innerHTML = '';
    
    try {
        const response = await fetch('/api/import/bilibili', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                url: url,
                title: title,
                description: description,
                categoryId: categoryId,
                download: download
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            if (result.data.parsed && result.data.downloading) {
                progressDiv.innerHTML = '视频解析成功，正在下载...';
                previewDiv.innerHTML = `
                    <div style="background: #f8f9fa; padding: 15px; border-radius: 5px;">
                        <h4>${result.data.videoInfo.title}</h4>
                        <p><strong>作者:</strong> ${result.data.videoInfo.author}</p>
                        <p><strong>时长:</strong> ${result.data.videoInfo.duration}</p>
                        <p><strong>播放:</strong> ${result.data.videoInfo.viewCount.toLocaleString()}</p>
                        <p><strong>简介:</strong> ${result.data.videoInfo.description.substring(0, 100)}...</p>
                    </div>
                `;
            } else if (result.data.parsed && !result.data.downloading) {
                progressDiv.innerHTML = '导入成功！' + result.message;
                document.getElementById('bilibili-url').value = '';
                document.getElementById('bilibili-title').value = '';
                document.getElementById('bilibili-description').value = '';
                loadVideos();
            } else if (result.data.parsed && result.data.needDownload) {
                progressDiv.innerHTML = '解析成功！但' + result.message;
                const ytdlpStatus = await checkYtdlpStatus();
                if (!ytdlpStatus.installed) {
                    progressDiv.innerHTML += '<br><a href="https://github.com/yt-dlp/yt-dlp#installation" target="_blank" style="color: #667eea;">点击这里查看如何安装yt-dlp</a>';
                }
                previewDiv.innerHTML = `
                    <div style="background: #f8f9fa; padding: 15px; border-radius: 5px;">
                        <h4>${result.data.videoInfo.title}</h4>
                        <p><strong>作者:</strong> ${result.data.videoInfo.author}</p>
                        <p><strong>时长:</strong> ${result.data.videoInfo.duration}</p>
                        <p><strong>播放:</strong> ${result.data.videoInfo.viewCount.toLocaleString()}</p>
                        <img src="${result.data.videoInfo.cover}" style="max-width: 200px; margin-top: 10px;" onerror="this.style.display='none'">
                    </div>
                `;
            } else {
                progressDiv.innerHTML = '导入成功！' + result.message;
                if (result.data.videoId) {
                    document.getElementById('bilibili-url').value = '';
                    document.getElementById('bilibili-title').value = '';
                    document.getElementById('bilibili-description').value = '';
                    loadVideos();
                }
            }
        } else {
            progressDiv.innerHTML = '导入失败: ' + result.message;
        }
    } catch (error) {
        progressDiv.innerHTML = '导入失败: ' + error.message;
    }
}

function getFileType(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    const videoExts = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm'];
    const docExts = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'txt', 'xlsx', 'xls'];
    
    if (videoExts.includes(ext)) return '视频';
    if (docExts.includes(ext)) return '资料';
    return ext;
}

function formatFileSize(bytes) {
    if (!bytes) return '';
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + sizes[i];
}

window.handleUpload = handleUpload;
window.handleUrlImport = handleUrlImport;
window.loadBaiduFiles = loadBaiduFiles;
window.importBaiduFiles = importBaiduFiles;
window.enterBaiduDir = enterBaiduDir;
window.goBackBaiduDir = goBackBaiduDir;
window.loadNasFiles = loadNasFiles;
window.importNasFiles = importNasFiles;
window.enterNasDir = enterNasDir;
window.goBackNasDir = goBackNasDir;

async function loadCategories() {
    try {
        const response = await fetch('/api/categories');
        const result = await response.json();
        
        if (result.success) {
            const categories = result.data;
            const videoCategorySelect = document.getElementById('video-category');
            const materialCategorySelect = document.getElementById('material-category');
            const categoryParentSelect = document.getElementById('category-parent');
            
            const options = categories.map(cat => 
                `<option value="${cat.id}">${cat.name}</option>`
            ).join('');
            
            videoCategorySelect.innerHTML = '<option value="">选择分类</option>' + options;
            materialCategorySelect.innerHTML = '<option value="">选择分类</option>' + options;
            categoryParentSelect.innerHTML = '<option value="">无</option>' + options;
        }
    } catch (error) {
        console.error('加载分类失败:', error);
    }
}

async function loadVideos() {
    try {
        const response = await fetch('/api/videos');
        const result = await response.json();
        
        if (result.success) {
            const videos = result.data;
            displayVideos(videos);
        }
    } catch (error) {
        console.error('加载视频失败:', error);
    }
}

function displayVideos(videos) {
    const tbody = document.getElementById('videos-table-body');
    
    if (videos.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center;">暂无数据</td></tr>';
        return;
    }
    
    tbody.innerHTML = videos.map(video => `
        <tr>
            <td>${video.id}</td>
            <td>${video.title}</td>
            <td>${video.category_name || '未分类'}</td>
            <td><span class="status-badge ${video.status === 1 ? 'status-active' : 'status-inactive'}">${video.status === 1 ? '启用' : '禁用'}</span></td>
            <td>${video.view_count || 0}</td>
            <td>${formatDate(video.created_at)}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn-sm btn-edit" onclick="window.editVideo(${video.id})">编辑</button>
                    <button class="btn-sm btn-delete" onclick="window.deleteVideo(${video.id})">删除</button>
                </div>
            </td>
        </tr>
    `).join('');
}

async function loadMaterials() {
    try {
        const response = await fetch('/api/materials');
        const result = await response.json();
        
        if (result.success) {
            const materials = result.data;
            displayMaterials(materials);
        }
    } catch (error) {
        console.error('加载资料失败:', error);
    }
}

function displayMaterials(materials) {
    const tbody = document.getElementById('materials-table-body');
    
    if (materials.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center;">暂无数据</td></tr>';
        return;
    }
    
    tbody.innerHTML = materials.map(material => `
        <tr>
            <td>${material.id}</td>
            <td>${material.title}</td>
            <td>${material.category_name || '未分类'}</td>
            <td>${material.file_type || '-'}</td>
            <td>${material.download_count || 0}</td>
            <td><span class="status-badge ${material.status === 1 ? 'status-active' : 'status-inactive'}">${material.status === 1 ? '启用' : '禁用'}</span></td>
            <td>${formatDate(material.created_at)}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn-sm btn-edit" onclick="window.editMaterial(${material.id})">编辑</button>
                    <button class="btn-sm btn-delete" onclick="window.deleteMaterial(${material.id})">删除</button>
                </div>
            </td>
        </tr>
    `).join('');
}

async function loadCategoriesTable() {
    try {
        const response = await fetch('/api/categories');
        const result = await response.json();
        
        if (result.success) {
            const categories = result.data;
            displayCategories(categories);
        }
    } catch (error) {
        console.error('加载分类失败:', error);
    }
}

function displayCategories(categories) {
    const tbody = document.getElementById('categories-table-body');
    
    if (categories.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center;">暂无数据</td></tr>';
        return;
    }
    
    tbody.innerHTML = categories.map(category => `
        <tr>
            <td>${category.id}</td>
            <td>${category.name}</td>
            <td>${category.description || '-'}</td>
            <td>${category.parent_name || '-'}</td>
            <td>${category.sort_order}</td>
            <td>${formatDate(category.created_at)}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn-sm btn-edit" onclick="window.editCategory(${category.id})">编辑</button>
                    <button class="btn-sm btn-delete" onclick="window.deleteCategory(${category.id})">删除</button>
                </div>
            </td>
        </tr>
    `).join('');
}

function openVideoModal(videoId = null) {
    const modal = document.getElementById('video-modal');
    const title = document.getElementById('video-modal-title');
    const form = document.getElementById('video-form');
    
    form.reset();
    document.getElementById('video-id').value = '';
    
    if (videoId) {
        title.textContent = '编辑视频';
        loadVideoData(videoId);
    } else {
        title.textContent = '添加视频';
    }
    
    modal.classList.add('show');
}

function closeVideoModal() {
    document.getElementById('video-modal').classList.remove('show');
}

async function loadVideoData(videoId) {
    try {
        const response = await fetch(`/api/videos/${videoId}`);
        const result = await response.json();
        
        if (result.success) {
            const video = result.data;
            document.getElementById('video-id').value = video.id;
            document.getElementById('video-title').value = video.title;
            document.getElementById('video-description').value = video.description || '';
            document.getElementById('video-category').value = video.category_id || '';
            document.getElementById('video-status').value = video.status;
        }
    } catch (error) {
        console.error('加载视频数据失败:', error);
    }
}

async function handleVideoSubmit(e) {
    e.preventDefault();
    
    const videoId = document.getElementById('video-id').value;
    const data = {
        title: document.getElementById('video-title').value,
        description: document.getElementById('video-description').value,
        category_id: document.getElementById('video-category').value || null,
        status: parseInt(document.getElementById('video-status').value)
    };
    
    try {
        const url = videoId ? `/api/videos/${videoId}` : '/api/videos';
        const method = videoId ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('保存成功');
            closeVideoModal();
            loadVideos();
        } else {
            alert('保存失败: ' + result.message);
        }
    } catch (error) {
        console.error('保存视频失败:', error);
        alert('保存失败');
    }
}

async function editVideo(videoId) {
    openVideoModal(videoId);
}

async function deleteVideo(videoId) {
    if (!confirm('确定要删除这个视频吗？')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/videos/${videoId}`, {
            method: 'DELETE'
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('删除成功');
            loadVideos();
        } else {
            alert('删除失败: ' + result.message);
        }
    } catch (error) {
        console.error('删除视频失败:', error);
        alert('删除失败');
    }
}

function openMaterialModal(materialId = null) {
    const modal = document.getElementById('material-modal');
    const title = document.getElementById('material-modal-title');
    const form = document.getElementById('material-form');
    
    form.reset();
    document.getElementById('material-id').value = '';
    
    if (materialId) {
        title.textContent = '编辑资料';
        loadMaterialData(materialId);
    } else {
        title.textContent = '添加资料';
    }
    
    modal.classList.add('show');
}

function closeMaterialModal() {
    document.getElementById('material-modal').classList.remove('show');
}

async function loadMaterialData(materialId) {
    try {
        const response = await fetch(`/api/materials/${materialId}`);
        const result = await response.json();
        
        if (result.success) {
            const material = result.data;
            document.getElementById('material-id').value = material.id;
            document.getElementById('material-title').value = material.title;
            document.getElementById('material-description').value = material.description || '';
            document.getElementById('material-category').value = material.category_id || '';
            document.getElementById('material-status').value = material.status;
        }
    } catch (error) {
        console.error('加载资料数据失败:', error);
    }
}

async function handleMaterialSubmit(e) {
    e.preventDefault();
    
    const materialId = document.getElementById('material-id').value;
    const data = {
        title: document.getElementById('material-title').value,
        description: document.getElementById('material-description').value,
        category_id: document.getElementById('material-category').value || null,
        status: parseInt(document.getElementById('material-status').value)
    };
    
    try {
        const url = materialId ? `/api/materials/${materialId}` : '/api/materials';
        const method = materialId ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('保存成功');
            closeMaterialModal();
            loadMaterials();
        } else {
            alert('保存失败: ' + result.message);
        }
    } catch (error) {
        console.error('保存资料失败:', error);
        alert('保存失败');
    }
}

async function editMaterial(materialId) {
    openMaterialModal(materialId);
}

async function deleteMaterial(materialId) {
    if (!confirm('确定要删除这个资料吗？')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/materials/${materialId}`, {
            method: 'DELETE'
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('删除成功');
            loadMaterials();
        } else {
            alert('删除失败: ' + result.message);
        }
    } catch (error) {
        console.error('删除资料失败:', error);
        alert('删除失败');
    }
}

function openCategoryModal(categoryId = null) {
    const modal = document.getElementById('category-modal');
    const title = document.getElementById('category-modal-title');
    const form = document.getElementById('category-form');
    
    form.reset();
    document.getElementById('category-id').value = '';
    
    if (categoryId) {
        title.textContent = '编辑分类';
        loadCategoryData(categoryId);
    } else {
        title.textContent = '添加分类';
    }
    
    modal.classList.add('show');
}

function closeCategoryModal() {
    document.getElementById('category-modal').classList.remove('show');
}

async function loadCategoryData(categoryId) {
    try {
        const response = await fetch(`/api/categories/${categoryId}`);
        const result = await response.json();
        
        if (result.success) {
            const category = result.data;
            document.getElementById('category-id').value = category.id;
            document.getElementById('category-name').value = category.name;
            document.getElementById('category-description').value = category.description || '';
            document.getElementById('category-parent').value = category.parent_id || '';
            document.getElementById('category-sort').value = category.sort_order;
        }
    } catch (error) {
        console.error('加载分类数据失败:', error);
    }
}

async function handleCategorySubmit(e) {
    e.preventDefault();
    
    const categoryId = document.getElementById('category-id').value;
    const data = {
        name: document.getElementById('category-name').value,
        description: document.getElementById('category-description').value,
        parent_id: document.getElementById('category-parent').value || null,
        sort_order: parseInt(document.getElementById('category-sort').value)
    };
    
    try {
        const url = categoryId ? `/api/categories/${categoryId}` : '/api/categories';
        const method = categoryId ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('保存成功');
            closeCategoryModal();
            loadCategoriesTable();
            loadCategories();
        } else {
            alert('保存失败: ' + result.message);
        }
    } catch (error) {
        console.error('保存分类失败:', error);
        alert('保存失败');
    }
}

async function editCategory(categoryId) {
    openCategoryModal(categoryId);
}

async function deleteCategory(categoryId) {
    if (!confirm('确定要删除这个分类吗？')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/categories/${categoryId}`, {
            method: 'DELETE'
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('删除成功');
            loadCategoriesTable();
            loadCategories();
        } else {
            alert('删除失败: ' + result.message);
        }
    } catch (error) {
        console.error('删除分类失败:', error);
        alert('删除失败');
    }
}

function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN');
}

window.openVideoModal = openVideoModal;
window.closeVideoModal = closeVideoModal;
window.editVideo = editVideo;
window.deleteVideo = deleteVideo;
window.openMaterialModal = openMaterialModal;
window.closeMaterialModal = closeMaterialModal;
window.editMaterial = editMaterial;
window.deleteMaterial = deleteMaterial;
window.openCategoryModal = openCategoryModal;
window.closeCategoryModal = closeCategoryModal;
window.editCategory = editCategory;
window.deleteCategory = deleteCategory;
window.handleUrlImport = handleUrlImport;
window.handleBilibiliImport = handleBilibiliImport;