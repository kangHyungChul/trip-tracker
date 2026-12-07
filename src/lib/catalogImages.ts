import { getMemberClient } from './memberAuth';

export const MAX_CATALOG_IMAGES = 5;
export const MAX_CATALOG_IMAGE_BYTES = 5 * 1024 * 1024;
const BUCKET = 'catalog-place-images';
const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export type CatalogImage = { path: string } | { file: File; preview: string };

export function validateCatalogImages(files: readonly File[], existingCount: number) {
    if (existingCount + files.length > MAX_CATALOG_IMAGES) throw new Error('장소 이미지는 최대 5장까지 등록할 수 있습니다.');
    if (files.some(file => !Object.hasOwn(EXTENSIONS, file.type) || file.size < 1 || file.size > MAX_CATALOG_IMAGE_BYTES)) {
        throw new Error('JPEG, PNG, WebP 이미지를 한 장당 5MB 이하로 선택해 주세요.');
    }
}

export async function uploadCatalogImage(placeId: string, file: File) {
    validateCatalogImages([file], 0);
    const path = placeId + '/' + crypto.randomUUID() + '.' + EXTENSIONS[file.type];
    const client = await getMemberClient();
    const { error } = await client.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (error) throw error;
    return path;
}

export async function signCatalogImages(paths: string[]) {
    const client = await getMemberClient();
    const { data, error } = await client.storage.from(BUCKET).createSignedUrls(paths, 300);
    if (error) throw error;
    return Object.fromEntries(data.flatMap(item => item.path && item.signedUrl ? [[item.path, item.signedUrl]] : []));
}
