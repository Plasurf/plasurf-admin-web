import { useCallback, useRef } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router';
import { Button, Group, Modal, Text } from '@mantine/core';

/** 저장하지 않은 변경이 있으면 다른 화면으로 나가기 전에 확인한다. */
export function useUnsavedChangesGuard(dirty: boolean) {
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const bypass = useRef(false);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current && !bypass.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload(
    useCallback((event: BeforeUnloadEvent) => {
      if (dirtyRef.current && !bypass.current) event.preventDefault();
    }, []),
  );

  const confirmModal = (
    <Modal
      opened={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      title="저장하지 않은 변경이 있습니다"
      centered
    >
      <Text size="sm" mb="lg">
        이 화면을 나가면 입력한 내용이 사라집니다.
      </Text>
      <Group justify="flex-end">
        <Button variant="default" onClick={() => blocker.reset?.()}>
          계속 편집
        </Button>
        <Button color="red" onClick={() => blocker.proceed?.()}>
          나가기
        </Button>
      </Group>
    </Modal>
  );

  return {
    confirmModal,
    /** 저장 직후 이동처럼 확인 없이 나가야 할 때 */
    allowNextNavigation: () => {
      bypass.current = true;
    },
  };
}
