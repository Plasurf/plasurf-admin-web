import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Alert, Box, Button, Group, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconAlertCircle } from '@tabler/icons-react';
import { PageHeader } from '../../components/PageHeader';
import { QueryError, SectionLoader, RequestId } from '../../components/QueryStates';
import type { AdminPlace } from '../../domain/place';
import { useCategories, useLabels } from '../taxonomy/queries';
import { BusinessStatusBadge } from './BusinessStatusBadge';
import { ConflictPanel } from './ConflictPanel';
import {
  BasicInfoSection,
  BusinessStatusSection,
  ClassificationSection,
  LocationSection,
  OpeningSection,
  PhotosSection,
} from './PlaceEditorSections';
import { analyzeConflict, mergeValues } from './placeConflict';
import { toFormValues } from './placeForm';
import { usePlace } from './queries';
import { usePlaceEditor } from './usePlaceEditor';

export function PlaceNewPage() {
  return <PlaceEditor initial={null} />;
}

export function PlaceEditPage() {
  const { placeId = '' } = useParams();
  const place = usePlace(placeId);
  if (place.isPending) return <SectionLoader />;
  // 이미 읽은 장소가 있으면 백그라운드 재조회가 실패해도 편집 화면(과 입력 중인 값)을 유지한다.
  if (place.isError && !place.data) {
    return (
      <>
        <PageHeader title="장소" back={{ to: '/places', label: '장소 목록' }} />
        <QueryError
          error={place.error}
          onRetry={() => void place.refetch()}
          notFoundMessage="장소를 찾을 수 없습니다."
        />
      </>
    );
  }
  return <PlaceEditor key={placeId} initial={place.data} />;
}

/** 장소 등록·수정. 상태와 저장 흐름은 usePlaceEditor, 입력 섹션은 PlaceEditorSections에 있다. */
function PlaceEditor({ initial }: { initial: AdminPlace | null }) {
  const { form, original, mutation, conflict, onSubmit, rebase, showGenericError, guard } = usePlaceEditor(initial);
  const { formState } = form;
  const [uploadingPhotos, setUploadingPhotos] = useState(0);
  const categories = useCategories();
  const labels = useLabels();

  const values = form.watch();
  const theirs = conflict ? toFormValues(conflict.latest) : null;
  // 충돌 화면이 떠 있는 동안에도 입력을 고칠 수 있으므로 지금 값으로 비교한다.
  const analysis = conflict && theirs ? analyzeConflict(conflict.base, values, theirs) : null;
  const categoryName = (code: string) => (categories.data ?? []).find((c) => c.code === code)?.name ?? code;
  const labelName = (code: string) => (labels.data ?? []).find((l) => l.code === code)?.name ?? code;
  const sectionProps = { form, original };

  return (
    <Box maw={880}>
      <PageHeader
        back={{ to: '/places', label: '장소 목록' }}
        title={
          original ? (
            <Group gap="sm" component="span">
              {original.place.name}
              <BusinessStatusBadge status={original.place.businessStatus} size="md" />
            </Group>
          ) : (
            '장소 등록'
          )
        }
        description={
          original ? (
            <Text span size="xs" ff="monospace" c="dimmed">
              {original.place.id}
            </Text>
          ) : (
            '이름·좌표·카테고리는 필수입니다.'
          )
        }
      />

      <form onSubmit={onSubmit} noValidate>
        <Stack gap="lg">
          {conflict && theirs && analysis && (
            <ConflictPanel
              latest={conflict.latest}
              mine={values}
              theirs={theirs}
              analysis={analysis}
              names={{ category: categoryName, label: labelName }}
              onApply={(choices) => {
                rebase(conflict.latest, mergeValues(values, theirs, analysis, choices));
                notifications.show({
                  color: 'brand',
                  message: '최신 정보에 반영했습니다. 확인한 뒤 다시 저장하세요.',
                });
              }}
              onDiscard={() => {
                rebase(conflict.latest, null);
                notifications.show({ message: '내 변경을 버리고 최신 정보로 맞췄습니다.' });
              }}
            />
          )}
          {showGenericError && (
            <Alert color="red" icon={<IconAlertCircle />}>
              저장하지 못했습니다. 잠시 후 다시 시도해 주세요.
              <RequestId error={mutation.error} />
            </Alert>
          )}

          <BasicInfoSection {...sectionProps} />
          <LocationSection {...sectionProps} />
          <ClassificationSection {...sectionProps} />
          <BusinessStatusSection {...sectionProps} />
          <OpeningSection {...sectionProps} />
          <PhotosSection {...sectionProps} onUploadingChange={setUploadingPhotos} />

          <Box
            pos="sticky"
            bottom={0}
            py="sm"
            bg="var(--mantine-color-body)"
            style={{ borderTop: '1px solid var(--mantine-color-gray-3)', zIndex: 2 }}
          >
            <Group justify="space-between">
              <Text size="sm" c="dimmed">
                {formState.isDirty ? '저장하지 않은 변경이 있습니다.' : original ? '변경 사항 없음' : ''}
              </Text>
              <Group gap="sm">
                <Button component={Link} to="/places" variant="default">
                  {original ? '목록으로' : '취소'}
                </Button>
                <Button
                  type="submit"
                  loading={mutation.isPending}
                  disabled={(!!original && !formState.isDirty) || uploadingPhotos > 0 || !!conflict}
                >
                  {uploadingPhotos > 0 ? '사진 올리는 중…' : original ? '저장' : '등록'}
                </Button>
              </Group>
            </Group>
          </Box>
        </Stack>
      </form>
      {guard.confirmModal}
    </Box>
  );
}
