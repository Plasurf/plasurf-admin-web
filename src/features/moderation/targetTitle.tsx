import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import {
  REPORT_TARGET_LABELS,
  shortId,
  type ReportSnapshot,
  type ReportTargetType,
  type TargetPreview,
} from '../../domain/moderation';
import { PlaceName } from './PlaceName';

/**
 * 신고 대상의 제목. 대상 하나를 조회하는 API가 없어서 다음 순서로 만든다.
 * 1. 목록(GET /report-targets, 활성 제한 목록)이 준 조회 시점의 targetPreview
 * 2. 신고 증빙(신고 당시 내용)
 * 3. 대상 유형과 짧은 ID
 */

/** 조회 시점의 미리보기로 만든 제목. null이면 원본이 삭제됐거나 구성할 수 없는 대상이다. */
export function previewTitle(type: ReportTargetType, id: string, preview: TargetPreview): string {
  if (!preview) return `삭제된 ${REPORT_TARGET_LABELS[type]} · ${shortId(id)}`;
  if ('username' in preview) return `@${preview.username}${preview.nickname ? ` · ${preview.nickname}` : ''}`;
  if ('rating' in preview) return `${preview.place.name} 리뷰${preview.rating != null ? ` · ★${preview.rating}` : ''}`;
  return `${preview.place.name}의 게시글`;
}

/** 신고 당시 내용으로 만든 제목 */
function snapshotTitle(snapshot: ReportSnapshot): ReactNode {
  const c = snapshot.content as Record<string, unknown>;
  if (snapshot.targetType === 'profile') {
    return `@${(c.username as string | null) ?? '(없음)'}${c.nickname ? ` · ${String(c.nickname)}` : ''}`;
  }
  const place = c.placeId ? <PlaceName placeId={String(c.placeId)} /> : '알 수 없는 장소';
  if (snapshot.targetType === 'post') return <>{place}의 게시글</>;
  return (
    <>
      {place} 리뷰{c.rating != null ? ` · ★${String(c.rating)}` : ''}
    </>
  );
}

export function TargetTitle({
  type,
  id,
  preview,
  snapshot,
}: {
  type: ReportTargetType;
  id: string;
  /** undefined면 미리보기를 모른다는 뜻(null은 삭제된 대상) */
  preview?: TargetPreview;
  snapshot?: ReportSnapshot;
}) {
  if (preview !== undefined) return <>{previewTitle(type, id, preview)}</>;
  if (snapshot) return <>{snapshotTitle(snapshot)}</>;
  return <>{`${REPORT_TARGET_LABELS[type]} · ${shortId(id)}`}</>;
}

/** 목록에서 대상 화면으로 갈 때 미리보기를 함께 넘긴다. */
export function previewState(preview: TargetPreview) {
  return { targetPreview: preview };
}

/** 목록에서 넘겨받은 미리보기. 주소로 바로 들어왔으면 undefined */
export function useNavPreview(): TargetPreview | undefined {
  const state = useLocation().state as { targetPreview?: TargetPreview } | null;
  return state && 'targetPreview' in state ? state.targetPreview : undefined;
}
