export const placeSearchKeyword = (text: string) => text.trim().toLocaleLowerCase('ko');

export function matchesPlaceSearch(keyword: string, fields: readonly string[]) {
    return fields.some(text => text.toLocaleLowerCase('ko').includes(keyword));
}
