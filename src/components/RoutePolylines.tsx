import { Polyline } from '@vis.gl/react-google-maps';
import type { RouteResult } from '../lib/routes';

export function RoutePolylines({ results, color }: { results?: RouteResult[]; color: string }) {
    return <>
        {results?.map(({ batch, data }) => data && (
            <Polyline
                key={`outline-${batch.start}-${batch.end}`}
                path={data.path}
                strokeColor="#ffffff"
                strokeWeight={10}
                strokeOpacity={batch.mode === 'walking' ? 0 : 1}
                clickable={false}
                zIndex={10}
                icons={batch.mode === 'walking' ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#ffffff', strokeWeight: 9, scale: 1 }, offset: '0', repeat: '12px' }] : []}
            />
        ))}
        {results?.map(({ batch, data }) => data && (
            <Polyline
                key={`${batch.start}-${batch.end}`}
                path={data.path}
                strokeColor={color}
                strokeWeight={6}
                strokeOpacity={batch.mode === 'walking' ? 0 : 1}
                clickable={false}
                zIndex={11}
                icons={batch.mode === 'walking' ? [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: color, strokeWeight: 5, scale: 1 }, offset: '0', repeat: '12px' }] : []}
            />
        ))}
    </>;
}
