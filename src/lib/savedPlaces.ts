import { getMemberClient } from './memberAuth';

export async function listSavedPlaces() {
    const client = await getMemberClient();
    const { data, error } = await client.from('saved_catalog_places').select('place_id');
    if (error) throw error;
    return (data ?? []).map(item => item.place_id as string);
}

export async function updateSavedPlace(placeId: string, saved: boolean) {
    const client = await getMemberClient();
    const table = client.from('saved_catalog_places');
    const { error } = saved ? await table.insert({ place_id: placeId }) : await table.delete().eq('place_id', placeId);
    if (error) throw error;
}
