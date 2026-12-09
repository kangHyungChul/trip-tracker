import { expect, it } from 'vitest';
import { catalogResearchPrompt } from './catalogResearchPrompt';
import { planCatalogImport } from './catalogDataImport';
import { parseTrip } from './trip';

it('builds a usable v3 sample with the selected area and current category IDs', () => {
    const region = { key: 'hakodate', label: '하코다테', areas: [
        { key: 'bay', label: '모토마치·베이' }, { key: 'station', label: '하코다테역' },
    ] };
    const category = { key: 'category-00000000-0000-4000-8000-000000000004', label: '야경 명소', defaultIcon: 'mountain',
        categories: ['category-00000000-0000-4000-8000-000000000004'] } as const;
    const prompt = catalogResearchPrompt({ region, area: 'bay', categories: [category], priority: '야경 위주', conditions: '12월·도보' });
    expect(prompt).toContain('모토마치·베이 = hakodate:bay');
    expect(prompt).not.toContain('하코다테역 = hakodate:station');
    expect(prompt).toContain('야경 명소 = ' + category.key);
    const json = JSON.parse(prompt.match(/```json\n([\s\S]*?)\n```/)?.[1] ?? '');
    const candidate = parseTrip(json).candidates?.[0];
    expect(candidate).toMatchObject({ category: category.key, region_id: 'hakodate', area_id: 'hakodate:bay' });
    expect(candidate).not.toHaveProperty('catalogPlaceId');
    expect(planCatalogImport(json, [], [region])[0].place).toMatchObject({ category: category.key, area_id: 'hakodate:bay' });
});
