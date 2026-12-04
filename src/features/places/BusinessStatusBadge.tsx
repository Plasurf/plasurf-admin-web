import { Badge } from '@mantine/core';
import { BUSINESS_STATUS_LABELS, type BusinessStatus } from '../../domain/place';

const COLORS: Record<BusinessStatus, string> = { operating: 'green', temporarilyClosed: 'amber', closed: 'red' };

export function BusinessStatusBadge({ status, size = 'sm' }: { status: BusinessStatus; size?: 'xs' | 'sm' | 'md' }) {
  return (
    <Badge color={COLORS[status]} variant="light" size={size}>
      {BUSINESS_STATUS_LABELS[status]}
    </Badge>
  );
}
