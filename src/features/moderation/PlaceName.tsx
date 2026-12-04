import { Link } from 'react-router';
import { Anchor, Text } from '@mantine/core';
import { shortId } from '../../domain/moderation';
import { usePlace } from '../places/queries';

/** 증빙에 담긴 장소 ID를 이름으로 보여준다. */
export function PlaceName({ placeId }: { placeId: string }) {
  const place = usePlace(placeId);
  if (!place.data) {
    return (
      <Text span size="sm" c="dimmed" ff="monospace">
        {shortId(placeId)}
      </Text>
    );
  }
  return (
    <Anchor component={Link} to={`/places/${placeId}`} size="sm">
      {place.data.place.name}
    </Anchor>
  );
}
