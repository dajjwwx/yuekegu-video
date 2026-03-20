const fs = require('fs');

const filePath = 'index.js';

try {
    const content = fs.readFileSync(filePath, 'utf8');
    
    const cleanedContent = content.replace(/\0/g, '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
    
    fs.writeFileSync(filePath, cleanedContent, 'utf8');
    
    console.log('文件清理完成');
} catch (error) {
    console.error('清理文件失败:', error);
}