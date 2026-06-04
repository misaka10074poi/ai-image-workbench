const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');

const IMAGE_REQUEST_TIMEOUT_MS = 10 * 60 * 1000;
const IMAGE_DOWNLOAD_TIMEOUT_MS = 3 * 60 * 1000;

/**
 * gpt-image-2 API 客户端封装
 * 支持：
 *  - 无参考图文生图（/v1/images/generations，JSON）
 *  - 带参考图跑图（/v1/images/edits，multipart/form-data）
 *  - 兼容 url 和 b64_json 两种返回格式
 */
class ApiClient {
    constructor(apiBase = 'https://ai.t8star.cn', model = 'gpt-image-2', quality = 'medium') {
        this.apiBase = apiBase;
        this.model = model;
        this.quality = quality;
    }

    /**
     * 不带参考图：调用 /v1/images/generations
     */
    async generateWithoutReferences({ prompt, size, resolution = null, quality = this.quality, apiKey, n = 1 }) {
        const body = { model: this.model, prompt, size, quality, n };
        if (resolution) body.resolution = resolution;
        const response = await axios.post(
            `${this.apiBase}/v1/images/generations`,
            body,
            {
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: IMAGE_REQUEST_TIMEOUT_MS
            }
        );
        return this._processResponse(response.data, prompt);
    }

    /**
     * 带参考图：调用 /v1/images/edits
     * 使用 multipart/form-data，重复 append image 字段
     */
    async generateWithReferences({ prompt, referenceImagePaths, size, resolution = null, quality = this.quality, apiKey, n = 1 }) {
        const formData = new FormData();
        formData.append('model', this.model);
        formData.append('prompt', prompt);
        formData.append('size', size);
        if (resolution) formData.append('resolution', resolution);
        formData.append('quality', quality);
        formData.append('n', String(n));

        // 多张参考图：重复 append 同一个字段名
        for (const imgPath of referenceImagePaths) {
            const fileBuffer = fs.readFileSync(imgPath);
            const fileName = path.basename(imgPath);
            formData.append('image', fileBuffer, fileName);
        }

        const response = await axios.post(
            `${this.apiBase}/v1/images/edits`,
            formData,
            {
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    ...formData.getHeaders()
                },
                maxBodyLength: Infinity,
                maxContentLength: Infinity,
                timeout: IMAGE_REQUEST_TIMEOUT_MS
            }
        );
        return this._processResponse(response.data, prompt);
    }

    /**
     * 兼容 url 和 b64_json 两种返回格式
     */
    async _processResponse(data, prompt) {
        const imageData = data.data && data.data[0];
        if (!imageData) throw new Error('API 返回格式异常：data.data[0] 不存在');

        if (imageData.url) {
            // 下载远程图片
            const imageBuffer = await this._downloadImage(imageData.url);
            return {
                imageBuffer,
                source: 'url',
                remoteUrl: imageData.url,
                prompt
            };
        } else if (imageData.b64_json) {
            // 解码 base64
            const imageBuffer = Buffer.from(imageData.b64_json, 'base64');
            return {
                imageBuffer,
                source: 'b64_json',
                remoteUrl: null,
                prompt
            };
        } else {
            throw new Error('API 返回格式异常：既没有 url 也没有 b64_json');
        }
    }

    async _downloadImage(url) {
        const response = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: IMAGE_DOWNLOAD_TIMEOUT_MS
        });
        return Buffer.from(response.data);
    }

    /**
     * 测试 API 连通性（调用 /v1/models）
     */
    async testConnection(apiKey) {
        try {
            const response = await axios.get(
                `${this.apiBase}/v1/models`,
                {
                    headers: { 'Authorization': `Bearer ${apiKey}` },
                    timeout: 10000
                }
            );
            const hasModel = response.data.data && response.data.data.some(m => m.id === this.model);
            return { success: true, models: response.data.data, hasModel };
        } catch (error) {
            return { success: false, error: error.message, status: error.response && error.response.status };
        }
    }
}

module.exports = { ApiClient };
