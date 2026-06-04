const API_BASE = 'http://localhost:3000';

function encodePath(path: string): string {
    return path
        .split('/')
        .filter(Boolean)
        .map(encodeURIComponent)
        .join('/');
}

export function toAssetUrl(filePath?: string | null): string {
    if (!filePath) return '';
    const normalized = filePath.replace(/\\/g, '/');

    if (normalized.startsWith('/app-data/')) {
        return `${API_BASE}/app-data/${encodePath(normalized.slice('/app-data/'.length))}`;
    }

    const marker = '/app-data/';
    const markerIndex = normalized.toLowerCase().lastIndexOf(marker);
    if (markerIndex >= 0) {
        const relative = normalized.slice(markerIndex + marker.length);
        return `${API_BASE}/app-data/${encodePath(relative)}`;
    }

    return `${API_BASE}${normalized.startsWith('/') ? '' : '/'}${normalized}`;
}
