import type {
  AdminPlace,
  AdminPlaceSummary,
  PlacePhotoUpload,
  PlaceSearchParams,
  PlaceWrite,
} from '../../domain/place';
import type { Page, PageParams } from './common';

/** 관리용 장소. design/api/admin.md#장소와-분류-관리 */
export interface PlacesAdminClient {
  /** 폐업 장소도 포함한다. 같은 조건에서는 이름 → ID 순으로 고정 */
  search(params: PlaceSearchParams & PageParams): Promise<Page<AdminPlaceSummary>>;
  get(placeId: string): Promise<AdminPlace>;
  create(input: PlaceWrite): Promise<AdminPlace>;
  /** expectedVersion은 편집을 시작할 때 받은 version. 다르면 409 PLACE_VERSION_CONFLICT */
  update(placeId: string, input: PlaceWrite, expectedVersion: string): Promise<AdminPlace>;
  /**
   * 공용 장소 사진 원본을 올린다. POST /place-photo-uploads로 업로드 주소를 받고 그 주소로 파일을 전송한다.
   * 변환은 비동기로 진행되므로 getPhotoUpload로 ready를 확인한 뒤 장소에 연결한다.
   */
  startPhotoUpload(file: File): Promise<{ uploadId: string }>;
  /** GET /place-photo-uploads/{uploadId} */
  getPhotoUpload(uploadId: string): Promise<PlacePhotoUpload>;
}
