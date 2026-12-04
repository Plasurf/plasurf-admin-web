import { useEffect, useRef, useState } from 'react';
import { Box, Text } from '@mantine/core';
import { kakaoMapAppKey, loadKakaoMaps, type KakaoMap, type KakaoMaps, type KakaoMarker } from '../../lib/kakaoMaps';

/** 좌표가 없을 때 처음 보여줄 위치 (성수동) */
const DEFAULT_CENTER = { latitude: 37.5446, longitude: 127.0473 };

/** 지도를 눌러 방문 위치를 고른다. 소수점 6자리(약 10cm)로 반올림한다. */
export function MapPicker({
  position,
  onPick,
}: {
  position: { latitude: number; longitude: number } | null;
  onPick: (latitude: number, longitude: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const runtime = useRef<{ maps: KakaoMaps; map: KakaoMap; marker: KakaoMarker } | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const initialPosition = useRef(position);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!kakaoMapAppKey) return;
    let cancelled = false;
    loadKakaoMaps()
      .then((maps) => {
        if (cancelled || !containerRef.current) return;
        const start = initialPosition.current ?? DEFAULT_CENTER;
        const center = new maps.LatLng(start.latitude, start.longitude);
        const map = new maps.Map(containerRef.current, { center, level: 3 });
        const marker = new maps.Marker({ position: center, map: initialPosition.current ? map : undefined });
        maps.event.addListener(map, 'click', ({ latLng }) => {
          const round = (v: number) => Math.round(v * 1e6) / 1e6;
          onPickRef.current(round(latLng.getLat()), round(latLng.getLng()));
        });
        runtime.current = { maps, map, marker };
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, []);

  // 입력란에서 좌표를 바꾸면 지도도 따라간다.
  useEffect(() => {
    const current = runtime.current;
    if (!current || !position) return;
    const latLng = new current.maps.LatLng(position.latitude, position.longitude);
    current.marker.setPosition(latLng);
    current.marker.setMap(current.map);
    current.map.panTo(latLng);
  }, [position?.latitude, position?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!kakaoMapAppKey) {
    return (
      <Text size="xs" c="dimmed">
        카카오 지도 키(VITE_KAKAO_MAP_APP_KEY)를 설정하면 지도를 눌러 위치를 고를 수 있습니다.
      </Text>
    );
  }
  if (error) {
    return (
      <Text size="xs" c="red">
        {error}
      </Text>
    );
  }
  return (
    <Box>
      <Box ref={containerRef} h={280} bdrs="md" style={{ overflow: 'hidden' }} bg="gray.1" />
      <Text size="xs" c="dimmed" mt={4}>
        지도를 누르면 그 위치로 좌표를 바꿉니다.
      </Text>
    </Box>
  );
}
