import { businessFields } from '../lib/planning';
import type { BusinessHours } from '../types';
import { Field } from './FormFields';

export function BusinessHoursFields({ value, onChange }: { value?: BusinessHours; onChange: (hours: BusinessHours) => void }) {
    return (
        <details className="mb-4">
            <summary className="mb-2 cursor-pointer text-sm font-semibold">영업시간·특별영업 (휴무·마감 알림용)</summary>
            {Object.entries(businessFields).map(([key, label]) => {
                const field = key as keyof BusinessHours;
                const props = {
                    value: value?.[field] ?? '',
                    maxLength: 3000,
                    onChange: (event: { target: { value: string } }) => onChange({ ...value, [field]: event.target.value }),
                };
                return <Field key={key} label={label}>{field === 'exceptions' ? <textarea rows={3} {...props} />
                    : <input type={field === 'checkedAt' ? 'date' : field === 'source' ? 'url' : 'text'}
                        pattern={field === 'open' || field === 'close' || field === 'lastOrder' ? '(?:[01][0-9]|2[0-3]):[0-5][0-9]|24:00' : undefined}
                        placeholder={field === 'open' || field === 'close' || field === 'lastOrder' ? 'HH:mm' : undefined} {...props} />}</Field>;
            })}
        </details>
    );
}
