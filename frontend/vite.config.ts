import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ mode }) => ({
    root: __dirname,
    base: './',

    plugins: [react()],
    
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src')
        }
    },
    
    server: {
        port: 5173,
        host: true,
        proxy: {
            // 代理 API 请求到后端服务
            '/api': {
                target: 'http://localhost:3000',
                changeOrigin: true
            },
            // 代理静态文件请求
            '/app-data': {
                target: 'http://localhost:3000',
                changeOrigin: true
            }
        }
    },
    
    build: {
        outDir: 'dist',
        assetsDir: 'assets',
        sourcemap: mode === 'development'
    },
}));
