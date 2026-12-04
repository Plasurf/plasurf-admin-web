/** 관리 화면의 시각은 한국 시간으로 표시한다. */
const dateTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatDateTime(iso: string | null): string {
  return iso ? dateTime.format(new Date(iso)) : '';
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** ISO 시각 → datetime-local 입력값(한국 시간, 분 단위) */
export function toKstInput(iso: string | null): string {
  return iso ? new Date(Date.parse(iso) + KST_OFFSET_MS).toISOString().slice(0, 16) : '';
}

/** datetime-local 입력값(한국 시간) → ISO 시각 */
export function fromKstInput(value: string): string | null {
  if (!value) return null;
  const ms = Date.parse(`${value}:00+09:00`);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

const dateOnly = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 한국 날짜만 (예: 2027. 03. 01.) */
export function formatDate(iso: string | null): string {
  return iso ? dateOnly.format(new Date(iso)) : '';
}
