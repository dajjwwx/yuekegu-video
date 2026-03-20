document.addEventListener('DOMContentLoaded', function() {
    const importOptions = document.querySelectorAll('.import-option');
    const importSections = document.querySelectorAll('.import-section');
    
    importOptions.forEach(option => {
        option.addEventListener('click', function() {
            const source = this.getAttribute('data-source');
            
            importOptions.forEach(opt => opt.classList.remove('active'));
            importSections.forEach(section => section.classList.remove('active'));
            
            this.classList.add('active');
            document.getElementById(`${source}-section`).classList.add('active');
        });
    });

    loadCategories();
    setupBaiduImport();
    setupNASImport();
    setupLocalImport();
    setupClearData();
});

function loadCategories() {
    fetch('/api/categories')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const categoryOptions = '<option value="">未分类</option>' + 
                    data.data.map(cat => `<option value="${cat.id}">${cat.name}</option>`).join('');
                
                document.getElementById('baidu-category').innerHTML = categoryOptions;
                document.getElementById('nas-category').innerHTML = categoryOptions;
                document.getElementById('local-category').innerHTML = categoryOptions;
            }
        })
        .catch(error => console.error('加载分类失败:', error));
}

function setupBaiduImport() {
    const scanBtn = document.getElementById('baidu-scan-btn');
    const importBtn = document.getElementById('baidu-import-btn');
    const backBtn = document.getElementById('baidu-back-btn');
    const fileTypeSelect = document.getElementById('baidu-file-type');
    const categorySelect = document.getElementById('baidu-category');
    const currentPathDisplay = document.getElementById('baidu-current-path');
    
    let selectedFiles = [];
    let currentPath = '/网课资源';
    let pathHistory = ['/网课资源'];
    
    function updatePathDisplay() {
        currentPathDisplay.textContent = currentPath;
        backBtn.disabled = pathHistory.length <= 1;
    }
    
    async function scanDirectory(path) {
        const fileType = fileTypeSelect.value;
        
        try {
            const response = await fetch('/api/baidu/files', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ path, fileType })
            });
            
            const data = await response.json();
            
            if (data.success) {
                displayFileList(data.data, 'baidu', path);
                selectedFiles = data.data;
                currentPath = path;
                updatePathDisplay();
                importBtn.disabled = selectedFiles.length === 0;
            } else {
                alert('扫描失败: ' + data.message);
            }
        } catch (error) {
            console.error('扫描百度网盘文件失败:', error);
            alert('扫描失败: ' + error.message);
        }
    }
    
    scanBtn.addEventListener('click', async function() {
        this.disabled = true;
        this.textContent = '扫描中...';
        
        await scanDirectory(currentPath);
        
        this.disabled = false;
        this.textContent = '扫描文件';
    });
    
    backBtn.addEventListener('click', async function() {
        if (pathHistory.length > 1) {
            pathHistory.pop();
            const parentPath = pathHistory[pathHistory.length - 1];
            
            this.disabled = true;
            await scanDirectory(parentPath);
            this.disabled = pathHistory.length <= 1;
        }
    });
    
    importBtn.addEventListener('click', async function() {
        const checkedFiles = getCheckedFiles('baidu');
        const categoryId = categorySelect.value;
        
        if (checkedFiles.length === 0) {
            alert('请至少选择一个文件');
            return;
        }
        
        await importFiles(checkedFiles, 'baidu', categoryId, currentPath);
    });
    
    window.baiduEnterDirectory = async function(path) {
        pathHistory.push(path);
        scanBtn.disabled = true;
        scanBtn.textContent = '扫描中...';
        
        await scanDirectory(path);
        
        scanBtn.disabled = false;
        scanBtn.textContent = '扫描文件';
    };
}

