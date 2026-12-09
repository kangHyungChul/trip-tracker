import { getMemberClient } from './memberAuth';
import { catalogMenu, isCatalogMenuPhotoPath } from './catalogDetails';
import type { CatalogPlace, PlaceDraft } from './placeCatalog';

export const MAX_CATALOG_IMAGES = 5;
export const MAX_CATALOG_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1600;
const BUCKET = 'catalog-place-images';
const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export type CatalogImage = { path: string } | { file: File; preview: string };
export type CatalogPlaceMedia = { photos: readonly CatalogImage[]; menuFiles: readonly (File | undefined)[] };

export function catalogMenuFiles(data: FormData, staged: readonly (File | undefined)[] = []) {
    const names = data.getAll('menu_name');
    const pending = data.getAll('menu_staged_photo');
    return data.getAll('menu_photo_file').flatMap((value, index) => {
        if (!String(names[index] ?? '').trim()) return [];
        if (value instanceof File && value.size) return [value];
        const original = pending[index];
        return [typeof original === 'string' && original !== '' ? staged[Number(original)] : undefined];
    });
}

export async function prepareCatalogPlaceMedia(place: PlaceDraft, media: CatalogPlaceMedia, uploads: WeakMap<File, string>): Promise<PlaceDraft> {
    async function upload(file: File) {
        const path = uploads.get(file) ?? await uploadCatalogImage(place.id, file);
        uploads.set(file, path);
        return path;
    }
    const image_paths: string[] = [];
    const menu = catalogMenu(place.category_details).map(item => ({ ...item }));
    for (const [index, file] of media.menuFiles.entries()) {
        if (!file || !menu[index]) continue;
        menu[index].photoPath = await upload(file);
        menu[index].photo = '';
    }
    for (const image of media.photos) image_paths.push('path' in image ? image.path : await upload(image.file));
    return { ...place, image_paths, category_details: place.category_details?.menuItems
        ? { ...place.category_details, menuItems: menu } : place.category_details };
}

export function catalogImagePaths(place?: CatalogPlace) {
    return [...(place?.image_paths ?? []), ...catalogMenu(place?.category_details)
        .flatMap(item => isCatalogMenuPhotoPath(item.photoPath) && item.photoPath.startsWith(place?.id + '/') ? [item.photoPath] : [])];
}

export function validateCatalogImages(files: readonly File[], existingCount: number) {
    if (existingCount + files.length > MAX_CATALOG_IMAGES) throw new Error('장소 이미지는 최대 5장까지 등록할 수 있습니다.');
    if (files.some(file => !Object.hasOwn(EXTENSIONS, file.type) || file.size < 1 || file.size > MAX_CATALOG_IMAGE_BYTES)) {
        throw new Error('JPEG, PNG, WebP 이미지를 한 장당 20MB 이하로 선택해 주세요.');
    }
}

async function optimizeCatalogImage(file: File): Promise<Blob> {
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode().catch(() => { throw new Error('사진을 읽지 못했습니다. 다른 파일을 선택해 주세요.'); });
        const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('사진을 최적화할 수 없습니다.');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const encode = (type: string) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.82));
        let optimized = await encode('image/webp');
        if (optimized?.type !== 'image/webp' && file.type === 'image/jpeg') optimized = await encode('image/jpeg');
        if (scale === 1 && file.size <= MAX_UPLOAD_BYTES && (!optimized || file.size <= optimized.size)) return file;
        if (!optimized?.size || optimized.size > MAX_UPLOAD_BYTES) throw new Error('사진을 5MB 이하로 줄이지 못했습니다. 다른 파일을 선택해 주세요.');
        return optimized;
    } finally {
        URL.revokeObjectURL(url);
    }
}

export async function uploadCatalogImage(placeId: string, file: File) {
    validateCatalogImages([file], 0);
    const image = await optimizeCatalogImage(file);
    const path = placeId + '/' + crypto.randomUUID() + '.' + EXTENSIONS[image.type];
    const client = await getMemberClient();
    const { error } = await client.storage.from(BUCKET).upload(path, image, { contentType: image.type });
    if (error) throw error;
    return path;
}

/** 이미 공개본과 초안에서 제거된 사진만 전달합니다. Storage 정책도 두 참조를 다시 확인합니다. */
export async function removeCatalogImages(paths: readonly string[]) {
    if (!paths.length) return;
    const client = await getMemberClient();
    const { data, error } = await client.storage.from(BUCKET).remove([...new Set(paths)]);
    if (error) throw error;
    if (data.length !== new Set(paths).size) throw new Error('일부 사진을 저장소에서 제거하지 못했습니다.');
}

export async function signCatalogImages(paths: string[]) {
    const client = await getMemberClient();
    const { data, error } = await client.storage.from(BUCKET).createSignedUrls(paths, 300);
    if (error) throw error;
    return Object.fromEntries(data.flatMap(item => item.path && item.signedUrl ? [[item.path, item.signedUrl]] : []));
}
