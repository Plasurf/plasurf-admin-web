import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  ActionIcon,
  AspectRatio,
  Badge,
  Box,
  Group,
  Image,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
  Button,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconChevronLeft, IconChevronRight, IconTrash, IconUpload, IconX } from '@tabler/icons-react';
import { useClients } from '../../clients/ClientProvider';
import { isApiError } from '../../clients/errors';
import { IMAGE_ACCEPT, IMAGE_PROBLEM_MESSAGES, checkImageFile, isHeicFile } from '../../domain/image';
import { PLACE_PHOTO_MAX } from '../../domain/place';
import { formPhotoKey, type FormPhoto } from './placeForm';

interface PendingUpload {
  key: string;
  fileName: string;
  /** stalled: 자동 확인 시간이 지났지만 아직 처리 중. 저장을 막지 않고 수동으로 다시 확인한다. */
  status: 'uploading' | 'processing' | 'stalled' | 'failed';
  uploadId?: string;
  message?: string;
}

const POLL_INTERVAL_MS = 800;
/** 업로드 전송을 마친 뒤 자동으로 처리 상태를 확인하는 시간 (design/data-lifecycle.md 화면 상태 확인) */
const AUTO_CHECK_MS = 30_000;

/**
 * 공용 장소 사진(최대 5장, 첫 번째가 대표).
 * 고르면 업로드 주소를 받아 원본을 보내고(POST /place-photo-uploads), 처리 상태를 조회해
 * ready가 되면 목록에 넣는다. 장소를 저장할 때 { uploadId, source? }로 연결된다.
 */
