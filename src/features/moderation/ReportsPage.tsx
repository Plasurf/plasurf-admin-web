import { useLocation, useNavigate } from 'react-router';
import { Tabs } from '@mantine/core';
import { PageHeader } from '../../components/PageHeader';
import { ReportTargetsTab } from './ReportTargetsTab';
import { RestrictionsTab } from './RestrictionsTab';

/** 신고 메뉴: 대상별 신고(접수함)와 적용 중인 제한 */
export function ReportsPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const tab = pathname.startsWith('/reports/restrictions') ? 'restrictions' : 'targets';

  return (
    <>
      <PageHeader
        title="신고"
        description="신고 접수만으로 콘텐츠를 숨기지 않습니다. 신고 내용과 증빙을 확인한 뒤 노출 제한·해제를 기록합니다."
      />
      <Tabs
        value={tab}
        onChange={(value) => navigate(value === 'restrictions' ? '/reports/restrictions' : '/reports')}
        keepMounted={false}
      >
        <Tabs.List mb="md">
          <Tabs.Tab value="targets">대상별 신고</Tabs.Tab>
          <Tabs.Tab value="restrictions">적용 중인 제한</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="targets">
          <ReportTargetsTab />
        </Tabs.Panel>
        <Tabs.Panel value="restrictions">
          <RestrictionsTab />
        </Tabs.Panel>
      </Tabs>
    </>
  );
}
