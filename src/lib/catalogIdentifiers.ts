export const isCatalogIdentifier = (value: unknown): value is string =>
    typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value);

export const isNewRegionIdentifier = (value: unknown): value is string =>
    isCatalogIdentifier(value) && value !== 'other';