export function PlacePhotosField({
  photos,
  onChange,
  onPendingChange,
  error,
}: {
  photos: FormPhoto[];
  onChange: (next: FormPhoto[]) => void;
  /** 올리거나 처리 중인 장수. 저장 버튼을 막는 데 쓴다. */
  onPendingChange: (count: number) => void;
  error?: string;
}) {
  const { places } = useClients();
  // 전역 401 처리를 받도록 mutation으로 감싼다.
  const start = useMutation({ mutationFn: (file: File) => places.startPhotoUpload(file) });
  const check = useMutation({ mutationFn: (uploadId: string) => places.getPhotoUpload(uploadId) });
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [fileOver, setFileOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // 비동기 처리가 끝났을 때 최신 목록에 덧붙이기 위해 ref로 둔다.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  // StrictMode는 effect를 마운트 → 정리 → 다시 마운트하므로, 마운트할 때마다 true로 되돌린다.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  /** 취소한 업로드. 진행 중인 처리 조회가 끝나도 목록에 넣지 않는다. */
  const cancelled = useRef(new Set<string>());
  const stopped = (key: string) => !mounted.current || cancelled.current.has(key);
  const cancel = (key: string) => {
    cancelled.current.add(key);
    updatePending(key, null);
  };

  // 처리가 늦어진 사진도 나중에 들어올 수 있으니 자리는 남겨 두지만, 저장은 올리거나 자동 확인 중일 때만 막는다.
  const reserved = pending.filter((p) => p.status !== 'failed').length;
  const inFlight = pending.filter((p) => p.status === 'uploading' || p.status === 'processing').length;
  const remaining = PLACE_PHOTO_MAX - photos.length - reserved;
  useEffect(() => onPendingChange(inFlight), [inFlight, onPendingChange]);

  const updatePending = (key: string, patch: Partial<PendingUpload> | null) =>
    setPending((list) =>
      patch === null ? list.filter((p) => p.key !== key) : list.map((p) => (p.key === key ? { ...p, ...patch } : p)),
    );

  const fail = (key: string, code?: string) =>
    updatePending(key, {
      status: 'failed',
      message: (code && IMAGE_PROBLEM_MESSAGES[code]) ?? '올리지 못했습니다. 잠시 후 다시 시도해 주세요.',
    });

  /** 처리 상태를 한 번 확인해 반영한다. 아직 처리 중이면 'pending'. */
  async function checkOnce(key: string, uploadId: string): Promise<'pending' | 'settled'> {
    try {
      const result = await check.mutateAsync(uploadId);
      if (stopped(key)) return 'settled';
      if (result.status === 'pending') return 'pending';
      if (result.status === 'ready' && result.previewUrl) {
        updatePending(key, null);
        // 여러 장이 거의 동시에 끝나도 서로 덮어쓰지 않게, 렌더를 기다리지 않고 ref를 바로 갱신한다.
        const next: FormPhoto[] = [...photosRef.current, { kind: 'new', uploadId, url: result.previewUrl, source: '' }];
        photosRef.current = next;
        onChange(next);
      } else {
        fail(key, result.status === 'failed' ? (result.errorCode ?? 'PROCESSING_FAILED') : 'PROCESSING_FAILED');
      }
    } catch {
      fail(key);
    }
    return 'settled';
  }

  async function upload(key: string, file: File) {
    let uploadId: string;
    try {
      ({ uploadId } = await start.mutateAsync(file));
    } catch (e) {
      return fail(key, isApiError(e) ? e.fieldErrors[0]?.code : undefined);
    }
    if (stopped(key)) return;
    updatePending(key, { status: 'processing', uploadId });
    const deadline = Date.now() + AUTO_CHECK_MS;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      if (stopped(key)) return;
      if ((await checkOnce(key, uploadId)) === 'settled') return;
    }
    // 서버 처리 시한(최대 5분)은 남아 있을 수 있다. 실패로 버리지 않고 수동 확인으로 넘긴다.
    if (!stopped(key)) updatePending(key, { status: 'stalled' });
  }

  async function checkStalled(item: PendingUpload) {
    if (!item.uploadId) return;
    if ((await checkOnce(item.key, item.uploadId)) === 'pending') {
      notifications.show({ message: `${item.fileName}: 아직 처리 중입니다. 잠시 뒤 다시 확인해 주세요.` });
    }
  }

  const addFiles = (files: File[]) => {
    if (files.length === 0) return;
    if (files.length > remaining) {
      notifications.show({
        color: 'amber',
        message: `사진은 최대 ${PLACE_PHOTO_MAX}장입니다. ${files.length - Math.max(remaining, 0)}장은 올리지 않았습니다.`,
      });
    }
    for (const file of files.slice(0, Math.max(remaining, 0))) {
      const key = crypto.randomUUID();
      const problem = isHeicFile(file) ? 'HEIC' : checkImageFile(file);
      if (problem) {
        setPending((list) => [
          ...list,
          { key, fileName: file.name, status: 'failed', message: IMAGE_PROBLEM_MESSAGES[problem] },
        ]);
        continue;
      }
      setPending((list) => [...list, { key, fileName: file.name, status: 'uploading' }]);
      void upload(key, file);
    }
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= photos.length || from === to) return;
    const next = [...photos];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };

  const setSource = (index: number, source: string) =>
    onChange(photos.map((p, i) => (i === index && p.kind === 'new' ? { ...p, source } : p)));

  const isFileDrag = (event: DragEvent) => event.dataTransfer.types.includes('Files');

  return (
    <Stack gap="xs">
      <SimpleGrid cols={{ base: 2, xs: 3, sm: 5 }} spacing="sm">
        {photos.map((photo, index) => (
          <Stack key={formPhotoKey(photo)} gap={4}>
            <Box
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragEnd={() => setDragIndex(null)}
              onDragOver={(event) => dragIndex !== null && event.preventDefault()}
              onDrop={(event) => {
                if (dragIndex === null) return;
                event.preventDefault();
                move(dragIndex, index);
                setDragIndex(null);
              }}
              pos="relative"
              bdrs="md"
              style={{
                overflow: 'hidden',
                cursor: 'grab',
                opacity: dragIndex === index ? 0.4 : 1,
                outline:
                  index === 0
                    ? '2px solid var(--mantine-primary-color-filled)'
                    : '1px solid var(--mantine-color-gray-3)',
              }}
            >
              <AspectRatio ratio={1}>
                <Image src={photo.url} alt={`장소 사진 ${index + 1}`} fit="cover" draggable={false} />
              </AspectRatio>
              <Group pos="absolute" top={6} left={6} gap={4}>
                <Badge size="sm" variant={index === 0 ? 'filled' : 'white'} c={index === 0 ? undefined : 'dark'}>
                  {index === 0 ? '대표' : index + 1}
                </Badge>
                {photo.kind === 'new' && (
                  <Badge size="sm" color="green" variant="filled">
                    새 사진
                  </Badge>
                )}
              </Group>
              <Group
                pos="absolute"
                bottom={0}
                left={0}
                right={0}
                p={4}
                justify="space-between"
                gap={2}
                bg="rgba(0, 0, 0, 0.45)"
                wrap="nowrap"
              >
                <Group gap={2} wrap="nowrap">
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color="white"
                    aria-label="앞으로"
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <IconChevronLeft size={16} />
                  </ActionIcon>
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color="white"
                    aria-label="뒤로"
                    disabled={index === photos.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <IconChevronRight size={16} />
                  </ActionIcon>
                </Group>
                <Tooltip label="빼기">
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color="white"
                    aria-label={`사진 ${index + 1} 빼기`}
                    onClick={() => onChange(photos.filter((_, i) => i !== index))}
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            </Box>
            {photo.kind === 'new' ? (
              <TextInput
                size="xs"
                placeholder="출처 (선택)"
                aria-label={`사진 ${index + 1} 출처`}
                value={photo.source}
                onChange={(event) => setSource(index, event.currentTarget.value)}
              />
            ) : (
              <Text size="xs" c="dimmed" truncate title={photo.source ?? undefined}>
                {photo.source ? `출처: ${photo.source}` : '출처 없음'}
              </Text>
            )}
          </Stack>
        ))}

        {pending.map((item) => (
          <AspectRatio key={item.key} ratio={1}>
            <Stack
              align="center"
              justify="center"
              gap={4}
              p="xs"
              bdrs="md"
              bg={item.status === 'failed' ? 'red.0' : 'gray.0'}
              style={{ border: '1px solid var(--mantine-color-gray-3)' }}
              pos="relative"
            >
              {item.status !== 'failed' ? (
                <>
                  <ActionIcon
                    pos="absolute"
                    top={4}
                    right={4}
                    size="sm"
                    variant="subtle"
                    color="gray"
                    aria-label={`${item.fileName} 업로드 취소`}
                    onClick={() => cancel(item.key)}
                  >
                    <IconX size={14} />
                  </ActionIcon>
                  {item.status === 'stalled' ? (
                    <>
                      <Text size="xs" ta="center">
                        처리가 늦어지고 있습니다
                      </Text>
                      <Button size="compact-xs" variant="light" onClick={() => void checkStalled(item)}>
                        상태 확인
                      </Button>
                    </>
                  ) : (
                    <>
                      <Loader size="sm" />
                      <Text size="xs" c="dimmed">
                        {item.status === 'uploading' ? '올리는 중' : '변환 중'}
                      </Text>
                    </>
                  )}
                  <Text size="xs" c="dimmed" ta="center" lineClamp={1}>
                    {item.fileName}
                  </Text>
                </>
              ) : (
                <>
                  <ActionIcon
                    pos="absolute"
                    top={4}
                    right={4}
                    size="sm"
                    variant="subtle"
                    color="gray"
                    aria-label="닫기"
                    onClick={() => updatePending(item.key, null)}
                  >
                    <IconX size={14} />
                  </ActionIcon>
                  <Text size="xs" fw={500} ta="center" lineClamp={1}>
                    {item.fileName}
                  </Text>
                  <Text size="xs" c="red.8" ta="center" lineClamp={4}>
                    {item.message}
                  </Text>
                </>
              )}
            </Stack>
          </AspectRatio>
        ))}

        {remaining > 0 && (
          <AspectRatio ratio={1}>
            <UnstyledButton
              type="button"
              bdrs="md"
              bg={fileOver ? 'brand.0' : 'transparent'}
              style={{ border: '1px dashed var(--mantine-color-gray-5)' }}
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                if (!isFileDrag(event)) return;
                event.preventDefault();
                setFileOver(true);
              }}
              onDragLeave={() => setFileOver(false)}
              onDrop={(event) => {
                if (!isFileDrag(event)) return;
                event.preventDefault();
                setFileOver(false);
                addFiles(Array.from(event.dataTransfer.files));
              }}
            >
              <Stack align="center" justify="center" gap={4} h="100%">
                <IconUpload size={20} />
                <Text size="xs">사진 추가</Text>
                <Text size="xs" c="dimmed">
                  {photos.length + inFlight}/{PLACE_PHOTO_MAX}
                </Text>
              </Stack>
            </UnstyledButton>
          </AspectRatio>
        )}
      </SimpleGrid>

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        hidden
        onChange={(event) => {
          addFiles(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = '';
        }}
      />
      <Text size="xs" c="dimmed">
        JPEG·PNG·WebP, 한 장당 20MiB·5,000만 픽셀 이하(HEIC는 기기에서 변환 후 올려 주세요). 첫 번째 사진이 대표
        사진입니다. 끌어다 놓거나 화살표로 순서를 바꿉니다. 출처는 새로 올린 사진에만 입력할 수 있습니다(선택).
      </Text>
      {error && (
        <Text size="xs" c="red">
          {error}
        </Text>
      )}
    </Stack>
  );
}
