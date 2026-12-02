// PM2 进程配置：pm2 start/reload ecosystem.config.js
module.exports = {
  apps: [
    {
      name: 'jiefeng-server',
      script: 'dist/main.js',
      // 单实例 fork：配置文件里只要写了 instances，PM2 不写 exec_mode 就默认 cluster；本服务不需要多进程负载均衡。
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      // 环境变量统一由 .env 提供（NestJS ConfigModule 加载），此处不重复配置
      time: true,
    },
  ],
};