function setupNASImport() {
    const scanBtn = document.getElementById('nas-scan-btn');
    const importBtn = document.getElementById('nas-import-btn');
    const backBtn = document.getElementById('nas-back-btn');
    const fileTypeSelect = document.getElementById('nas-file-type');
    const categorySelect = document.getElementById('nas-category');
    const currentPathDisplay = document.getElementById('nas-current-path');
    
    let selectedFiles = [];
    let currentPath = '/';
    let pathHistory = ['/'];
    
    function updatePathDisplay() {
        currentPathDisplay.textContent = currentPath === '/' ? '/' : currentPath;
        backBtn.disabled = pathHistory.length <= 1;
    }
    
    async function scanDirectory(path) {
        const fileType = fileTypeSelect.value;
        
        try {
            const response = await fetch('/api/nas/files', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ dir: path, fileType })
            });
            
            const data = await response.json();
            
            if (data.success) {
                displayFileList(data.data, 'nas', path);
                selectedFiles = data.data;
                currentPath = path;
                updatePathDisplay();
                importBtn.disabled = selectedFiles.length === 0;
            } else {
                alert('扫描失败: ' + data.message);
            }
        } catch (error) {
            console.error('扫描NAS文件失败:', error);
            alert('扫描失败: ' + error.message);
        }
    }
    
    scanBtn.addEventListener('click', async function() {
        this.disabled = true;
        this.textContent = '扫描中...';
        
        await scanDirectory(currentPath);
        
        this.disabled = false;
        this.textContent = '扫描文件';
    });
    
    backBtn.addEventListener('click', async function() {
        if (pathHistory.length > 1) {
            pathHistory.pop();
            const parentPath = pathHistory[pathHistory.length - 1];
            
            this.disabled = true;
            await scanDirectory(parentPath);
            this.disabled = pathHistory.length <= 1;
        }
    });
    
    importBtn.addEventListener('click', async function() {
        const checkedFiles = getCheckedFiles('nas');
        const categoryId = categorySelect.value;
        
        if (checkedFiles.length === 0) {
            alert('请至少选择一个文件');
            return;
        }
        
        await importFiles(checkedFiles, 'nas', categoryId);
    });
    
    window.nasEnterDirectory = async function(path) {
        pathHistory.push(path);
        scanBtn.disabled = true;
        scanBtn.textContent = '扫描中...';
        
        await scanDirectory(path);
        
        scanBtn.disabled = false;
        scanBtn.textContent = '扫描文件';
    };
}

function setupLocalImport() {
    const fileInput = document.getElementById('local-files');
    const importBtn = document.getElementById('local-import-btn');
    const categorySelect = document.getElementById('local-category');
    
    fileInput.addEventListener('change', function() {
        const files = Array.from(this.files);
        displayLocalFiles(files);
        importBtn.disabled = files.length === 0;
    });
    
    importBtn.addEventListener('click', async function() {
        const files = Array.from(fileInput.files);
        const categoryId = categorySelect.value;
        
        if (files.length === 0) {
            alert('请选择至少一个文件');
            return;
        }
        
        await uploadLocalFiles(files, categoryId);
    });
}

function displayFileList(files, source, currentPath) {
    const container = document.getElementById(`${source}-section`);
    
    let fileListHTML = `
        <div class="select-all">
            <label>
                <input type="checkbox" id="${source}-select-all" checked>
                <span>全选</span>
            </label>
        </div>
        <div class="file-list">
    `;
    
    files.forEach((file, index) => {
        const fileType = getFileType(file.name, file.isDirectory);
        const fileSize = file.isDirectory ? '' : formatFileSize(file.size);
        const icon = file.isDirectory ? '📁' : '';
        const escapedPath = file.path.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        
        fileListHTML += `
            <div class="file-item" ${file.isDirectory ? `onclick="handleDirectoryClick('${source}', '${escapedPath}', ${index})"` : ''}>
                <input type="checkbox" class="${source}-file-checkbox" data-index="${index}" data-is-directory="${file.isDirectory}" checked>
                <span class="file-item-type ${fileType}">${icon || fileType}</span>
                <span class="file-item-name">${file.name}</span>
                <span class="file-item-size">${fileSize}</span>
            </div>
        `;
    });
    
    fileListHTML += '</div>';
    
    const existingFileList = container.querySelector('.file-list');
    const existingSelectAll = container.querySelector('.select-all');
    
    if (existingFileList) {
        existingFileList.remove();
    }
    if (existingSelectAll) {
        existingSelectAll.remove();
    }
    
    container.insertAdjacentHTML('beforeend', fileListHTML);
    
    setupSelectAll(source);
}

