// PM2 进程配置：pm2 start/reload ecosystem.config.js
module.exports = {
  apps: [
    {
      name: 'jiefeng-server',
      script: 'dist/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      // 环境变量统一由 .env 提供（NestJS ConfigModule 加载），此处不重复配置
      time: true,
    },
  ],
};
