import { Navigate, useLocation, useNavigate } from 'react-router';
import { Tabs } from '@mantine/core';
import { PageHeader } from '../../components/PageHeader';
import { CategoriesTab } from './CategoriesTab';
import { LabelsTab } from './LabelsTab';

const TABS = ['categories', 'labels'] as const;
type Tab = (typeof TABS)[number];

export function TaxonomyPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const tab = pathname.split('/')[2] as Tab | undefined;
  if (!tab || !TABS.includes(tab)) return <Navigate to="/taxonomy/categories" replace />;

  return (
    <>
      <PageHeader
        title="분류"
        description="장소에 붙이는 카테고리와 레이블을 관리합니다. 삭제 대신 사용을 중지합니다."
      />
      <Tabs value={tab} onChange={(value) => value && navigate(`/taxonomy/${value}`)} keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="categories">카테고리</Tabs.Tab>
          <Tabs.Tab value="labels">레이블</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="categories">
          <CategoriesTab />
        </Tabs.Panel>
        <Tabs.Panel value="labels">
          <LabelsTab />
        </Tabs.Panel>
      </Tabs>
    </>
  );
}
