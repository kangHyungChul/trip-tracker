import { useRef, type ReactNode } from 'react';
import type { Swiper as SwiperInstance } from 'swiper';
import { Swiper, SwiperSlide } from 'swiper/react';
import { A11y, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import './catalogImageGallery.css';

export default function CatalogPhotoSwiper({ slides }: { slides: { id: string; content: ReactNode }[] }) {
    const slider = useRef<SwiperInstance>(null);
    return <div data-sheet-nodrag="">
        <Swiper
            className="catalog-image-swiper aspect-video w-full rounded-xl bg-sunken"
            modules={[Pagination, A11y]}
            pagination={{ clickable: true, bulletElement: 'button' }}
            a11y={{
                containerRoleDescriptionMessage: '사진 슬라이드',
                slideRole: 'group',
                slideLabelMessage: '{{index}} / {{slidesLength}}',
                paginationBulletMessage: '{{index}}번 사진 보기',
            }}
            tabIndex={0}
            onSwiper={swiper => { slider.current = swiper; }}
            onKeyDown={event => {
                if (event.target !== event.currentTarget || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
                event.preventDefault();
                if (event.key === 'ArrowRight') slider.current?.slideNext();
                else slider.current?.slidePrev();
            }}
        >
            {slides.map(({ id, content }) => <SwiperSlide key={id}>
                <div className="relative grid size-full place-items-center">{content}</div>
            </SwiperSlide>)}
        </Swiper>
    </div>;
}
