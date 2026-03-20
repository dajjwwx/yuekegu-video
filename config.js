module.exports = {
    database: {
        host: 'localhost',
        user: 'root',
        password: 'zclandxy5424346',
        database: 'yuekegu_video',
        charset: 'utf8mb4',
        timezone: '+08:00',
        multipleStatements: true
    },
    jwt: {
        secret: 'yuekegu-secret-key-2024',
        expiresIn: '7d'
    },
    baiduNetdisk: {
        basePath: 'E:\\BaiduSyncdisk\\wwwroot\\video.yuekegu.com\\videos',
        videoExtensions: ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm'],
        materialExtensions: ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.xlsx', '.xls'],
        api: {
            appKey: 'Gs0LNQQkhyNwG6RONgpwyWIFCC8aPjR7',
            secretKey: 'wGo2gYW4k22vv6Ale3watYBHWxmGCYPz',
            signKey: '!88BAUHUF*9ae82zHzd8Hc11HKjNhWTg',
            oauthUrl: 'https://openapi.baidu.com/oauth/2.0/authorize',
            tokenUrl: 'https://openapi.baidu.com/oauth/2.0/token',
            apiUrl: 'https://pan.baidu.com/rest/2.0/xpan',
            redirectUri: 'http://localhost:3000/auth/callback'
        }
    },
    nas: {
        address: '\\\\192.168.0.107\\AirDisk',
        username: 'AirDisk',
        password: 'zclandxy5424346',
        videoExtensions: ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm'],
        materialExtensions: ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.xlsx', '.xls'],
        enabled: true
    },
    server: {
        port: 3000,
        host: 'localhost'
    }
};