function handleDirectoryClick(source, path, index) {
    if (source === 'nas' && window.nasEnterDirectory) {
        window.nasEnterDirectory(path);
    } else if (source === 'baidu' && window.baiduEnterDirectory) {
        window.baiduEnterDirectory(path);
    }
}

function displayLocalFiles(files) {
    const container = document.getElementById('local-section');
    
    let fileListHTML = `
        <div class="file-list">
    `;
    
    files.forEach(file => {
        const fileType = getFileType(file.name);
        const fileSize = formatFileSize(file.size);
        
        fileListHTML += `
            <div class="file-item">
                <span class="file-item-type ${fileType}">${fileType}</span>
                <span class="file-item-name">${file.name}</span>
                <span class="file-item-size">${fileSize}</span>
            </div>
        `;
    });
    
    fileListHTML += '</div>';
    
    const existingList = container.querySelector('.file-list');
    if (existingList) {
        existingList.parentElement.remove();
    }
    
    container.insertAdjacentHTML('beforeend', fileListHTML);
}

function setupSelectAll(source) {
    const selectAllCheckbox = document.getElementById(`${source}-select-all`);
    const fileCheckboxes = document.querySelectorAll(`.${source}-file-checkbox`);
    
    if (!selectAllCheckbox) {
        return;
    }
    
    selectAllCheckbox.addEventListener('change', function() {
        fileCheckboxes.forEach(checkbox => {
            checkbox.checked = this.checked;
        });
    });
}

function getCheckedFiles(source) {
    const checkboxes = document.querySelectorAll(`.${source}-file-checkbox:checked`);
    return Array.from(checkboxes).map(checkbox => {
        const index = parseInt(checkbox.getAttribute('data-index'));
        const isDirectory = checkbox.getAttribute('data-is-directory') === 'true';
        return { index, isDirectory };
    });
}

function getFileType(filename, isDirectory = false) {
    if (isDirectory) {
        return 'directory';
    }
    
    const ext = filename.split('.').pop().toLowerCase();
    const videoExtensions = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm'];
    const documentExtensions = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'txt', 'xlsx', 'xls'];
    
    if (videoExtensions.includes(ext)) {
        return 'video';
    } else if (documentExtensions.includes(ext)) {
        return 'document';
    } else {
        return 'other';
    }
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function importFiles(fileIndices, source, categoryId, baiduPath) {
    const progressContainer = document.getElementById('progress-container');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    const progressCount = document.getElementById('progress-count');
    const resultsContainer = document.getElementById('import-results');
    const resultList = document.getElementById('result-list');
    
    progressContainer.classList.add('active');
    resultsContainer.classList.remove('active');
    resultList.innerHTML = '';
    
    let successCount = 0;
    let errorCount = 0;
    const total = fileIndices.length;
    
    for (let i = 0; i < total; i++) {
        const { index, isDirectory } = fileIndices[i];
        const progress = ((i + 1) / total * 100).toFixed(2);
        
        progressFill.style.width = `${progress}%`;
        progressFill.textContent = `${progress}%`;
        progressText.textContent = `正在导入第 ${i + 1}/${total} 个${isDirectory ? '文件夹' : '文件'}...`;
        progressCount.textContent = `${i + 1}/${total}`;
        
        try {
            const requestBody = {
                source,
                fileIndex: index,
                categoryId,
                isDirectory
            };
            
            if (source === 'baidu' && baiduPath) {
                requestBody.baiduPath = baiduPath;
            }
            
            const response = await fetch('/api/import/files', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });
            
            const data = await response.json();
            
            if (data.success) {
                successCount++;
                addResultItem(resultList, data.data.filename, 'success');
            } else {
                errorCount++;
                addResultItem(resultList, data.data.filename, 'error', data.message);
            }
        } catch (error) {
            errorCount++;
            addResultItem(resultList, `文件 ${index + 1}`, 'error', error.message);
        }
    }
    
    progressText.textContent = '导入完成';
    resultsContainer.classList.add('active');
    
    setTimeout(() => {
        progressContainer.classList.remove('active');
    }, 2000);
}

async function uploadLocalFiles(files, categoryId) {
    const progressContainer = document.getElementById('progress-container');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    const progressCount = document.getElementById('progress-count');
    const resultsContainer = document.getElementById('import-results');
    const resultList = document.getElementById('result-list');
    
    progressContainer.classList.add('active');
    resultsContainer.classList.remove('active');
    resultList.innerHTML = '';
    
    let successCount = 0;
    let errorCount = 0;
    const total = files.length;
    
    for (let i = 0; i < total; i++) {
        const file = files[i];
        const progress = ((i + 1) / total * 100).toFixed(2);
        
        progressFill.style.width = `${progress}%`;
        progressFill.textContent = `${progress}%`;
        progressText.textContent = `正在上传第 ${i + 1}/${total} 个文件...`;
        progressCount.textContent = `${i + 1}/${total}`;
        
        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('categoryId', categoryId);
            
            const response = await fetch('/api/import/upload', {
                method: 'POST',
                body: formData
            });
            
            const data = await response.json();
            
            if (data.success) {
                successCount++;
                addResultItem(resultList, file.name, 'success');
            } else {
                errorCount++;
                addResultItem(resultList, file.name, 'error', data.message);
            }
        } catch (error) {
            errorCount++;
            addResultItem(resultList, file.name, 'error', error.message);
        }
    }
    
    progressText.textContent = '上传完成';
    resultsContainer.classList.add('active');
    
    setTimeout(() => {
        progressContainer.classList.remove('active');
    }, 2000);
}

function addResultItem(container, filename, status, message = '') {
    const item = document.createElement('div');
    item.className = `result-item ${status}`;
    item.innerHTML = `
        <strong>${filename}</strong>
        ${message ? `<br><small>${message}</small>` : ''}
    `;
    container.appendChild(item);
}

function setupClearData() {
    const clearBtn = document.getElementById('clear-btn');
    const clearVideosCheckbox = document.getElementById('clear-videos');
    const clearMaterialsCheckbox = document.getElementById('clear-materials');
    
    clearVideosCheckbox.addEventListener('change', function() {
        clearBtn.disabled = !this.checked && !clearMaterialsCheckbox.checked;
    });
    
    clearMaterialsCheckbox.addEventListener('change', function() {
        clearBtn.disabled = !this.checked && !clearVideosCheckbox.checked;
    });
    
    clearBtn.addEventListener('click', async function() {
        const clearVideos = clearVideosCheckbox.checked;
        const clearMaterials = clearMaterialsCheckbox.checked;
        
        if (!clearVideos && !clearMaterials) {
            alert('请至少选择要清除的数据类型');
            return;
        }
        
        if (!confirm(`确定要清除${clearVideos ? '视频' : ''}${clearVideos && clearMaterials ? '和' : ''}${clearMaterials ? '文件' : ''}吗？此操作不可恢复！`)) {
            return;
        }
        
        this.disabled = true;
        this.textContent = '清除中...';
        
        try {
            const response = await fetch('/api/clear/data', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    clearVideos,
                    clearMaterials
                })
            });
            
            const data = await response.json();
            
            if (data.success) {
                alert(`清除成功！已删除 ${data.data.deletedVideos} 个视频和 ${data.data.deletedMaterials} 个文件`);
            } else {
                alert('清除失败: ' + data.message);
            }
        } catch (error) {
            console.error('清除数据失败:', error);
            alert('清除失败: ' + error.message);
        } finally {
            this.disabled = false;
            this.textContent = '清除选中数据';
        }
    });
}